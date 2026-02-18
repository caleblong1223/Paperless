/**
 * Exports API Routes (Task 18.1)
 * Provides CSV export endpoints for panels and manufacturing orders
 */

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import exportService from '../services/exportService.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireRole } from '../middleware/roleAuth.js';
import { databaseManager } from '../config/database.js';
import sunSimulatorService from '../services/sunSimulatorService.js';
import elImportService from '../services/elImportService.js';
import { promises as fs } from 'fs';
import archiver from 'archiver';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

/**
 * Helper to format line assignment (LINE_1 -> Line 1)
 */
function formatLine(line) {
  if (!line) return '';
  const match = line.match(/LINE_(\d+)/);
  return match ? `Line ${match[1]}` : line;
}

/**
 * Normalize and parse common filter query params
 */
function buildFiltersFromQuery(query) {
  const { from, to, line, status, mo, search, barcode, tester, panelType, withinSpec, customer } = query;
  const filters = {};
  if (from) filters.from = from;
  if (to) filters.to = to;
  if (line) filters.line = line;
  if (status) filters.status = status;
  if (mo) filters.mo = mo;
  if (search) filters.search = search;
  if (barcode) filters.barcode = barcode;
  if (tester) filters.tester = tester;
  if (panelType) filters.panelType = panelType;
  if (customer) filters.customer = customer;
  if (withinSpec !== undefined) filters.withinSpec = withinSpec === 'true' || withinSpec === true;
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
    const filters = buildFiltersFromQuery(req.query);
    const { status, mo, from, to, line, barcode, customer, panelType } = filters;
    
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
      if (line) {
        conditions.push(`p.line_assignment = $${paramIndex++}`);
        values.push(line);
      }
      if (barcode) {
        conditions.push(`p.barcode = $${paramIndex++}`);
        values.push(barcode);
      }
      if (customer) {
        conditions.push(`mo.customer_name ILIKE $${paramIndex++}`);
        values.push(`%${customer}%`);
      }
      if (panelType) {
        conditions.push(`p.panel_type = $${paramIndex++}`);
        values.push(panelType);
      }
      if (from) {
        // Normalize start date to beginning of day if only a date is provided
        let fromDate = from;
        if (!from.includes('T') && !from.includes(' ')) {
          fromDate = `${from} 00:00:00`;
        }
        conditions.push(`p.created_at >= $${paramIndex++}::timestamp`);
        values.push(fromDate);
      }
      if (to) {
        // Normalize end date to end of day if only a date is provided
        let toDate = to;
        if (!to.includes('T') && !to.includes(' ')) {
          toDate = `${to} 23:59:59`;
        }
        conditions.push(`p.created_at <= $${paramIndex++}::timestamp`);
        values.push(toDate);
      }
      
      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);
      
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
    const filters = buildFiltersFromQuery(req.query);
    const { status, from, to, customer, panelType, mo } = filters;
    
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
      if (mo) {
        conditions.push(`mo.order_number = $${paramIndex++}`);
        values.push(mo);
      }
      if (customer) {
        conditions.push(`mo.customer_name ILIKE $${paramIndex++}`);
        values.push(`%${customer}%`);
      }
      if (panelType) {
        conditions.push(`mo.panel_type = $${paramIndex++}`);
        values.push(panelType);
      }
      if (from) {
        conditions.push(`mo.created_at >= $${paramIndex++}`);
        values.push(from);
      }
      if (to) {
        conditions.push(`mo.created_at <= $${paramIndex++}`);
        values.push(to + ' 23:59:59');
      }
      
      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);
      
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
    const filters = buildFiltersFromQuery(req.query);
    const { from, to, status } = filters;
    const { databaseManager } = await import('../config/database.js');
    
    try {
      // Build WHERE conditions
      const conditions = [];
      const values = [];
      let paramIndex = 1;
      
      if (status) {
        conditions.push(`rq.status = $${paramIndex++}`);
        values.push(status.toUpperCase());
      }
      if (from) {
        // Normalize start date to beginning of day if only a date is provided
        let fromDate = from;
        if (!from.includes('T') && !from.includes(' ')) {
          fromDate = `${from} 00:00:00`;
        }
        conditions.push(`rq.created_at >= $${paramIndex++}::timestamp`);
        values.push(fromDate);
      }
      if (to) {
        // Normalize end date to end of day if only a date is provided
        let toDate = to;
        if (!to.includes('T') && !to.includes(' ')) {
          toDate = `${to} 23:59:59`;
        }
        conditions.push(`rq.created_at <= $${paramIndex++}::timestamp`);
        values.push(toDate);
      }
      
      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);
      
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      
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
        ${whereClause}
        ORDER BY rq.created_at DESC
        LIMIT 10000
      `;
      
      const result = await databaseManager.query(query, values);
      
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
 * GET /api/v1/exports/decided-non-spec-panels.csv
 * Export panels with supervisor decision F/B (Decided Non-Spec Panels)
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/decided-non-spec-panels.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const filters = buildFiltersFromQuery(req.query);
    const { from, to, status, mo, barcode } = filters;
    const { databaseManager } = await import('../config/database.js');

    try {
      const conditions = [`rq.supervisor_decision IN ('F', 'B')`];
      const values = [];
      let paramIndex = 1;

      // Optional decision filter via status query param (F/B)
      if (status && ['F', 'B'].includes(String(status).toUpperCase())) {
        conditions.push(`rq.supervisor_decision = $${paramIndex++}`);
        values.push(String(status).toUpperCase());
      }
      if (mo) {
        conditions.push(`mo.order_number = $${paramIndex++}`);
        values.push(mo);
      }
      if (barcode) {
        conditions.push(`p.barcode ILIKE $${paramIndex++}`);
        values.push(`%${barcode}%`);
      }
      if (from) {
        let fromDate = from;
        if (!from.includes('T') && !from.includes(' ')) {
          fromDate = `${from} 00:00:00`;
        }
        conditions.push(`rq.supervisor_decided_at >= $${paramIndex++}::timestamp`);
        values.push(fromDate);
      }
      if (to) {
        let toDate = to;
        if (!to.includes('T') && !to.includes(' ')) {
          toDate = `${to} 23:59:59`;
        }
        conditions.push(`rq.supervisor_decided_at <= $${paramIndex++}::timestamp`);
        values.push(toDate);
      }

      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const query = `
        SELECT
          p.barcode,
          mo.order_number as mo_number,
          p.panel_type,
          rq.supervisor_decision,
          rq.supervisor_notes,
          rq.supervisor_decided_at,
          supervisor.username as supervisor_name,
          rq.failure_category,
          rq.failure_type,
          rq.failure_reason_code,
          rq.severity,
          rq.priority,
          failed_station.name as failed_at_station
        FROM rework_queue rq
        JOIN panels p ON rq.panel_id = p.id
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        LEFT JOIN users supervisor ON rq.supervisor_decided_by = supervisor.id
        LEFT JOIN stations failed_station ON rq.failure_station_id = failed_station.id
        ${whereClause}
        ORDER BY rq.supervisor_decided_at DESC NULLS LAST, rq.queued_at DESC
        LIMIT 10000
      `;

      const result = await databaseManager.query(query, values);

      const csvRows = [];
      csvRows.push('Barcode,MO Number,Panel Type,Decision,Supervisor,Supervisor Decided At,Failure Category,Failure Type,Failure Reason Code,Severity,Priority,Failed At Station,Supervisor Notes');

      for (const row of result.rows) {
        csvRows.push([
          row.barcode || '',
          row.mo_number || '',
          row.panel_type || '',
          row.supervisor_decision === 'F' ? 'Failed (Final)' : row.supervisor_decision === 'B' ? 'Buyback' : row.supervisor_decision || '',
          row.supervisor_name || '',
          row.supervisor_decided_at || '',
          row.failure_category || '',
          row.failure_type || '',
          row.failure_reason_code || '',
          row.severity || '',
          row.priority ?? '',
          row.failed_at_station || '',
          `"${(row.supervisor_notes || '').replace(/"/g, '""')}"`
        ].join(','));
      }

      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="decided_non_spec_panels_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      console.error('Decided Non-Spec export error:', err);
      const headerLine = 'Barcode,MO Number,Panel Type,Decision,Supervisor,Supervisor Decided At,Failure Category,Failure Type,Failure Reason Code,Severity,Priority,Failed At Station,Supervisor Notes\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="decided_non_spec_panels_export.csv"');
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
        // Normalize start date to beginning of day if only a date is provided
        let fromDate = from;
        if (!from.includes('T') && !from.includes(' ')) {
          fromDate = `${from} 00:00:00`;
        }
        conditions.push(`i.created_at >= $${paramIndex++}::timestamp`);
        values.push(fromDate);
      }
      if (to) {
        // Normalize end date to end of day if only a date is provided
        let toDate = to;
        if (!to.includes('T') && !to.includes(' ')) {
          toDate = `${to} 23:59:59`;
        }
        conditions.push(`i.created_at <= $${paramIndex++}::timestamp`);
        values.push(toDate);
      }
      
      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);
      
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
        // Normalize start date to beginning of day if only a date is provided
        let fromDate = from;
        if (!from.includes('T') && !from.includes(' ')) {
          fromDate = `${from} 00:00:00`;
        }
        conditions.push(`i.created_at >= $${paramIndex++}::timestamp`);
        values.push(fromDate);
      }
      if (to) {
        // Normalize end date to end of day if only a date is provided
        let toDate = to;
        if (!to.includes('T') && !to.includes(' ')) {
          toDate = `${to} 23:59:59`;
        }
        conditions.push(`i.created_at <= $${paramIndex++}::timestamp`);
        values.push(toDate);
      }
      
      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);
      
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
    const filters = buildFiltersFromQuery(req.query);
    const { status, mo, from, to, customer, panelType } = filters;
    const { databaseManager } = await import('../config/database.js');
    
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
      if (customer) {
        conditions.push(`mo.customer_name ILIKE $${paramIndex++}`);
        values.push(`%${customer}%`);
      }
      if (panelType) {
        conditions.push(`p.panel_type = $${paramIndex++}`);
        values.push(panelType);
      }
      if (from) {
        // Normalize start date to beginning of day if only a date is provided
        let fromDate = from;
        if (!from.includes('T') && !from.includes(' ')) {
          fromDate = `${from} 00:00:00`;
        }
        conditions.push(`p.created_at >= $${paramIndex++}::timestamp`);
        values.push(fromDate);
      }
      if (to) {
        // Normalize end date to end of day if only a date is provided
        let toDate = to;
        if (!to.includes('T') && !to.includes(' ')) {
          toDate = `${to} 23:59:59`;
        }
        conditions.push(`p.created_at <= $${paramIndex++}::timestamp`);
        values.push(toDate);
      }
      
      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);
      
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

/**
 * GET /api/v1/exports/sun-simulator.csv
 * Export sun simulator test data with filters
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/sun-simulator.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const filters = buildFiltersFromQuery(req.query);
    const { from, to, barcode, tester, panelType, withinSpec } = filters;
    
    try {
      // Build WHERE conditions
      const conditions = [];
      const values = [];
      let paramIndex = 1;
      
      if (from) {
        conditions.push(`ssm.test_date >= $${paramIndex++}`);
        values.push(from);
      }
      if (to) {
        conditions.push(`ssm.test_date <= $${paramIndex++}`);
        values.push(to + ' 23:59:59');
      }
      if (barcode) {
        conditions.push(`ssm.barcode ILIKE $${paramIndex++}`);
        values.push(`%${barcode}%`);
      }
      if (tester) {
        conditions.push(`ssm.tester_name = $${paramIndex++}`);
        values.push(tester);
      }
      if (panelType) {
        conditions.push(`ssm.panel_type = $${paramIndex++}`);
        values.push(panelType);
      }
      if (withinSpec !== undefined) {
        conditions.push(`ssm.within_spec = $${paramIndex++}`);
        values.push(withinSpec);
      }
      
      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);
      
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      
      const query = `
        SELECT 
          ssm.barcode,
          ssm.panel_type,
          ssm.wattage_pmax,
          ssm.vmp,
          ssm.imp,
          ssm.voc_measured,
          ssm.isc_measured,
          ssm.test_date,
          ssm.within_spec,
          ssm.tester_name,
          ssm.notes,
          ssm.created_at,
          p.line_assignment,
          mo.order_number as mo_number
        FROM sun_simulator_measurements ssm
        LEFT JOIN panels p ON ssm.barcode = p.barcode
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        ${whereClause}
        ORDER BY ssm.test_date DESC
        LIMIT 50000
      `;
      
      const result = await databaseManager.query(query, values);
      
      // Build CSV
      const csvRows = [];
      csvRows.push('Barcode,Panel Type,Line,MO Number,Wattage (W),Vmp (V),Imp (A),Voc Measured (V),Isc Measured (A),Test Date,Within Spec,Tester Name,Notes,Created At');
      
      for (const row of result.rows) {
        csvRows.push([
          row.barcode || '',
          row.panel_type || '',
          row.line_assignment ? formatLine(row.line_assignment) : '',
          row.mo_number || '',
          row.wattage_pmax != null ? parseFloat(row.wattage_pmax).toFixed(2) : '',
          row.vmp != null ? parseFloat(row.vmp).toFixed(2) : '',
          row.imp != null ? parseFloat(row.imp).toFixed(2) : '',
          row.voc_measured != null ? parseFloat(row.voc_measured).toFixed(2) : '',
          row.isc_measured != null ? parseFloat(row.isc_measured).toFixed(2) : '',
          row.test_date || '',
          row.within_spec ? 'Yes' : 'No',
          row.tester_name || '',
          `"${(row.notes || '').replace(/"/g, '""')}"`,
          row.created_at || ''
        ].join(','));
      }
      
      // Add UTF-8 BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="sun_simulator_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      console.error('Sun Simulator export error:', err);
      const headerLine = 'Barcode,Panel Type,Line,MO Number,Wattage (W),Vmp (V),Imp (A),Voc Measured (V),Isc Measured (A),Test Date,Within Spec,Tester Name,Notes,Created At\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="sun_simulator_export.csv"');
      res.send(headerLine);
    }
  })
);

/**
 * GET /api/v1/exports/el-images.csv
 * Export EL test image metadata with filters
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/el-images.csv',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const filters = buildFiltersFromQuery(req.query);
    const { from, to, barcode } = filters;
    
    try {
      // Build WHERE conditions
      const conditions = [];
      const values = [];
      let paramIndex = 1;
      
      if (from) {
        conditions.push(`et.test_date >= $${paramIndex++}`);
        values.push(from);
      }
      if (to) {
        conditions.push(`et.test_date <= $${paramIndex++}`);
        values.push(to + ' 23:59:59');
      }
      if (barcode) {
        conditions.push(`et.barcode ILIKE $${paramIndex++}`);
        values.push(`%${barcode}%`);
      }
      
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      
      const query = `
        SELECT 
          et.barcode,
          et.test_date,
          et.result,
          et.defects,
          et.notes,
          et.image_path,
          et.front_image_path,
          et.back_image_path,
          et.image_size_bytes,
          et.image_mime_type,
          et.test_equipment,
          et.operator_name,
          et.created_at,
          p.line_assignment,
          mo.order_number as mo_number
        FROM el_tests et
        LEFT JOIN panels p ON et.barcode = p.barcode
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        ${whereClause}
        ORDER BY et.test_date DESC
        LIMIT 50000
      `;
      
      const result = await databaseManager.query(query, values);
      
      // Build CSV
      const csvRows = [];
      csvRows.push('Barcode,Panel Line,MO Number,Test Date,Result,Front Image Path,Back Image Path,Image Size (bytes),Image Type,Test Equipment,Operator Name,Defects,Notes,Created At');
      
      for (const row of result.rows) {
        const defects = row.defects ? (typeof row.defects === 'string' ? row.defects : JSON.stringify(row.defects)) : '';
        
        csvRows.push([
          row.barcode || '',
          row.line_assignment ? formatLine(row.line_assignment) : '',
          row.mo_number || '',
          row.test_date || '',
          row.result || '',
          row.front_image_path || row.image_path || '',
          row.back_image_path || '',
          row.image_size_bytes || 0,
          row.image_mime_type || '',
          row.test_equipment || '',
          row.operator_name || '',
          `"${defects.replace(/"/g, '""')}"`,
          `"${(row.notes || '').replace(/"/g, '""')}"`,
          row.created_at || ''
        ].join(','));
      }
      
      // Add UTF-8 BOM for Excel compatibility
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="el_images_${new Date().toISOString().split('T')[0]}.csv"`);
      res.send(csvContent);
    } catch (err) {
      console.error('EL Images export error:', err);
      const headerLine = 'Barcode,Panel Line,MO Number,Test Date,Result,Front Image Path,Back Image Path,Image Size (bytes),Image Type,Test Equipment,Operator Name,Defects,Notes,Created At\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="el_images_export.csv"');
      res.send(headerLine);
    }
  })
);

/**
 * GET /api/v1/exports/el-images.zip
 * Export EL test images as a ZIP file with CSV metadata and all image files
 * Role: SYSTEM_ADMIN, PRODUCTION_SUPERVISOR
 */
router.get(
  '/el-images.zip',
  guard(['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR']),
  asyncHandler(async (req, res) => {
    const filters = buildFiltersFromQuery(req.query);
    const { from, to, barcode } = filters;
    
    const tempDir = path.join(tmpdir(), `el-export-${randomUUID()}`);
    const csvPath = path.join(tempDir, 'el_images_metadata.csv');
    const projectRoot = path.resolve(__dirname, '..', '..');
    const elStorageBasePath = path.join(projectRoot, 'data', 'el');
    
    try {
      // Create temp directory
      await fs.mkdir(tempDir, { recursive: true });
      
      // Build WHERE conditions (same as CSV export)
      const conditions = [];
      const values = [];
      let paramIndex = 1;
      
      if (from) {
        conditions.push(`et.test_date >= $${paramIndex++}`);
        values.push(from);
      }
      if (to) {
        conditions.push(`et.test_date <= $${paramIndex++}`);
        values.push(to + ' 23:59:59');
      }
      if (barcode) {
        conditions.push(`et.barcode ILIKE $${paramIndex++}`);
        values.push(`%${barcode}%`);
      }
      
      // Exclude test MOs: validation test MOs and customer test MOs
      conditions.push(`(mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`);
      conditions.push(`(mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`);
      
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      
      // Query EL test data
      const query = `
        SELECT 
          et.barcode,
          et.test_date,
          et.result,
          et.defects,
          et.notes,
          et.image_path,
          et.front_image_path,
          et.back_image_path,
          et.image_size_bytes,
          et.image_mime_type,
          et.test_equipment,
          et.operator_name,
          et.created_at,
          p.line_assignment,
          mo.order_number as mo_number
        FROM el_tests et
        LEFT JOIN panels p ON et.barcode = p.barcode
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        ${whereClause}
        ORDER BY et.test_date DESC
        LIMIT 50000
      `;
      
      const result = await databaseManager.query(query, values);
      
      if (result.rows.length === 0) {
        // Clean up and return empty ZIP or error
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        return res.status(404).json({
          success: false,
          error: 'No EL images found matching the criteria'
        });
      }
      
      // Build CSV content
      const csvRows = [];
      csvRows.push('Barcode,Panel Line,MO Number,Test Date,Result,Front Image Path,Back Image Path,Image Size (bytes),Image Type,Test Equipment,Operator Name,Defects,Notes,Created At');
      
      // Collect unique image paths
      const imagePaths = new Set();
      
      for (const row of result.rows) {
        const defects = row.defects ? (typeof row.defects === 'string' ? row.defects : JSON.stringify(row.defects)) : '';
        const frontPath = row.front_image_path || row.image_path || '';
        const backPath = row.back_image_path || '';
        
        csvRows.push([
          row.barcode || '',
          row.line_assignment ? formatLine(row.line_assignment) : '',
          row.mo_number || '',
          row.test_date || '',
          row.result || '',
          frontPath,
          backPath,
          row.image_size_bytes || 0,
          row.image_mime_type || '',
          row.test_equipment || '',
          row.operator_name || '',
          `"${defects.replace(/"/g, '""')}"`,
          `"${(row.notes || '').replace(/"/g, '""')}"`,
          row.created_at || ''
        ].join(','));
        
        // Add image paths to collection (only if they exist)
        if (frontPath) imagePaths.add(frontPath);
        if (backPath) imagePaths.add(backPath);
      }
      
      // Write CSV file
      const BOM = '\uFEFF';
      const csvContent = BOM + csvRows.join('\n');
      await fs.writeFile(csvPath, csvContent, 'utf8');
      
      // Set response headers for ZIP download
      const zipFilename = `el_images_${new Date().toISOString().split('T')[0]}.zip`;
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);
      
      // Create ZIP archive
      const archive = archiver('zip', {
        zlib: { level: 9 } // Maximum compression
      });
      
      // Handle archive events
      archive.on('error', async (err) => {
        console.error('ZIP archive error:', err);
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            error: 'Failed to create ZIP archive',
            details: err.message
          });
        }
      });
      
      // Pipe archive to response
      archive.pipe(res);
      
      // Add CSV file to ZIP
      archive.file(csvPath, { name: 'el_images_metadata.csv' });
      
      // Add images to ZIP
      let imagesAdded = 0;
      let imagesSkipped = 0;
      
      for (const imagePath of imagePaths) {
        try {
          // Validate path (prevent directory traversal)
          if (imagePath.includes('..') || path.isAbsolute(imagePath)) {
            imagesSkipped++;
            continue;
          }
          
          const fullImagePath = path.join(elStorageBasePath, imagePath);
          
          // Check if file exists
          try {
            await fs.access(fullImagePath);
          } catch {
            // File doesn't exist, skip it
            imagesSkipped++;
            continue;
          }
          
          // Add file to ZIP with organized structure: images/{barcode}/{filename}
          // Extract barcode from path (panels/BARCODE/filename.jpg)
          const pathParts = imagePath.split(path.sep);
          if (pathParts.length >= 3) {
            const barcode = pathParts[1];
            const filename = pathParts.slice(2).join(path.sep);
            const zipEntryPath = `images/${barcode}/${filename}`;
            archive.file(fullImagePath, { name: zipEntryPath });
            imagesAdded++;
          } else {
            // Fallback: use original path structure
            archive.file(fullImagePath, { name: `images/${imagePath}` });
            imagesAdded++;
          }
        } catch (error) {
          console.warn(`Failed to add image to ZIP: ${imagePath}`, error.message);
          imagesSkipped++;
        }
      }
      
      // Finalize the archive
      await archive.finalize();
      
      // Clean up temp directory after a short delay (give ZIP time to stream)
      setTimeout(async () => {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }, 5000);
      
      console.log(`EL Images ZIP export completed: ${imagesAdded} images added, ${imagesSkipped} skipped`);
      
    } catch (err) {
      console.error('EL Images ZIP export error:', err);
      
      // Clean up temp directory
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
      
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error: 'Failed to create EL images ZIP export',
          details: err.message
        });
      }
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


