/**
 * Rework Action Logging System
 * Provides detailed logging of specific rework actions with parts tracking,
 * photo evidence, QC verification, and cost analysis
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { processCycleTracker } from './processCycleTracker.js';

const logger = new ManufacturingLogger('ReworkActionLogger');

/**
 * Rework action types
 */
export const ACTION_TYPE = {
  REPAIR: 'REPAIR',               // Fix existing component
  REPLACE: 'REPLACE',             // Swap component with new one
  ADJUST: 'ADJUST',               // Calibration or alignment
  CLEAN: 'CLEAN',                 // Cleaning or preparation
  TEST: 'TEST',                   // Verification testing
  REWORK_ASSEMBLY: 'REWORK_ASSEMBLY', // Redo assembly steps
  INSPECT: 'INSPECT',             // Additional inspection
  OTHER: 'OTHER'                  // Other actions
};

/**
 * Verification results
 */
export const VERIFICATION_RESULT = {
  PASS: 'PASS',
  FAIL: 'FAIL',
  PENDING: 'PENDING',
  NA: 'N/A'
};

/**
 * Custom error class for rework action logging operations
 */
export class ReworkActionError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'ReworkActionError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Rework Action Logger Class
 * Provides detailed tracking of rework actions with evidence and verification
 */
export class ReworkActionLogger {
  constructor() {
    this.db = databaseManager;
  }

  /**
   * Safe database query wrapper with null check
   * @private
   */
  async _safeQuery(query, params = []) {
    if (!this.db || !this.db.isConnected) {
      logger.warn('Database not connected - query skipped', { query: query.substring(0, 50) });
      throw new ReworkActionError(
        'Database connection not available',
        'DB_NOT_CONNECTED'
      );
    }
    return await this.db.query(query, params);
  }

  /**
   * Log a rework action
   * @param {number} cycleId - Process cycle ID
   * @param {number} reworkQueueId - Rework queue ID
   * @param {Object} actionData - Action details
   * @returns {Object} Created action record
   */
  async logReworkAction(cycleId, reworkQueueId, actionData) {
    try {
      logger.info('Logging rework action', { cycleId, reworkQueueId });

      // Validate action type
      if (!Object.values(ACTION_TYPE).includes(actionData.actionType)) {
        throw new ReworkActionError(
          `Invalid action type: ${actionData.actionType}`,
          'INVALID_ACTION_TYPE',
          { actionType: actionData.actionType, validTypes: Object.keys(ACTION_TYPE) }
        );
      }

      // Get panel ID from cycle
      const cycleQuery = 'SELECT panel_id FROM panel_process_cycles WHERE id = $1';
      const cycleResult = await this._safeQuery(cycleQuery, [cycleId]);

      if (cycleResult.rows.length === 0) {
        throw new ReworkActionError(
          'Cycle not found',
          'CYCLE_NOT_FOUND',
          { cycleId }
        );
      }

      const panelId = cycleResult.rows[0].panel_id;

      // Get operator name
      let operatorName = actionData.operatorName;
      if (!operatorName && actionData.performedBy) {
        const userQuery = 'SELECT username FROM users WHERE id = $1';
        const userResult = await this._safeQuery(userQuery, [actionData.performedBy]);
        operatorName = userResult.rows[0]?.username || 'Unknown';
      }

      // Prepare parts data
      const partsUsed = actionData.partsUsed || [];
      const totalPartsCost = partsUsed.reduce((sum, part) => {
        return sum + ((part.quantity || 0) * (part.unit_cost || 0));
      }, 0);

      // Insert action record
      const insertQuery = `
        INSERT INTO rework_actions (
          process_cycle_id,
          rework_queue_id,
          panel_id,
          action_type,
          action_description,
          root_cause_analysis,
          performed_by,
          operator_name,
          operator_certification_level,
          action_started_at,
          parts_used,
          total_parts_cost,
          before_photos,
          after_photos,
          work_instructions_followed,
          work_order_reference,
          verification_required,
          verification_result,
          station_id,
          is_critical_path,
          requires_escalation,
          escalation_reason
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, 
          CURRENT_TIMESTAMP, $10, $11, $12, $13, 
          $14, $15, $16, $17, $18, $19, $20, $21
        )
        RETURNING *
      `;

      const result = await this._safeQuery(insertQuery, [
        cycleId,
        reworkQueueId,
        panelId,
        actionData.actionType,
        actionData.description,
        actionData.rootCauseAnalysis || null,
        actionData.performedBy,
        operatorName,
        actionData.certificationLevel || null,
        JSON.stringify(partsUsed),
        totalPartsCost,
        JSON.stringify(actionData.beforePhotos || []),
        JSON.stringify(actionData.afterPhotos || []),
        actionData.workInstructions || null,
        actionData.workOrderRef || null,
        actionData.verificationRequired !== false, // Default true
        actionData.verificationResult || VERIFICATION_RESULT.PENDING,
        actionData.stationId || null,
        actionData.isCriticalPath || false,
        actionData.requiresEscalation || false,
        actionData.escalationReason || null
      ]);

      const action = result.rows[0];

      // Also record in process cycle summary
      await processCycleTracker.recordReworkAction(cycleId, {
        actionType: actionData.actionType,
        description: actionData.description,
        performedBy: actionData.performedBy,
        timeSpent: null // Will be calculated on completion
      });

      logger.info('Rework action logged', {
        actionId: action.id,
        cycleId,
        actionType: actionData.actionType
      });

      return action;

    } catch (error) {
      logger.error('Failed to log rework action', {
        cycleId,
        error: error.message
      });

      if (error instanceof ReworkActionError) {
        throw error;
      }

      throw new ReworkActionError(
        'Failed to log rework action',
        'LOG_ACTION_ERROR',
        { cycleId, reworkQueueId, originalError: error.message }
      );
    }
  }

  /**
   * Attach photos to a rework action
   * @param {number} actionId - Rework action ID
   * @param {Object} photos - Photo data
   * @returns {Object} Updated action
   */
  async attachPhotos(actionId, photos) {
    try {
      logger.debug('Attaching photos to action', { actionId });

      const { beforePhotos = [], afterPhotos = [] } = photos;

      // Format photo objects
      const formatPhotos = (photoArray) => {
        return photoArray.map(photo => ({
          url: photo.url || photo.path,
          filename: photo.filename,
          uploaded_at: new Date().toISOString(),
          description: photo.description || '',
          size_bytes: photo.size || null
        }));
      };

      const formattedBefore = formatPhotos(beforePhotos);
      const formattedAfter = formatPhotos(afterPhotos);

      // Update action with photos
      const updateQuery = `
        UPDATE rework_actions
        SET before_photos = COALESCE(before_photos, '[]'::jsonb) || $1::jsonb,
            after_photos = COALESCE(after_photos, '[]'::jsonb) || $2::jsonb,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $3
        RETURNING id, 
                  jsonb_array_length(before_photos) as before_count,
                  jsonb_array_length(after_photos) as after_count
      `;

      const result = await this._safeQuery(updateQuery, [
        JSON.stringify(formattedBefore),
        JSON.stringify(formattedAfter),
        actionId
      ]);

      if (result.rows.length === 0) {
        throw new ReworkActionError(
          'Action not found',
          'ACTION_NOT_FOUND',
          { actionId }
        );
      }

      logger.info('Photos attached to action', {
        actionId,
        beforeCount: result.rows[0].before_count,
        afterCount: result.rows[0].after_count
      });

      return result.rows[0];

    } catch (error) {
      logger.error('Failed to attach photos', {
        actionId,
        error: error.message
      });

      if (error instanceof ReworkActionError) {
        throw error;
      }

      throw new ReworkActionError(
        'Failed to attach photos',
        'PHOTO_ATTACH_ERROR',
        { actionId, originalError: error.message }
      );
    }
  }

  /**
   * Record parts used in a rework action
   * @param {number} actionId - Rework action ID
   * @param {Array} parts - Parts data
   * @returns {Object} Updated action with cost
   */
  async recordPartsUsed(actionId, parts) {
    try {
      logger.debug('Recording parts used', { actionId, partsCount: parts.length });

      // Format parts objects
      const formattedParts = parts.map(part => ({
        part_number: part.partNumber || part.part_number,
        description: part.description,
        quantity: part.quantity || 1,
        unit_cost: part.unitCost || part.unit_cost || 0,
        total_cost: (part.quantity || 1) * (part.unitCost || part.unit_cost || 0),
        lot_number: part.lotNumber || part.lot_number || null,
        added_at: new Date().toISOString()
      }));

      // Calculate total parts cost
      const totalCost = formattedParts.reduce((sum, part) => sum + part.total_cost, 0);

      // Update action with parts
      const updateQuery = `
        UPDATE rework_actions
        SET parts_used = COALESCE(parts_used, '[]'::jsonb) || $1::jsonb,
            total_parts_cost = COALESCE(total_parts_cost, 0) + $2,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $3
        RETURNING id, total_parts_cost, jsonb_array_length(parts_used) as parts_count
      `;

      const result = await this._safeQuery(updateQuery, [
        JSON.stringify(formattedParts),
        totalCost,
        actionId
      ]);

      if (result.rows.length === 0) {
        throw new ReworkActionError(
          'Action not found',
          'ACTION_NOT_FOUND',
          { actionId }
        );
      }

      // Update rework queue with total parts cost
      const updateQueueQuery = `
        UPDATE rework_queue rq
        SET total_parts_cost = (
          SELECT COALESCE(SUM(ra.total_parts_cost), 0)
          FROM rework_actions ra
          WHERE ra.rework_queue_id = rq.id
        )
        WHERE rq.id = (
          SELECT rework_queue_id FROM rework_actions WHERE id = $1
        )
      `;

      await this._safeQuery(updateQueueQuery, [actionId]);

      logger.info('Parts recorded for action', {
        actionId,
        partsCount: result.rows[0].parts_count,
        totalCost: result.rows[0].total_parts_cost
      });

      return result.rows[0];

    } catch (error) {
      logger.error('Failed to record parts', {
        actionId,
        error: error.message
      });

      if (error instanceof ReworkActionError) {
        throw error;
      }

      throw new ReworkActionError(
        'Failed to record parts used',
        'PARTS_RECORD_ERROR',
        { actionId, originalError: error.message }
      );
    }
  }

  /**
   * Verify a rework action (QC check)
   * @param {number} actionId - Rework action ID
   * @param {string} result - 'PASS' or 'FAIL'
   * @param {Object} verificationData - Verification details
   * @returns {Object} Updated action
   */
  async verifyReworkAction(actionId, result, verificationData = {}) {
    try {
      logger.info('Verifying rework action', { actionId, result });

      // Validate result
      if (!Object.values(VERIFICATION_RESULT).includes(result)) {
        throw new ReworkActionError(
          `Invalid verification result: ${result}`,
          'INVALID_RESULT',
          { result, validResults: Object.keys(VERIFICATION_RESULT) }
        );
      }

      // Complete the action
      const updateQuery = `
        UPDATE rework_actions
        SET action_completed_at = CURRENT_TIMESTAMP,
            verification_result = $1,
            verified_by = $2,
            verified_at = CURRENT_TIMESTAMP,
            verification_notes = $3,
            effectiveness_rating = $4,
            issue_resolved = $5,
            additional_work_needed = $6,
            additional_work_description = $7,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $8
        RETURNING *
      `;

      const updateResult = await this._safeQuery(updateQuery, [
        result,
        verificationData.verifiedBy || null,
        verificationData.notes || null,
        verificationData.effectivenessRating || null,
        result === VERIFICATION_RESULT.PASS,
        result === VERIFICATION_RESULT.FAIL,
        verificationData.additionalWorkDescription || null,
        actionId
      ]);

      if (updateResult.rows.length === 0) {
        throw new ReworkActionError(
          'Action not found',
          'ACTION_NOT_FOUND',
          { actionId }
        );
      }

      const action = updateResult.rows[0];

      logger.info('Rework action verified', {
        actionId,
        result,
        timeSpent: action.time_spent_minutes
      });

      return action;

    } catch (error) {
      logger.error('Failed to verify rework action', {
        actionId,
        error: error.message
      });

      if (error instanceof ReworkActionError) {
        throw error;
      }

      throw new ReworkActionError(
        'Failed to verify rework action',
        'VERIFICATION_ERROR',
        { actionId, result, originalError: error.message }
      );
    }
  }

  /**
   * Get all rework actions for a specific cycle
   * @param {number} cycleId - Process cycle ID
   * @returns {Array} Rework actions
   */
  async getReworkActionsByCycle(cycleId) {
    try {
      logger.debug('Getting rework actions by cycle', { cycleId });

      const query = `
        SELECT 
          ra.*,
          u.username as operator_name,
          v.username as verifier_name,
          s.name as station_name
        FROM rework_actions ra
        LEFT JOIN users u ON ra.performed_by = u.id
        LEFT JOIN users v ON ra.verified_by = v.id
        LEFT JOIN stations s ON ra.station_id = s.id
        WHERE ra.process_cycle_id = $1
        ORDER BY ra.action_started_at ASC
      `;

      const result = await this._safeQuery(query, [cycleId]);

      logger.info('Rework actions retrieved by cycle', {
        cycleId,
        count: result.rows.length
      });

      return result.rows;

    } catch (error) {
      logger.error('Failed to get rework actions by cycle', {
        cycleId,
        error: error.message
      });

      throw new ReworkActionError(
        'Failed to get rework actions',
        'GET_ACTIONS_ERROR',
        { cycleId, originalError: error.message }
      );
    }
  }

  /**
   * Get all rework actions for a panel (across all cycles)
   * @param {string} panelId - Panel UUID
   * @returns {Array} All rework actions
   */
  async getReworkActionsByPanel(panelId) {
    try {
      logger.debug('Getting rework actions by panel', { panelId });

      const query = `
        SELECT 
          ra.*,
          pc.cycle_number,
          pc.cycle_type,
          u.username as operator_name,
          v.username as verifier_name,
          s.name as station_name
        FROM rework_actions ra
        JOIN panel_process_cycles pc ON ra.process_cycle_id = pc.id
        LEFT JOIN users u ON ra.performed_by = u.id
        LEFT JOIN users v ON ra.verified_by = v.id
        LEFT JOIN stations s ON ra.station_id = s.id
        WHERE ra.panel_id = $1
        ORDER BY pc.cycle_number ASC, ra.action_started_at ASC
      `;

      const result = await this._safeQuery(query, [panelId]);

      logger.info('Rework actions retrieved by panel', {
        panelId,
        count: result.rows.length
      });

      return result.rows;

    } catch (error) {
      logger.error('Failed to get rework actions by panel', {
        panelId,
        error: error.message
      });

      throw new ReworkActionError(
        'Failed to get rework actions',
        'GET_ACTIONS_ERROR',
        { panelId, originalError: error.message }
      );
    }
  }

  /**
   * Get rework cost analysis for a panel
   * @param {string} panelId - Panel UUID
   * @returns {Object} Cost breakdown and analysis
   */
  async getReworkCostAnalysis(panelId) {
    try {
      logger.debug('Getting rework cost analysis', { panelId });

      // Get cost breakdown
      const costQuery = `
        SELECT 
          pc.cycle_number,
          pc.cycle_type,
          COUNT(ra.id) as action_count,
          SUM(ra.total_parts_cost) as parts_cost,
          SUM(ra.time_spent_minutes) as total_labor_minutes,
          SUM(ra.time_spent_minutes) * 1.5 as estimated_labor_cost,
          SUM(ra.total_parts_cost) + (SUM(ra.time_spent_minutes) * 1.5) as total_cycle_cost
        FROM panel_process_cycles pc
        LEFT JOIN rework_actions ra ON pc.id = ra.process_cycle_id
        WHERE pc.panel_id = $1
        GROUP BY pc.cycle_number, pc.cycle_type
        ORDER BY pc.cycle_number
      `;

      const costResult = await this._safeQuery(costQuery, [panelId]);

      // Get panel info
      const panelQuery = 'SELECT barcode, panel_type FROM panels WHERE id = $1';
      const panelResult = await this._safeQuery(panelQuery, [panelId]);
      const panel = panelResult.rows[0];

      // Calculate totals
      const totalPartsCost = costResult.rows.reduce((sum, row) => 
        sum + parseFloat(row.parts_cost || 0), 0
      );

      const totalLaborMinutes = costResult.rows.reduce((sum, row) => 
        sum + parseFloat(row.total_labor_minutes || 0), 0
      );

      const totalLaborCost = totalLaborMinutes * 1.5; // $1.50 per minute labor rate
      const totalCost = totalPartsCost + totalLaborCost;

      // Get rework count
      const reworkCount = costResult.rows.filter(r => r.cycle_type === 'REWORK').length;

      const analysis = {
        panelId,
        barcode: panel.barcode,
        panelType: panel.panel_type,
        totalCycles: costResult.rows.length,
        reworkCount,
        costBreakdown: costResult.rows.map(row => ({
          cycleNumber: row.cycle_number,
          cycleType: row.cycle_type,
          actionCount: parseInt(row.action_count),
          partsCost: parseFloat(row.parts_cost || 0),
          laborMinutes: parseInt(row.total_labor_minutes || 0),
          laborCost: parseFloat(row.estimated_labor_cost || 0),
          totalCost: parseFloat(row.total_cycle_cost || 0)
        })),
        totals: {
          partsCost: totalPartsCost,
          laborMinutes: totalLaborMinutes,
          laborCost: totalLaborCost,
          totalCost: totalCost
        }
      };

      logger.info('Cost analysis completed', {
        panelId,
        totalCost: totalCost.toFixed(2),
        reworkCount
      });

      return analysis;

    } catch (error) {
      logger.error('Failed to get cost analysis', {
        panelId,
        error: error.message
      });

      throw new ReworkActionError(
        'Failed to get rework cost analysis',
        'COST_ANALYSIS_ERROR',
        { panelId, originalError: error.message }
      );
    }
  }

  /**
   * Get action statistics
   * @param {Object} filters - Filter criteria
   * @returns {Object} Action statistics
   */
  async getActionStatistics(filters = {}) {
    try {
      logger.debug('Getting action statistics', { filters });

      const {
        startDate = null,
        endDate = null,
        actionType = null,
        operatorId = null
      } = filters;

      let whereConditions = [];
      let params = [];
      let paramIndex = 1;

      if (startDate) {
        whereConditions.push(`ra.action_started_at >= $${paramIndex}`);
        params.push(startDate);
        paramIndex++;
      }

      if (endDate) {
        whereConditions.push(`ra.action_started_at <= $${paramIndex}`);
        params.push(endDate);
        paramIndex++;
      }

      if (actionType) {
        whereConditions.push(`ra.action_type = $${paramIndex}`);
        params.push(actionType);
        paramIndex++;
      }

      if (operatorId) {
        whereConditions.push(`ra.performed_by = $${paramIndex}`);
        params.push(operatorId);
        paramIndex++;
      }

      const whereClause = whereConditions.length > 0
        ? `WHERE ${whereConditions.join(' AND ')}`
        : '';

      const query = `
        SELECT 
          ra.action_type,
          ra.verification_result,
          COUNT(*) as count,
          AVG(ra.time_spent_minutes) as avg_time_minutes,
          MIN(ra.time_spent_minutes) as min_time_minutes,
          MAX(ra.time_spent_minutes) as max_time_minutes,
          SUM(ra.total_parts_cost) as total_parts_cost,
          AVG(ra.effectiveness_rating) as avg_effectiveness,
          COUNT(CASE WHEN ra.issue_resolved THEN 1 END) as resolved_count,
          COUNT(CASE WHEN ra.additional_work_needed THEN 1 END) as additional_work_count
        FROM rework_actions ra
        ${whereClause}
        GROUP BY ra.action_type, ra.verification_result
        ORDER BY ra.action_type, ra.verification_result
      `;

      const result = await this._safeQuery(query, params);

      logger.info('Action statistics retrieved', {
        rowCount: result.rows.length
      });

      return {
        statistics: result.rows,
        filters
      };

    } catch (error) {
      logger.error('Failed to get action statistics', {
        error: error.message
      });

      throw new ReworkActionError(
        'Failed to get action statistics',
        'STATISTICS_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Get action by ID
   * @param {number} actionId - Action ID
   * @returns {Object} Action record with related data
   */
  async getActionById(actionId) {
    try {
      const query = `
        SELECT 
          ra.*,
          u.username as operator_name,
          v.username as verifier_name,
          s.name as station_name,
          p.barcode as panel_barcode,
          pc.cycle_number,
          pc.cycle_type
        FROM rework_actions ra
        LEFT JOIN users u ON ra.performed_by = u.id
        LEFT JOIN users v ON ra.verified_by = v.id
        LEFT JOIN stations s ON ra.station_id = s.id
        LEFT JOIN panels p ON ra.panel_id = p.id
        LEFT JOIN panel_process_cycles pc ON ra.process_cycle_id = pc.id
        WHERE ra.id = $1
      `;

      const result = await this._safeQuery(query, [actionId]);

      if (result.rows.length === 0) {
        throw new ReworkActionError(
          'Action not found',
          'ACTION_NOT_FOUND',
          { actionId }
        );
      }

      return result.rows[0];

    } catch (error) {
      if (error instanceof ReworkActionError) {
        throw error;
      }

      throw new ReworkActionError(
        'Failed to get action by ID',
        'GET_ACTION_ERROR',
        { actionId, originalError: error.message }
      );
    }
  }

  /**
   * Update action effectiveness rating
   * @param {number} actionId - Action ID
   * @param {number} rating - Rating (1-5)
   * @param {string} notes - Optional notes
   * @returns {Object} Updated action
   */
  async updateEffectivenessRating(actionId, rating, notes = null) {
    try {
      if (rating < 1 || rating > 5) {
        throw new ReworkActionError(
          'Rating must be between 1 and 5',
          'INVALID_RATING',
          { rating }
        );
      }

      const query = `
        UPDATE rework_actions
        SET effectiveness_rating = $1,
            verification_notes = COALESCE(verification_notes, '') || $2,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $3
        RETURNING id, effectiveness_rating
      `;

      const result = await this._safeQuery(query, [
        rating,
        notes ? '\nEffectiveness: ' + notes : '',
        actionId
      ]);

      if (result.rows.length === 0) {
        throw new ReworkActionError(
          'Action not found',
          'ACTION_NOT_FOUND',
          { actionId }
        );
      }

      return result.rows[0];

    } catch (error) {
      if (error instanceof ReworkActionError) {
        throw error;
      }

      throw new ReworkActionError(
        'Failed to update effectiveness rating',
        'UPDATE_RATING_ERROR',
        { actionId, originalError: error.message }
      );
    }
  }
}

// Create and export singleton instance
const reworkActionLogger = new ReworkActionLogger();

export default reworkActionLogger;
export { reworkActionLogger };

