/**
 * Rework Management Routes
 * API endpoints for rework operations, queue management, and analytics
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import { workflowRoutingService } from '../services/workflowRoutingService.js';
import { failureClassificationService } from '../services/failureClassificationService.js';
import { reEntryEngine } from '../services/reEntryEngine.js';
import { processCycleTracker } from '../services/processCycleTracker.js';
import { reworkActionLogger } from '../services/reworkActionLogger.js';

const router = express.Router();
const logger = new ManufacturingLogger('ReworkRoutes');

/**
 * GET /api/v1/rework/finalized-panels
 * Get panels marked as F (Failed) or B (Buyback) for admin review
 */
router.get('/finalized-panels', authenticateToken, authorizeRole(['SYSTEM_ADMIN', 'SUPERVISOR']), asyncHandler(async (req, res) => {
  try {
    logger.info('GET /rework/finalized-panels', { userId: req.user?.id });

    const {
      decision, // 'F' or 'B' or both
      limit = 100,
      offset = 0
    } = req.query;

    const { databaseManager } = await import('../config/database.js');
    const db = databaseManager;
    const client = await db.getClient();

    try {
      let whereConditions = ['rq.supervisor_decision IN (\'F\', \'B\')'];
      const params = [];
      let paramIndex = 1;

      if (decision) {
        const decisions = Array.isArray(decision) ? decision : decision.split(',');
        const validDecisions = decisions.filter(d => ['F', 'B'].includes(d));
        if (validDecisions.length > 0) {
          whereConditions.push(`rq.supervisor_decision = ANY($${paramIndex})`);
          params.push(validDecisions);
          paramIndex++;
        }
      }

      const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

      const query = `
        SELECT 
          p.id as panel_id,
          p.barcode,
          p.panel_type,
          p.status,
          p.quality_notes,
          p.created_at as panel_created_at,
          rq.supervisor_decision,
          rq.supervisor_notes,
          rq.supervisor_decided_at,
          rq.supervisor_decided_by,
          rq.failure_reason_code,
          rq.failure_category,
          rq.severity,
          rq.priority,
          rq.queued_at,
          fr.description as failure_description,
          s.name as failure_station_name,
          s.station_number as failure_station_number,
          supervisor.username as supervisor_name,
          mo.order_number as mo_order_number
        FROM rework_queue rq
        JOIN panels p ON rq.panel_id = p.id
        LEFT JOIN failure_reasons fr ON rq.failure_reason_code = fr.code
        LEFT JOIN stations s ON rq.failure_station_id = s.id
        LEFT JOIN users supervisor ON rq.supervisor_decided_by = supervisor.id
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        ${whereClause}
        ORDER BY rq.supervisor_decided_at DESC NULLS LAST, rq.queued_at DESC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `;
      params.push(parseInt(limit), parseInt(offset));

      const result = await client.query(query, params);
      client.release();

      // Get total count
      const countQuery = `
        SELECT COUNT(*) as total
        FROM rework_queue rq
        ${whereClause}
      `;
      const countParams = params.slice(0, -2); // Remove limit and offset
      const countResult = await client.query(countQuery, countParams);
      const total = parseInt(countResult.rows[0].total);

      logger.info('Fetched finalized panels', { 
        count: result.rows.length, 
        total,
        decision: decision || 'all'
      });

      return res.json({
        success: true,
        data: result.rows,
        pagination: {
          total,
          limit: parseInt(limit),
          offset: parseInt(offset),
          hasMore: (parseInt(offset) + result.rows.length) < total
        }
      });

    } catch (dbError) {
      client.release();
      throw dbError;
    }

  } catch (error) {
    logger.error('Error fetching finalized panels', { error: error.message });
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch finalized panels',
      code: 'FETCH_ERROR',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * GET /api/v1/rework/queue
 * Get rework queue with filtering and pagination
 */
router.get('/queue', authenticateToken, asyncHandler(async (req, res) => {
  try {
    logger.info('GET /rework/queue', { userId: req.user?.id });

    const {
      status,
      category,
      priority,
      line,
      limit = 50,
      offset = 0
    } = req.query;

    // Parse status array if provided as comma-separated string
    const statusArray = status ? 
      (Array.isArray(status) ? status : status.split(',')) : 
      ['QUEUED', 'ASSIGNED', 'IN_PROGRESS'];

    const filters = {
      status: statusArray,
      category: category || null,
      priority: priority ? parseInt(priority) : null,
      line: line || null,
      limit: parseInt(limit),
      offset: parseInt(offset)
    };

    const queue = await workflowRoutingService.getReworkQueue(filters);

    res.json({
      success: true,
      data: queue,
      metadata: {
        count: queue.length,
        limit: filters.limit,
        offset: filters.offset,
        filters: {
          status: statusArray,
          category,
          priority,
          line
        }
      }
    });
  } catch (error) {
    logger.error('Error fetching rework queue', { error: error.message, stack: error.stack });
    
    // Return empty queue on error
    res.json({
      success: true,
      data: [],
      metadata: {
        count: 0,
        error: 'Failed to load rework queue'
      }
    });
  }
}));

/**
 * GET /api/v1/rework/queue/:panelId
 * Get specific panel's rework queue entry
 */
router.get('/queue/:panelId', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;
  
  logger.info('GET /rework/queue/:panelId', { panelId, userId: req.user?.id });

  const { databaseManager } = await import('../config/database.js');
  const db = databaseManager;
  const client = await db.getClient();

  try {
    const query = `
      SELECT 
        rq.*,
        p.barcode,
        p.panel_type,
        p.line_assignment,
        fr.description as failure_description,
        s.name as failure_station_name,
        s.station_number as failure_station_number,
        rs.name as rework_station_name,
        u.username as assigned_operator_name,
        supervisor.username as supervisor_name,
        EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - rq.queued_at)) / 3600 as hours_in_queue
      FROM rework_queue rq
      JOIN panels p ON rq.panel_id = p.id
      JOIN failure_reasons fr ON rq.failure_reason_code = fr.code
      JOIN stations s ON rq.failure_station_id = s.id
      LEFT JOIN stations rs ON rq.rework_station_id = rs.id
      LEFT JOIN users u ON rq.assigned_to_operator_id = u.id
      LEFT JOIN users supervisor ON rq.supervisor_decided_by = supervisor.id
      WHERE rq.panel_id = $1
      ORDER BY rq.created_at DESC
      LIMIT 1
    `;

    const result = await client.query(query, [panelId]);
    client.release();

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Rework queue entry not found',
        code: 'NOT_FOUND'
      });
    }

    const entry = result.rows[0];

    // Parse JSONB fields
    if (entry.operator_failure_checklist && typeof entry.operator_failure_checklist === 'string') {
      try {
        entry.operator_failure_checklist = JSON.parse(entry.operator_failure_checklist);
      } catch (e) {
        entry.operator_failure_checklist = [];
      }
    }
    if (entry.supervisor_failure_checklist && typeof entry.supervisor_failure_checklist === 'string') {
      try {
        entry.supervisor_failure_checklist = JSON.parse(entry.supervisor_failure_checklist);
      } catch (e) {
        entry.supervisor_failure_checklist = null;
      }
    }

    res.json({
      success: true,
      data: entry
    });
  } catch (error) {
    client.release();
    logger.error('Error fetching rework queue entry', { panelId, error: error.message });
    throw error;
  }
}));

/**
 * POST /api/v1/rework/assign
 * Assign panel from rework queue to operator
 */
router.post('/assign', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId, operatorId, reworkStationId } = req.body;

  logger.info('POST /rework/assign', { 
    panelId, 
    operatorId, 
    reworkStationId,
    requestedBy: req.user?.id 
  });

  // Validate required fields
  if (!panelId || !operatorId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields: panelId, operatorId',
      code: 'MISSING_FIELDS'
    });
  }

  const result = await workflowRoutingService.assignPanelToReworkStation(
    panelId,
    operatorId,
    reworkStationId || null
  );

  res.json({
    success: true,
    data: result,
    message: 'Panel assigned to rework station successfully'
  });
}));

/**
 * POST /api/v1/rework/:panelId/action
 * Log a rework action
 */
router.post('/:panelId/action', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;
  const { 
    actionType, 
    description, 
    rootCauseAnalysis,
    partsUsed = [],
    beforePhotos = [],
    afterPhotos = [],
    stationId,
    workInstructions,
    workOrderRef
  } = req.body;

  logger.info('POST /rework/:panelId/action', { 
    panelId, 
    actionType,
    userId: req.user?.id 
  });

  // Validate required fields
  if (!actionType || !description) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields: actionType, description',
      code: 'MISSING_FIELDS'
    });
  }

  // Get current cycle and rework queue entry
  const currentCycle = await processCycleTracker.getCurrentCycle(panelId);
  
  if (!currentCycle) {
    return res.status(400).json({
      success: false,
      error: 'No active cycle found for panel',
      code: 'NO_ACTIVE_CYCLE'
    });
  }

  // Get rework queue entry
  const queue = await workflowRoutingService.getReworkQueue({
    status: ['ASSIGNED', 'IN_PROGRESS'],
    limit: 100
  });
  
  const reworkEntry = queue.find(item => item.panel_id === panelId);
  
  if (!reworkEntry) {
    return res.status(400).json({
      success: false,
      error: 'No active rework entry found',
      code: 'NO_ACTIVE_REWORK'
    });
  }

  // Log the action
  const action = await reworkActionLogger.logReworkAction(
    currentCycle.id,
    reworkEntry.id,
    {
      actionType,
      description,
      rootCauseAnalysis,
      performedBy: req.user.id,
      stationId: stationId || reworkEntry.rework_station_id,
      workInstructions,
      workOrderRef,
      partsUsed: [],
      beforePhotos: [],
      afterPhotos: []
    }
  );

  // Record parts if provided
  if (partsUsed.length > 0) {
    await reworkActionLogger.recordPartsUsed(action.id, partsUsed);
  }

  // Attach photos if provided
  if (beforePhotos.length > 0 || afterPhotos.length > 0) {
    await reworkActionLogger.attachPhotos(action.id, {
      beforePhotos,
      afterPhotos
    });
  }

  res.json({
    success: true,
    data: { actionId: action.id },
    message: 'Rework action logged successfully'
  });
}));

/**
 * POST /api/v1/rework/:panelId/complete
 * Complete rework with QC verification
 */
router.post('/:panelId/complete', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;
  const { outcome, notes, photos = [] } = req.body;

  logger.info('POST /rework/:panelId/complete', { 
    panelId, 
    outcome,
    userId: req.user?.id 
  });

  // Validate outcome
  if (!outcome || !['PASS', 'FAIL'].includes(outcome)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid outcome. Must be PASS or FAIL',
      code: 'INVALID_OUTCOME'
    });
  }

  const result = await workflowRoutingService.completeRework(
    panelId,
    [], // rework actions already logged separately
    outcome,
    {
      verifiedBy: req.user.id,
      notes
    }
  );

  res.json({
    success: true,
    data: result,
    message: outcome === 'PASS' 
      ? 'Rework completed and panel re-routed'
      : 'Rework QC failed, additional work required'
  });
}));

/**
 * POST /api/v1/rework/:panelId/decision
 * Admin decision for rework panel: F (Failed - Final) or B (Back to Line)
 */
router.post('/:panelId/decision', authenticateToken, authorizeRole(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']), 
  asyncHandler(async (req, res) => {
    const { panelId } = req.params;
    const { decision, decidedBy, notes, supervisorNotes, supervisorChecklist } = req.body;

    logger.info('POST /rework/:panelId/decision', { 
      panelId, 
      decision,
      decidedBy,
      userId: req.user?.id 
    });

    // Validate decision - F (Fail), B (Buyback), R (Rework), L (Back in line)
    if (!decision || !['F', 'B', 'R', 'L'].includes(decision)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid decision. Must be F (Fail), B (Buyback), R (Rework), or L (Back in line)',
        code: 'INVALID_DECISION'
      });
    }

    const { databaseManager } = await import('../config/database.js');
    const db = databaseManager;
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');

      // Get panel and rework queue entry
      const panelQuery = `
        SELECT p.id, p.barcode, p.status, p.line_assignment, p.current_station_id
        FROM panels p
        WHERE p.id = $1
      `;
      const panelResult = await client.query(panelQuery, [panelId]);

      if (panelResult.rows.length === 0) {
        await client.query('ROLLBACK');
        client.release();
        return res.status(404).json({
          success: false,
          error: 'Panel not found',
          code: 'PANEL_NOT_FOUND'
        });
      }

      const panel = panelResult.rows[0];

      // Get rework queue entry with operator selections
      const reworkQuery = `
        SELECT 
          rq.id,
          rq.failure_station_id,
          rq.re_entry_station_id,
          rq.status,
          rq.operator_failure_type,
          rq.operator_jbox_option,
          rq.operator_grid_location,
          rq.operator_failure_checklist,
          rq.operator_notes,
          s.station_number,
          s.line
        FROM rework_queue rq
        LEFT JOIN stations s ON rq.failure_station_id = s.id
        WHERE rq.panel_id = $1
        ORDER BY rq.created_at DESC
        LIMIT 1
      `;
      const reworkResult = await client.query(reworkQuery, [panelId]);

      let reworkEntry;
      
      if (reworkResult.rows.length === 0) {
        // If no rework queue entry exists and decision is 'R', create one
        if (decision === 'R') {
          // Get a default failure reason code (use a generic one)
          const defaultFailureReasonQuery = `
            SELECT code, category, severity
            FROM failure_reasons
            WHERE category = 'COSMETIC'
            LIMIT 1
          `;
          const failureReasonResult = await client.query(defaultFailureReasonQuery);
          
          if (failureReasonResult.rows.length === 0) {
            await client.query('ROLLBACK');
            client.release();
            return res.status(500).json({
              success: false,
              error: 'No failure reasons configured in system',
              code: 'NO_FAILURE_REASONS'
            });
          }

          const defaultFailureReason = failureReasonResult.rows[0];
          
          // Use panel's current station as failure station, or get first station if none
          let failureStationId = panel.current_station_id;
          if (!failureStationId) {
            const stationQuery = `
              SELECT id FROM stations
              WHERE line = $1
              ORDER BY station_number ASC
              LIMIT 1
            `;
            const stationResult = await client.query(stationQuery, [
              panel.line_assignment === 'LINE_2' ? 2 : 1
            ]);
            if (stationResult.rows.length > 0) {
              failureStationId = stationResult.rows[0].id;
            } else {
              await client.query('ROLLBACK');
              client.release();
              return res.status(404).json({
                success: false,
                error: 'No station found for panel line',
                code: 'STATION_NOT_FOUND'
              });
            }
          }

          // Create rework queue entry
          const createReworkQuery = `
            INSERT INTO rework_queue (
              panel_id,
              failure_station_id,
              failure_reason_code,
              failure_category,
              severity,
              priority,
              status,
              failure_notes,
              supervisor_notes,
              supervisor_failure_checklist
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING id, failure_station_id, re_entry_station_id, operator_failure_checklist
          `;
          
          const createResult = await client.query(createReworkQuery, [
            panelId,
            failureStationId,
            defaultFailureReason.code,
            defaultFailureReason.category,
            defaultFailureReason.severity,
            5, // Default priority
            'QUEUED',
            supervisorNotes || notes || 'Submitted to rework by supervisor',
            supervisorNotes || notes || 'Submitted to rework by supervisor',
            supervisorChecklist ? JSON.stringify(supervisorChecklist) : null
          ]);

          reworkEntry = {
            id: createResult.rows[0].id,
            failure_station_id: createResult.rows[0].failure_station_id,
            re_entry_station_id: createResult.rows[0].re_entry_station_id,
            operator_failure_checklist: createResult.rows[0].operator_failure_checklist
          };
        } else {
          // For other decisions, require existing entry
          await client.query('ROLLBACK');
          client.release();
          return res.status(404).json({
            success: false,
            error: 'No rework queue entry found for this panel',
            code: 'REWORK_ENTRY_NOT_FOUND'
          });
        }
      } else {
        reworkEntry = reworkResult.rows[0];
      }

      if (decision === 'F') {
        // Mark panel as final failure
        // Note: quality_notes is required by check_failed_panel_documentation constraint
        const qualityNotes = supervisorNotes || notes || 'Marked as final failure by supervisor';
        await client.query(`
          UPDATE panels 
          SET status = 'FAILED', 
              quality_notes = $2,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `, [panelId, qualityNotes]);

        // Update rework queue entry status with supervisor decision
        await client.query(`
          UPDATE rework_queue
          SET status = 'FINAL_FAILED',
              supervisor_decision = 'F',
              supervisor_decided_by = $1,
              supervisor_notes = $2,
              supervisor_failure_checklist = $3,
              supervisor_decided_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $4
        `, [
          req.user?.id || null,
          supervisorNotes || notes || 'Marked as final failure by supervisor',
          supervisorChecklist ? JSON.stringify(supervisorChecklist) : reworkEntry.operator_failure_checklist,
          reworkEntry.id
        ]);

        await client.query('COMMIT');
        client.release();

        logger.info('Panel marked as final failure', { panelId, decidedBy });

        return res.json({
          success: true,
          data: {
            panelId,
            decision: 'F',
            status: 'FAILED',
            message: 'Panel marked as final failure'
          }
        });

      } else if (decision === 'B') {
        // B = Buyback - Mark as buyback and route to completed/quarantine
        // Note: quality_notes is required by check_failed_panel_documentation constraint
        const qualityNotes = supervisorNotes || notes || 'Marked as buyback by supervisor';
        await client.query(`
          UPDATE panels 
          SET status = 'FAILED', 
              quality_notes = $2,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `, [panelId, qualityNotes]);

        await client.query(`
          UPDATE rework_queue
          SET status = 'BUYBACK',
              supervisor_decision = 'B',
              supervisor_decided_by = $1,
              supervisor_notes = $2,
              supervisor_failure_checklist = $3,
              supervisor_decided_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $4
        `, [
          req.user?.id || null,
          supervisorNotes || notes || 'Marked as buyback by supervisor',
          supervisorChecklist ? JSON.stringify(supervisorChecklist) : reworkEntry.operator_failure_checklist,
          reworkEntry.id
        ]);

        await client.query('COMMIT');
        client.release();

        logger.info('Panel marked as buyback', { panelId, decidedBy });

        return res.json({
          success: true,
          data: {
            panelId,
            decision: 'B',
            status: 'BUYBACK',
            message: 'Panel marked as buyback'
          }
        });

      } else if (decision === 'R') {
        // R = Rework - Route to rework station
        // Find rework station (distinct from assembly stations)
        const reworkStationQuery = `
          SELECT id, station_number, name, line
          FROM stations
          WHERE station_type = 'REWORK'
          AND line = $1
          LIMIT 1
        `;
        const reworkStationResult = await client.query(reworkStationQuery, [
          panel.line_assignment === 'LINE_2' ? 2 : 1
        ]);

        if (reworkStationResult.rows.length === 0) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(404).json({
            success: false,
            error: 'Rework station not found for this line',
            code: 'REWORK_STATION_NOT_FOUND'
          });
        }

        const reworkStation = reworkStationResult.rows[0];

        // Update panel status
        await client.query(`
          UPDATE panels 
          SET status = 'REWORK',
              current_station_id = $1,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `, [reworkStation.id, panelId]);

        // Update rework queue entry
        await client.query(`
          UPDATE rework_queue
          SET status = 'REWORK',
              supervisor_decision = 'R',
              supervisor_decided_by = $1,
              supervisor_notes = $2,
              supervisor_failure_checklist = $3,
              rework_station_id = $4,
              supervisor_decided_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $5
        `, [
          req.user?.id || null,
          supervisorNotes || notes || 'Sent to rework station by supervisor',
          supervisorChecklist ? JSON.stringify(supervisorChecklist) : reworkEntry.operator_failure_checklist,
          reworkStation.id,
          reworkEntry.id
        ]);

        await client.query('COMMIT');
        client.release();

        logger.info('Panel routed to rework station', { 
          panelId, 
          reworkStationId: reworkStation.id,
          decidedBy 
        });

        return res.json({
          success: true,
          data: {
            panelId,
            decision: 'R',
            status: 'REWORK',
            reworkStationId: reworkStation.id,
            reworkStationName: reworkStation.name,
            message: `Panel routed to rework station: ${reworkStation.name}`
          }
        });

      } else if (decision === 'L') {
        // L = Back in line - Route panel back to the original failure station (or re-entry station if available)
        const targetStationId = reworkEntry.re_entry_station_id || reworkEntry.failure_station_id;
        
        if (!targetStationId) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(400).json({
            success: false,
            error: 'Cannot determine target station for re-entry',
            code: 'TARGET_STATION_UNKNOWN'
          });
        }

        // Get station details
        const stationQuery = `
          SELECT id, station_number, line, name
          FROM stations
          WHERE id = $1
        `;
        const stationResult = await client.query(stationQuery, [targetStationId]);

        if (stationResult.rows.length === 0) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(404).json({
            success: false,
            error: 'Target station not found',
            code: 'STATION_NOT_FOUND'
          });
        }

        const targetStation = stationResult.rows[0];
        const line = panel.line_assignment || (targetStation.line === 2 ? 'LINE_2' : 'LINE_1');
        const stationIdString = `STATION_${targetStation.station_number}`;

        // Update panel status and current_station_id
        await client.query(`
          UPDATE panels 
          SET status = 'IN_PROGRESS',
              current_station_id = $1,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `, [targetStationId, panelId]);

        // Update rework queue entry
        await client.query(`
          UPDATE rework_queue
          SET status = 'INVESTIGATION',
              supervisor_decision = 'L',
              supervisor_decided_by = $1,
              supervisor_notes = $2,
              supervisor_failure_checklist = $3,
              supervisor_decided_at = CURRENT_TIMESTAMP,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $4
        `, [
          req.user?.id || null,
          supervisorNotes || notes || 'Sent back to line for investigation',
          supervisorChecklist ? JSON.stringify(supervisorChecklist) : reworkEntry.operator_failure_checklist,
          reworkEntry.id
        ]);

        await client.query('COMMIT');
        client.release();

        // Route panel to station using workflow routing service
        try {
          await workflowRoutingService.routeToStation(
            panelId,
            stationIdString,
            line,
            'REWORK_BACK_TO_LINE'
          );
        } catch (routingError) {
          logger.warn('Failed to route panel via workflow service', {
            panelId,
            error: routingError.message
          });
          // Don't fail the request if routing service fails - database update already succeeded
        }

        logger.info('Panel sent back to line', { 
          panelId, 
          targetStationId: targetStation.id,
          stationNumber: targetStation.station_number,
          line,
          decidedBy 
        });

        return res.json({
          success: true,
          data: {
            panelId,
            decision: 'B',
            status: 'IN_PROGRESS',
            reEntryStationId: targetStation.id,
            reEntryStationNumber: targetStation.station_number,
            reEntryStationName: targetStation.name,
            line,
            message: `Panel sent back to line at Station ${targetStation.station_number}`
          }
        });
      }

    } catch (error) {
      // Rollback transaction if it was started
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        logger.warn('Failed to rollback transaction', { error: rollbackError.message });
      } finally {
        client.release();
      }

      logger.error('Error processing rework decision', {
        panelId,
        decision,
        error: error.message,
        stack: error.stack
      });

      return res.status(500).json({
        success: false,
        error: 'Failed to process rework decision',
        code: 'DECISION_PROCESSING_ERROR',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  })
);

/**
 * GET /api/v1/rework/:panelId/history
 * Get complete rework history for a panel
 */
router.get('/:panelId/history', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;

  logger.info('GET /rework/:panelId/history', { panelId, userId: req.user?.id });

  // Get full process history
  const history = await processCycleTracker.getFullHistory(panelId);

  // Get all rework actions
  const actions = await reworkActionLogger.getReworkActionsByPanel(panelId);

  // Get cost analysis
  const costAnalysis = await reworkActionLogger.getReworkCostAnalysis(panelId);

  res.json({
    success: true,
    data: {
      panel: history.panel,
      cycles: history.cycles,
      summary: history.summary,
      actions,
      costAnalysis
    }
  });
}));

/**
 * GET /api/v1/rework/stats
 * Get rework statistics and analytics
 */
router.get('/stats', authenticateToken, authorizeRole(['QC_MANAGER', 'SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']), 
  asyncHandler(async (req, res) => {
    logger.info('GET /rework/stats', { userId: req.user?.id });

    const {
      startDate,
      endDate,
      line,
      category
    } = req.query;

    try {
      // Get failure statistics
      const failureStats = await failureClassificationService.getFailureStatistics();

      // Get cycle statistics
      const cycleStats = await processCycleTracker.getCycleStatistics({
        startDate: startDate || null,
        endDate: endDate || null,
        cycleType: 'REWORK'
      });

      // Get action statistics
      const actionStats = await reworkActionLogger.getActionStatistics({
        startDate: startDate || null,
        endDate: endDate || null
      });

      // Get re-entry statistics
      const reEntryStats = await reEntryEngine.getReEntryStatistics();

      // Get current queue metrics
      const queueMetrics = await workflowRoutingService.getReworkQueue({
        status: ['QUEUED', 'ASSIGNED', 'IN_PROGRESS'],
        line: line || null,
        limit: 1000
      });

      const stats = {
        failure: {
          byCategory: failureStats,
          total: failureStats.reduce((sum, s) => sum + parseInt(s.count), 0)
        },
        cycles: {
          statistics: cycleStats.statistics,
          filters: cycleStats.filters
        },
        actions: {
          statistics: actionStats.statistics,
          total: actionStats.statistics.reduce((sum, s) => sum + parseInt(s.count), 0)
        },
        reEntry: reEntryStats,
        currentQueue: {
          total: queueMetrics.length,
          byPriority: {
            high: queueMetrics.filter(q => q.priority >= 8).length,
            medium: queueMetrics.filter(q => q.priority >= 4 && q.priority < 8).length,
            low: queueMetrics.filter(q => q.priority < 4).length
          },
          byCategory: category ? queueMetrics.length : {
            COSMETIC: queueMetrics.filter(q => q.failure_category === 'COSMETIC').length,
            FUNCTIONAL: queueMetrics.filter(q => q.failure_category === 'FUNCTIONAL').length,
            ELECTRICAL: queueMetrics.filter(q => q.failure_category === 'ELECTRICAL').length,
            STRUCTURAL: queueMetrics.filter(q => q.failure_category === 'STRUCTURAL').length
          }
        }
      };

      res.json({
        success: true,
        data: stats,
        metadata: {
          generated: new Date().toISOString(),
          dateRange: { startDate, endDate },
          filters: { line, category }
        }
      });
    } catch (error) {
      logger.error('Error fetching rework stats', { 
        error: error.message, 
        stack: error.stack,
        userId: req.user?.id 
      });
      
      // Return empty stats on error instead of crashing
      res.json({
        success: true,
        data: {
          failure: { byCategory: [], total: 0 },
          cycles: { statistics: [], filters: {} },
          actions: { statistics: [], total: 0 },
          reEntry: {},
          currentQueue: {
            total: 0,
            byPriority: { high: 0, medium: 0, low: 0 },
            byCategory: { COSMETIC: 0, FUNCTIONAL: 0, ELECTRICAL: 0, STRUCTURAL: 0 }
          }
        },
        metadata: {
          generated: new Date().toISOString(),
          dateRange: { startDate, endDate },
          filters: { line, category },
          error: 'Failed to load statistics'
        }
      });
    }
  })
);

/**
 * POST /api/v1/rework/:panelId/quarantine
 * Move panel to quarantine
 */
router.post('/:panelId/quarantine', 
  authenticateToken, 
  authorizeRole(['QC_MANAGER', 'SYSTEM_ADMIN']),
  asyncHandler(async (req, res) => {
    const { panelId } = req.params;
    const { reason, notes } = req.body;

    logger.info('POST /rework/:panelId/quarantine', { 
      panelId, 
      reason,
      userId: req.user?.id 
    });

    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Quarantine reason is required',
        code: 'MISSING_REASON'
      });
    }

    const result = await reEntryEngine.escalateToQuarantine(panelId, reason);

    res.json({
      success: true,
      data: result,
      message: 'Panel quarantined successfully'
    });
  })
);

/**
 * DELETE /api/v1/rework/queue/:panelId
 * Cancel rework for a panel (admin only)
 */
router.delete('/queue/:panelId',
  authenticateToken,
  authorizeRole(['QC_MANAGER', 'SYSTEM_ADMIN']),
  asyncHandler(async (req, res) => {
    const { panelId } = req.params;
    const { reason } = req.body;

    logger.info('DELETE /rework/queue/:panelId', { 
      panelId,
      reason,
      userId: req.user?.id 
    });

    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Cancellation reason is required',
        code: 'MISSING_REASON'
      });
    }

    const result = await workflowRoutingService.cancelRework(
      panelId,
      reason,
      req.user.id
    );

    res.json({
      success: true,
      data: result,
      message: 'Rework cancelled successfully'
    });
  })
);

/**
 * GET /api/v1/rework/failure-codes
 * Get all failure reason codes
 */
router.get('/failure-codes', authenticateToken, asyncHandler(async (req, res) => {
  logger.info('GET /rework/failure-codes', { userId: req.user?.id });

  const { category } = req.query;

  const failureCodes = category 
    ? await failureClassificationService.getFailuresByCategory(category)
    : await failureClassificationService.getFailureReasons();

  res.json({
    success: true,
    data: failureCodes,
    metadata: {
      count: failureCodes.length,
      category: category || 'all'
    }
  });
}));

/**
 * GET /api/v1/rework/:panelId/actions
 * Get all rework actions for a panel
 */
router.get('/:panelId/actions', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;

  logger.info('GET /rework/:panelId/actions', { panelId, userId: req.user?.id });

  const actions = await reworkActionLogger.getReworkActionsByPanel(panelId);

  res.json({
    success: true,
    data: actions,
    metadata: {
      count: actions.length
    }
  });
}));

/**
 * POST /api/v1/rework/:panelId/verify-action
 * Verify a rework action (QC)
 */
router.post('/:panelId/verify-action', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;
  const { actionId, result, notes, effectivenessRating } = req.body;

  logger.info('POST /rework/:panelId/verify-action', { 
    panelId,
    actionId,
    result,
    userId: req.user?.id 
  });

  if (!actionId || !result) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields: actionId, result',
      code: 'MISSING_FIELDS'
    });
  }

  const verifiedAction = await reworkActionLogger.verifyReworkAction(
    actionId,
    result,
    {
      verifiedBy: req.user.id,
      notes,
      effectivenessRating: effectivenessRating || null
    }
  );

  res.json({
    success: true,
    data: verifiedAction,
    message: 'Action verified successfully'
  });
}));

/**
 * GET /api/v1/rework/:panelId/cost-analysis
 * Get cost analysis for a panel's rework
 */
router.get('/:panelId/cost-analysis', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;

  logger.info('GET /rework/:panelId/cost-analysis', { 
    panelId,
    userId: req.user?.id 
  });

  const costAnalysis = await reworkActionLogger.getReworkCostAnalysis(panelId);

  res.json({
    success: true,
    data: costAnalysis
  });
}));

/**
 * POST /api/v1/rework/:panelId/start-rework
 * Start rework work on assigned panel
 */
router.post('/:panelId/start-rework', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;

  logger.info('POST /rework/:panelId/start-rework', { 
    panelId,
    userId: req.user?.id 
  });

  // Update rework queue status to IN_PROGRESS
  const updateQuery = `
    UPDATE rework_queue
    SET status = 'IN_PROGRESS',
        rework_started_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE panel_id = $1 AND status = 'ASSIGNED'
    RETURNING id, panel_id
  `;

  const { databaseManager } = await import('../config/database.js');
  const result = await databaseManager.query(updateQuery, [panelId]);

  if (result.rows.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Panel must be assigned before starting rework',
      code: 'NOT_ASSIGNED'
    });
  }

  res.json({
    success: true,
    data: {
      reworkQueueId: result.rows[0].id,
      startedAt: new Date().toISOString()
    },
    message: 'Rework started successfully'
  });
}));

/**
 * GET /api/v1/rework/active-cycles
 * Get all active rework cycles
 */
router.get('/active-cycles', authenticateToken, asyncHandler(async (req, res) => {
  logger.info('GET /rework/active-cycles', { userId: req.user?.id });

  const activeCycles = await processCycleTracker.getActiveCycles();
  const reworkCycles = activeCycles.filter(c => c.cycle_type === 'REWORK');

  res.json({
    success: true,
    data: reworkCycles,
    metadata: {
      count: reworkCycles.length
    }
  });
}));

/**
 * GET /api/v1/rework/:panelId/eligibility
 * Check if panel is eligible for re-entry
 */
router.get('/:panelId/eligibility', authenticateToken, asyncHandler(async (req, res) => {
  const { panelId } = req.params;
  const { targetStationId } = req.query;

  logger.info('GET /rework/:panelId/eligibility', { 
    panelId,
    targetStationId,
    userId: req.user?.id 
  });

  if (!targetStationId) {
    return res.status(400).json({
      success: false,
      error: 'targetStationId query parameter is required',
      code: 'MISSING_PARAMETER'
    });
  }

  const eligibility = await reEntryEngine.validateReEntryEligibility(
    panelId,
    parseInt(targetStationId)
  );

  res.json({
    success: true,
    data: eligibility
  });
}));

/**
 * GET /api/v1/rework/station/:stationId/checklist
 * Get validation checklist for a station
 */
router.get('/station/:stationId/checklist', authenticateToken, asyncHandler(async (req, res) => {
  const { stationId } = req.params;

  logger.info('GET /rework/station/:stationId/checklist', { 
    stationId,
    userId: req.user?.id 
  });

  const checklist = await reEntryEngine.getStationValidationChecklist(
    parseInt(stationId)
  );

  res.json({
    success: true,
    data: checklist
  });
}));

/**
 * GET /api/v1/rework/events
 * Server-Sent Events stream for real-time rework queue updates
 * @access Private (All authenticated users)
 */
router.get('/events', authenticateToken, async (req, res) => {
  const userId = req.user?.id;
  let heartbeat = null;
  let cleanupPerformed = false;

  try {
    logger.info('SSE connection established', { userId });

    // Mark this as SSE to prevent performance middleware from interfering
    res.isSSE = true;
    res.sseEnded = false;

    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
    
    // Important: Flush headers to establish connection
    if (res.flushHeaders) {
      res.flushHeaders();
    }

    const sendEvent = (event, data) => {
      if (cleanupPerformed || res.writableEnded) {
        return false;
      }
      try {
        res.write(`event: ${event}\n`);
        res.write(`data: ${JSON.stringify(data)}\n\n`);
        return true;
      } catch (writeError) {
        logger.debug('Error writing SSE event', { event, error: writeError.message });
        return false;
      }
    };

    // Heartbeat to keep connection alive (every 25 seconds)
    heartbeat = setInterval(() => {
      const sent = sendEvent('heartbeat', { timestamp: new Date().toISOString() });
      if (!sent) {
        clearInterval(heartbeat);
      }
    }, 25000);

    // Event handlers for rework events
    const onPanelReworked = (payload) => {
      logger.debug('SSE: panelReworked', payload);
      sendEvent('reworkQueued', payload);
    };

    const onReworkAssigned = (payload) => {
      logger.debug('SSE: reworkAssigned', payload);
      sendEvent('reworkAssigned', payload);
    };

    const onReworkCompleted = (payload) => {
      logger.debug('SSE: reworkCompleted', payload);
      sendEvent('reworkCompleted', payload);
    };

    const onPanelReEntered = (payload) => {
      logger.debug('SSE: panelReEntered', payload);
      sendEvent('reworkReEntered', payload);
    };

    const onPanelQuarantined = (payload) => {
      logger.debug('SSE: panelQuarantined', payload);
      sendEvent('reworkQuarantined', payload);
    };

    const onReworkCancelled = (payload) => {
      logger.debug('SSE: reworkCancelled', payload);
      sendEvent('reworkCancelled', payload);
    };

    // Cleanup function
    const cleanup = () => {
      if (cleanupPerformed) {
        return;
      }
      
      cleanupPerformed = true;
      logger.info('SSE connection cleanup', { userId });
      
      if (heartbeat) {
        clearInterval(heartbeat);
        heartbeat = null;
      }
      
      // Remove all event listeners
      try {
        workflowRoutingService.off('panelReworked', onPanelReworked);
        workflowRoutingService.off('reworkAssigned', onReworkAssigned);
        workflowRoutingService.off('reworkCompleted', onReworkCompleted);
        workflowRoutingService.off('panelReEntered', onPanelReEntered);
        workflowRoutingService.off('panelQuarantined', onPanelQuarantined);
        workflowRoutingService.off('reworkCancelled', onReworkCancelled);
      } catch (err) {
        logger.debug('Error removing event listeners', { error: err.message });
      }
      
      res.sseEnded = true;
      
      // End the response if not already ended
      try {
        if (!res.writableEnded) {
          res.end();
        }
      } catch (err) {
        logger.debug('SSE end: response already closed', { error: err.message });
      }
    };

    // Subscribe to workflowRoutingService events
    workflowRoutingService.on('panelReworked', onPanelReworked);
    workflowRoutingService.on('reworkAssigned', onReworkAssigned);
    workflowRoutingService.on('reworkCompleted', onReworkCompleted);
    workflowRoutingService.on('panelReEntered', onPanelReEntered);
    workflowRoutingService.on('panelQuarantined', onPanelQuarantined);
    workflowRoutingService.on('reworkCancelled', onReworkCancelled);

    // Send initial snapshot of current queue
    try {
      const queueSnapshot = await workflowRoutingService.getReworkQueue({
        status: ['QUEUED', 'ASSIGNED', 'IN_PROGRESS'],
        limit: 100,
        offset: 0
      });

      sendEvent('snapshot', {
        queue: queueSnapshot,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      logger.error('Error sending SSE snapshot', { error: err.message, stack: err.stack });
      // Send empty snapshot on error
      sendEvent('snapshot', {
        queue: [],
        timestamp: new Date().toISOString(),
        error: 'Failed to load initial data'
      });
    }

    // Handle client disconnect - register ONCE
    req.on('close', cleanup);
    req.on('error', cleanup);
    res.on('close', cleanup);

  } catch (error) {
    logger.error('Fatal error in SSE endpoint', { error: error.message, stack: error.stack });
    
    // Cleanup if error occurred
    if (heartbeat) {
      clearInterval(heartbeat);
    }
    
    if (!res.headersSent) {
      res.status(500).json({ error: 'SSE connection failed' });
    } else if (!res.writableEnded) {
      try {
        res.end();
      } catch (e) {
        // Ignore
      }
    }
  }
});

export default router;

