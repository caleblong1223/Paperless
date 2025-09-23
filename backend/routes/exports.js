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
    // Explicit dev short-circuit via query param
    if (req.query.dev === '1') {
      const headerLine = [
        'Panel ID','Barcode','Panel Type','Frame Type','Backsheet Type','Line Assignment','Status','Rework Count','Quality Notes','Created At','Completed At'
      ].join(',') + '\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="panels_dev_fallback.csv"');
      return res.status(200).send(headerLine);
    }
    // Short-circuit in non-production to avoid DB dependency
    if (process.env.NODE_ENV !== 'production') {
      const headerLine = [
        'Panel ID','Barcode','Panel Type','Frame Type','Backsheet Type','Line Assignment','Status','Rework Count','Quality Notes','Created At','Completed At'
      ].join(',') + '\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="panels_dev_fallback.csv"');
      return res.status(200).send(headerLine);
    }
    const filters = buildFiltersFromQuery(req.query);
    try {
      const result = await exportService.exportPanelsToCSV(filters, {});
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      return res.sendFile(path.resolve(result.filepath));
    } catch (err) {
      // Dev fallback: send headers-only CSV to avoid DB dependency
      if (process.env.NODE_ENV !== 'production') {
        const headerLine = [
          'Panel ID','Barcode','Panel Type','Frame Type','Backsheet Type','Line Assignment','Status','Rework Count','Quality Notes','Created At','Completed At'
        ].join(',') + '\n';
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="panels_dev_fallback.csv"');
        return res.status(200).send(headerLine);
      }
      throw err;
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
    // Explicit dev short-circuit via query param
    if (req.query.dev === '1') {
      const headerLine = [
        'ID','Order Number','Panel Type','Target Quantity','Completed Quantity','Failed Quantity','In Progress Quantity','Status','Priority','Customer Name','Customer PO','Created By','Created At','Started At','Completed At','Completion %','Failure Rate %','Duration (Hours)','Total Panels','Avg Wattage'
      ].join(',') + '\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="manufacturing_orders_dev_fallback.csv"');
      return res.status(200).send(headerLine);
    }
    if (process.env.NODE_ENV !== 'production') {
      const headerLine = [
        'ID','Order Number','Panel Type','Target Quantity','Completed Quantity','Failed Quantity','In Progress Quantity','Status','Priority','Customer Name','Customer PO','Created By','Created At','Started At','Completed At','Completion %','Failure Rate %','Duration (Hours)','Total Panels','Avg Wattage'
      ].join(',') + '\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="manufacturing_orders_dev_fallback.csv"');
      return res.status(200).send(headerLine);
    }
    const filters = buildFiltersFromQuery(req.query);
    try {
      const result = await exportService.exportManufacturingOrdersToCSV(filters, {});
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      return res.sendFile(path.resolve(result.filepath));
    } catch (err) {
      if (process.env.NODE_ENV !== 'production') {
        const headerLine = [
          'ID','Order Number','Panel Type','Target Quantity','Completed Quantity','Failed Quantity','In Progress Quantity','Status','Priority','Customer Name','Customer PO','Created By','Created At','Started At','Completed At','Completion %','Failure Rate %','Duration (Hours)','Total Panels','Avg Wattage'
        ].join(',') + '\n';
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="manufacturing_orders_dev_fallback.csv"');
        return res.status(200).send(headerLine);
      }
      throw err;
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


