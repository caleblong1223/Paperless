/**
 * Barcode Management Routes
 * API endpoints for MO barcode CRUD operations and audit logging
 */

import express from 'express';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import barcodeManagementController from '../controllers/barcodeManagementController.js';

const router = express.Router();

/**
 * @route   POST /api/v1/manufacturing-orders/:moId/barcodes/generate
 * @desc    Generate barcodes for a manufacturing order
 * @access  Private (SYSTEM_ADMIN only)
 * @body    { quantity: number }
 */
router.post(
  '/manufacturing-orders/:moId/barcodes/generate',
  authenticateToken,
  authorizeRole('SYSTEM_ADMIN'),
  barcodeManagementController.generateBarcodes
);

/**
 * @route   GET /api/v1/manufacturing-orders/:moId/barcodes
 * @desc    Get all barcodes for a manufacturing order
 * @access  Private (All authenticated users)
 * @query   includeDeleted, status, limit, offset
 */
router.get(
  '/manufacturing-orders/:moId/barcodes',
  authenticateToken,
  barcodeManagementController.getBarcodesForMO
);

/**
 * @route   POST /api/v1/manufacturing-orders/:moId/barcodes
 * @desc    Manually add a barcode to a manufacturing order
 * @access  Private (SYSTEM_ADMIN only)
 * @body    { barcode: string, notes?: string }
 */
router.post(
  '/manufacturing-orders/:moId/barcodes',
  authenticateToken,
  authorizeRole('SYSTEM_ADMIN'),
  barcodeManagementController.addManualBarcode
);

/**
 * @route   PUT /api/v1/barcodes/:barcodeId
 * @desc    Update a barcode
 * @access  Private (SYSTEM_ADMIN only)
 * @body    { notes?: string, status?: string }
 */
router.put(
  '/barcodes/:barcodeId',
  authenticateToken,
  authorizeRole('SYSTEM_ADMIN'),
  barcodeManagementController.updateBarcode
);

/**
 * @route   DELETE /api/v1/barcodes/:barcodeId
 * @desc    Delete a barcode (soft delete)
 * @access  Private (SYSTEM_ADMIN only)
 * @body    { reason?: string }
 */
router.delete(
  '/barcodes/:barcodeId',
  authenticateToken,
  authorizeRole('SYSTEM_ADMIN'),
  barcodeManagementController.deleteBarcode
);

/**
 * @route   GET /api/v1/barcode-audit
 * @desc    Get barcode audit log with filtering
 * @access  Private (SYSTEM_ADMIN, QC_MANAGER)
 * @query   moId, barcode, action, actionCategory, performedBy, stationId, dateFrom, dateTo, limit, offset
 */
router.get(
  '/barcode-audit',
  authenticateToken,
  authorizeRole('SYSTEM_ADMIN', 'QC_MANAGER'),
  barcodeManagementController.getBarcodeAuditLog
);

/**
 * @route   GET /api/v1/barcode-audit/export
 * @desc    Export barcode audit log to CSV
 * @access  Private (SYSTEM_ADMIN, QC_MANAGER)
 * @query   moId, barcode, action, actionCategory, performedBy, stationId, dateFrom, dateTo
 */
router.get(
  '/barcode-audit/export',
  authenticateToken,
  authorizeRole('SYSTEM_ADMIN', 'QC_MANAGER'),
  barcodeManagementController.exportBarcodeAuditLog
);

export default router;

