// Pallet management routes for automated pallet tracking
// API endpoints for pallet generation and management

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticateToken } from '../middleware/auth.js';
import palletController from '../controllers/pallets/index.js';
import { excelPalletSheetService, ExcelPalletSheetError } from '../services/excelPalletSheetService.js';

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
 * @desc    Generate pallet sheet Excel file using template
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 * @body    { options?: object } - Optional generation options
 */
router.post('/:id/generate-sheet', asyncHandler(palletController.generatePalletSheet));

/**
 * @route   GET /api/v1/pallets/:palletId/sheet
 * @desc    Get pallet sheet Excel file (download)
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
router.put('/:id/status', asyncHandler(palletController.updatePalletStatus));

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

/**
 * @route   POST /api/v1/pallets/:id/sheet/excel
 * @desc    Generate Excel pallet sheet with sun simulator data
 * @access  Private (All roles)
 * @param   {number} id - Pallet ID
 * @body    {Object} options - Generation options
 * @returns {Object} Generation result with file path and download URL
 */
router.post('/:id/sheet/excel', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const options = req.body || {};

  try {
    const result = await excelPalletSheetService.generatePalletSheet(parseInt(id), options);

    res.status(200).json({
      success: true,
      data: result,
      message: 'Excel pallet sheet generated successfully'
    });
  } catch (error) {
    if (error instanceof ExcelPalletSheetError) {
      return res.status(400).json({
        success: false,
        error: error.message,
        code: error.code,
        details: error.details
      });
    }

    res.status(500).json({
      success: false,
      error: 'Internal server error',
      details: error.message
    });
  }
}));

/**
 * @route   GET /api/v1/pallets/:id/sheet/excel/download
 * @desc    Download generated Excel pallet sheet
 * @access  Private (All roles)
 * @param   {number} id - Pallet ID
 */
router.get('/:id/sheet/excel/download', asyncHandler(async (req, res) => {
  const { id } = req.params;

  try {
    // Get pallet info to find the Excel file
    const palletData = await palletController.getPalletById({ params: { id }, user: req.user });

    if (!palletData || !palletData.excelPath) {
      return res.status(404).json({
        success: false,
        error: 'Excel pallet sheet not found for this pallet'
      });
    }

    // Stream the file to the response
    res.download(palletData.excelPath, `pallet-${palletData.pallet_number}.xlsx`, (err) => {
      if (err) {
        res.status(500).json({
          success: false,
          error: 'Error downloading Excel pallet sheet',
          details: err.message
        });
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      details: error.message
    });
  }
}));

export default router;
