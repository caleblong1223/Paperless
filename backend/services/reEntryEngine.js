/**
 * Re-entry Point Determination Engine
 * Determines correct station for panel re-entry after rework completion
 * Handles routing logic, validation, and quarantine escalation
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { failureClassificationService } from './failureClassificationService.js';

const logger = new ManufacturingLogger('ReEntryEngine');

/**
 * Maximum rework attempts before quarantine
 */
export const MAX_REWORK_ATTEMPTS = 3;

/**
 * Custom error class for re-entry engine operations
 */
export class ReEntryEngineError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'ReEntryEngineError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Re-entry Point Determination Engine Class
 * Provides intelligent routing logic for panels returning from rework
 */
export class ReEntryEngine {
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
      throw new ReEntryEngineError(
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
      throw new ReEntryEngineError(
        'Database connection not available',
        'DB_NOT_CONNECTED'
      );
    }
    return await this.db.getClient();
  }

  /**
   * Determine the correct re-entry station for a panel after rework
   * @param {Object} params - Re-entry parameters
   * @returns {Object} {targetStationId, line, reasoning, validationRequired}
   */
  async determineReEntryPoint(params) {
    try {
      const {
        failureStationId,
        failureReasonCode,
        panelType,
        reworkCount = 0,
        line,
        reworkActions = []
      } = params;

      // Convert database station ID to station number if needed
      let stationNumber = failureStationId;
      if (typeof failureStationId === 'string' || failureStationId > 8) {
        // It's a UUID or invalid ID, query database to get station number
        try {
          const stationQuery = await this._safeQuery(
            'SELECT station_number FROM stations WHERE id = $1 LIMIT 1',
            [failureStationId]
          );
          if (stationQuery.rows.length > 0) {
            stationNumber = stationQuery.rows[0].station_number;
          } else {
            // Fallback: assume station 1
            logger.warn('Could not find station for ID, defaulting to station 1', { failureStationId });
            stationNumber = 1;
          }
        } catch (err) {
          logger.warn('Error querying station, defaulting to station 1', { failureStationId, error: err.message });
          stationNumber = 1;
        }
      }

      logger.info('Determining re-entry point', {
        failureStationId,
        stationNumber,
        failureReasonCode,
        panelType,
        reworkCount,
        line
      });

      // Check if panel has exceeded max rework attempts
      if (reworkCount >= MAX_REWORK_ATTEMPTS) {
        logger.warn('Panel exceeded max rework attempts', {
          reworkCount,
          max: MAX_REWORK_ATTEMPTS
        });
        
        return {
          targetStationId: null,
          shouldQuarantine: true,
          quarantineReason: 'EXCESSIVE_REWORK_ATTEMPTS',
          reworkCount,
          message: `Panel has failed ${reworkCount} times, exceeding maximum of ${MAX_REWORK_ATTEMPTS}`
        };
      }

      // Get failure reason details
      const failureReason = await failureClassificationService.getFailureReasonByCode(
        failureReasonCode
      );

      if (!failureReason) {
        throw new ReEntryEngineError(
          `Failure reason not found: ${failureReasonCode}`,
          'FAILURE_REASON_NOT_FOUND',
          { code: failureReasonCode }
        );
      }

      // Apply re-entry rules based on failure category
      const reEntryDecision = this.applyReEntryRules({
        failureStationId: stationNumber, // Use station number instead of database ID
        failureReason,
        panelType,
        line,
        reworkCount,
        reworkActions
      });

      logger.info('Re-entry point determined', {
        targetStationId: reEntryDecision.targetStationId,
        reasoning: reEntryDecision.reasoning
      });

      return reEntryDecision;

    } catch (error) {
      logger.error('Failed to determine re-entry point', {
        error: error.message
      });

      if (error instanceof ReEntryEngineError) {
        throw error;
      }

      throw new ReEntryEngineError(
        'Failed to determine re-entry point',
        'DETERMINATION_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Apply re-entry rules based on failure category and context
   * @private
   */
  applyReEntryRules(context) {
    const {
      failureStationId,
      failureReason,
      panelType,
      line,
      reworkCount,
      reworkActions
    } = context;

    const category = failureReason.category;
    const severity = failureReason.severity;

    // Rule 1: Check if failure requires restart from Station 1
    if (failureReason.restart_from_station_1) {
      return {
        targetStationId: this.getStation1ForLine(line),
        line,
        reasoning: `${severity} ${category} failure requires complete revalidation from Station 1`,
        validationRequired: true,
        restartFromBeginning: true,
        skipStations: []
      };
    }

    // Rule 2: COSMETIC defects can skip to next station
    if (category === 'COSMETIC' && failureReason.can_skip_to_next_station) {
      // Convert database station ID to station number (1-4)
      // failureStationId is a database UUID, we need to get the station_number
      // For now, assume failureStationId is already a station number (1-4) or database ID
      // If it's a database ID (> 4), convert it to station number
      let stationNumber = failureStationId;
      if (failureStationId > 4) {
        // It's a database ID, convert to station number
        stationNumber = failureStationId - (line === 'LINE_2' ? 4 : 0);
        // If still > 4, it might be a UUID, default to 1
        if (stationNumber > 4) {
          stationNumber = 1;
        }
      }
      
      const nextStation = this.getNextStation(stationNumber, line);
      // If no next station (at last station), return to failure station
      if (nextStation === null) {
        return {
          targetStationId: failureStationId,
          line,
          reasoning: 'Cosmetic defect repaired, return to failure station for re-inspection',
          validationRequired: true,
          restartFromBeginning: false,
          skipStations: []
        };
      }
      return {
        targetStationId: nextStation,
        line,
        reasoning: `Cosmetic defect repaired, can proceed to next station (${nextStation})`,
        validationRequired: false,
        restartFromBeginning: false,
        skipStations: []
      };
    }

    // Rule 3: STRUCTURAL issues always restart from Station 1
    if (category === 'STRUCTURAL') {
      return {
        targetStationId: this.getStation1ForLine(line),
        line,
        reasoning: 'Structural repairs require complete workflow restart',
        validationRequired: true,
        restartFromBeginning: true,
        skipStations: []
      };
    }

    // Rule 4: ELECTRICAL issues return to assembly/connection verification
    if (category === 'ELECTRICAL') {
      // If failure was at Station 3 (junction box) or later, return to Station 3
      // If failure was earlier, return to Station 2 (assembly)
      const targetStation = failureStationId >= 3 
        ? this.getStationForLine(3, line)
        : this.getStationForLine(2, line);

      return {
        targetStationId: targetStation,
        line,
        reasoning: 'Electrical repairs require re-verification of connections and assembly',
        validationRequired: true,
        restartFromBeginning: false,
        skipStations: []
      };
    }

    // Rule 5: FUNCTIONAL issues (performance) return to first testing station
    if (category === 'FUNCTIONAL') {
      // Return to Station 4 (performance testing) to re-verify output
      const targetStation = this.getStationForLine(4, line);
      
      return {
        targetStationId: targetStation,
        line,
        reasoning: 'Functional repairs require performance re-testing',
        validationRequired: true,
        restartFromBeginning: false,
        skipStations: []
      };
    }

    // Rule 6: Escalation for multiple rework attempts
    if (reworkCount >= 2) {
      // On third attempt, restart from beginning for thoroughness
      return {
        targetStationId: this.getStation1ForLine(line),
        line,
        reasoning: `Multiple rework attempts (${reworkCount}), requires complete re-validation`,
        validationRequired: true,
        restartFromBeginning: true,
        escalated: true,
        skipStations: []
      };
    }

    // Default: Return to failure station for re-inspection
    return {
      targetStationId: failureStationId,
      line,
      reasoning: 'Return to failure station for re-inspection',
      validationRequired: true,
      restartFromBeginning: false,
      skipStations: []
    };
  }

  /**
   * Get Station 1 ID for a given line
   * @private
   */
  getStation1ForLine(line) {
    // Station IDs: 1-4 for LINE_1, 5-8 for LINE_2
    return line === 'LINE_2' ? 5 : 1;
  }

  /**
   * Get specific station number for a given line
   * @private
   */
  getStationForLine(stationNumber, line) {
    if (!stationNumber || stationNumber < 1 || stationNumber > 4) {
      throw new ReEntryEngineError(
        'Invalid station number',
        'INVALID_STATION',
        { stationNumber, line }
      );
    }

    // Default to LINE_1 if line is not provided
    if (!line) {
      logger.warn('Line not provided, defaulting to LINE_1', { stationNumber });
      line = 'LINE_1';
    }

    // LINE_1: stations 1-4, LINE_2: stations 5-8
    const offset = line === 'LINE_2' ? 4 : 0;
    return stationNumber + offset;
  }

  /**
   * Get next station in workflow
   * @private
   */
  getNextStation(currentStationId, line) {
    // Determine line from current station if not provided
    if (!line) {
      line = currentStationId <= 4 ? 'LINE_1' : 'LINE_2';
    }

    const baseStation = line === 'LINE_1' ? currentStationId : currentStationId - 4;
    
    // If at last station (4), no next station
    if (baseStation >= 4) {
      return null;
    }

    return this.getStationForLine(baseStation + 1, line);
  }

  /**
   * Validate if a panel is eligible for re-entry at target station
   * @param {string} panelId - Panel UUID
   * @param {number} targetStationId - Target station ID
   * @returns {Object} {eligible, reason, checks}
   */
  async validateReEntryEligibility(panelId, targetStationId) {
    try {
      logger.debug('Validating re-entry eligibility', {
        panelId,
        targetStationId
      });

      // Get panel details
      const panelQuery = `
        SELECT 
          p.id,
          p.barcode,
          p.panel_type,
          p.status,
          p.current_station_id,
          p.mo_id
        FROM panels p
        WHERE p.id = $1
      `;

      const panelResult = await this._safeQuery(panelQuery, [panelId]);

      if (panelResult.rows.length === 0) {
        return {
          eligible: false,
          reason: 'Panel not found',
          checks: []
        };
      }

      const panel = panelResult.rows[0];

      // Get rework queue entry
      const reworkQuery = `
        SELECT 
          rq.id,
          rq.status,
          rq.rework_completed_at,
          rq.qc_verified_at,
          rq.qc_verified_by,
          fr.code as failure_code,
          fr.category as failure_category
        FROM rework_queue rq
        JOIN failure_reasons fr ON rq.failure_reason_code = fr.code
        WHERE rq.panel_id = $1
        ORDER BY rq.created_at DESC
        LIMIT 1
      `;

      const reworkResult = await this._safeQuery(reworkQuery, [panelId]);

      if (reworkResult.rows.length === 0) {
        return {
          eligible: false,
          reason: 'No rework record found for panel',
          checks: []
        };
      }

      const reworkEntry = reworkResult.rows[0];

      // Perform validation checks
      const checks = [];

      // Check 1: Rework must be completed
      if (!reworkEntry.rework_completed_at) {
        checks.push({
          name: 'Rework Completion',
          passed: false,
          message: 'Rework has not been marked as completed'
        });
      } else {
        checks.push({
          name: 'Rework Completion',
          passed: true,
          message: 'Rework completed successfully'
        });
      }

      // Check 2: QC verification must be passed
      if (reworkEntry.status !== 'QC_PASSED' && reworkEntry.status !== 'COMPLETED') {
        checks.push({
          name: 'QC Verification',
          passed: false,
          message: `Rework status is ${reworkEntry.status}, must be QC_PASSED`
        });
      } else {
        checks.push({
          name: 'QC Verification',
          passed: true,
          message: 'QC verification passed'
        });
      }

      // Check 3: Get rework count for this panel
      const countQuery = `
        SELECT COUNT(*) as rework_count
        FROM panel_process_cycles
        WHERE panel_id = $1 AND cycle_type = 'REWORK'
      `;

      const countResult = await this._safeQuery(countQuery, [panelId]);
      const reworkCount = parseInt(countResult.rows[0].rework_count);

      if (reworkCount >= MAX_REWORK_ATTEMPTS) {
        checks.push({
          name: 'Rework Attempt Limit',
          passed: false,
          message: `Panel has exceeded maximum rework attempts (${reworkCount}/${MAX_REWORK_ATTEMPTS})`
        });
      } else {
        checks.push({
          name: 'Rework Attempt Limit',
          passed: true,
          message: `Within rework limit (${reworkCount}/${MAX_REWORK_ATTEMPTS})`
        });
      }

      // Check 4: Target station must be valid for panel type
      const stationCheck = await this.validateStationForPanelType(
        targetStationId,
        panel.panel_type
      );

      checks.push(stationCheck);

      // Check 5: Panel status must allow re-entry
      const validStatuses = ['REWORK', 'IN_PROGRESS'];
      if (!validStatuses.includes(panel.status)) {
        checks.push({
          name: 'Panel Status',
          passed: false,
          message: `Panel status '${panel.status}' does not allow re-entry`
        });
      } else {
        checks.push({
          name: 'Panel Status',
          passed: true,
          message: 'Panel status allows re-entry'
        });
      }

      // Determine overall eligibility
      const eligible = checks.every(check => check.passed);

      const result = {
        eligible,
        reason: eligible 
          ? 'Panel is eligible for re-entry' 
          : 'Panel failed one or more eligibility checks',
        checks,
        panelDetails: {
          barcode: panel.barcode,
          panelType: panel.panel_type,
          currentStatus: panel.status,
          reworkCount
        }
      };

      logger.info('Re-entry eligibility validated', {
        panelId,
        eligible,
        failedChecks: checks.filter(c => !c.passed).length
      });

      return result;

    } catch (error) {
      logger.error('Failed to validate re-entry eligibility', {
        panelId,
        error: error.message
      });

      throw new ReEntryEngineError(
        'Failed to validate re-entry eligibility',
        'VALIDATION_ERROR',
        { panelId, originalError: error.message }
      );
    }
  }

  /**
   * Validate that a station is valid for a panel type
   * @private
   */
  async validateStationForPanelType(stationId, panelType) {
    try {
      // Get station details
      const stationQuery = `
        SELECT id, name, line, station_number, station_type
        FROM stations
        WHERE id = $1
      `;

      const result = await this._safeQuery(stationQuery, [stationId]);

      if (result.rows.length === 0) {
        return {
          name: 'Station Validation',
          passed: false,
          message: `Station ${stationId} not found`
        };
      }

      const station = result.rows[0];

      // Panel type to line mapping
      const panelLineMap = {
        'TYPE_36': 'LINE_1',
        'TYPE_40': 'LINE_1',
        'TYPE_60': 'LINE_1',
        'TYPE_72': 'LINE_1',
        'TYPE_144': 'LINE_2'
      };

      const expectedLine = panelLineMap[panelType];

      if (station.line !== expectedLine) {
        return {
          name: 'Station Validation',
          passed: false,
          message: `Panel type ${panelType} requires ${expectedLine}, but station is on ${station.line}`
        };
      }

      return {
        name: 'Station Validation',
        passed: true,
        message: `Station ${stationId} (${station.name}) is valid for ${panelType}`
      };

    } catch (error) {
      return {
        name: 'Station Validation',
        passed: false,
        message: `Error validating station: ${error.message}`
      };
    }
  }

  /**
   * Get validation checklist for re-entry at a specific station
   * @param {number} stationId - Station ID
   * @returns {Object} Checklist with required validation steps
   */
  async getStationValidationChecklist(stationId) {
    try {
      logger.debug('Getting station validation checklist', { stationId });

      // Get station details
      const stationQuery = `
        SELECT 
          s.id,
          s.name,
          s.station_type,
          s.line,
          s.station_number
        FROM stations s
        WHERE s.id = $1
      `;

      const result = await this._safeQuery(stationQuery, [stationId]);

      if (result.rows.length === 0) {
        throw new ReEntryEngineError(
          `Station not found: ${stationId}`,
          'STATION_NOT_FOUND',
          { stationId }
        );
      }

      const station = result.rows[0];

      // Build station-specific checklist
      const checklist = {
        stationId: station.id,
        stationName: station.name,
        stationType: station.station_type,
        line: station.line,
        requiredChecks: this.getRequiredChecksForStation(station.station_number),
        estimatedTime: this.getEstimatedInspectionTime(station.station_number),
        criticalCriteria: this.getCriticalCriteriaForStation(station.station_number)
      };

      return checklist;

    } catch (error) {
      if (error instanceof ReEntryEngineError) {
        throw error;
      }

      logger.error('Failed to get station validation checklist', {
        stationId,
        error: error.message
      });

      throw new ReEntryEngineError(
        'Failed to get station validation checklist',
        'CHECKLIST_ERROR',
        { stationId, originalError: error.message }
      );
    }
  }

  /**
   * Get required checks for a station number
   * @private
   */
  getRequiredChecksForStation(stationNumber) {
    const checklistMap = {
      1: [
        'Visual inspection of panel surface',
        'Check for cosmetic defects',
        'Verify cell integrity',
        'Check frame alignment',
        'Verify no cracks or damage'
      ],
      2: [
        'Verify frame assembly',
        'Check backsheet installation',
        'Verify EVA layer integrity',
        'Check junction box mounting area',
        'Verify no assembly gaps'
      ],
      3: [
        'Check junction box installation',
        'Verify wire connections',
        'Test solder quality',
        'Verify potting gel application',
        'Check electrical continuity',
        'Verify cable routing'
      ],
      4: [
        'Measure power output (Pmax)',
        'Record Vmp and Imp',
        'Perform high pot test',
        'Conduct EL testing',
        'Verify performance vs specification',
        'Check for electrical anomalies'
      ]
    };

    return checklistMap[stationNumber] || [];
  }

  /**
   * Get estimated inspection time for a station
   * @private
   */
  getEstimatedInspectionTime(stationNumber) {
    const timeMap = {
      1: 5,   // 5 minutes for visual inspection
      2: 10,  // 10 minutes for assembly check
      3: 15,  // 15 minutes for electrical verification
      4: 20   // 20 minutes for performance testing
    };

    return timeMap[stationNumber] || 10;
  }

  /**
   * Get critical criteria for a station
   * @private
   */
  getCriticalCriteriaForStation(stationNumber) {
    const criteriaMap = {
      1: ['cell_integrity', 'no_cracks', 'frame_damage'],
      2: ['frame_assembly', 'backsheet_integrity', 'eva_layer'],
      3: ['electrical_continuity', 'connection_quality', 'high_pot_result'],
      4: ['power_output', 'high_pot_test', 'electrical_safety']
    };

    return criteriaMap[stationNumber] || [];
  }

  /**
   * Escalate panel to quarantine
   * @param {string} panelId - Panel UUID
   * @param {string} reason - Quarantine reason
   * @returns {Object} Quarantine result
   */
  async escalateToQuarantine(panelId, reason) {
    try {
      logger.warn('Escalating panel to quarantine', { panelId, reason });

      const client = await this._safeGetClient();

      try {
        await client.query('BEGIN');

        // Update panel status to QUARANTINED
        const updatePanelQuery = `
          UPDATE panels
          SET status = 'QUARANTINED',
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
          RETURNING id, barcode, panel_type
        `;

        const panelResult = await client.query(updatePanelQuery, [panelId]);

        if (panelResult.rows.length === 0) {
          throw new ReEntryEngineError(
            'Panel not found',
            'PANEL_NOT_FOUND',
            { panelId }
          );
        }

        const panel = panelResult.rows[0];

        // Update rework queue entry to ESCALATED
        const updateReworkQuery = `
          UPDATE rework_queue
          SET status = 'ESCALATED',
              updated_at = CURRENT_TIMESTAMP
          WHERE panel_id = $1 AND status != 'COMPLETED'
          RETURNING id
        `;

        await client.query(updateReworkQuery, [panelId]);

        // Create audit log entry
        const auditQuery = `
          INSERT INTO audit_logs (
            event_type,
            entity_type,
            entity_id,
            details,
            created_at
          ) VALUES (
            'PANEL_QUARANTINED',
            'PANEL',
            $1,
            $2,
            CURRENT_TIMESTAMP
          )
        `;

        const auditDetails = JSON.stringify({
          reason,
          barcode: panel.barcode,
          panelType: panel.panel_type,
          quarantinedAt: new Date().toISOString()
        });

        await client.query(auditQuery, [panelId, auditDetails]);

        await client.query('COMMIT');

        logger.info('Panel quarantined successfully', {
          panelId,
          barcode: panel.barcode,
          reason
        });

        return {
          success: true,
          panelId,
          barcode: panel.barcode,
          reason,
          quarantinedAt: new Date().toISOString(),
          message: 'Panel has been quarantined and requires engineering review'
        };

      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }

    } catch (error) {
      if (error instanceof ReEntryEngineError) {
        throw error;
      }

      logger.error('Failed to escalate to quarantine', {
        panelId,
        error: error.message
      });

      throw new ReEntryEngineError(
        'Failed to escalate panel to quarantine',
        'QUARANTINE_ERROR',
        { panelId, reason, originalError: error.message }
      );
    }
  }

  /**
   * Get re-entry statistics
   * @returns {Object} Statistics about re-entry patterns
   */
  async getReEntryStatistics() {
    try {
      logger.debug('Fetching re-entry statistics');

      const query = `
        SELECT 
          fr.category,
          rq.re_entry_station_id,
          s.name as re_entry_station_name,
          COUNT(*) as count,
          AVG(EXTRACT(EPOCH FROM (rq.rework_completed_at - rq.queued_at)) / 60) as avg_rework_time_minutes
        FROM rework_queue rq
        JOIN failure_reasons fr ON rq.failure_reason_code = fr.code
        LEFT JOIN stations s ON rq.re_entry_station_id = s.id
        WHERE rq.status IN ('COMPLETED', 'QC_PASSED')
        GROUP BY fr.category, rq.re_entry_station_id, s.name
        ORDER BY fr.category, count DESC
      `;

      const result = await this._safeQuery(query);

      return {
        reEntryPatterns: result.rows,
        totalReentries: result.rows.reduce((sum, row) => sum + parseInt(row.count), 0)
      };

    } catch (error) {
      logger.error('Failed to get re-entry statistics', {
        error: error.message
      });

      throw new ReEntryEngineError(
        'Failed to retrieve re-entry statistics',
        'STATISTICS_ERROR',
        { originalError: error.message }
      );
    }
  }
}

// Create and export singleton instance
const reEntryEngine = new ReEntryEngine();

export default reEntryEngine;
export { reEntryEngine };

