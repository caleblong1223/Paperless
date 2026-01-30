/**
 * Workflow Routing Service
 * Handles panel flow between stations, rework routing, queue management, and line assignment
 */

import { EventEmitter } from 'events';
import { WorkflowError } from '../middleware/errorHandler.js';
import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { failureClassificationService } from './failureClassificationService.js';
import { reEntryEngine, MAX_REWORK_ATTEMPTS } from './reEntryEngine.js';

const logger = new ManufacturingLogger('WorkflowRoutingService');

// Workflow states and transitions
export const WORKFLOW_STATES = {
  SCANNED: 'SCANNED',
  VALIDATED: 'VALIDATED',
  ASSEMBLY_EL: 'ASSEMBLY_EL',
  FRAMING: 'FRAMING', 
  JUNCTION_BOX: 'JUNCTION_BOX',
  PERFORMANCE_FINAL: 'PERFORMANCE_FINAL',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  REWORK: 'REWORK',
  QUARANTINE: 'QUARANTINE'
};

// Station mapping
export const STATION_MAPPING = {
  'STATION_1': { workflowState: WORKFLOW_STATES.ASSEMBLY_EL, nextStation: 'STATION_2' },
  'STATION_2': { workflowState: WORKFLOW_STATES.FRAMING, nextStation: 'STATION_3' },
  'STATION_3': { workflowState: WORKFLOW_STATES.JUNCTION_BOX, nextStation: 'STATION_4' },
  'STATION_4': { workflowState: WORKFLOW_STATES.PERFORMANCE_FINAL, nextStation: null }
};

// Line assignment based on panel type
export const LINE_ASSIGNMENT = {
  '200W': 'LINE_1',
  '220W': 'LINE_1',
  '220M6': 'LINE_1',
  '330W': 'LINE_1',
  '450W': 'LINE_2',
  // Panel types from barcode (36, 40, 60, 72, 144)
  '36': 'LINE_1',
  '40': 'LINE_1',
  '60': 'LINE_1',
  '72': 'LINE_1',
  '144': 'LINE_2'
};

/**
 * Workflow Routing Service Class
 */
export class WorkflowRoutingService extends EventEmitter {
  constructor() {
    super();
    this.activeWorkflows = new Map(); // panelId -> workflow state
    this.stationQueues = new Map(); // stationId -> queue of panels
    this.reworkQueue = new Map(); // stationId -> rework queue
    this.workflowHistory = new Map(); // panelId -> history array
    this.initialized = false;
  }

  /**
   * Safe database query wrapper with null check
   * @private
   */
  async _safeQuery(query, params = []) {
    if (!databaseManager || !databaseManager.isConnected) {
      logger.warn('Database not connected - query skipped', { query: query.substring(0, 50) });
      throw new WorkflowError(
        'Database connection not available',
        null,
        'DATABASE',
        'DB_NOT_CONNECTED'
      );
    }
    return await databaseManager.query(query, params);
  }

  /**
   * Safe database client getter with null check
   * @private
   */
  async _safeGetClient() {
    if (!databaseManager || !databaseManager.isConnected) {
      logger.warn('Database not connected - cannot get client');
      throw new WorkflowError(
        'Database connection not available',
        null,
        'DATABASE',
        'DB_NOT_CONNECTED'
      );
    }
    return await databaseManager.getClient();
  }

  /**
   * Initialize the routing service
   */
  async initialize() {
    // Initialize station queues for all 8 stations (4 per line)
    for (let line = 1; line <= 2; line++) {
      for (let station = 1; station <= 4; station++) {
        const stationId = `STATION_${station}`;
        const physicalStationId = `${stationId}_LINE_${line}`;
        this.stationQueues.set(physicalStationId, []);
        this.reworkQueue.set(physicalStationId, []);
      }
    }
    
    this.initialized = true;
    this.emit('initialized', { timestamp: new Date() });
  }

  /**
   * Determine line assignment based on panel type
   * @param {string} panelType - Panel type from barcode
   * @returns {string} Line assignment (LINE_1 or LINE_2)
   */
  determineLineAssignment(panelType) {
    const line = LINE_ASSIGNMENT[panelType];
    if (!line) {
      throw new WorkflowError(
        `Unknown panel type: ${panelType}`,
        null,
        'LINE_ASSIGNMENT',
        'UNKNOWN_PANEL_TYPE',
        { panelType }
      );
    }
    return line;
  }

  /**
   * Get physical station ID from logical station and line
   * @param {string} logicalStationId - Logical station (STATION_1, etc.)
   * @param {string} line - Line assignment (LINE_1 or LINE_2)
   * @returns {string} Physical station ID
   */
  getPhysicalStationId(logicalStationId, line) {
    const stationNumber = logicalStationId.replace('STATION_', '');
    return `${logicalStationId}_LINE_${line.replace('LINE_', '')}`;
  }

  /**
   * Initialize workflow for a new panel
   * @param {string} panelId - Panel identifier
   * @param {string} barcode - Panel barcode
   * @param {string} panelType - Panel type extracted from barcode
   * @param {string} operatorId - Operator identifier
   * @returns {Object} Initialized workflow state
   */
  initializeWorkflow(panelId, barcode, panelType, operatorId) {
    if (!this.initialized) {
      throw new WorkflowError('WorkflowRoutingService not initialized', panelId, 'INITIALIZE', 'NOT_INITIALIZED');
    }

    if (this.activeWorkflows.has(panelId)) {
      throw new WorkflowError('Panel workflow already exists', panelId, 'INITIALIZE', 'DUPLICATE_WORKFLOW');
    }

    // Determine line assignment
    const line = this.determineLineAssignment(panelType);
    
    // Initialize workflow state
    const workflowState = {
      panelId,
      barcode,
      panelType,
      line,
      operatorId,
      currentState: WORKFLOW_STATES.SCANNED,
      currentStation: null,
      nextStation: 'STATION_1',
      startTime: new Date().toISOString(),
      lastUpdate: new Date().toISOString(),
      workflowProgress: 0,
      reworkCount: 0,
      failureReasons: [],
      status: 'ACTIVE'
    };

    this.activeWorkflows.set(panelId, workflowState);
    this.workflowHistory.set(panelId, [{
      timestamp: new Date().toISOString(),
      action: 'WORKFLOW_INITIALIZED',
      fromState: null,
      toState: WORKFLOW_STATES.SCANNED,
      details: { barcode, panelType, line, operatorId }
    }]);

    this.emit('workflowInitialized', workflowState);
    return { ...workflowState };
  }

  /**
   * Route panel to next station in normal progression
   * @param {string} panelId - Panel identifier
   * @param {string} currentStationId - Current station ID
   * @param {string} result - Inspection result (PASS/FAIL)
   * @param {Object} inspectionData - Inspection details
   * @returns {Object} Routing result
   */
  async routeToNextStation(panelId, currentStationId, result, inspectionData = {}) {
    const workflow = this.activeWorkflows.get(panelId);
    if (!workflow) {
      throw new WorkflowError('Panel workflow not found', panelId, 'ROUTE', 'WORKFLOW_NOT_FOUND');
    }

    const currentStation = STATION_MAPPING[currentStationId];
    if (!currentStation) {
      throw new WorkflowError('Invalid station ID', panelId, 'ROUTE', 'INVALID_STATION', { currentStationId });
    }

    // CRITICAL FIX: Remove panel from current station's queue before routing to next
    const currentPhysicalStationId = this.getPhysicalStationId(currentStationId, workflow.line);
    const currentQueue = this.stationQueues.get(currentPhysicalStationId);
    if (currentQueue) {
      const index = currentQueue.findIndex(entry => entry.panelId === panelId);
      if (index !== -1) {
        currentQueue.splice(index, 1);
        console.log(`[QUEUE FIX] Removed panel ${panelId} from ${currentPhysicalStationId} queue. Remaining: ${currentQueue.length}`);
        
        // Emit event to notify frontend
        this.emit('panelReleased', {
          panelId,
          stationId: currentPhysicalStationId,
          queueLength: currentQueue.length,
          timestamp: new Date().toISOString()
        });
      }
    }

    let nextState;
    let nextStation;
    let routingResult;

    if (result === 'PASS') {
      // Normal progression
      nextStation = currentStation.nextStation;
      if (nextStation) {
        nextState = STATION_MAPPING[nextStation].workflowState;
        routingResult = await this.routeToStation(panelId, nextStation, workflow.line, 'NORMAL_PROGRESSION');
      } else {
        // Workflow completed
        nextState = WORKFLOW_STATES.COMPLETED;
        routingResult = this.completeWorkflow(panelId, inspectionData);
      }
    } else if (result === 'FAIL') {
      // Route to rework
      nextState = WORKFLOW_STATES.REWORK;
      routingResult = await this.routeToRework(panelId, currentStationId, inspectionData);
    } else {
      throw new WorkflowError('Invalid inspection result', panelId, 'ROUTE', 'INVALID_RESULT', { result });
    }

    // Update workflow state
    this.updateWorkflowState(panelId, {
      currentState: nextState,
      currentStation: nextStation,
      nextStation: nextStation ? STATION_MAPPING[nextStation]?.nextStation : null,
      lastUpdate: new Date().toISOString(),
      workflowProgress: this.calculateProgress(nextState),
      failureReasons: result === 'FAIL' ? [...workflow.failureReasons, ...(inspectionData.failureReasons || [])] : workflow.failureReasons
    });

    return {
      success: true,
      nextState,
      nextStation,
      routingResult,
      workflow: this.activeWorkflows.get(panelId)
    };
  }

  /**
   * Route panel to specific station
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Target station ID
   * @param {string} line - Line assignment
   * @param {string} reason - Routing reason
   * @returns {Object} Routing result
   */
  async routeToStation(panelId, stationId, line, reason) {
    const physicalStationId = this.getPhysicalStationId(stationId, line);
    const queue = this.stationQueues.get(physicalStationId);
    
    if (!queue) {
      throw new WorkflowError('Station queue not found', panelId, 'ROUTE', 'STATION_NOT_FOUND', { physicalStationId });
    }

    // CRITICAL: Update database to set panel's current_station_id
    try {
      // Get numeric station ID from database
      const stationQuery = `
        SELECT id FROM stations 
        WHERE station_number = $1 AND line = $2
        LIMIT 1
      `;
      // Extract station number from stationId (e.g., "STATION_2" -> 2)
      const stationNumber = parseInt(stationId.replace(/\D/g, ''));
      const stationResult = await this._safeQuery(stationQuery, [stationNumber, line]);
      
      if (stationResult.rows.length > 0) {
        const numericStationId = stationResult.rows[0].id;
        await this._safeQuery(
          'UPDATE panels SET current_station_id = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
          [numericStationId, panelId]
        );
        console.log(`[DATABASE] Updated panel ${panelId} current_station_id to ${numericStationId} (station ${stationNumber})`);
      }
    } catch (dbError) {
      console.warn('[DATABASE] Failed to update panel current_station_id:', dbError.message);
      // Don't fail routing if database update fails
    }

    // Add to station queue
    const queueEntry = {
      panelId,
      stationId,
      line,
      reason,
      queuedAt: new Date().toISOString(),
      priority: reason === 'REWORK' ? 'HIGH' : 'NORMAL'
    };

    if (reason === 'REWORK') {
      // Add to front of queue for rework
      queue.unshift(queueEntry);
    } else {
      // Add to end of queue for normal progression
      queue.push(queueEntry);
    }

    this.emit('panelRouted', {
      panelId,
      stationId,
      physicalStationId,
      line,
      reason,
      queuePosition: queue.length,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      stationId: physicalStationId,
      queuePosition: queue.length,
      estimatedWaitTime: this.calculateWaitTime(physicalStationId)
    };
  }

  /**
   * Route panel to rework (ENHANCED)
   * @param {string} panelId - Panel identifier
   * @param {number} failureStationId - Station ID where failure occurred
   * @param {Object} inspectionData - Failure details with criteria results
   * @returns {Object} Rework routing result with priority and re-entry info
   */
  /**
   * Parse operator selections from notes and criteria
   * Notes format: "Failure Type: X\nJBOX: Y\nGrid Location: Z\nFailure Details: A, B, C\nNotes: ..."
   */
  _parseOperatorSelections(notes, criteria) {
    const selections = {
      failureType: null,
      jboxOption: null,
      gridLocation: null,
      failureChecklist: [],
      operatorNotes: null
    };

    if (!notes) return selections;

    // Parse structured notes
    const lines = notes.split('\n');
    let operatorNotesParts = [];

    for (const line of lines) {
      if (line.startsWith('Failure Type:')) {
        const type = line.replace('Failure Type:', '').trim();
        if (type.includes('Investigate Framed')) selections.failureType = 'investigate_framed';
        else if (type.includes('Investigate Unframed')) selections.failureType = 'investigate_unframed';
        else if (type.includes('Rework')) selections.failureType = 'rework';
      } else if (line.startsWith('JBOX:')) {
        const jbox = line.replace('JBOX:', '').trim();
        if (jbox.includes('Jboxed')) selections.jboxOption = 'jboxed';
        else if (jbox.includes('Not Jboxed')) selections.jboxOption = 'not_jboxed';
      } else if (line.startsWith('Grid Location:')) {
        selections.gridLocation = line.replace('Grid Location:', '').trim();
      } else if (line.startsWith('Failure Details:')) {
        const details = line.replace('Failure Details:', '').trim();
        if (details) {
          selections.failureChecklist = details.split(',').map(item => item.trim()).filter(Boolean);
        }
      } else if (line.startsWith('Notes:')) {
        operatorNotesParts.push(line.replace('Notes:', '').trim());
      } else if (line.startsWith('Wattage:')) {
        // Skip wattage line
      } else if (line.trim()) {
        operatorNotesParts.push(line.trim());
      }
    }

    // Extract checklist from criteria array if available
    if (Array.isArray(criteria)) {
      for (const item of criteria) {
        if (item && item.id && item.id.startsWith('common_fail_')) {
          // This is a common failure checklist item
          const checklistItem = item.name || item.id.replace('common_fail_', '').replace(/_/g, ' ');
          if (!selections.failureChecklist.includes(checklistItem)) {
            selections.failureChecklist.push(checklistItem);
          }
        }
      }
    }

    // Combine operator notes
    if (operatorNotesParts.length > 0) {
      selections.operatorNotes = operatorNotesParts.join('\n').trim() || null;
    }

    return selections;
  }

  async routeToRework(panelId, failureStationId, inspectionData) {
    try {
      logger.info('Routing panel to rework', { panelId, failureStationId });

      // Get panel details from database
      const panelQuery = `
        SELECT id, barcode, panel_type, status, mo_id, line_assignment
        FROM panels
        WHERE id = $1
      `;
      const panelResult = await this._safeQuery(panelQuery, [panelId]);

      if (panelResult.rows.length === 0) {
        throw new WorkflowError('Panel not found', panelId, 'REWORK', 'PANEL_NOT_FOUND');
      }

      const panel = panelResult.rows[0];

      // Parse operator selections from notes and criteria
      const operatorSelections = this._parseOperatorSelections(
        inspectionData.notes,
        inspectionData.criteria
      );

      // Step 1: Classify the failure
      const failureClassification = await failureClassificationService.classifyFailure({
        stationId: failureStationId,
        ...inspectionData
      });

      // Validate that the failure code exists in the database
      if (!failureClassification || !failureClassification.code) {
        logger.error('Invalid failure classification result', {
          panelId,
          failureClassification,
          inspectionData: {
            hasFailedCriteria: !!inspectionData.failedCriteria,
            failedCriteriaCount: inspectionData.failedCriteria?.length || 0,
            hasFailureReasons: !!inspectionData.failureReasons,
            failureReasonsCount: inspectionData.failureReasons?.length || 0
          }
        });
        throw new WorkflowError(
          'Failed to classify failure - invalid classification result',
          panelId,
          'REWORK',
          'INVALID_CLASSIFICATION'
        );
      }

      // Verify the failure code exists in failure_reasons table
      const verifyFailureCodeQuery = `
        SELECT code FROM failure_reasons WHERE code = $1 AND is_active = TRUE
      `;
      const verifyResult = await this._safeQuery(verifyFailureCodeQuery, [failureClassification.code]);
      
      if (verifyResult.rows.length === 0) {
        logger.error('Failure code does not exist in database', {
          panelId,
          failureCode: failureClassification.code,
          stationId: failureStationId
        });
        throw new WorkflowError(
          `Failure code '${failureClassification.code}' not found in failure_reasons table`,
          panelId,
          'REWORK',
          'INVALID_FAILURE_CODE',
          { failureCode: failureClassification.code }
        );
      }

      logger.info('Failure classified', {
      panelId,
        code: failureClassification.code,
        category: failureClassification.category,
        severity: failureClassification.severity
      });

      // Step 2: Get current rework count
      const countQuery = `
        SELECT COUNT(*) as rework_count
        FROM panel_process_cycles
        WHERE panel_id = $1 AND cycle_type = 'REWORK'
      `;
      const countResult = await this._safeQuery(countQuery, [panelId]);
      const reworkCount = parseInt(countResult.rows[0].rework_count);

      // Step 3: Determine re-entry point
      // Ensure line_assignment is set (default to LINE_1 if not set)
      const lineAssignment = panel.line_assignment || 'LINE_1';
      
      logger.debug('Determining re-entry point', {
        panelId,
        failureStationId,
        failureReasonCode: failureClassification.code,
        panelType: panel.panel_type,
        lineAssignment,
        reworkCount
      });

      const reEntryDecision = await reEntryEngine.determineReEntryPoint({
        failureStationId,
        failureReasonCode: failureClassification.code,
        panelType: panel.panel_type,
        reworkCount,
        line: lineAssignment,
        reworkActions: []
      });

      // Step 4: Check if should quarantine
      if (reEntryDecision.shouldQuarantine) {
        logger.warn('Panel should be quarantined', {
          panelId,
          reason: reEntryDecision.quarantineReason
        });

        await reEntryEngine.escalateToQuarantine(
          panelId,
          reEntryDecision.quarantineReason
        );

        this.emit('panelQuarantined', {
          panelId,
          barcode: panel.barcode,
          reason: reEntryDecision.quarantineReason,
          reworkCount,
          timestamp: new Date().toISOString()
        });

        return {
          success: true,
          quarantined: true,
          reason: reEntryDecision.quarantineReason,
          message: reEntryDecision.message
        };
      }

      // Step 5: Calculate priority
      const priority = this.calculateReworkPriority({
        severity: failureClassification.severity,
        category: failureClassification.category,
        customerPriority: 0, // TODO: Get from MO/customer data
        ageInDays: 0,
        reworkCount
      });

      // Step 6: Get inspection ID if provided
      const inspectionId = inspectionData.inspectionId || null;

      // Step 6.5: Convert re-entry station number to database ID
      // reEntryDecision.targetStationId is a station number (1-4), but we need the database UUID
      let reEntryStationDbId = null;
      if (reEntryDecision.targetStationId) {
        try {
          const reEntryStationQuery = `
            SELECT id FROM stations 
            WHERE station_number = $1 AND line = $2
            LIMIT 1
          `;
          const reEntryStationResult = await this._safeQuery(reEntryStationQuery, [
            reEntryDecision.targetStationId,
            lineAssignment
          ]);
          if (reEntryStationResult.rows.length > 0) {
            reEntryStationDbId = reEntryStationResult.rows[0].id;
            logger.debug('Converted re-entry station number to database ID', {
              stationNumber: reEntryDecision.targetStationId,
              databaseId: reEntryStationDbId,
              line: lineAssignment
            });
          } else {
            logger.warn('Could not find database station ID for re-entry station', {
              stationNumber: reEntryDecision.targetStationId,
              line: lineAssignment
            });
          }
        } catch (err) {
          logger.warn('Error converting re-entry station number to database ID', {
            stationNumber: reEntryDecision.targetStationId,
            error: err.message
          });
        }
      }

      // Step 7: Insert into rework_queue with operator selections
      // Check if new columns exist (for backward compatibility)
      const checkColumnsQuery = `
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'rework_queue' 
        AND column_name IN ('operator_failure_type', 'operator_jbox_option', 'operator_grid_location', 'operator_failure_checklist', 'operator_notes')
      `;
      const columnsResult = await this._safeQuery(checkColumnsQuery, []);
      const hasNewColumns = columnsResult.rows.length > 0;

      let insertQuery, insertParams;
      
      if (hasNewColumns) {
        // Use new columns if they exist
        insertQuery = `
          INSERT INTO rework_queue (
            panel_id,
            failure_station_id,
            failure_reason_code,
            failure_category,
            severity,
            failure_notes,
            inspection_id,
            re_entry_station_id,
            priority,
            priority_reason,
            estimated_rework_time_minutes,
            line_assignment,
            manufacturing_order_id,
            status,
            operator_failure_type,
            operator_jbox_option,
            operator_grid_location,
            operator_failure_checklist,
            operator_notes
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
          RETURNING id, priority, re_entry_station_id
        `;
        insertParams = [
          panelId,
          failureStationId,
          failureClassification.code,
          failureClassification.category,
          failureClassification.severity,
          inspectionData.notes || null,
          inspectionId,
          reEntryStationDbId, // Use database ID instead of station number
          priority,
          `Severity: ${failureClassification.severity}, Priority: ${priority}`,
          failureClassification.estimatedTime,
          panel.line_assignment,
          panel.mo_id,
          'QUEUED',
          operatorSelections.failureType,
          operatorSelections.jboxOption,
          operatorSelections.gridLocation || null,
          operatorSelections.failureChecklist.length > 0 ? JSON.stringify(operatorSelections.failureChecklist) : null,
          operatorSelections.operatorNotes
        ];
      } else {
        // Fallback to old schema (without operator selection columns)
        logger.warn('New operator selection columns not found, using legacy schema', { panelId });
        insertQuery = `
          INSERT INTO rework_queue (
            panel_id,
            failure_station_id,
            failure_reason_code,
            failure_category,
            severity,
            failure_notes,
            inspection_id,
            re_entry_station_id,
            priority,
            priority_reason,
            estimated_rework_time_minutes,
            line_assignment,
            manufacturing_order_id,
            status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          RETURNING id, priority, re_entry_station_id
        `;
        insertParams = [
          panelId,
          failureStationId,
          failureClassification.code,
          failureClassification.category,
          failureClassification.severity,
          inspectionData.notes || null,
          inspectionId,
          reEntryStationDbId, // Use database ID instead of station number
          priority,
          `Severity: ${failureClassification.severity}, Priority: ${priority}`,
          failureClassification.estimatedTime,
          panel.line_assignment,
          panel.mo_id,
          'QUEUED'
        ];
      }

      logger.debug('Inserting into rework_queue', {
        panelId,
        failureStationId,
        hasNewColumns,
        insertParamsCount: insertParams.length
      });

      const insertResult = await this._safeQuery(insertQuery, insertParams);

      if (!insertResult || !insertResult.rows || insertResult.rows.length === 0) {
        logger.error('Failed to insert into rework_queue - no rows returned', {
          panelId,
          insertQuery: insertQuery.substring(0, 200),
          insertParams: insertParams.map((p, i) => i < 5 ? p : '...') // Log first 5 params
        });
        throw new WorkflowError(
          'Failed to create rework queue entry',
          panelId,
          'REWORK',
          'INSERT_FAILED'
        );
      }

      const reworkQueueEntry = insertResult.rows[0];
      
      console.log(`[REWORK] ✅ Successfully inserted into rework_queue:`, {
        reworkQueueId: reworkQueueEntry.id,
        panelId,
        status: 'QUEUED',
        priority: reworkQueueEntry.priority
      });
      
      logger.info('Rework queue entry created successfully', {
        panelId,
        reworkQueueId: reworkQueueEntry.id,
        status: 'QUEUED',
        priority: reworkQueueEntry.priority,
        reEntryStationId: reworkQueueEntry.re_entry_station_id
      });

      // Step 8: Update panel status
      const updatePanelQuery = `
        UPDATE panels
        SET status = 'REWORK',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `;
      await this._safeQuery(updatePanelQuery, [panelId]);

      // Step 9: Emit event
    this.emit('panelReworked', {
      panelId,
        barcode: panel.barcode,
      failureStationId,
        failureCode: failureClassification.code,
        failureCategory: failureClassification.category,
        severity: failureClassification.severity,
        priority,
        reEntryStationId: reEntryDecision.targetStationId,
        estimatedTime: failureClassification.estimatedTime,
        reworkCount: reworkCount + 1,
      timestamp: new Date().toISOString()
    });

      logger.info('Panel routed to rework successfully', {
        panelId,
        reworkQueueId: reworkQueueEntry.id,
        priority,
        reEntryStation: reEntryDecision.targetStationId
    });

    return {
      success: true,
        reworkQueueId: reworkQueueEntry.id,
        failureCode: failureClassification.code,
        failureCategory: failureClassification.category,
        severity: failureClassification.severity,
        priority,
        reEntryStationId: reEntryDecision.targetStationId,
        reEntryReasoning: reEntryDecision.reasoning,
        estimatedReworkTime: failureClassification.estimatedTime,
        requiresSpecialist: failureClassification.requiresSpecialist
      };

    } catch (error) {
      logger.error('Failed to route panel to rework', {
        panelId,
        error: error.message
      });

      if (error instanceof WorkflowError) {
        throw error;
      }

      throw new WorkflowError(
        'Failed to route panel to rework',
        panelId,
        'REWORK',
        'ROUTING_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Calculate rework priority based on multiple factors
   * Priority scale: 1-10 (1=low, 10=critical)
   * Formula: (severity * 3) + (customer_sla * 2) + (aging_days * 1)
   * @private
   */
  calculateReworkPriority(factors) {
    const {
      severity,
      category,
      customerPriority = 0,
      ageInDays = 0,
      reworkCount = 0
    } = factors;

    let priorityScore = 0;

    // Severity contribution (0-9 points)
    if (severity === 'CRITICAL') {
      priorityScore += 9;
    } else if (severity === 'MAJOR') {
      priorityScore += 6;
    } else { // MINOR
      priorityScore += 3;
    }

    // Customer SLA contribution (0-2 points)
    priorityScore += Math.min(customerPriority * 2, 2);

    // Aging contribution (0-3 points, maxed at 3)
    priorityScore += Math.min(Math.floor(ageInDays), 3);

    // Rework escalation (add 1 point per attempt)
    priorityScore += reworkCount;

    // Cap at 10
    return Math.min(priorityScore, 10);
  }

  /**
   * Get rework queue with filtering and sorting
   * @param {Object} filters - Filter criteria
   * @returns {Array} Rework queue entries
   */
  async getReworkQueue(filters = {}) {
    try {
      const {
        status = ['QUEUED', 'ASSIGNED', 'IN_PROGRESS'],
        category = null,
        priority = null,
        line = null,
        limit = 50,
        offset = 0
      } = filters;

      logger.debug('Fetching rework queue', { filters });

      // Build query with filters
      let whereConditions = [];
      let params = [];
      let paramIndex = 1;

      // Status filter
      if (status && status.length > 0) {
        whereConditions.push(`rq2.status = ANY($${paramIndex})`);
        params.push(status);
        paramIndex++;
      }

      // Category filter
      if (category) {
        whereConditions.push(`rq2.failure_category = $${paramIndex}`);
        params.push(category);
        paramIndex++;
      }

      // Priority filter
      if (priority) {
        whereConditions.push(`rq2.priority >= $${paramIndex}`);
        params.push(priority);
        paramIndex++;
      }

      // Line filter
      if (line) {
        whereConditions.push(`rq2.line_assignment = $${paramIndex}`);
        params.push(line);
        paramIndex++;
      }

      // Supervisor decision filter (for separating admin review vs rework station)
      // If supervisorDecisionFilter is provided, filter by it
      // null = admin dashboard (panels waiting for review)
      // 'R' = rework station (panels marked for rework by admin)
      if (filters.supervisorDecisionFilter !== undefined) {
        if (filters.supervisorDecisionFilter === null) {
          whereConditions.push(`rq2.supervisor_decision IS NULL`);
        } else {
          whereConditions.push(`rq2.supervisor_decision = $${paramIndex}`);
          params.push(filters.supervisorDecisionFilter);
          paramIndex++;
        }
      }

      const whereClause = whereConditions.length > 0 
        ? `WHERE ${whereConditions.join(' AND ')}`
        : '';

      // Use CTE to get only the most recent entry per panel that matches filters
      // This ensures we don't show duplicate panels with old entries
      const query = `
        WITH latest_entries AS (
          SELECT DISTINCT ON (rq2.panel_id) rq2.*
          FROM rework_queue rq2
          ${whereClause}
          ORDER BY rq2.panel_id, rq2.created_at DESC
        )
        SELECT 
          rq.*,
          p.barcode,
          p.panel_type,
          COALESCE(fr.description, rq.failure_reason_code) as failure_description,
          COALESCE(fr.typical_rework_time_minutes, rq.estimated_rework_time_minutes) as estimated_time,
          s.name as failure_station_name,
          rs.name as rework_station_name,
          u.username as assigned_operator_name,
          EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - rq.queued_at)) / 3600 as hours_in_queue
        FROM latest_entries rq
        JOIN panels p ON rq.panel_id = p.id
        LEFT JOIN failure_reasons fr ON rq.failure_reason_code = fr.code
        JOIN stations s ON rq.failure_station_id = s.id
        LEFT JOIN stations rs ON rq.rework_station_id = rs.id
        LEFT JOIN users u ON rq.assigned_to_operator_id = u.id
        ORDER BY rq.priority DESC, rq.queued_at ASC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `;

      params.push(limit, offset);

      console.log(`[REWORK QUEUE] Executing query:`, {
        whereClause: whereClause || 'NO WHERE CLAUSE',
        statusFilter: status,
        paramCount: params.length
      });

      const result = await this._safeQuery(query, params);

      console.log(`[REWORK QUEUE] Query result:`, {
        rowCount: result.rows.length,
        filters,
        firstEntry: result.rows.length > 0 ? {
          id: result.rows[0].id,
          panelId: result.rows[0].panel_id,
          status: result.rows[0].status,
          barcode: result.rows[0].barcode,
          queuedAt: result.rows[0].queued_at
        } : null
      });

      logger.info('Rework queue fetched', { 
        count: result.rows.length,
        filters 
      });

      return result.rows;

    } catch (error) {
      logger.error('Failed to get rework queue', { error: error.message });
      throw new WorkflowError(
        'Failed to retrieve rework queue',
        null,
        'REWORK_QUEUE',
        'QUERY_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Assign panel from rework queue to operator
   * @param {string} panelId - Panel UUID
   * @param {string} operatorId - Operator UUID
   * @param {number} reworkStationId - Station ID for rework
   * @returns {Object} Assignment result
   */
  async assignPanelToReworkStation(panelId, operatorId, reworkStationId = null) {
    try {
      logger.info('Assigning panel to rework station', {
        panelId,
        operatorId,
        reworkStationId
      });

      // Update rework queue entry
      const updateQuery = `
        UPDATE rework_queue
        SET status = 'ASSIGNED',
            assigned_to_operator_id = $1,
            rework_station_id = $2,
            assigned_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE panel_id = $3 AND status = 'QUEUED'
        RETURNING id, panel_id, failure_reason_code, priority
      `;

      const result = await this._safeQuery(updateQuery, [
        operatorId,
        reworkStationId,
        panelId
      ]);

      if (result.rows.length === 0) {
        throw new WorkflowError(
          'No queued rework entry found for panel',
          panelId,
          'REWORK_ASSIGN',
          'NOT_QUEUED'
        );
      }

      const reworkEntry = result.rows[0];

      // Emit assignment event
      this.emit('reworkAssigned', {
        panelId,
        operatorId,
        reworkStationId,
        reworkQueueId: reworkEntry.id,
        timestamp: new Date().toISOString()
      });

      logger.info('Panel assigned to rework successfully', {
        panelId,
        reworkQueueId: reworkEntry.id
      });

      return {
        success: true,
        reworkQueueId: reworkEntry.id,
        assignedAt: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Failed to assign panel to rework', {
        panelId,
        error: error.message
      });

      if (error instanceof WorkflowError) {
        throw error;
      }

      throw new WorkflowError(
        'Failed to assign panel to rework station',
        panelId,
        'REWORK_ASSIGN',
        'ASSIGNMENT_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Complete rework for a panel
   * @param {string} panelId - Panel UUID
   * @param {Array} reworkActions - Array of rework actions performed
   * @param {string} outcome - 'PASS' or 'FAIL'
   * @param {Object} qcData - QC verification data
   * @returns {Object} Completion result with routing information
   */
  async completeRework(panelId, reworkActions, outcome, qcData = {}) {
    try {
      logger.info('Completing rework', { panelId, outcome });

      const client = await this._safeGetClient();

      try {
        await client.query('BEGIN');

        // Get rework queue entry
        const queueQuery = `
          SELECT rq.*, p.barcode
          FROM rework_queue rq
          JOIN panels p ON rq.panel_id = p.id
          WHERE rq.panel_id = $1 
            AND rq.status IN ('ASSIGNED', 'IN_PROGRESS')
          ORDER BY rq.created_at DESC
          LIMIT 1
        `;

        const queueResult = await client.query(queueQuery, [panelId]);

        if (queueResult.rows.length === 0) {
          throw new WorkflowError(
            'No active rework entry found',
            panelId,
            'REWORK_COMPLETE',
            'NO_ACTIVE_REWORK'
          );
        }

        const reworkEntry = queueResult.rows[0];

        // Calculate rework time
        const reworkStarted = reworkEntry.rework_started_at || reworkEntry.assigned_at;
        const reworkTime = Math.floor(
          (Date.now() - new Date(reworkStarted).getTime()) / 60000
        );

        // Update rework queue status based on outcome
        const newStatus = outcome === 'PASS' ? 'QC_PASSED' : 'QC_FAILED';

        const updateQuery = `
          UPDATE rework_queue
          SET status = $1,
              rework_completed_at = CURRENT_TIMESTAMP,
              actual_rework_time_minutes = $2,
              qc_verified_by = $3,
              qc_verified_at = CURRENT_TIMESTAMP,
              qc_notes = $4,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $5
          RETURNING *
        `;

        const updateResult = await client.query(updateQuery, [
          newStatus,
          reworkTime,
          qcData.verifiedBy || null,
          qcData.notes || null,
          reworkEntry.id
        ]);

        const updatedEntry = updateResult.rows[0];

        await client.query('COMMIT');

        // Emit completion event
        this.emit('reworkCompleted', {
          panelId,
          barcode: reworkEntry.barcode,
          outcome,
          reworkTime,
          reworkQueueId: reworkEntry.id,
          reEntryStationId: outcome === 'PASS' ? reworkEntry.re_entry_station_id : null,
          timestamp: new Date().toISOString()
        });

        logger.info('Rework completed successfully', {
          panelId,
          outcome,
          reworkTime
        });

        // If QC passed, automatically route to re-entry station
        if (outcome === 'PASS') {
          const routingResult = await this.routeAfterRework(panelId);
          return {
            success: true,
            outcome,
            reworkTime,
            routing: routingResult
          };
        }

        return {
          success: true,
          outcome,
          reworkTime,
          message: 'Rework failed QC, needs additional work'
        };

      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }

    } catch (error) {
      logger.error('Failed to complete rework', {
        panelId,
        error: error.message
      });

      if (error instanceof WorkflowError) {
        throw error;
      }

      throw new WorkflowError(
        'Failed to complete rework',
        panelId,
        'REWORK_COMPLETE',
        'COMPLETION_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Route panel after successful rework completion
   * @param {string} panelId - Panel UUID
   * @returns {Object} Routing result
   */
  async routeAfterRework(panelId) {
    try {
      logger.info('Routing panel after rework', { panelId });

      // Get rework queue entry with re-entry station
      const query = `
        SELECT rq.*, p.barcode, p.panel_type, p.line_assignment, s.name as re_entry_station_name
        FROM rework_queue rq
        JOIN panels p ON rq.panel_id = p.id
        JOIN stations s ON rq.re_entry_station_id = s.id
        WHERE rq.panel_id = $1 
          AND rq.status = 'QC_PASSED'
        ORDER BY rq.created_at DESC
        LIMIT 1
      `;

      const result = await this._safeQuery(query, [panelId]);

      if (result.rows.length === 0) {
        throw new WorkflowError(
          'No QC-passed rework entry found',
          panelId,
          'REWORK_ROUTE',
          'NO_QC_PASSED_ENTRY'
        );
      }

      const reworkEntry = result.rows[0];

      // Update panel status and station
      const updatePanelQuery = `
        UPDATE panels
        SET status = 'IN_PROGRESS',
            current_station_id = $1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
      `;

      await this._safeQuery(updatePanelQuery, [
        reworkEntry.re_entry_station_id,
        panelId
      ]);

      // Mark rework entry as completed
      const completeQuery = `
        UPDATE rework_queue
        SET status = 'COMPLETED',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `;

      await this._safeQuery(completeQuery, [reworkEntry.id]);

      // Emit re-entry event
      this.emit('panelReEntered', {
        panelId,
        barcode: reworkEntry.barcode,
        reEntryStationId: reworkEntry.re_entry_station_id,
        reEntryStationName: reworkEntry.re_entry_station_name,
        line: reworkEntry.line_assignment,
        timestamp: new Date().toISOString()
      });

      logger.info('Panel routed after rework', {
        panelId,
        reEntryStation: reworkEntry.re_entry_station_id
      });

      return {
        success: true,
        reEntryStationId: reworkEntry.re_entry_station_id,
        reEntryStationName: reworkEntry.re_entry_station_name,
        message: `Panel routed to ${reworkEntry.re_entry_station_name} for continued processing`
      };

    } catch (error) {
      logger.error('Failed to route after rework', {
        panelId,
        error: error.message
      });

      if (error instanceof WorkflowError) {
        throw error;
      }

      throw new WorkflowError(
        'Failed to route panel after rework',
        panelId,
        'REWORK_ROUTE',
        'ROUTING_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Cancel rework for a panel (admin function)
   * @param {string} panelId - Panel UUID
   * @param {string} reason - Cancellation reason
   * @param {string} cancelledBy - User ID who cancelled
   * @returns {Object} Cancellation result
   */
  async cancelRework(panelId, reason, cancelledBy) {
    try {
      logger.info('Cancelling rework', { panelId, reason });

      const updateQuery = `
        UPDATE rework_queue
        SET status = 'CANCELLED',
            cancelled_by = $1,
            cancellation_reason = $2,
            updated_at = CURRENT_TIMESTAMP
        WHERE panel_id = $3 AND status IN ('QUEUED', 'ASSIGNED', 'IN_PROGRESS')
        RETURNING id, panel_id
      `;

      const result = await this._safeQuery(updateQuery, [
        cancelledBy,
        reason,
        panelId
      ]);

      if (result.rows.length === 0) {
        throw new WorkflowError(
          'No active rework entry found to cancel',
          panelId,
          'REWORK_CANCEL',
          'NO_ACTIVE_REWORK'
        );
      }

      // Emit cancellation event
      this.emit('reworkCancelled', {
        panelId,
        reason,
        cancelledBy,
        timestamp: new Date().toISOString()
      });

      logger.info('Rework cancelled successfully', { panelId });

      return {
        success: true,
        cancelledAt: new Date().toISOString(),
        reason
      };

    } catch (error) {
      logger.error('Failed to cancel rework', {
        panelId,
        error: error.message
      });

      if (error instanceof WorkflowError) {
        throw error;
      }

      throw new WorkflowError(
        'Failed to cancel rework',
        panelId,
        'REWORK_CANCEL',
        'CANCELLATION_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Complete workflow for a panel
   * @param {string} panelId - Panel identifier
   * @param {Object} completionData - Completion details
   * @returns {Object} Completion result
   */
  completeWorkflow(panelId, completionData = {}) {
    const workflow = this.activeWorkflows.get(panelId);
    if (!workflow) {
      throw new WorkflowError('Panel workflow not found', panelId, 'COMPLETE', 'WORKFLOW_NOT_FOUND');
    }

    // Update workflow state
    this.updateWorkflowState(panelId, {
      currentState: WORKFLOW_STATES.COMPLETED,
      status: 'COMPLETED',
      completionTime: new Date().toISOString(),
      finalQualityScore: completionData.qualityScore
    });

    // Remove from active workflows
    this.activeWorkflows.delete(panelId);

    this.emit('workflowCompleted', {
      panelId,
      workflow,
      completionData,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      completionTime: new Date().toISOString(),
      totalDuration: this.calculateDuration(workflow.startTime, new Date().toISOString()),
      reworkCount: workflow.reworkCount || 0
    };
  }

  /**
   * Get next panel from station queue
   * @param {string} physicalStationId - Physical station ID
   * @returns {Object|null} Next panel in queue
   */
  getNextPanelFromQueue(physicalStationId) {
    const queue = this.stationQueues.get(physicalStationId);
    const reworkQueue = this.reworkQueue.get(physicalStationId);
    
    if (!queue && !reworkQueue) {
      return null;
    }

    // Prioritize rework queue
    if (reworkQueue && reworkQueue.length > 0) {
      return reworkQueue.shift();
    }

    // Return next from normal queue
    if (queue && queue.length > 0) {
      return queue.shift();
    }

    return null;
  }

  /**
   * Get station queue status
   * @param {string} physicalStationId - Physical station ID
   * @returns {Object} Queue status
   */
  async getStationQueueStatus(physicalStationId) {
    const normalQueue = this.stationQueues.get(physicalStationId) || [];
    const reworkQueue = this.reworkQueue.get(physicalStationId) || [];
    
    // Query database for completed panels at this station
    let completedCount = 0;
    let failedCount = 0;
    let numericStationId = null;
    
    let stationNumber = null;
    let line = physicalStationId.includes('LINE_2') ? 'LINE_2' : 'LINE_1';
    
    try {
      // First, get the numeric station ID from the stations table
      // Extract station number from physical ID (e.g., "STATION_1_LINE_1" -> 1)
      const match = physicalStationId.match(/STATION_(\d+)_/);
      if (match) {
        stationNumber = parseInt(match[1]);
        // Use previously derived line
        
        const stationLookupQuery = `
          SELECT id FROM stations 
          WHERE station_number = $1 AND line = $2
          LIMIT 1
        `;
        const stationResult = await this._safeQuery(stationLookupQuery, [stationNumber, line]);
        
        if (stationResult.rows.length > 0) {
          numericStationId = stationResult.rows[0].id;
        }
      }
      
      // If we couldn't find the station, return default values
      if (!numericStationId) {
        console.warn('[QUEUE] Station not found in database:', physicalStationId);
        const shouldHideInProgress = stationNumber && stationNumber >= 1 && stationNumber <= 4;
        const inProgressQueue = shouldHideInProgress ? [] : reworkQueue;
        return {
          stationId: physicalStationId,
          pending: normalQueue,
          inProgress: inProgressQueue,
          completed: 0,
          failed: 0,
          normalQueueLength: normalQueue.length,
          reworkQueueLength: inProgressQueue.length,
          totalQueueLength: normalQueue.length + inProgressQueue.length,
          nextPanel: this.getNextPanelFromQueue(physicalStationId),
          estimatedWaitTime: this.calculateWaitTime(physicalStationId)
        };
      }
      
      const completedQuery = `
        SELECT COUNT(DISTINCT i.id) as completed_count
        FROM inspections i
        WHERE i.station_id = $1 
        AND i.overall_result = true
        AND i.inspection_completed_at >= CURRENT_DATE
        AND i.inspection_completed_at < CURRENT_DATE + INTERVAL '1 day'
      `;
      const result = await this._safeQuery(completedQuery, [numericStationId]);
      completedCount = parseInt(result.rows[0]?.completed_count || 0);
      
      console.log('[QUEUE DEBUG] Completed count for station:', { 
        physicalStationId, 
        numericStationId, 
        completedCount 
      });
      
      // Query for failed panels at this station today
      const failedQuery = `
        SELECT COUNT(DISTINCT i.id) as failed_count
        FROM inspections i
        WHERE i.station_id = $1 
        AND i.overall_result = false
        AND i.inspection_completed_at >= CURRENT_DATE
        AND i.inspection_completed_at < CURRENT_DATE + INTERVAL '1 day'
      `;
      const failedResult = await this._safeQuery(failedQuery, [numericStationId]);
      failedCount = parseInt(failedResult.rows[0]?.failed_count || 0);
      
      console.log('[QUEUE DEBUG] Failed count for station:', { 
        physicalStationId, 
        numericStationId, 
        failedCount 
      });
    } catch (err) {
      console.error('[QUEUE ERROR] Failed to get counts for station:', { 
        stationId: physicalStationId, 
        numericStationId,
        error: err.message,
        stack: err.stack 
      });
      logger.warn('Failed to get counts for station', { 
        stationId: physicalStationId, 
        error: err.message 
      });
    }
    
      const shouldHideInProgress = stationNumber && stationNumber >= 1 && stationNumber <= 4;
      const inProgressQueue = shouldHideInProgress ? [] : reworkQueue;

      return {
      stationId: physicalStationId,
      pending: normalQueue,
        inProgress: inProgressQueue,
      completed: completedCount,
      failed: failedCount,
      normalQueueLength: normalQueue.length,
        reworkQueueLength: inProgressQueue.length,
        totalQueueLength: normalQueue.length + inProgressQueue.length,
      nextPanel: this.getNextPanelFromQueue(physicalStationId),
      estimatedWaitTime: this.calculateWaitTime(physicalStationId)
    };
  }

  /**
   * Calculate workflow progress percentage
   * @param {string} currentState - Current workflow state
   * @returns {number} Progress percentage (0-100)
   */
  calculateProgress(currentState) {
    const progressStates = [
      WORKFLOW_STATES.SCANNED,
      WORKFLOW_STATES.ASSEMBLY_EL,
      WORKFLOW_STATES.FRAMING,
      WORKFLOW_STATES.JUNCTION_BOX,
      WORKFLOW_STATES.PERFORMANCE_FINAL,
      WORKFLOW_STATES.COMPLETED
    ];

    const currentIndex = progressStates.indexOf(currentState);
    if (currentIndex === -1) return 0;
    
    return Math.round((currentIndex / (progressStates.length - 1)) * 100);
  }

  /**
   * Calculate estimated wait time for station
   * @param {string} physicalStationId - Physical station ID
   * @returns {number} Estimated wait time in minutes
   */
  calculateWaitTime(physicalStationId) {
    const normalQueue = this.stationQueues.get(physicalStationId) || [];
    const reworkQueue = this.reworkQueue.get(physicalStationId) || [];
    const totalQueueLength = normalQueue.length + reworkQueue.length;
    const averageProcessingTime = 5; // minutes per panel
    return totalQueueLength * averageProcessingTime;
  }

  /**
   * Calculate duration between timestamps
   * @param {string} startTime - Start timestamp
   * @param {string} endTime - End timestamp
   * @returns {number} Duration in minutes
   */
  calculateDuration(startTime, endTime) {
    const start = new Date(startTime);
    const end = new Date(endTime);
    return Math.round((end - start) / (1000 * 60));
  }

  /**
   * Update workflow state
   * @param {string} panelId - Panel identifier
   * @param {Object} updates - State updates
   */
  updateWorkflowState(panelId, updates) {
    const workflow = this.activeWorkflows.get(panelId);
    if (!workflow) return;

    const updatedWorkflow = { ...workflow, ...updates };
    this.activeWorkflows.set(panelId, updatedWorkflow);

    // Add to history
    const historyEntry = {
      timestamp: new Date().toISOString(),
      action: 'STATE_UPDATE',
      fromState: workflow.currentState,
      toState: updates.currentState || workflow.currentState,
      details: updates
    };

    this.workflowHistory.get(panelId).push(historyEntry);
  }

  /**
   * Get workflow state for panel
   * @param {string} panelId - Panel identifier
   * @returns {Object|null} Workflow state
   */
  getWorkflowState(panelId) {
    return this.activeWorkflows.get(panelId) || null;
  }

  /**
   * Get workflow history for panel
   * @param {string} panelId - Panel identifier
   * @returns {Array} Workflow history
   */
  getWorkflowHistory(panelId) {
    return this.workflowHistory.get(panelId) || [];
  }

  /**
   * Get all active workflows
   * @returns {Array} All active workflows
   */
  getAllActiveWorkflows() {
    return Array.from(this.activeWorkflows.values());
  }

  /**
   * Get workflows by station
   * @param {string} physicalStationId - Physical station ID
   * @returns {Array} Workflows at station
   */
  getWorkflowsByStation(physicalStationId) {
    return Array.from(this.activeWorkflows.values())
      .filter(workflow => workflow.currentStation === physicalStationId);
  }

  /**
   * Get service status
   * @returns {Object} Service status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      activeWorkflows: this.activeWorkflows.size,
      totalQueues: this.stationQueues.size,
      timestamp: new Date()
    };
  }
}

// Create and export singleton instance
const workflowRoutingService = new WorkflowRoutingService();
export default workflowRoutingService;
export { workflowRoutingService };
