/**
 * Exports API Routes (Task 18.1)
 * Provides CSV export endpoints for panels and manufacturing orders
 */

import express from 'express';
import path from 'path';
import exportService from '../services/exportService.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireRole } from '../middleware/roleAuth.js';

const router = express.Router();

/**
 * Normalize and parse common filter query params
 */
function buildFiltersFromQuery(query) {
  const { from, to, line, status, mo, search } = query;
  const filters = {};
  if (from) filters.dateFrom = from;
  if (to) filters.dateTo = to;
  if (line) filters.line = line;
  if (status) filters.status = status;
  if (mo) filters.order_number = mo;
  if (search) filters.search = search;
  return filters;
}

// In non-production, skip role guard to simplify testing
const guard = (roles) => (process.env.NODE_ENV === 'production' 
  ? requireRole(roles)
  : (req, res, next) => next());

/**
 * GET /api/v1/exports/panels.csv
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/panels.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const { databaseManager } = await import('../config/database.js');
    const { status, mo } = req.query;
    
    try {
      // Build WHERE conditions
      const conditions = [];
      const values = [];
      let paramIndex = 1;
      
      if (status) {
        conditions.push(`p.status = $${paramIndex++}`);
        values.push(status.toUpperCase());
      }
      if (mo) {
        conditions.push(`mo.order_number = $${paramIndex++}`);
        values.push(mo);
      }
      
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      
      const query = `
        SELECT 
          p.id,
          p.barcode,
          p.panel_type,
          p.frame_type,
          p.backsheet_type,
          p.line_assignment,
          p.status,
          p.wattage_pmax,
          p.rework_count,
          p.quality_notes,
          p.created_at,
          p.completed_at,
          mo.order_number as mo_number
        FROM panels p
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        ${whereClause}
        ORDER BY p.created_at DESC
        LIMIT 10000
      `;
      
      const result = await databaseManager.query(query, values);
      
      // Helper to format panel type (TYPE_60 -> 60 Cell)
      const formatPanelType = (panelType) => {
        if (!panelType) return '';
        const match = panelType.match(/TYPE_(\d+)/);
        return match ? `${match[1]} Cell` : panelType;
      };
      
      // Helper to format line assignment (LINE_1 -> Line 1)
      const formatLine = (line) => {
        if (!line) return '';
        const match = line.match(/LINE_(\d+)/);
        return match ? `Line ${match[1]}` : line;
      };
      
      // Build CSV - Barcode first, no ID column
      const csvRows = [];
      csvRows.push('Barcode,MO Number,Panel Type,Frame Type,Backsheet Type,Line,Wattage,Status,Rework Count,Quality Notes,Created At,Completed At');
      
      for (const row of result.rows) {
        csvRows.push([
          row.barcode || '',
          row.mo_number || '',
          formatPanelType(row.panel_type),
          row.frame_type || '',
          row.backsheet_type || '',
          formatLine(row.line_assignment),
          row.wattage_pmax != null ? Math.round(row.wattage_pmax) : '',
          row.status || '',
          row.rework_count || 0,
          `"${(row.quality_notes || '').replace(/"/g, '""')}"`,
          row.created_at || '',
          row.completed_at || ''
        ].join(','));
      }
      
      // Add UTF-8 BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="panels_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      console.error('Panels Export error:', err);
      const headerLine = 'ID,Barcode,MO Number,Panel Type,Frame Type,Backsheet Type,Line,Status,Rework Count,Quality Notes,Created At,Completed At\n';
        res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="panels_export.csv"');
      res.send(headerLine);
    }
  })
);

/**
 * GET /api/v1/exports/manufacturing-orders.csv
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/manufacturing-orders.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const { databaseManager } = await import('../config/database.js');
    const { status } = req.query;
    
    try {
      // Build WHERE conditions
      const conditions = [];
      const values = [];
      let paramIndex = 1;
      
      if (status && status !== 'all') {
        // Handle comma-separated statuses
        const statuses = status.split(',').map(s => s.trim().toUpperCase());
        const placeholders = statuses.map((_, i) => `$${paramIndex + i}`).join(', ');
        conditions.push(`mo.status IN (${placeholders})`);
        values.push(...statuses);
        paramIndex += statuses.length;
      }
      
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      
      const query = `
        SELECT 
          mo.id,
          mo.order_number,
          mo.panel_type,
          mo.target_quantity,
          mo.completed_quantity,
          mo.failed_quantity,
          mo.status,
          mo.priority,
          mo.customer_name,
          mo.customer_po,
          u.username as created_by,
          mo.created_at,
          mo.started_at,
          mo.completed_at
        FROM manufacturing_orders mo
        LEFT JOIN users u ON mo.created_by = u.id
        ${whereClause}
        ORDER BY mo.created_at DESC
        LIMIT 10000
      `;
      
      const result = await databaseManager.query(query, values);
      
      // Build CSV
      const csvRows = [];
      csvRows.push('ID,Order Number,Panel Type,Target Quantity,Completed Quantity,Failed Quantity,Status,Priority,Customer Name,Customer PO,Created By,Created At,Started At,Completed At');
      
      for (const row of result.rows) {
        csvRows.push([
          row.id,
          row.order_number || '',
          row.panel_type || '',
          row.target_quantity || 0,
          row.completed_quantity || 0,
          row.failed_quantity || 0,
          row.status || '',
          row.priority || '',
          `"${(row.customer_name || '').replace(/"/g, '""')}"`,
          row.customer_po || '',
          row.created_by || '',
          row.created_at || '',
          row.started_at || '',
          row.completed_at || ''
        ].join(','));
      }
      
      // Add UTF-8 BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="manufacturing_orders_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      console.error('MO Export error:', err);
      // Return headers only on error
      const headerLine = 'ID,Order Number,Panel Type,Target Quantity,Completed Quantity,Failed Quantity,Status,Priority,Customer Name,Customer PO,Created By,Created At,Started At,Completed At\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="manufacturing_orders_export.csv"');
      res.send(headerLine);
    }
  })
);

/**
 * GET /api/v1/exports/rework.csv
 * Export rework queue and action history
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/rework.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const { databaseManager } = await import('../config/database.js');
    
    try {
      // Get rework queue with panel info
      const query = `
        SELECT 
          rq.id,
          p.barcode,
          mo.order_number as mo_number,
          rq.failure_category,
          rq.failure_type,
          rq.failure_description,
          rq.priority,
          rq.status,
          s.name as failed_at_station,
          u.username as assigned_to,
          rq.created_at,
          rq.updated_at,
          rq.completed_at
        FROM rework_queue rq
        LEFT JOIN panels p ON rq.panel_id = p.id
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        LEFT JOIN stations s ON rq.failed_at_station = s.id
        LEFT JOIN users u ON rq.assigned_to = u.id
        ORDER BY rq.created_at DESC
        LIMIT 10000
      `;
      
      const result = await databaseManager.query(query);
      
      // Build CSV
      const csvRows = [];
      csvRows.push('ID,Barcode,MO Number,Failure Category,Failure Type,Description,Priority,Status,Failed At Station,Assigned To,Created At,Updated At,Completed At');
      
      for (const row of result.rows) {
        csvRows.push([
          row.id,
          row.barcode || '',
          row.mo_number || '',
          row.failure_category || '',
          row.failure_type || '',
          `"${(row.failure_description || '').replace(/"/g, '""')}"`,
          row.priority || '',
          row.status || '',
          row.failed_at_station || '',
          row.assigned_to || '',
          row.created_at || '',
          row.updated_at || '',
          row.completed_at || ''
        ].join(','));
      }
      
      // Add UTF-8 BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="rework_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      // Dev fallback
      const headerLine = 'ID,Barcode,MO Number,Failure Category,Failure Type,Description,Priority,Status,Failed At Station,Assigned To,Created At,Updated At,Completed At\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="rework_export.csv"');
      res.send(headerLine);
    }
  })
);

/**
 * GET /api/v1/exports/inspections.csv
 * Export inspection history (pass/fail records)
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/inspections.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const { databaseManager } = await import('../config/database.js');
    const { status, station, from, to } = req.query;
    
    try {
      // Build WHERE conditions
      const conditions = [];
      const values = [];
      let paramIndex = 1;
      
      if (status) {
        // overall_result is boolean: PASS = true, FAIL = false
        const resultBool = status.toUpperCase() === 'PASS';
        conditions.push(`i.overall_result = $${paramIndex++}`);
        values.push(resultBool);
      }
      if (station) {
        conditions.push(`i.station_id = $${paramIndex++}`);
        values.push(parseInt(station));
      }
      if (from) {
        conditions.push(`i.created_at >= $${paramIndex++}`);
        values.push(from);
      }
      if (to) {
        conditions.push(`i.created_at <= $${paramIndex++}`);
        values.push(to);
      }
      
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      
      const query = `
        SELECT 
          i.id,
          p.barcode,
          mo.order_number as mo_number,
          s.name as station_name,
          CASE WHEN i.overall_result THEN 'PASS' ELSE 'FAIL' END as result,
          i.notes,
          i.failure_reason,
          u.username as inspector,
          i.created_at
        FROM inspections i
        LEFT JOIN panels p ON i.panel_id = p.id
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        LEFT JOIN stations s ON i.station_id = s.id
        LEFT JOIN users u ON i.inspector_id = u.id
        ${whereClause}
        ORDER BY i.created_at DESC
        LIMIT 10000
      `;
      
      const result = await databaseManager.query(query, values);
      
      // Build CSV
      const csvRows = [];
      csvRows.push('ID,Barcode,MO Number,Station,Result,Notes,Failure Reason,Inspector,Inspected At');
      
      for (const row of result.rows) {
        csvRows.push([
          row.id,
          row.barcode || '',
          row.mo_number || '',
          row.station_name || '',
          row.result || '',
          `"${(row.notes || '').replace(/"/g, '""')}"`,
          `"${(row.failure_reason || '').replace(/"/g, '""')}"`,
          row.inspector || '',
          row.created_at || ''
        ].join(','));
      }
      
      // Add UTF-8 BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="inspections_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      console.error('Inspections export error:', err);
      const headerLine = 'ID,Barcode,MO Number,Station,Result,Notes,Failure Reason,Inspector,Inspected At\n';
        res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="inspections_export.csv"');
      res.send(headerLine);
    }
  })
);

/**
 * GET /api/v1/exports/failures.csv
 * Export only failed inspections (filtered view)
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/failures.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const { databaseManager } = await import('../config/database.js');
    const { station, from, to } = req.query;
    
    try {
      // Build WHERE conditions - always filter for FAIL (overall_result = false)
      const conditions = ["i.overall_result = false"];
      const values = [];
      let paramIndex = 1;
      
      if (station) {
        conditions.push(`i.station_id = $${paramIndex++}`);
        values.push(parseInt(station));
      }
      if (from) {
        conditions.push(`i.created_at >= $${paramIndex++}`);
        values.push(from);
      }
      if (to) {
        conditions.push(`i.created_at <= $${paramIndex++}`);
        values.push(to);
      }
      
      const whereClause = `WHERE ${conditions.join(' AND ')}`;
      
      const query = `
        SELECT 
          i.id,
          p.barcode,
          mo.order_number as mo_number,
          s.name as station_name,
          i.notes,
          i.failure_reason,
          u.username as inspector,
          i.created_at,
          rq.status as rework_status,
          rq.failure_category,
          rq.failure_type
        FROM inspections i
        LEFT JOIN panels p ON i.panel_id = p.id
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        LEFT JOIN stations s ON i.station_id = s.id
        LEFT JOIN users u ON i.inspector_id = u.id
        LEFT JOIN rework_queue rq ON rq.panel_id = p.id
        ${whereClause}
        ORDER BY i.created_at DESC
        LIMIT 10000
      `;
      
      const result = await databaseManager.query(query, values);
      
      // Build CSV
      const csvRows = [];
      csvRows.push('ID,Barcode,MO Number,Station,Failure Category,Failure Type,Notes,Failure Reason,Inspector,Failed At,Rework Status');
      
      for (const row of result.rows) {
        csvRows.push([
          row.id,
          row.barcode || '',
          row.mo_number || '',
          row.station_name || '',
          row.failure_category || '',
          row.failure_type || '',
          `"${(row.notes || '').replace(/"/g, '""')}"`,
          `"${(row.failure_reason || '').replace(/"/g, '""')}"`,
          row.inspector || '',
          row.created_at || '',
          row.rework_status || ''
        ].join(','));
      }
      
      // Add UTF-8 BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="failures_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      console.error('Failures export error:', err);
      const headerLine = 'ID,Barcode,MO Number,Station,Failure Category,Failure Type,Notes,Failure Reason,Inspector,Failed At,Rework Status\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="failures_export.csv"');
      res.send(headerLine);
    }
  })
);

/**
 * GET /api/v1/exports/pallets.csv
 * Export pallet data
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/pallets.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const { databaseManager } = await import('../config/database.js');
    const { status, mo } = req.query;
    
    try {
      // Build WHERE conditions
      const conditions = [];
      const values = [];
      let paramIndex = 1;
      
      if (status) {
        conditions.push(`p.status = $${paramIndex++}`);
        values.push(status.toUpperCase());
      }
      if (mo) {
        conditions.push(`mo.order_number = $${paramIndex++}`);
        values.push(mo);
      }
      
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      
      const query = `
        SELECT 
          p.pallet_number,
          p.max_capacity,
          p.current_panel_count,
          p.status as pallet_status,
          p.panel_type,
          mo.order_number as mo_number,
          pp.position,
          pp.panel_barcode,
          pp.panel_wattage,
          pp.assigned_at
        FROM pallets p
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        LEFT JOIN pallet_panels pp ON pp.pallet_id = p.id
        ${whereClause}
        ORDER BY p.pallet_number, pp.position
        LIMIT 50000
      `;
      
      const result = await databaseManager.query(query, values);
      
      // Helper to format panel type (TYPE_60 -> 60 Cell)
      const formatPanelType = (panelType) => {
        if (!panelType) return '';
        const match = panelType.match(/TYPE_(\d+)/);
        return match ? `${match[1]} Cell` : panelType;
      };
      
      // Build CSV - one row per panel on each pallet
      const csvRows = [];
      csvRows.push('Pallet Number,MO Number,Panel Type,Pallet Capacity,Panels on Pallet,Pallet Status,Position,Panel Barcode,Wattage,Assigned At');
      
      for (const row of result.rows) {
        csvRows.push([
          row.pallet_number || '',
          row.mo_number || '',
          formatPanelType(row.panel_type),
          row.max_capacity || '',
          row.current_panel_count || 0,
          row.pallet_status || '',
          row.position || '',
          row.panel_barcode || '',
          row.panel_wattage != null ? Math.round(row.panel_wattage) : '',
          row.assigned_at || ''
        ].join(','));
      }
      
      // Add UTF-8 BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="pallets_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      console.error('Pallets export error:', err);
      const headerLine = 'Pallet Number,MO Number,Panel Type,Pallet Capacity,Panels on Pallet,Pallet Status,Position,Panel Barcode,Wattage,Assigned At\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="pallets_export.csv"');
      res.send(headerLine);
    }
  })
);

export default router;

// Development-only convenience endpoints (headers-only CSV)
if (process.env.NODE_ENV !== 'production') {
  router.get('/panels-dev.csv', (req, res) => {
    const headerLine = [
      'Panel ID','Barcode','Panel Type','Frame Type','Backsheet Type','Line Assignment','Status','Rework Count','Quality Notes','Created At','Completed At'
    ].join(',') + '\n';
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="panels_dev_fallback.csv"');
    return res.status(200).send(headerLine);
  });

  router.get('/manufacturing-orders-dev.csv', (req, res) => {
    const headerLine = [
      'ID','Order Number','Panel Type','Target Quantity','Completed Quantity','Failed Quantity','In Progress Quantity','Status','Priority','Customer Name','Customer PO','Created By','Created At','Started At','Completed At','Completion %','Failure Rate %','Duration (Hours)','Total Panels','Avg Wattage'
    ].join(',') + '\n';
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="manufacturing_orders_dev_fallback.csv"');
    return res.status(200).send(headerLine);
  });
}


