// Quality inspection routes for manufacturing workflow
// API endpoints for inspection records and quality control

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
// import { inspectionController } from '../controllers/index.js'; // Will be implemented in Task 5-9

const router = express.Router();

/**
 * @route   GET /api/v1/inspections
 * @desc    Get inspection records with filtering and pagination
 * @access  Private (All roles)
 * @query   ?station=1-8&status=PASS|FAIL&search=barcode&from=date&limit=100&offset=0
 */
router.get('/', asyncHandler(async (req, res) => {
  const { databaseManager } = await import('../config/database.js');
  const { station, status, search, from, to, limit = 100, offset = 0 } = req.query;
  
  try {
    // Build WHERE conditions
    const conditions = [];
    const values = [];
    let paramIndex = 1;
    
    if (station) {
      conditions.push(`i.station_id = $${paramIndex++}`);
      values.push(parseInt(station));
    }
    if (status) {
      const resultBool = status.toUpperCase() === 'PASS';
      conditions.push(`i.overall_result = $${paramIndex++}`);
      values.push(resultBool);
    }
    if (search) {
      conditions.push(`p.barcode ILIKE $${paramIndex++}`);
      values.push(`%${search}%`);
    }
    if (from) {
      // Handle date filtering - ensure proper date comparison
      // If from is just a date (YYYY-MM-DD), convert to timestamp at start of day
      let fromDate = from;
      if (!from.includes('T') && !from.includes(' ')) {
        // It's just a date (YYYY-MM-DD), add time to make it start of day
        fromDate = `${from} 00:00:00`;
      }
      // Use direct timestamp comparison - this is more efficient and accurate
      // Cast the input to timestamp to ensure proper comparison
      conditions.push(`i.created_at >= $${paramIndex++}::timestamp`);
      values.push(fromDate);
    }
    if (to) {
      // Handle end date filtering - convert to end of day if only a date is provided
      let toDate = to;
      if (!to.includes('T') && !to.includes(' ')) {
        // It's just a date (YYYY-MM-DD), set time to end of day
        toDate = `${to} 23:59:59`;
      }
      conditions.push(`i.created_at <= $${paramIndex++}::timestamp`);
      values.push(toDate);
    }
    
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    
    // Create a copy of values array for statistics query (before adding LIMIT/OFFSET)
    const statisticsValues = [...values];
    
    // Debug: Log the query and values for troubleshooting
    if (process.env.NODE_ENV === 'development' && (from || to)) {
      console.log('[Inspections API] Date filter applied:', {
        from,
        fromDate: from
          ? (from.includes('T') || from.includes(' ') ? from : `${from} 00:00:00`)
          : null,
        to,
        toDate: to
          ? (to.includes('T') || to.includes(' ') ? to : `${to} 23:59:59`)
          : null,
        whereClause,
        filterValues: statisticsValues
      });
    }
    
    // Get total count and statistics
    // IMPORTANT: Use the same whereClause but a copy of values array (before LIMIT/OFFSET are added)
    // This ensures statistics match the filtered date range exactly
    const countQuery = `
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN i.overall_result = true THEN 1 END) as passed,
        COUNT(CASE WHEN i.overall_result = false THEN 1 END) as failed
      FROM inspections i
      LEFT JOIN panels p ON i.panel_id = p.id
      ${whereClause}
    `;
    const countResult = await databaseManager.query(countQuery, statisticsValues);
    const total = parseInt(countResult.rows[0]?.total || 0);
    const passed = parseInt(countResult.rows[0]?.passed || 0);
    const failed = parseInt(countResult.rows[0]?.failed || 0);
    
    // Get inspections with pagination
    // Use inspector_line_selection to join to the correct station line
    // Join to station based on station_number and inspector's selected line (or fallback to station's line)
    const query = `
      SELECT 
        i.id,
        p.barcode,
        mo.order_number as mo_number,
        COALESCE(s_correct.name, s_default.name, 'Station ' || i.station_id::text) as station_name,
        i.station_id,
        i.inspector_line_selection,
        CASE WHEN i.overall_result THEN 'PASS' ELSE 'FAIL' END as result,
        i.notes,
        i.failure_reason,
        u.username as inspector,
        i.created_at
      FROM inspections i
      LEFT JOIN panels p ON i.panel_id = p.id
      LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
      LEFT JOIN stations s_default ON i.station_id = s_default.id
      LEFT JOIN stations s_correct ON 
        s_default.station_number = s_correct.station_number 
        AND s_correct.line = COALESCE(i.inspector_line_selection, s_default.line)
      LEFT JOIN users u ON i.inspector_id = u.id
      ${whereClause}
      ORDER BY i.created_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;
    
    values.push(parseInt(limit), parseInt(offset));
    const result = await databaseManager.query(query, values);
    
    // Map to expected format
    const inspections = result.rows.map(row => ({
      id: row.id,
      barcode: row.barcode || '',
      mo_number: row.mo_number || '',
      station_name: row.station_name || `Station ${row.station_id}`,
      station_id: row.station_id,
      result: row.result,
      notes: row.notes || '',
      failure_reason: row.failure_reason || '',
      inspector: row.inspector || '',
      created_at: row.created_at
    }));
    
    return res.status(200).json({
      success: true,
      data: inspections,
      pagination: {
        total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: parseInt(offset) + inspections.length < total
      },
      statistics: {
        total,
        passed,
        failed
      }
    });
  } catch (err) {
    console.error('[INSPECTIONS LIST ERROR]', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch inspections',
      code: 'INSPECTIONS_FETCH_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/inspections
 * @desc    Create new inspection record
 * @access  Private (Inspector role)
 * @body    { panelId: string, stationId: number, result: 'PASS'|'FAIL', criteria: object, notes?: string }
 */
router.post('/', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 5 - Station Workflow Engine
  res.status(501).json({
    success: false,
    error: 'Inspection creation not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Inspection recording will be implemented in Task 5',
    expectedBody: {
      panelId: 'string (required) - Panel barcode or UUID',
      stationId: 'number (required) - Station ID (1-8)',
      result: 'PASS | FAIL (required)',
      criteria: 'object (required) - Station-specific criteria results',
      notes: 'string (optional, required for FAIL)',
      wattage: 'number (optional, required for Station 4)',
      duration: 'number (optional) - Inspection duration in seconds',
      inspector: 'string (from JWT token)'
    },
    expectedResponse: {
      inspection: {
        id: 'UUID',
        panelId: 'string',
        stationId: 'number',
        result: 'PASS | FAIL',
        criteria: 'object',
        inspector: 'string',
        createdAt: 'ISO timestamp'
      }
    }
  });
}));

/**
 * @route   GET /api/v1/inspections/:id
 * @desc    Get specific inspection details
 * @access  Private (All roles)
 * @param   id - Inspection UUID
 */
router.get('/:id', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 5-9 - Station Implementation
  res.status(501).json({
    success: false,
    error: 'Inspection details not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Inspection details will be implemented in Tasks 5-9',
    requestedInspectionId: req.params.id,
    expectedResponse: {
      inspection: {
        id: 'UUID',
        panelId: 'string',
        stationId: 'number',
        stationName: 'string',
        result: 'PASS | FAIL',
        criteria: 'detailed criteria object',
        notes: 'string',
        inspector: 'inspector details object',
        duration: 'inspection duration',
        createdAt: 'ISO timestamp',
        panel: 'associated panel object'
      }
    }
  });
}));

/**
 * @route   PATCH /api/v1/inspections/:id
 * @desc    Update inspection record (limited fields)
 * @access  Private (Inspector who created it, or Supervisor+ roles)
 * @param   id - Inspection UUID
 * @body    { notes?: string, result?: 'PASS'|'FAIL', criteria?: object }
 */
router.patch('/:id', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 5-9 - Station Implementation
  res.status(501).json({
    success: false,
    error: 'Inspection updates not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Inspection updates will be implemented in Tasks 5-9',
    requestedInspectionId: req.params.id,
    note: 'Updates may be restricted based on business rules and audit requirements'
  });
}));

/**
 * @route   GET /api/v1/inspections/stats
 * @desc    Get inspection statistics and quality metrics
 * @access  Private (Supervisor+ roles)
 * @query   ?period=day|week|month&stationId=1-8&moId=number
 */
router.get('/stats', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 16 - Admin Dashboard
  res.status(501).json({
    success: false,
    error: 'Inspection statistics not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Quality statistics will be implemented in Task 16',
    expectedResponse: {
      period: 'requested time period',
      totalInspections: 'number',
      passRate: 'percentage',
      failuresByStation: 'object',
      topFailureReasons: 'array',
      trends: 'trend analysis object'
    }
  });
}));

/**
 * @route   GET /api/v1/inspections/failures
 * @desc    Get failed inspection analysis and trends
 * @access  Private (QC Manager+ roles)
 * @query   ?period=day|week|month&stationId=1-8&groupBy=station|reason|date
 */
router.get('/failures', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 16 - Admin Dashboard
  res.status(501).json({
    success: false,
    error: 'Failure analysis not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Failure analysis will be implemented in Task 16',
    expectedResponse: {
      failedInspections: ['array of failed inspection summaries'],
      analysis: {
        topReasons: 'array',
        stationBreakdown: 'object',
        trends: 'trend analysis'
      },
      recommendations: ['array of improvement suggestions']
    }
  });
}));

/**
 * @route   POST /api/v1/inspections/:id/review
 * @desc    Review and approve/reject an inspection (for quality control)
 * @access  Private (QC Manager+ roles)
 * @param   id - Inspection UUID
 * @body    { action: 'approve'|'reject', notes: string }
 */
router.post('/:id/review', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 22 - Security and Audit Trail
  res.status(501).json({
    success: false,
    error: 'Inspection review not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Inspection review workflow will be implemented in Task 22',
    requestedInspectionId: req.params.id
  });
}));

export default router;
