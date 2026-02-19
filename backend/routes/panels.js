// Panel tracking routes for manufacturing workflow
// API endpoints for panel lifecycle management

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { successResponse, errorResponse } from '../utils/responseUtils.js';
import { panelService, PanelServiceError } from '../services/panelService.js';
import { BarcodeError } from '../utils/barcodeProcessor.js';
import { createValidationMiddleware } from '../middleware/validation.js';
import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { normalizeBarcodeInput } from '../utils/barcodeNormalization.js';

const logger = new ManufacturingLogger();

const router = express.Router();

/**
 * @route   GET /api/v1/panels
 * @desc    Get panels with filtering and pagination
 * @access  Private (All roles)
 * @query   ?status=PENDING|IN_PROGRESS|PASSED|FAILED&line=1|2&moId=number&limit=50&offset=0&barcode=string
 */
router.get('/', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 4-5 - Panel Management
  res.status(501).json({
    success: false,
    error: 'Panel routes not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Panel listing will be implemented in Tasks 4-5',
    queryParams: {
      status: 'PENDING | IN_PROGRESS | PASSED | FAILED | REWORK (optional)',
      line: '1 or 2 (optional)',
      moId: 'Manufacturing Order ID (optional)',
      limit: 'Results per page (default: 50, max: 200)',
      offset: 'Pagination offset (default: 0)',
      barcode: 'Search by barcode pattern (optional)',
      stationId: 'Filter by current station (optional)'
    },
    expectedResponse: {
      panels: ['array of panel objects'],
      pagination: {
        total: 'number',
        limit: 'number',
        offset: 'number',
        hasMore: 'boolean'
      }
    }
  });
}));

/**
 * @route   GET /api/v1/panels/:barcode
 * @desc    Get specific panel details by barcode
 * @access  Private (All roles)
 * @param   barcode - Panel barcode (CRSYYFBPP#####)
 */
router.get('/:barcode', asyncHandler(async (req, res) => {
  const normalizedBarcode = normalizeBarcodeInput(req.params.barcode);
  
  try {
    let panel = await panelService.findByBarcode(normalizedBarcode);
    
    // If panel not found, check if it's a barcode from mo_barcodes (for draft MOs)
    if (!panel) {
      const barcodeResult = await databaseManager.query(
        `SELECT 
          mb.id,
          mb.barcode,
          mb.sequence_number,
          mb.mo_id,
          mo.order_number as mo_order_number,
          mo.status as mo_status,
          mo.panel_type,
          mo.frame_type,
          mo.backsheet_type,
          mo.label_template_id as mo_label_template_id
        FROM mo_barcodes mb
        INNER JOIN manufacturing_orders mo ON mb.mo_id = mo.id
        WHERE UPPER(TRIM(mb.barcode)) = $1 
          AND mb.deleted_at IS NULL
          AND mb.panel_id IS NULL
        LIMIT 1`,
        [normalizedBarcode]
      );
      
      if (barcodeResult.rows.length > 0) {
        const barcodeRow = barcodeResult.rows[0];
        // Create a panel-like object from barcode data
        panel = {
          id: barcodeRow.id,
          barcode: barcodeRow.barcode,
          mo_id: barcodeRow.mo_id,
          mo_order_number: barcodeRow.mo_order_number,
          mo_status: barcodeRow.mo_status,
          panel_type: barcodeRow.panel_type,
          frame_type: barcodeRow.frame_type,
          backsheet_type: barcodeRow.backsheet_type,
          mo_label_template_id: barcodeRow.mo_label_template_id,
          status: 'GENERATED',
          line_assignment: null,
          created_at: null,
          serial_number: barcodeRow.barcode,
          foundAt: new Date().toISOString(),
          hasOverrides: false,
          lineAssignment: {
            lineName: null,
            lineNumber: null
          },
          mo_default_template_id: barcodeRow.mo_label_template_id || null
        };
        
        // Determine line assignment based on panel type
        if (barcodeRow.panel_type === '450W') {
          panel.line_assignment = 'LINE_2';
          panel.lineAssignment = {
            lineName: 'LINE_2',
            lineNumber: 2
          };
        } else if (['200W', '220W', '220M6', '330W'].includes(barcodeRow.panel_type)) {
          panel.line_assignment = 'LINE_1';
          panel.lineAssignment = {
            lineName: 'LINE_1',
            lineNumber: 1
          };
        }
      }
    }
    
    if (!panel) {
      return res.status(404).json(errorResponse(
        `Panel not found with barcode: ${normalizedBarcode}`,
        'PANEL_NOT_FOUND'
      ));
    }
    
    res.json(successResponse(panel, 'Panel found'));
    
  } catch (error) {
    if (error instanceof PanelServiceError) {
      res.status(400).json(errorResponse(
        error.message,
        error.code,
        error.details
      ));
    } else {
      throw error;
    }
  }
}));

/**
 * @route   POST /api/v1/panels
 * @desc    Create new panel entry from barcode (used during initial scan)
 * @access  Private (Inspector role)
 * @body    { barcode: string, moId?: number, overrides?: object, metadata?: object }
 */
router.post('/', asyncHandler(async (req, res) => {
  const { barcode, moId, overrides = {}, metadata = {} } = req.body;
  
  if (!barcode) {
    return res.status(400).json(errorResponse(
      'Barcode is required',
      'MISSING_BARCODE'
    ));
  }
  
  try {
    // Add request metadata
    const requestMetadata = {
      ...metadata,
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      sessionId: req.sessionID
    };
    
    const result = await panelService.createPanelFromBarcode(barcode, {
      overrides,
      metadata: requestMetadata,
      moId
    });
    
    res.status(201).json(successResponse(result, 'Panel created successfully from barcode'));
    
  } catch (error) {
    if (error instanceof PanelServiceError || error instanceof BarcodeError) {
      const statusCode = error.code === 'BARCODE_DUPLICATE' ? 409 : 400;
      res.status(statusCode).json(errorResponse(
        error.message,
        error.code,
        error.details
      ));
    } else {
      throw error;
    }
  }
}));

/**
 * @route   PATCH /api/v1/panels/:barcode
 * @desc    Update panel status and details
 * @access  Private (Inspector/Supervisor role)
 * @param   barcode - Panel barcode
 * @body    { status?: string, currentStation?: number, wattage?: number, notes?: string }
 */
router.patch('/:barcode', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 5 - Station Workflow Engine
  res.status(501).json({
    success: false,
    error: 'Panel updates not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Panel updates will be implemented in Task 5',
    requestedBarcode: req.params.barcode
  });
}));

/**
 * @route   GET /api/v1/panels/:barcode/history
 * @desc    Get complete inspection history for a panel
 * @access  Private (All roles)
 * @param   barcode - Panel barcode
 */
router.get('/:barcode/history', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 5 - Station Workflow Engine
  res.status(501).json({
    success: false,
    error: 'Panel history not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Panel inspection history will be implemented in Task 5',
    requestedBarcode: req.params.barcode
  });
}));

/**
 * @route   GET /api/v1/panels/:barcode/sun-sim-history
 * @desc    Get all sun simulator test history for a panel
 * @access  Private (All roles)
 * @param   barcode - Panel barcode
 */
router.get('/:barcode/sun-sim-history', asyncHandler(async (req, res) => {
  const normalizedBarcode = normalizeBarcodeInput(req.params.barcode);
  
  try {
    const sunSimulatorService = (await import('../services/sunSimulatorService.js')).default;
    const history = await sunSimulatorService.getSunSimulatorHistory(normalizedBarcode);
    
    res.json({
      success: true,
      data: history
    });
    
  } catch (error) {
    logger.error('Failed to get sun simulator history', {
      barcode,
      normalizedBarcode,
      error: error.message
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to get sun simulator history',
      code: 'SUN_SIM_HISTORY_ERROR',
      message: error.message
    });
  }
}));

/**
 * @route   GET /api/v1/panels/:barcode/el-history
 * @desc    Get all EL test history for a panel
 * @access  Private (All roles)
 * @param   barcode - Panel barcode
 */
router.get('/:barcode/el-history', asyncHandler(async (req, res) => {
  const normalizedBarcode = normalizeBarcodeInput(req.params.barcode);
  
  try {
    const elImportService = (await import('../services/elImportService.js')).default;
    const history = await elImportService.getELHistory(normalizedBarcode);
    
    res.json({
      success: true,
      data: {
        tests: history
      }
    });
    
  } catch (error) {
    logger.error('Failed to get EL history', {
      barcode,
      normalizedBarcode,
      error: error.message
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to get EL history',
      code: 'EL_HISTORY_ERROR',
      message: error.message
    });
  }
}));

/**
 * @route   GET /api/v1/panels/:barcode/assignment
 * @desc    Get latest pallet assignment info for a panel
 * @access  Private (All roles)
 * @param   barcode - Panel barcode
 */
router.get('/:barcode/assignment', asyncHandler(async (req, res) => {
  const normalizedBarcode = normalizeBarcodeInput(req.params.barcode);

  try {
    // Find latest pallet assignment for the panel by barcode
    const query = `
      SELECT 
        pp.pallet_id,
        p2.pallet_number,
        pp.assigned_at,
        pp.position
      FROM pallet_panels pp
      JOIN panels p ON pp.panel_id = p.id
      JOIN pallets p2 ON pp.pallet_id = p2.id
      WHERE UPPER(TRIM(p.barcode)) = $1
      ORDER BY pp.assigned_at DESC NULLS LAST, pp.id DESC
      LIMIT 1
    `;

    const result = await databaseManager.query(query, [normalizedBarcode]);

    if (result.rows.length === 0) {
      // Log 404 as info (expected case when panel isn't on pallet)
      logger.info('Pallet assignment lookup - panel not found', {
        barcode,
        userId: req.user?.id || null,
        category: 'pallet_assignment',
        statusCode: 404
      });
      
      return res.status(404).json(errorResponse(
        'Panel is not assigned to any pallet',
        'NO_PALLET_ASSIGNMENT',
        { barcode: normalizedBarcode }
      ));
    }

    const row = result.rows[0];
    
    // Log successful retrieval
    logger.info('Pallet assignment retrieved', {
      barcode,
      palletId: row.pallet_id,
      palletNumber: row.pallet_number,
      userId: req.user?.id || null,
      category: 'pallet_assignment',
      statusCode: 200
    });
    
    return res.json(successResponse({
      palletId: row.pallet_id,
      palletNumber: row.pallet_number,
      assignedAt: row.assigned_at,
      position: row.position
    }, 'Pallet assignment retrieved'));
  } catch (error) {
    // Log error for tracking
    logger.error('Failed to get pallet assignment', {
      barcode,
      error: error.message,
      errorStack: error.stack,
      userId: req.user?.id || null,
      category: 'pallet_assignment',
      statusCode: 500
    });
    
    return res.status(500).json(errorResponse(
      'Failed to get pallet assignment',
      'ASSIGNMENT_LOOKUP_FAILED',
      { barcode, error: error.message }
    ));
  }
}));

/**
 * @route   POST /api/v1/panels/:barcode/rework
 * @desc    Initiate rework process for failed panel
 * @access  Private (Inspector/Supervisor role)
 * @param   barcode - Panel barcode
 * @body    { reason: string, targetStation: number, notes?: string }
 */
router.post('/:barcode/rework', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 11 - Rework Flow Management
  res.status(501).json({
    success: false,
    error: 'Rework flow not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Rework functionality will be implemented in Task 11',
    requestedBarcode: req.params.barcode
  });
}));

/**
 * @route   POST /api/v1/panels/manual
 * @desc    Create panel with complete manual specification (for damaged/missing barcodes)
 * @access  Private (Inspector role)
 * @body    { specification: object, metadata?: object }
 */
router.post('/manual', asyncHandler(async (req, res) => {
  const { specification, metadata = {} } = req.body;
  
  if (!specification) {
    return res.status(400).json(errorResponse(
      'Panel specification is required',
      'MISSING_SPECIFICATION'
    ));
  }
  
  try {
    const requestMetadata = {
      ...metadata,
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      sessionId: req.sessionID
    };
    
    const result = await panelService.createPanelManual(specification, requestMetadata);
    
    res.status(201).json(successResponse(result, 'Panel created successfully with manual specification'));
    
  } catch (error) {
    if (error instanceof PanelServiceError) {
      res.status(400).json(errorResponse(
        error.message,
        error.code,
        error.details
      ));
    } else {
      throw error;
    }
  }
}));

/**
 * @route   POST /api/v1/panels/validate-barcode
 * @desc    Validate barcode uniqueness without creating panel
 * @access  Private (All roles)
 * @body    { barcode: string }
 */
router.post('/validate-barcode', asyncHandler(async (req, res) => {
  const { barcode } = req.body;
  
  if (!barcode) {
    return res.status(400).json(errorResponse(
      'Barcode is required',
      'MISSING_BARCODE'
    ));
  }
  const normalizedBarcode = normalizeBarcodeInput(barcode);
  
  try {
    await panelService.validateBarcodeUniqueness(normalizedBarcode);
    
    res.json(successResponse(
      { barcode: normalizedBarcode, isUnique: true, validatedAt: new Date().toISOString() },
      'Barcode is unique and available'
    ));
    
  } catch (error) {
    if (error instanceof PanelServiceError && error.code === 'BARCODE_DUPLICATE') {
      res.status(409).json(errorResponse(
        error.message,
        error.code,
        error.details
      ));
    } else if (error instanceof PanelServiceError) {
      res.status(400).json(errorResponse(
        error.message,
        error.code,
        error.details
      ));
    } else {
      throw error;
    }
  }
}));

/**
 * @route   GET /api/v1/panels/statistics
 * @desc    Get panel statistics
 * @access  Private (All roles)
 * @query   ?moId=number&startDate=ISO&endDate=ISO
 */
router.get('/statistics', asyncHandler(async (req, res) => {
  const { moId, startDate, endDate } = req.query;
  
  try {
    const options = {};
    
    if (moId) {
      options.moId = parseInt(moId);
    }
    
    if (startDate && endDate) {
      options.dateRange = {
        start: startDate,
        end: endDate
      };
    }
    
    const result = await panelService.getPanelStatistics(options);
    
    res.json(successResponse(result, 'Panel statistics retrieved'));
    
  } catch (error) {
    if (error instanceof PanelServiceError) {
      res.status(400).json(errorResponse(
        error.message,
        error.code,
        error.details
      ));
    } else {
      throw error;
    }
  }
}));

/**
 * @route   POST /api/v1/panels/final-visual/audit
 * @desc    Log final visual inspection audit result (B/F grades that don't get added to pallet)
 * @access  Private (All roles)
 * @body    { barcode: string, grade: 'B'|'F', reasons: string[], notes: string }
 */
router.post('/final-visual/audit', asyncHandler(async (req, res) => {
  const { barcode, grade, reasons, notes } = req.body;
  
  if (!barcode || !grade || (grade !== 'A' && grade !== 'I')) {
    return res.status(400).json(errorResponse(
      'Barcode and valid grade (A or I) are required',
      'INVALID_REQUEST'
    ));
  }
  const normalizedBarcode = normalizeBarcodeInput(barcode);
  
  // Grade I (Investigate) - notes are optional, reasons not used
  
  // Grade A doesn't require notes or reasons, but we'll store empty values if provided
  
  try {
    // Store audit data in barcode_audit_log
    const auditData = {
      grade,
      reasons: reasons || [],
      notes: notes || '',
      timestamp: new Date().toISOString(),
      userId: req.user?.id || null
    };
    
    // Try to insert into barcode_audit_log
    const insertQuery = `
      INSERT INTO barcode_audit_log (
        barcode, 
        action, 
        action_category,
        notes, 
        metadata,
        performed_by,
        performed_at
      ) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
      RETURNING id, performed_at
    `;
    
    const result = await databaseManager.query(insertQuery, [
      normalizedBarcode,
      'FINAL_VISUAL_INSPECTION',
      'QUALITY_CONTROL',
      notes || '',
      JSON.stringify(auditData),
      req.user?.id || null
    ]);
    
    // Log successful audit creation
    logger.info('Final visual inspection audit logged', {
      barcode,
      normalizedBarcode,
      grade,
      auditId: result.rows[0].id,
      userId: req.user?.id || null,
      category: 'final_visual_inspection',
      statusCode: 200
    });
    
    res.json(successResponse({
      auditId: result.rows[0].id,
      barcode,
      grade,
      timestamp: result.rows[0].performed_at
    }, 'Final visual inspection audit logged'));
    
  } catch (error) {
    // Log error for tracking
    logger.error('Failed to log final visual inspection audit', {
      barcode,
      normalizedBarcode,
      grade,
      error: error.message,
      errorStack: error.stack,
      userId: req.user?.id || null,
      category: 'final_visual_inspection',
      statusCode: 500
    });
    
    return res.status(500).json(errorResponse(
      'Failed to log final visual inspection audit',
      'AUDIT_LOG_FAILED',
      { barcode, error: error.message }
    ));
  }
}));

/**
 * @route   GET /api/v1/panels/final-visual/audit/:barcode
 * @desc    Get latest final visual inspection audit result for a panel
 * @access  Private (All roles)
 * @param   barcode - Panel barcode
 */
router.get('/final-visual/audit/:barcode', asyncHandler(async (req, res) => {
  const normalizedBarcode = normalizeBarcodeInput(req.params.barcode);
  
  try {
    // Query barcode_audit_log for most recent final visual inspection
    const query = `
      SELECT 
        id,
        barcode,
        action,
        notes,
        metadata,
        performed_at,
        performed_by
      FROM barcode_audit_log
      WHERE UPPER(TRIM(barcode)) = $1 
        AND action = 'FINAL_VISUAL_INSPECTION'
      ORDER BY performed_at DESC
      LIMIT 1
    `;
    
    const result = await databaseManager.query(query, [normalizedBarcode]);
    
    if (result.rows.length === 0) {
      // Log 404 as info (expected case when no audit record exists)
      logger.info('Final visual inspection audit lookup - not found', {
        barcode,
        userId: req.user?.id || null,
        category: 'final_visual_inspection',
        statusCode: 404
      });
      
      return res.status(404).json(errorResponse(
        'No final visual inspection audit found for this panel',
        'AUDIT_NOT_FOUND',
        { barcode: normalizedBarcode }
      ));
    }
    
    const row = result.rows[0];
    let metadata = {};
    if (row.metadata) {
      try {
        metadata = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
      } catch (e) {
        // Metadata parse failed, use empty object
        logger.warn('Failed to parse audit metadata', {
          barcode,
          auditId: row.id,
          error: e.message,
          category: 'final_visual_inspection'
        });
      }
    }
    
    // Determine grade from metadata (should always be present, but default to null if not found)
    const grade = metadata.grade || null;
    
    // Log successful retrieval
    logger.info('Final visual inspection audit retrieved', {
      barcode,
      grade,
      auditId: row.id,
      userId: req.user?.id || null,
      category: 'final_visual_inspection',
      statusCode: 200
    });
    
    res.json(successResponse({
      grade: grade,
      reasons: metadata.reasons || [],
      notes: row.notes || metadata.notes || '',
      timestamp: row.performed_at,
      auditId: row.id
    }, 'Final visual inspection audit retrieved'));
    
  } catch (error) {
    // Log error for tracking
    logger.error('Failed to get final visual inspection audit', {
      barcode,
      error: error.message,
      errorStack: error.stack,
      userId: req.user?.id || null,
      category: 'final_visual_inspection',
      statusCode: 500
    });
    
    return res.status(500).json(errorResponse(
      'Failed to get final visual inspection audit',
      'AUDIT_LOOKUP_FAILED',
      { barcode, error: error.message }
    ));
  }
}));

/**
 * @route   POST /api/v1/panels/:panelId/route-to-investigation
 * @desc    Route panel to rework dashboard for investigation (from pallet manager)
 * @access  Private (All roles)
 * @param   panelId - Panel UUID
 * @body    { notes: string, failureType: string, jboxOption: string, gridLocation?: string, failureChecklist: string[] }
 */
router.post('/:panelId/route-to-investigation', asyncHandler(async (req, res) => {
  const { panelId } = req.params;
  const { notes, failureType, jboxOption, gridLocation, failureChecklist } = req.body;
  
  try {
    // Get panel details
    const panelQuery = `
      SELECT id, barcode, panel_type, status, mo_id, line_assignment, current_station_id
      FROM panels
      WHERE id = $1
    `;
    const panelResult = await databaseManager.query(panelQuery, [panelId]);
    
    if (panelResult.rows.length === 0) {
      return res.status(404).json(errorResponse(
        'Panel not found',
        'PANEL_NOT_FOUND',
        { panelId }
      ));
    }
    
    const panel = panelResult.rows[0];
    
    // Get Station 4 ID (final inspection station) for failure station
    const stationQuery = `
      SELECT id FROM stations 
      WHERE station_number = 4 AND line = $1 
      LIMIT 1
    `;
    const lineAssignment = panel.line_assignment || 'LINE_1';
    const stationResult = await databaseManager.query(stationQuery, [lineAssignment]);
    
    if (stationResult.rows.length === 0) {
      return res.status(404).json(errorResponse(
        'Station 4 not found for line',
        'STATION_NOT_FOUND',
        { line: lineAssignment }
      ));
    }
    
    const failureStationId = stationResult.rows[0].id;
    
    // Build failure reasons from checklist
    const failureReasons = failureChecklist && failureChecklist.length > 0
      ? failureChecklist.map(item => ({
          code: item.toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, ''),
          description: item,
          category: 'COSMETIC',
          severity: 'MINOR'
        }))
      : [{
          code: 'INVESTIGATION_REQUIRED',
          description: 'Panel requires investigation',
          category: 'COSMETIC',
          severity: 'MINOR'
        }];
    
    // Build failed criteria array
    const failedCriteria = failureChecklist && failureChecklist.length > 0
      ? failureChecklist.map(item => ({
          id: `common_fail_${item.toLowerCase().replace(/\s+/g, '_')}`,
          name: item,
          description: item,
          category: 'COSMETIC',
          severity: 'MINOR'
        }))
      : [];
    
    // Import workflow routing service
    const workflowRoutingServiceModule = await import('../services/workflowRoutingService.js');
    const workflowRoutingService = workflowRoutingServiceModule.default || workflowRoutingServiceModule.workflowRoutingService;
    
    // Build inspection data
    const inspectionData = {
      notes: notes || 'Panel sent to investigation from pallet manager',
      failureReasons,
      criteria: {},
      failedCriteria,
      overallResult: false
    };
    
    // Route to rework queue (will appear in admin dashboard)
    await workflowRoutingService.routeToRework(
      panelId,
      failureStationId,
      inspectionData
    );
    
    // Update rework_queue entry to set status for investigation (appears in admin dashboard)
    // Admin dashboard shows entries where supervisor_decision is null
    const updateQuery = `
      UPDATE rework_queue
      SET status = 'QUEUED',
          supervisor_decision = NULL,
          updated_at = CURRENT_TIMESTAMP
      WHERE panel_id = $1
        AND id = (
          SELECT id FROM rework_queue 
          WHERE panel_id = $1 
          ORDER BY queued_at DESC 
          LIMIT 1
        )
      RETURNING id, status
    `;
    await databaseManager.query(updateQuery, [panelId]);
    
    logger.info('Panel routed to investigation dashboard', {
      panelId,
      barcode: panel.barcode,
      failureStationId,
      failureReasonsCount: failureReasons.length,
      userId: req.user?.id || null
    });
    
    res.json(successResponse({
      panelId,
      barcode: panel.barcode,
      routed: true,
      message: 'Panel routed to investigation dashboard'
    }, 'Panel successfully routed to investigation'));
    
  } catch (error) {
    logger.error('Failed to route panel to investigation', {
      panelId,
      error: error.message,
      errorStack: error.stack,
      userId: req.user?.id || null
    });
    
    return res.status(500).json(errorResponse(
      'Failed to route panel to investigation',
      'ROUTE_TO_INVESTIGATION_FAILED',
      { panelId, error: error.message }
    ));
  }
}));

export default router;
