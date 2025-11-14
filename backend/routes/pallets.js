// Pallet management routes for automated pallet tracking
// API endpoints for pallet generation and management

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticateToken } from '../middleware/auth.js';
import palletController from '../controllers/pallets/index.js';

const router = express.Router();

// Apply authentication to all pallet routes
router.use(authenticateToken);

/**
 * @route   GET /api/v1/pallets
 * @desc    Get pallets with filtering and pagination
 * @access  Private (All roles)
 * @query   ?status=active|completed|shipped&moId=number&limit=50&offset=0
 */
router.get('/', asyncHandler(palletController.getPallets));

/**
 * @route   GET /api/v1/pallets/current
 * @desc    Get current open pallet (if any)
 * @access  Private (All roles)
 */
router.get('/current', asyncHandler(palletController.getCurrentPallet));

/**
 * @route   GET /api/v1/pallets/mo/:moId
 * @desc    Get all pallets for a manufacturing order
 * @access  Private (All roles)
 * @param   moId - Manufacturing order ID
 */
router.get('/mo/:moId', asyncHandler(palletController.getPalletsByMoId));

/**
 * @route   POST /api/v1/pallets/:id/activate
 * @desc    Mark a pallet as the current active pallet
 * @access  Private (Inspector/Supervisor roles)
 */
router.post('/:id/activate', asyncHandler(palletController.setCurrentPallet));

/**
 * @route   POST /api/v1/pallets
 * @desc    Create new pallet (automatic or manual)
 * @access  Private (Inspector/Supervisor roles)
 * @body    { moId: number, capacity?: number, manual?: boolean }
 */
router.post('/', asyncHandler(palletController.createPallet));

/**
 * @route   POST /api/v1/pallets/generate-automatic
 * @desc    Trigger automatic pallet generation for all active manufacturing orders
 * @access  Private (Supervisor role)
 */
router.post('/generate-automatic', asyncHandler(palletController.generateAutomaticPallets));

/**
 * @route   GET /api/v1/pallets/:palletId/data
 * @desc    Get comprehensive pallet data compilation
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 */
router.get('/:id/data', asyncHandler(palletController.getPalletData));

/**
 * @route   GET /api/v1/pallets/:palletId/summary
 * @desc    Get pallet data summary for quick access
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 */
router.get('/:id/summary', asyncHandler(palletController.getPalletSummary));

/**
 * @route   POST /api/v1/pallets/:palletId/generate-sheet
 * @desc    Generate pallet sheet PDF
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 * @body    { options?: object } - Optional generation options
 */
router.post('/:id/generate-sheet', asyncHandler(palletController.generatePalletSheet));

/**
 * @route   GET /api/v1/pallets/:palletId/sheet
 * @desc    Get pallet sheet PDF (download)
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 */
router.get('/:id/sheet', asyncHandler(palletController.generatePalletSheet));


/**
 * @route   GET /api/v1/pallets/:palletNumber
 * @desc    Get specific pallet details and contents
 * @access  Private (All roles)
 * @param   palletNumber - Pallet identification number
 */
router.get('/:id', asyncHandler(palletController.getPallet));

/**
 * @route   POST /api/v1/pallets/:palletId/panels
 * @desc    Add panel to pallet (manual scanning at Pallet Manager)
 * @access  Private (Inspector role)
 * @param   palletId - Pallet ID (numeric)
 * @body    { panelId: string, panelBarcode: string }
 */
router.post('/:id/panels', asyncHandler(palletController.addPanelToPallet));

/**
 * @route   DELETE /api/v1/pallets/:id/panels/:panelId
 * @desc    Remove panel from pallet
 * @access  Private (Inspector/Supervisor roles)
 */
router.delete('/:id/panels/:panelId', asyncHandler(palletController.removePanelFromPalletById));

/**
 * @route   PUT /api/v1/pallets/:id/status
 * @desc    Update pallet status
 * @access  Private (Inspector/Supervisor roles)
 */
router.put('/:id/status', asyncHandler(palletController.updatePalletStatusById));

/**
 * @route   DELETE /api/v1/pallets/:id
 * @desc    Delete pallet
 * @access  Private (Supervisor role)
 */
router.delete('/:id', asyncHandler(palletController.deletePallet));

/**
 * @route   GET /api/v1/pallets/statistics
 * @desc    Get pallet statistics
 * @access  Private (All roles)
 */
router.get('/statistics', asyncHandler(palletController.getPalletStatistics));

export default router;
