/**
 * Barcode Management Controller
 * Handles barcode CRUD operations and audit log retrieval
 */

import { asyncHandler } from '../middleware/errorHandler.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { ValidationError } from '../middleware/errorHandler.js';
import { barcodeGenerationService } from '../services/barcodeGenerationService.js';
import { successResponse } from '../utils/responseUtils.js';

const logger = new ManufacturingLogger('BarcodeManagementController');

/**
 * Generate barcodes for a manufacturing order
 * POST /api/v1/manufacturing-orders/:moId/barcodes/generate
 */
export const generateBarcodes = asyncHandler(async (req, res) => {
  const { moId } = req.params;
  const { quantity } = req.body;
  const userId = req.user?.id;

  if (!quantity || quantity <= 0) {
    throw new ValidationError('Quantity must be a positive number', {
      field: 'quantity',
      value: quantity
    });
  }

  logger.info('Generating barcodes', {
    moId,
    quantity,
    userId,
    username: req.user?.username
  });

  const result = await barcodeGenerationService.generateBarcodesForMO(
    parseInt(moId),
    parseInt(quantity),
    userId
  );

  res.status(201).json(successResponse(
    result,
    `Successfully generated ${quantity} barcodes`,
    {
      action: 'barcode_generation',
      moId,
      quantity,
      userId
    }
  ));
});

/**
 * Get barcodes for a manufacturing order
 * GET /api/v1/manufacturing-orders/:moId/barcodes
 */
export const getBarcodesForMO = asyncHandler(async (req, res) => {
  const { moId } = req.params;
  const {
    includeDeleted = 'false',
    status,
    limit = '100',
    offset = '0'
  } = req.query;

  const options = {
    includeDeleted: includeDeleted === 'true',
    status: status || null,
    limit: parseInt(limit),
    offset: parseInt(offset)
  };

  const result = await barcodeGenerationService.getBarcodesForMO(
    parseInt(moId),
    options
  );

  res.json(successResponse(
    result,
    'Barcodes retrieved successfully',
    {
      action: 'barcode_list',
      moId
    }
  ));
});

/**
 * Add a manual barcode to a manufacturing order
 * POST /api/v1/manufacturing-orders/:moId/barcodes
 */
export const addManualBarcode = asyncHandler(async (req, res) => {
  const { moId } = req.params;
  const { barcode, notes } = req.body;
  const userId = req.user?.id;

  if (!barcode) {
    throw new ValidationError('Barcode is required', {
      field: 'barcode'
    });
  }

  logger.info('Adding manual barcode', {
    moId,
    barcode,
    userId,
    username: req.user?.username
  });

  const result = await barcodeGenerationService.addManualBarcode(
    parseInt(moId),
    barcode,
    userId,
    notes
  );

  res.status(201).json(successResponse(
    result,
    'Barcode added successfully',
    {
      action: 'barcode_manual_add',
      moId,
      barcode,
      userId
    }
  ));
});

/**
 * Update a barcode
 * PUT /api/v1/barcodes/:barcodeId
 */
export const updateBarcode = asyncHandler(async (req, res) => {
  const { barcodeId } = req.params;
  const { notes, status, barcode } = req.body;
  const userId = req.user?.id;

  const updates = {};
  if (notes !== undefined) updates.notes = notes;
  if (status !== undefined) updates.status = status;
  if (barcode !== undefined) updates.barcode = barcode;

  if (Object.keys(updates).length === 0) {
    throw new ValidationError('No valid fields to update', {
      allowedFields: ['notes', 'status', 'barcode']
    });
  }

  logger.info('Updating barcode', {
    barcodeId,
    updates,
    userId,
    username: req.user?.username
  });

  const result = await barcodeGenerationService.updateBarcode(
    barcodeId,
    updates,
    userId
  );

  res.json(successResponse(
    result,
    'Barcode updated successfully',
    {
      action: 'barcode_update',
      barcodeId,
      updates,
      userId
    }
  ));
});

/**
 * Delete a barcode (soft delete)
 * DELETE /api/v1/barcodes/:barcodeId
 */
export const deleteBarcode = asyncHandler(async (req, res) => {
  const { barcodeId } = req.params;
  const { reason } = req.body;
  const userId = req.user?.id;

  logger.info('Deleting barcode', {
    barcodeId,
    reason,
    userId,
    username: req.user?.username
  });

  const result = await barcodeGenerationService.deleteBarcode(
    barcodeId,
    userId,
    reason
  );

  res.json(successResponse(
    result,
    'Barcode deleted successfully',
    {
      action: 'barcode_delete',
      barcodeId,
      reason,
      userId
    }
  ));
});

/**
 * Get barcode audit log
 * GET /api/v1/barcode-audit
 */
export const getBarcodeAuditLog = asyncHandler(async (req, res) => {
  const {
    moId,
    barcode,
    action,
    actionCategory,
    performedBy,
    stationId,
    dateFrom,
    dateTo,
    limit = '100',
    offset = '0'
  } = req.query;

  // Build WHERE conditions
  const whereConditions = [];
  const values = [];
  let paramIndex = 1;

  if (moId) {
    whereConditions.push(`mo_id = $${paramIndex}`);
    values.push(parseInt(moId));
    paramIndex++;
  }

  if (barcode) {
    whereConditions.push(`barcode ILIKE $${paramIndex}`);
    values.push(`%${barcode}%`);
    paramIndex++;
  }

  if (action) {
    whereConditions.push(`action = $${paramIndex}`);
    values.push(action);
    paramIndex++;
  }

  if (actionCategory) {
    whereConditions.push(`action_category = $${paramIndex}`);
    values.push(actionCategory);
    paramIndex++;
  }

  if (performedBy) {
    whereConditions.push(`performed_by = $${paramIndex}`);
    values.push(performedBy);
    paramIndex++;
  }

  if (stationId) {
    whereConditions.push(`station_id = $${paramIndex}`);
    values.push(parseInt(stationId));
    paramIndex++;
  }

  if (dateFrom) {
    whereConditions.push(`performed_at >= $${paramIndex}`);
    values.push(dateFrom);
    paramIndex++;
  }

  if (dateTo) {
    whereConditions.push(`performed_at <= $${paramIndex}`);
    values.push(dateTo);
    paramIndex++;
  }

  const whereClause = whereConditions.length > 0
    ? `WHERE ${whereConditions.join(' AND ')}`
    : '';

  // Get audit logs
  // Use inspector_line_selection from metadata or join to inspections to get correct station line
  const query = `
    SELECT 
      bal.id,
      bal.barcode,
      bal.mo_id,
      mo.order_number as mo_order_number,
      bal.barcode_id,
      bal.action,
      bal.action_category,
      bal.previous_values,
      bal.new_values,
      bal.changes_summary,
      bal.performed_by,
      u.username as performed_by_username,
      bal.performed_at,
      bal.ip_address,
      bal.station_id,
      COALESCE(s_correct.name, s_default.name, 'Unknown Station') as station_name,
      bal.metadata,
      bal.notes
    FROM barcode_audit_log bal
    LEFT JOIN users u ON bal.performed_by = u.id
    LEFT JOIN manufacturing_orders mo ON bal.mo_id = mo.id
    LEFT JOIN stations s_default ON bal.station_id = s_default.id
    -- Join to inspections to get inspector_line_selection for inspection events
    LEFT JOIN LATERAL (
      SELECT i.inspector_line_selection
      FROM inspections i
      WHERE i.panel_id = (SELECT id FROM panels WHERE barcode = bal.barcode LIMIT 1)
        AND bal.action LIKE 'INSPECTION%'
        AND ABS(EXTRACT(EPOCH FROM (i.inspection_completed_at - bal.performed_at))) < 60
      ORDER BY ABS(EXTRACT(EPOCH FROM (i.inspection_completed_at - bal.performed_at)))
      LIMIT 1
    ) insp ON true
    -- Join to correct station using inspector's line selection or metadata
    LEFT JOIN stations s_correct ON 
      s_default.station_number = s_correct.station_number 
      AND s_correct.line = COALESCE(
        insp.inspector_line_selection,
        CASE 
          WHEN bal.metadata::text LIKE '%"inspector_line_selection"%' 
          THEN (bal.metadata->>'inspector_line_selection')::line_type
          ELSE NULL
        END,
        s_default.line
      )
    ${whereClause}
    ORDER BY bal.performed_at DESC
    LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
  `;

  values.push(parseInt(limit), parseInt(offset));

  const { databaseManager } = await import('../config/database.js');
  const result = await databaseManager.query(query, values);

  // Get total count
  const countQuery = `
    SELECT COUNT(*) as total
    FROM barcode_audit_log bal
    ${whereClause}
  `;

  const countResult = await databaseManager.query(
    countQuery,
    values.slice(0, -2)
  );

  res.json(successResponse(
    {
      logs: result.rows,
      total: parseInt(countResult.rows[0].total),
      limit: parseInt(limit),
      offset: parseInt(offset)
    },
    'Audit log retrieved successfully',
    {
      action: 'barcode_audit_query',
      filters: req.query
    }
  ));
});

/**
 * Export barcode audit log to CSV
 * GET /api/v1/barcode-audit/export
 */
export const exportBarcodeAuditLog = asyncHandler(async (req, res) => {
  // Same filters as getBarcodeAuditLog
  const {
    moId,
    barcode,
    action,
    actionCategory,
    performedBy,
    stationId,
    dateFrom,
    dateTo
  } = req.query;

  // Build WHERE conditions (same as above)
  const whereConditions = [];
  const values = [];
  let paramIndex = 1;

  if (moId) {
    whereConditions.push(`mo_id = $${paramIndex}`);
    values.push(parseInt(moId));
    paramIndex++;
  }

  if (barcode) {
    whereConditions.push(`barcode ILIKE $${paramIndex}`);
    values.push(`%${barcode}%`);
    paramIndex++;
  }

  if (action) {
    whereConditions.push(`action = $${paramIndex}`);
    values.push(action);
    paramIndex++;
  }

  if (actionCategory) {
    whereConditions.push(`action_category = $${paramIndex}`);
    values.push(actionCategory);
    paramIndex++;
  }

  if (performedBy) {
    whereConditions.push(`performed_by = $${paramIndex}`);
    values.push(performedBy);
    paramIndex++;
  }

  if (stationId) {
    whereConditions.push(`station_id = $${paramIndex}`);
    values.push(parseInt(stationId));
    paramIndex++;
  }

  if (dateFrom) {
    whereConditions.push(`performed_at >= $${paramIndex}`);
    values.push(dateFrom);
    paramIndex++;
  }

  if (dateTo) {
    whereConditions.push(`performed_at <= $${paramIndex}`);
    values.push(dateTo);
    paramIndex++;
  }

  const whereClause = whereConditions.length > 0
    ? `WHERE ${whereConditions.join(' AND ')}`
    : '';

  // Get all audit logs (no limit for export)
  const query = `
    SELECT 
      bal.id,
      bal.barcode,
      mo.order_number as mo_order_number,
      bal.action,
      bal.action_category,
      bal.changes_summary,
      u.username as performed_by,
      bal.performed_at,
      s.name as station_name
    FROM barcode_audit_log bal
    LEFT JOIN users u ON bal.performed_by = u.id
    LEFT JOIN manufacturing_orders mo ON bal.mo_id = mo.id
    LEFT JOIN stations s ON bal.station_id = s.id
    ${whereClause}
    ORDER BY bal.performed_at DESC
    LIMIT 10000
  `;

  const { databaseManager } = await import('../config/database.js');
  const result = await databaseManager.query(query, values);

  // Convert to CSV
  const csvRows = [];
  
  // Header
  csvRows.push('ID,Barcode,MO Order Number,Action,Category,Summary,Performed By,Performed At,Station');

  // Data rows
  for (const row of result.rows) {
    csvRows.push([
      row.id,
      row.barcode,
      row.mo_order_number || '',
      row.action,
      row.action_category || '',
      `"${(row.changes_summary || '').replace(/"/g, '""')}"`,
      row.performed_by || '',
      row.performed_at,
      row.station_name || ''
    ].join(','));
  }

  const csvContent = csvRows.join('\n');

  // Set headers for file download
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="barcode_audit_${new Date().toISOString().split('T')[0]}.csv"`);

  logger.info('Barcode audit log exported', {
    recordCount: result.rows.length,
    filters: req.query,
    userId: req.user?.id
  });

  res.send(csvContent);
});

export default {
  generateBarcodes,
  getBarcodesForMO,
  addManualBarcode,
  updateBarcode,
  deleteBarcode,
  getBarcodeAuditLog,
  exportBarcodeAuditLog
};


