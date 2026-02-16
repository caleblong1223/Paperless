/**
 * Process Cycle Tracking Service
 * Tracks complete panel lifecycle through initial production and all rework cycles
 * Maintains comprehensive audit trail for compliance and analytics
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('ProcessCycleTracker');

/**
 * Cycle types
 */
export const CYCLE_TYPE = {
  INITIAL: 'INITIAL',     // First production attempt
  REWORK: 'REWORK'        // Rework attempt after failure
};

/**
 * Cycle status values
 */
export const CYCLE_STATUS = {
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED'
};

/**
 * Custom error class for process cycle tracking operations
 */
export class ProcessCycleError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'ProcessCycleError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Process Cycle Tracking Service Class
 * Provides comprehensive lifecycle tracking for panel production cycles
 */
export class ProcessCycleTracker {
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
      throw new ProcessCycleError(
        'Database connection not available',
        'DB_NOT_CONNECTED'
      );
    }
    return await this.db.query(query, params);
  }

  /**
   * Safe database client getter with null check
   * @private
   */
  async _safeGetClient() {
    if (!this.db || !this.db.isConnected) {
      logger.warn('Database not connected - cannot get client');
      throw new ProcessCycleError(
        'Database connection not available',
        'DB_NOT_CONNECTED'
      );
    }
    return await this.db.getClient();
  }

  /**
   * Start a new process cycle for a panel
   * @param {string} panelId - Panel UUID
   * @param {string} cycleType - 'INITIAL' or 'REWORK'
   * @param {Object} metadata - Additional cycle metadata
   * @returns {Object} Created cycle record
   */
  async startNewCycle(panelId, cycleType = CYCLE_TYPE.INITIAL, metadata = {}) {
    try {
      logger.info('Starting new process cycle', { panelId, cycleType });

      // Validate cycle type
      if (!Object.values(CYCLE_TYPE).includes(cycleType)) {
        throw new ProcessCycleError(
          `Invalid cycle type: ${cycleType}`,
          'INVALID_CYCLE_TYPE',
          { cycleType, validTypes: Object.values(CYCLE_TYPE) }
        );
      }

      // Get next cycle number for this panel
      const cycleNumberQuery = `
        SELECT COALESCE(MAX(cycle_number), 0) + 1 as next_cycle_number
        FROM panel_process_cycles
        WHERE panel_id = $1
      `;

      const cycleNumberResult = await this._safeQuery(cycleNumberQuery, [panelId]);
      const cycleNumber = cycleNumberResult.rows[0].next_cycle_number;

      // Get rework queue ID if this is a rework cycle
      let reworkQueueId = null;
      let originalFailureStationId = null;
      let originalFailureReasonCode = null;

      if (cycleType === CYCLE_TYPE.REWORK) {
        const reworkQuery = `
          SELECT id, failure_station_id, failure_reason_code
          FROM rework_queue
          WHERE panel_id = $1
          ORDER BY created_at DESC
          LIMIT 1
        `;

        const reworkResult = await this._safeQuery(reworkQuery, [panelId]);
        
        if (reworkResult.rows.length > 0) {
          reworkQueueId = reworkResult.rows[0].id;
          originalFailureStationId = reworkResult.rows[0].failure_station_id;
          originalFailureReasonCode = reworkResult.rows[0].failure_reason_code;
        }
      }

      // Create new cycle record
      const insertQuery = `
        INSERT INTO panel_process_cycles (
          panel_id,
          cycle_number,
          cycle_type,
          cycle_status,
          started_at,
          rework_queue_id,
          original_failure_station_id,
          original_failure_reason_code,
          stations_visited,
          failure_points,
          rework_actions_summary,
          operator_notes
        ) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5, $6, $7, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, $8)
        RETURNING *
      `;

      const result = await this._safeQuery(insertQuery, [
        panelId,
        cycleNumber,
        cycleType,
        CYCLE_STATUS.IN_PROGRESS,
        reworkQueueId,
        originalFailureStationId,
        originalFailureReasonCode,
        metadata.notes || null
      ]);

      const cycle = result.rows[0];

      logger.info('Process cycle started', {
        panelId,
        cycleId: cycle.id,
        cycleNumber,
        cycleType
      });

      return cycle;

    } catch (error) {
      logger.error('Failed to start new cycle', {
        panelId,
        cycleType,
        error: error.message
      });

      if (error instanceof ProcessCycleError) {
        throw error;
      }

      throw new ProcessCycleError(
        'Failed to start new process cycle',
        'CYCLE_START_ERROR',
        { panelId, cycleType, originalError: error.message }
      );
    }
  }

  /**
   * Record a station visit during a cycle
   * @param {string} panelId - Panel UUID
   * @param {number} stationId - Station ID
   * @param {string} action - Action performed (e.g., 'INSPECTION', 'ASSEMBLY', 'TESTING')
   * @param {string} operatorId - Operator UUID
   * @returns {Object} Updated cycle
   */
  async recordStationVisit(panelId, stationId, action, operatorId) {
    try {
      logger.debug('Recording station visit', { panelId, stationId, action });

      // Get station name
      const stationQuery = 'SELECT name FROM stations WHERE id = $1';
      const stationResult = await this._safeQuery(stationQuery, [stationId]);
      const stationName = stationResult.rows[0]?.name || `Station ${stationId}`;

      // Create visit entry
      const visitEntry = {
        station_id: stationId,
        station_name: stationName,
        action_performed: action,
        operator_id: operatorId,
        entered_at: new Date().toISOString(),
        exited_at: null // Will be updated when leaving station
      };

      // Append to stations_visited array
      const updateQuery = `
        UPDATE panel_process_cycles
        SET stations_visited = stations_visited || $1::jsonb,
            updated_at = CURRENT_TIMESTAMP
        WHERE panel_id = $2 AND cycle_status = 'IN_PROGRESS'
        RETURNING id, cycle_number
      `;

      const result = await this._safeQuery(updateQuery, [
        JSON.stringify(visitEntry),
        panelId
      ]);

      if (result.rows.length === 0) {
        throw new ProcessCycleError(
          'No active cycle found for panel',
          'NO_ACTIVE_CYCLE',
          { panelId }
        );
      }

      logger.debug('Station visit recorded', {
        panelId,
        cycleId: result.rows[0].id,
        stationId,
        action
      });

      return result.rows[0];

    } catch (error) {
      logger.error('Failed to record station visit', {
        panelId,
        stationId,
        error: error.message
      });

      if (error instanceof ProcessCycleError) {
        throw error;
      }

      throw new ProcessCycleError(
        'Failed to record station visit',
        'VISIT_RECORD_ERROR',
        { panelId, stationId, action, originalError: error.message }
      );
    }
  }

  /**
   * Record a failure point during a cycle
   * @param {string} panelId - Panel UUID
   * @param {number} stationId - Station ID where failure occurred
   * @param {Object} inspectionData - Inspection details
   * @returns {Object} Updated cycle
   */
  async recordFailurePoint(panelId, stationId, inspectionData) {
    try {
      logger.info('Recording failure point', { panelId, stationId });

      // Create failure entry
      const failureEntry = {
        station_id: stationId,
        failure_reason_code: inspectionData.failureReasonCode || 'UNKNOWN',
        severity: inspectionData.severity || 'MINOR',
        inspection_id: inspectionData.inspectionId || null,
        failed_criteria: inspectionData.failedCriteria || [],
        notes: inspectionData.notes || '',
        timestamp: new Date().toISOString()
      };

      // Append to failure_points array
      const updateQuery = `
        UPDATE panel_process_cycles
        SET failure_points = failure_points || $1::jsonb,
            failed_inspection_count = failed_inspection_count + 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE panel_id = $2 AND cycle_status = 'IN_PROGRESS'
        RETURNING id, cycle_number, failed_inspection_count
      `;

      const result = await this._safeQuery(updateQuery, [
        JSON.stringify(failureEntry),
        panelId
      ]);

      if (result.rows.length === 0) {
        throw new ProcessCycleError(
          'No active cycle found for panel',
          'NO_ACTIVE_CYCLE',
          { panelId }
        );
      }

      logger.info('Failure point recorded', {
        panelId,
        cycleId: result.rows[0].id,
        failureCount: result.rows[0].failed_inspection_count
      });

      return result.rows[0];

    } catch (error) {
      logger.error('Failed to record failure point', {
        panelId,
        stationId,
        error: error.message
      });

      if (error instanceof ProcessCycleError) {
        throw error;
      }

      throw new ProcessCycleError(
        'Failed to record failure point',
        'FAILURE_RECORD_ERROR',
        { panelId, stationId, originalError: error.message }
      );
    }
  }

  /**
   * Record a rework action during a cycle (summary only)
   * @param {number} cycleId - Cycle ID
   * @param {Object} actionData - Action details
   * @returns {Object} Updated cycle
   */
  async recordReworkAction(cycleId, actionData) {
    try {
      logger.debug('Recording rework action summary', { cycleId });

      // Create action summary entry
      const actionSummary = {
        action_type: actionData.actionType,
        description: actionData.description,
        performed_by: actionData.performedBy,
        time_spent_minutes: actionData.timeSpent || null,
        timestamp: new Date().toISOString()
      };

      // Append to rework_actions_summary array
      const updateQuery = `
        UPDATE panel_process_cycles
        SET rework_actions_summary = rework_actions_summary || $1::jsonb,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
        RETURNING id, panel_id
      `;

      const result = await this._safeQuery(updateQuery, [
        JSON.stringify(actionSummary),
        cycleId
      ]);

      if (result.rows.length === 0) {
        throw new ProcessCycleError(
          'Cycle not found',
          'CYCLE_NOT_FOUND',
          { cycleId }
        );
      }

      logger.debug('Rework action recorded', { cycleId });

      return result.rows[0];

    } catch (error) {
      logger.error('Failed to record rework action', {
        cycleId,
        error: error.message
      });

      if (error instanceof ProcessCycleError) {
        throw error;
      }

      throw new ProcessCycleError(
        'Failed to record rework action',
        'ACTION_RECORD_ERROR',
        { cycleId, originalError: error.message }
      );
    }
  }

  /**
   * Complete a process cycle
   * @param {string} panelId - Panel UUID
   * @param {string} status - Final cycle status ('COMPLETED', 'FAILED', 'CANCELLED')
   * @param {Object} metadata - Additional completion data
   * @returns {Object} Completed cycle
   */
  async completeCycle(panelId, status, metadata = {}) {
    try {
      logger.info('Completing process cycle', { panelId, status });

      // Validate status
      const validStatuses = [CYCLE_STATUS.COMPLETED, CYCLE_STATUS.FAILED, CYCLE_STATUS.CANCELLED];
      if (!validStatuses.includes(status)) {
        throw new ProcessCycleError(
          `Invalid cycle status: ${status}`,
          'INVALID_STATUS',
          { status, validStatuses }
        );
      }

      // Get current cycle
      const currentCycle = await this.getCurrentCycle(panelId);

      if (!currentCycle) {
        throw new ProcessCycleError(
          'No active cycle found for panel',
          'NO_ACTIVE_CYCLE',
          { panelId }
        );
      }

      // Calculate cycle time
      const startTime = new Date(currentCycle.started_at).getTime();
      const endTime = Date.now();
      const cycleTimeMinutes = Math.floor((endTime - startTime) / 60000);

      // Determine if first pass yield
      const firstPassYield = currentCycle.cycle_type === 'INITIAL' && 
                            status === CYCLE_STATUS.COMPLETED &&
                            currentCycle.failed_inspection_count === 0;

      // Update cycle
      const updateQuery = `
        UPDATE panel_process_cycles
        SET cycle_status = $1,
            completed_at = CURRENT_TIMESTAMP,
            total_cycle_time_minutes = $2,
            first_pass_yield = $3,
            final_outcome = $4,
            next_action = $5,
            quality_notes = $6,
            completed_by = $7,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $8
        RETURNING *
      `;

      const result = await this._safeQuery(updateQuery, [
        status,
        cycleTimeMinutes,
        firstPassYield,
        metadata.finalOutcome || status,
        metadata.nextAction || null,
        metadata.qualityNotes || null,
        metadata.completedBy || null,
        currentCycle.id
      ]);

      const completedCycle = result.rows[0];

      logger.info('Process cycle completed', {
        panelId,
        cycleId: completedCycle.id,
        cycleNumber: completedCycle.cycle_number,
        status,
        cycleTime: cycleTimeMinutes,
        firstPassYield
      });

      return completedCycle;

    } catch (error) {
      logger.error('Failed to complete cycle', {
        panelId,
        status,
        error: error.message
      });

      if (error instanceof ProcessCycleError) {
        throw error;
      }

      throw new ProcessCycleError(
        'Failed to complete process cycle',
        'CYCLE_COMPLETE_ERROR',
        { panelId, status, originalError: error.message }
      );
    }
  }

  /**
   * Get the current active cycle for a panel
   * @param {string} panelId - Panel UUID
   * @returns {Object|null} Current cycle or null
   */
  async getCurrentCycle(panelId) {
    try {
      logger.debug('Getting current cycle', { panelId });

      const query = `
        SELECT *
        FROM panel_process_cycles
        WHERE panel_id = $1 AND cycle_status = 'IN_PROGRESS'
        ORDER BY cycle_number DESC
        LIMIT 1
      `;

      const result = await this._safeQuery(query, [panelId]);

      if (result.rows.length === 0) {
        logger.debug('No active cycle found', { panelId });
        return null;
      }

      return result.rows[0];

    } catch (error) {
      logger.error('Failed to get current cycle', {
        panelId,
        error: error.message
      });

      throw new ProcessCycleError(
        'Failed to get current cycle',
        'GET_CYCLE_ERROR',
        { panelId, originalError: error.message }
      );
    }
  }

  /**
   * Get complete process history for a panel (all cycles)
   * @param {string} panelId - Panel UUID
   * @returns {Object} Complete history with all cycles and statistics
   */
  async getFullHistory(panelId) {
    try {
      logger.debug('Getting full process history', { panelId });

      // Get all cycles for panel
      const cyclesQuery = `
        SELECT 
          pc.*,
          COUNT(CASE WHEN pc.cycle_type = 'REWORK' THEN 1 END) OVER () as total_rework_cycles,
          SUM(pc.total_cycle_time_minutes) OVER () as total_processing_time
        FROM panel_process_cycles pc
        WHERE pc.panel_id = $1
        ORDER BY pc.cycle_number ASC
      `;

      const cyclesResult = await this._safeQuery(cyclesQuery, [panelId]);

      if (cyclesResult.rows.length === 0) {
        return {
          panelId,
          cycles: [],
          summary: {
            totalCycles: 0,
            reworkCount: 0,
            totalProcessingTime: 0,
            firstPassYield: null,
            currentStatus: null
          }
        };
      }

      const cycles = cyclesResult.rows;

      // Get panel info
      const panelQuery = `
        SELECT id, barcode, panel_type, status
        FROM panels
        WHERE id = $1
      `;

      const panelResult = await this._safeQuery(panelQuery, [panelId]);
      const panel = panelResult.rows[0];

      // Calculate summary statistics
      const summary = {
        panelBarcode: panel.barcode,
        panelType: panel.panel_type,
        currentStatus: panel.status,
        totalCycles: cycles.length,
        reworkCount: cycles.filter(c => c.cycle_type === 'REWORK').length,
        totalProcessingTime: cycles.reduce((sum, c) => sum + (c.total_cycle_time_minutes || 0), 0),
        firstPassYield: cycles.find(c => c.cycle_type === 'INITIAL')?.first_pass_yield || false,
        totalStationsVisited: cycles.reduce((sum, c) => {
          const visits = c.stations_visited || [];
          return sum + (Array.isArray(visits) ? visits.length : 0);
        }, 0),
        totalFailurePoints: cycles.reduce((sum, c) => {
          const failures = c.failure_points || [];
          return sum + (Array.isArray(failures) ? failures.length : 0);
        }, 0),
        completedCycles: cycles.filter(c => c.cycle_status === 'COMPLETED').length,
        failedCycles: cycles.filter(c => c.cycle_status === 'FAILED').length
      };

      logger.info('Full history retrieved', {
        panelId,
        totalCycles: summary.totalCycles,
        reworkCount: summary.reworkCount
      });

      return {
        panelId,
        panel,
        cycles,
        summary
      };

    } catch (error) {
      logger.error('Failed to get full history', {
        panelId,
        error: error.message
      });

      throw new ProcessCycleError(
        'Failed to get full process history',
        'HISTORY_ERROR',
        { panelId, originalError: error.message }
      );
    }
  }

  /**
   * Get cycle by ID
   * @param {number} cycleId - Cycle ID
   * @returns {Object} Cycle record
   */
  async getCycleById(cycleId) {
    try {
      const query = 'SELECT * FROM panel_process_cycles WHERE id = $1';
      const result = await this._safeQuery(query, [cycleId]);

      if (result.rows.length === 0) {
        throw new ProcessCycleError(
          'Cycle not found',
          'CYCLE_NOT_FOUND',
          { cycleId }
        );
      }

      return result.rows[0];

    } catch (error) {
      if (error instanceof ProcessCycleError) {
        throw error;
      }

      throw new ProcessCycleError(
        'Failed to get cycle by ID',
        'GET_CYCLE_ERROR',
        { cycleId, originalError: error.message }
      );
    }
  }

  /**
   * Update cycle notes
   * @param {string} panelId - Panel UUID
   * @param {string} notes - Notes to add
   * @param {string} field - Field to update ('operator_notes', 'quality_notes', 'special_handling_notes')
   * @returns {Object} Updated cycle
   */
  async updateCycleNotes(panelId, notes, field = 'operator_notes') {
    try {
      const validFields = ['operator_notes', 'quality_notes', 'special_handling_notes'];
      
      if (!validFields.includes(field)) {
        throw new ProcessCycleError(
          `Invalid notes field: ${field}`,
          'INVALID_FIELD',
          { field, validFields }
        );
      }

      const query = `
        UPDATE panel_process_cycles
        SET ${field} = COALESCE(${field}, '') || $1,
            updated_at = CURRENT_TIMESTAMP
        WHERE panel_id = $2 AND cycle_status = 'IN_PROGRESS'
        RETURNING id
      `;

      const result = await this._safeQuery(query, [
        '\n' + notes + '\n',
        panelId
      ]);

      if (result.rows.length === 0) {
        throw new ProcessCycleError(
          'No active cycle found',
          'NO_ACTIVE_CYCLE',
          { panelId }
        );
      }

      return result.rows[0];

    } catch (error) {
      if (error instanceof ProcessCycleError) {
        throw error;
      }

      throw new ProcessCycleError(
        'Failed to update cycle notes',
        'UPDATE_NOTES_ERROR',
        { panelId, originalError: error.message }
      );
    }
  }

  /**
   * Get cycle statistics across all panels
   * @param {Object} filters - Filter criteria
   * @returns {Object} Cycle statistics
   */
  async getCycleStatistics(filters = {}) {
    try {
      logger.debug('Getting cycle statistics', { filters });

      const {
        startDate = null,
        endDate = null,
        cycleType = null,
        panelType = null
      } = filters;

      let whereConditions = [];
      let params = [];
      let paramIndex = 1;

      if (startDate) {
        whereConditions.push(`pc.started_at >= $${paramIndex}`);
        params.push(startDate);
        paramIndex++;
      }

      if (endDate) {
        whereConditions.push(`pc.started_at <= $${paramIndex}`);
        params.push(endDate);
        paramIndex++;
      }

      if (cycleType) {
        whereConditions.push(`pc.cycle_type = $${paramIndex}`);
        params.push(cycleType);
        paramIndex++;
      }

      if (panelType) {
        whereConditions.push(`p.panel_type = $${paramIndex}`);
        params.push(panelType);
        paramIndex++;
      }

      const whereClause = whereConditions.length > 0
        ? `WHERE ${whereConditions.join(' AND ')}`
        : '';

      const query = `
        SELECT 
          pc.cycle_type,
          pc.cycle_status,
          COUNT(*) as count,
          AVG(pc.total_cycle_time_minutes) as avg_cycle_time,
          MIN(pc.total_cycle_time_minutes) as min_cycle_time,
          MAX(pc.total_cycle_time_minutes) as max_cycle_time,
          SUM(CASE WHEN pc.first_pass_yield THEN 1 ELSE 0 END) as first_pass_count,
          AVG(pc.total_inspection_count) as avg_inspections_per_cycle
        FROM panel_process_cycles pc
        JOIN panels p ON pc.panel_id = p.id
        ${whereClause}
        GROUP BY pc.cycle_type, pc.cycle_status
        ORDER BY pc.cycle_type, pc.cycle_status
      `;

      const result = await this._safeQuery(query, params);

      logger.info('Cycle statistics retrieved', {
        rowCount: result.rows.length
      });

      return {
        statistics: result.rows,
        filters
      };

    } catch (error) {
      logger.error('Failed to get cycle statistics', {
        error: error.message
      });

      throw new ProcessCycleError(
        'Failed to get cycle statistics',
        'STATISTICS_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Get all active cycles
   * @returns {Array} Active cycles
   */
  async getActiveCycles() {
    try {
      const query = `
        SELECT 
          pc.*,
          p.barcode,
          p.panel_type,
          p.status as panel_status
        FROM panel_process_cycles pc
        JOIN panels p ON pc.panel_id = p.id
        WHERE pc.cycle_status = 'IN_PROGRESS'
        ORDER BY pc.started_at DESC
      `;

      const result = await this._safeQuery(query);

      logger.debug('Active cycles retrieved', { count: result.rows.length });

      return result.rows;

    } catch (error) {
      logger.error('Failed to get active cycles', {
        error: error.message
      });

      throw new ProcessCycleError(
        'Failed to get active cycles',
        'GET_ACTIVE_ERROR',
        { originalError: error.message }
      );
    }
  }
}

// Create and export singleton instance
const processCycleTracker = new ProcessCycleTracker();

export default processCycleTracker;
export { processCycleTracker };

