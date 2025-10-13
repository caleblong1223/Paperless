// Pallet management routes for automated pallet tracking
// API endpoints for pallet generation and management

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticateToken } from '../middleware/auth.js';
import palletGenerationService from '../services/palletGenerationService.js';
import palletDataService from '../services/palletDataService.js';
import palletSheetService from '../services/palletSheetService.js';
// import { palletController } from '../controllers/index.js'; // Will be implemented in Task 12

const router = express.Router();

// Apply authentication to all pallet routes
router.use(authenticateToken);

/**
 * @route   GET /api/v1/pallets
 * @desc    Get pallets with filtering and pagination
 * @access  Private (All roles)
 * @query   ?status=active|completed|shipped&moId=number&limit=50&offset=0
 */
router.get('/', asyncHandler(async (req, res) => {
  try {
    // Extract query parameters
    const { 
      status, 
      moId, 
      dateRange, 
      limit = 50, 
      offset = 0 
    } = req.query;

    // Validate limit
    const parsedLimit = Math.min(parseInt(limit) || 50, 100);
    const parsedOffset = parseInt(offset) || 0;

    // For now, return mock data until the full implementation is ready
    // This allows the frontend to work while we implement the full system
    const mockPallets = [
      {
        id: 1,
        palletNumber: 'PAL-001-2024',
        moId: 1001,
        orderNumber: 'MO-1001',
        capacity: 30,
        panelCount: 25,
        totalWattage: 7500,
        averageWattage: 300,
        qualityPassRate: 98.5,
        status: 'OPEN',
        panels: [],
        createdAt: new Date().toISOString(),
        completedAt: null,
        createdBy: 'SYSTEM'
      },
      {
        id: 2,
        palletNumber: 'PAL-002-2024',
        moId: 1002,
        orderNumber: 'MO-1002',
        capacity: 30,
        panelCount: 30,
        totalWattage: 9000,
        averageWattage: 300,
        qualityPassRate: 99.2,
        status: 'COMPLETE',
        panels: [],
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        completedAt: new Date().toISOString(),
        createdBy: 'SYSTEM'
      },
      {
        id: 3,
        palletNumber: 'PAL-003-2024',
        moId: 1001,
        orderNumber: 'MO-1001',
        capacity: 30,
        panelCount: 15,
        totalWattage: 4500,
        averageWattage: 300,
        qualityPassRate: 97.8,
        status: 'PROCESSING',
        panels: [],
        createdAt: new Date(Date.now() - 172800000).toISOString(),
        completedAt: null,
        createdBy: 'SYSTEM'
      },
      {
        id: 4,
        palletNumber: 'PAL-004-2024',
        moId: 1004,
        orderNumber: 'MO-1004',
        capacity: 30,
        panelCount: 0,
        totalWattage: 0,
        averageWattage: 0,
        qualityPassRate: 0,
        status: 'OPEN',
        panels: [],
        createdAt: new Date().toISOString(),
        completedAt: null,
        createdBy: 'SYSTEM'
      },
      {
        id: 5,
        palletNumber: 'PAL-005-2024',
        moId: 1005,
        orderNumber: 'MO-1005',
        capacity: 30,
        panelCount: 30,
        totalWattage: 9000,
        averageWattage: 300,
        qualityPassRate: 99.5,
        status: 'COMPLETE',
        panels: [],
        createdAt: new Date(Date.now() - 259200000).toISOString(),
        completedAt: new Date(Date.now() - 86400000).toISOString(),
        createdBy: 'SYSTEM'
      }
    ];

    // Apply basic filtering
    let filteredPallets = mockPallets;

    if (status) {
      filteredPallets = filteredPallets.filter(pallet => pallet.status === status);
    }

    if (moId) {
      const parsedMoId = parseInt(moId);
      filteredPallets = filteredPallets.filter(pallet => pallet.moId === parsedMoId);
    }

    // Apply pagination
    const total = filteredPallets.length;
    const paginatedPallets = filteredPallets.slice(parsedOffset, parsedOffset + parsedLimit);

    return res.status(200).json({
      success: true,
      data: {
        pallets: paginatedPallets,
        pagination: {
          total,
          limit: parsedLimit,
          offset: parsedOffset,
          hasMore: parsedOffset + parsedLimit < total
        }
      }
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch pallets',
      code: 'PALLET_FETCH_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/pallets/current
 * @desc    Get current open pallet (if any)
 * @access  Private (All roles)
 */
router.get('/current', asyncHandler(async (req, res) => {
  try {
    const currentPallet = await palletGenerationService.getCurrentPallet();
    
    if (!currentPallet) {
      return res.status(404).json({
        success: false,
        error: 'No active pallet found',
        code: 'NO_ACTIVE_PALLET'
      });
    }
    
    return res.status(200).json({
      success: true,
      data: currentPallet
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch current pallet',
      code: 'CURRENT_PALLET_FETCH_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/pallets
 * @desc    Create new pallet (automatic or manual)
 * @access  Private (Inspector/Supervisor roles)
 * @body    { moId: number, capacity?: number, manual?: boolean }
 */
router.post('/', asyncHandler(async (req, res) => {
  const { moId, capacity, manual = false } = req.body;
  const createdBy = req.user?.id || 'SYSTEM';

  // Validation
  if (!moId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: moId',
      code: 'MISSING_MO_ID'
    });
  }

  if (isNaN(moId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid moId: must be a number',
      code: 'INVALID_MO_ID'
    });
  }

  try {
    console.log(`[PALLET DEBUG] Creating ${manual ? 'manual' : 'automatic'} pallet for moId: ${moId}, capacity: ${capacity}, user: ${createdBy}`);
    let result;
    
    if (manual) {
      // Create manual pallet
      result = await palletGenerationService.createManualPallet(moId, {
        capacity,
        createdBy
      });
      console.log('[PALLET DEBUG] Manual pallet created successfully:', result);
    } else {
      // Trigger automatic pallet generation
      const activeMOs = await palletGenerationService.getActiveManufacturingOrders();
      const targetMO = activeMOs.find(mo => mo.id === parseInt(moId));
      
      if (!targetMO) {
        return res.status(404).json({
          success: false,
          error: 'Manufacturing order not found or not active',
          code: 'MO_NOT_FOUND'
        });
      }
      
      await palletGenerationService.processManufacturingOrderForPalletGeneration(targetMO);
      
      result = {
        message: 'Automatic pallet generation triggered',
        moId: parseInt(moId),
        status: 'PROCESSING'
      };
    }

    return res.status(201).json({
      success: true,
      data: result
    });

  } catch (error) {
    console.error('[PALLET DEBUG] Error creating pallet:', error.message, error.stack);
    return res.status(500).json({
      success: false,
      error: 'Failed to create pallet',
      code: 'PALLET_CREATION_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/pallets/generate-automatic
 * @desc    Trigger automatic pallet generation for all active manufacturing orders
 * @access  Private (Supervisor role)
 */
router.post('/generate-automatic', asyncHandler(async (req, res) => {
  try {
    await palletGenerationService.checkForAutomaticGeneration();
    
    const statistics = await palletGenerationService.getGenerationStatistics();
    
    return res.status(200).json({
      success: true,
      data: {
        message: 'Automatic pallet generation completed',
        statistics
      }
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to trigger automatic pallet generation',
      code: 'AUTOMATIC_GENERATION_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/pallets/:palletId/data
 * @desc    Get comprehensive pallet data compilation
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 */
router.get('/:palletId/data', asyncHandler(async (req, res) => {
  const palletId = parseInt(req.params.palletId);
  
  if (isNaN(palletId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid pallet ID: must be a number',
      code: 'INVALID_PALLET_ID'
    });
  }
  
  try {
    const palletData = await palletDataService.compilePalletData(palletId);
    
    return res.status(200).json({
      success: true,
      data: palletData
    });
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to compile pallet data',
      code: 'PALLET_DATA_COMPILATION_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/pallets/:palletId/summary
 * @desc    Get pallet data summary for quick access
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 */
router.get('/:palletId/summary', asyncHandler(async (req, res) => {
  const palletId = parseInt(req.params.palletId);
  
  if (isNaN(palletId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid pallet ID: must be a number',
      code: 'INVALID_PALLET_ID'
    });
  }
  
  try {
    const summary = await palletDataService.getPalletDataSummary(palletId);
    
    if (!summary) {
      return res.status(404).json({
        success: false,
        error: 'Pallet not found',
        code: 'PALLET_NOT_FOUND'
      });
    }
    
    return res.status(200).json({
      success: true,
      data: summary
    });
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get pallet summary',
      code: 'PALLET_SUMMARY_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/pallets/:palletId/generate-sheet
 * @desc    Generate pallet sheet PDF
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 * @body    { options?: object } - Optional generation options
 */
router.post('/:palletId/generate-sheet', asyncHandler(async (req, res) => {
  const palletId = parseInt(req.params.palletId);
  const { options = {} } = req.body;
  
  if (isNaN(palletId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid pallet ID: must be a number',
      code: 'INVALID_PALLET_ID'
    });
  }
  
  try {
    const result = await palletSheetService.generatePalletSheet(palletId, options);
    
    return res.status(201).json({
      success: true,
      data: result
    });
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to generate pallet sheet',
      code: 'PALLET_SHEET_GENERATION_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/pallets/:palletId/sheet/download
 * @desc    Download generated pallet sheet PDF
 * @access  Private (All roles)
 * @param   palletId - Pallet ID (numeric)
 */
router.get('/:palletId/sheet/download', asyncHandler(async (req, res) => {
  const palletId = parseInt(req.params.palletId);
  
  if (isNaN(palletId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid pallet ID: must be a number',
      code: 'INVALID_PALLET_ID'
    });
  }
  
  try {
    const sheetInfo = palletSheetService.getGeneratedSheetInfo(palletId);
    
    if (!sheetInfo) {
      return res.status(404).json({
        success: false,
        error: 'Pallet sheet not found. Generate the sheet first.',
        code: 'SHEET_NOT_FOUND'
      });
    }
    
    // Set headers for PDF download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="pallet-sheet-${sheetInfo.palletNumber}.pdf"`);
    
    // Send the PDF file
    const fs = await import('fs');
    const fileStream = fs.createReadStream(sheetInfo.pdfPath);
    fileStream.pipe(res);
    
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to download pallet sheet',
      code: 'PALLET_SHEET_DOWNLOAD_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/pallets/:palletNumber
 * @desc    Get specific pallet details and contents
 * @access  Private (All roles)
 * @param   palletNumber - Pallet identification number
 */
router.get('/:palletNumber', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 12 - Pallet Management System
  res.status(501).json({
    success: false,
    error: 'Pallet details not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Pallet details will be implemented in Task 12',
    requestedPalletNumber: req.params.palletNumber,
    expectedResponse: {
      pallet: {
        id: 'number',
        palletNumber: 'string',
        moId: 'number',
        capacity: 'number',
        currentCount: 'number',
        status: 'string',
        panels: ['array of panel objects'],
        wattageData: 'summary statistics',
        createdAt: 'ISO timestamp',
        completedAt: 'ISO timestamp or null'
      }
    }
  });
}));

/**
 * @route   POST /api/v1/pallets/:palletId/panels
 * @desc    Add panel to pallet (manual scanning at Pallet Manager)
 * @access  Private (Inspector role)
 * @param   palletId - Pallet ID (numeric)
 * @body    { panelId: string, panelBarcode: string }
 */
router.post('/:palletId/panels', asyncHandler(async (req, res) => {
  const palletId = parseInt(req.params.palletId);
  const { panelId, panelBarcode } = req.body;
  
  if (isNaN(palletId)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid pallet ID: must be a number',
      code: 'INVALID_PALLET_ID'
    });
  }
  
  if (!panelId || !panelBarcode) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields: panelId and panelBarcode',
      code: 'MISSING_FIELDS'
    });
  }
  
  try {
    // Get current pallet info
    const palletQuery = 'SELECT * FROM pallets WHERE id = $1';
    const palletResult = await databaseManager.getPool().query(palletQuery, [palletId]);
    
    if (palletResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Pallet not found',
        code: 'PALLET_NOT_FOUND'
      });
    }
    
    const pallet = palletResult.rows[0];
    
    if (pallet.status !== 'OPEN') {
      return res.status(400).json({
        success: false,
        error: `Pallet is ${pallet.status} and cannot accept more panels`,
        code: 'PALLET_NOT_OPEN'
      });
    }
    
    // Check if panel is already on this pallet
    const duplicateCheckQuery = `
      SELECT id FROM pallet_panels 
      WHERE pallet_id = $1 AND panel_id = $2
    `;
    const duplicateCheck = await databaseManager.getPool().query(duplicateCheckQuery, [palletId, panelId]);
    
    if (duplicateCheck.rows.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'Panel is already on this pallet',
        code: 'DUPLICATE_PANEL'
      });
    }
    
    // Calculate next position
    const nextPosition = (pallet.current_panel_count || 0) + 1;
    
    // Add panel to pallet
    const addQuery = `
      INSERT INTO pallet_panels (pallet_id, panel_id, panel_barcode, position, assigned_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `;
    await databaseManager.getPool().query(addQuery, [palletId, panelId, panelBarcode, nextPosition, req.user?.id]);
    
    // Update pallet panel count and timestamp
    const updateQuery = `
      UPDATE pallets 
      SET current_panel_count = current_panel_count + 1,
          last_panel_added_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING *
    `;
    const updateResult = await databaseManager.getPool().query(updateQuery, [palletId]);
    
    logger.info('Panel manually added to pallet', { 
      panelId, 
      panelBarcode,
      palletId,
      palletNumber: pallet.pallet_number,
      newCount: nextPosition
    });
    
    return res.status(200).json({
      success: true,
      data: {
        palletId,
        palletNumber: pallet.pallet_number,
        panelBarcode,
        position: nextPosition,
        currentCount: nextPosition
      }
    });
    
  } catch (error) {
    logger.error('Failed to add panel to pallet', { error: error.message, palletId, panelId });
    
    // Check for database constraint violations
    if (error.message.includes('does not match pallet type')) {
      return res.status(400).json({
        success: false,
        error: error.message,
        code: 'PANEL_TYPE_MISMATCH'
      });
    }
    
    if (error.message.includes('Only completed panels')) {
      return res.status(400).json({
        success: false,
        error: 'Panel must be COMPLETED before adding to pallet',
        code: 'PANEL_NOT_COMPLETED'
      });
    }
    
    return res.status(500).json({
      success: false,
      error: 'Failed to add panel to pallet',
      code: 'PANEL_ADDITION_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/pallets/:palletNumber/add-panel
 * @desc    Add panel to pallet (legacy endpoint - use /:palletId/panels instead)
 * @access  Private (Inspector role)
 * @param   palletNumber - Pallet identification number
 * @body    { panelBarcode: string, position?: number }
 */
router.post('/:palletNumber/add-panel', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 12 - Pallet Management System
  res.status(501).json({
    success: false,
    error: 'Panel addition to pallet not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Panel-to-pallet assignment will be implemented in Task 12',
    requestedPalletNumber: req.params.palletNumber,
    expectedBody: {
      panelBarcode: 'string (required) - Panel barcode',
      position: 'number (optional) - Position on pallet'
    }
  });
}));

/**
 * @route   DELETE /api/v1/pallets/:palletNumber/panels/:panelId
 * @desc    Remove panel from pallet
 * @access  Private (Inspector/Supervisor roles)
 * @param   palletNumber - Pallet identification number
 * @param   panelId - Panel barcode or ID
 * @body    { reason: string }
 */
router.delete('/:palletNumber/panels/:panelId', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 12 - Pallet Management System
  res.status(501).json({
    success: false,
    error: 'Panel removal from pallet not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Panel removal will be implemented in Task 12',
    requestedPalletNumber: req.params.palletNumber,
    requestedPanelId: req.params.panelId
  });
}));

/**
 * @route   POST /api/v1/pallets/:palletNumber/complete
 * @desc    Mark pallet as complete and ready for shipping
 * @access  Private (Inspector/Supervisor roles)
 * @param   palletNumber - Pallet identification number
 * @body    { generateLabel?: boolean, notes?: string }
 */
router.post('/:palletNumber/complete', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 12 - Pallet Management System
  res.status(501).json({
    success: false,
    error: 'Pallet completion not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Pallet completion will be implemented in Task 12',
    requestedPalletNumber: req.params.palletNumber
  });
}));

/**
 * @route   GET /api/v1/pallets/:palletNumber/sheet
 * @desc    Generate and download pallet sheet (PDF/Excel)
 * @access  Private (Inspector+ roles)
 * @param   palletNumber - Pallet identification number
 * @query   ?format=pdf|xlsx&includeWattage=true
 */
router.get('/:palletNumber/sheet', asyncHandler(async (req, res) => {
  // TODO: Implement Data Export System
  res.status(501).json({
    success: false,
    error: 'Pallet sheet generation not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Pallet sheet generation will be implemented in future development',
    requestedPalletNumber: req.params.palletNumber
  });
}));

/**
 * @route   POST /api/v1/pallets/:palletNumber/print-label
 * @desc    Print pallet label using connected printer
 * @access  Private (Inspector+ roles)
 * @param   palletNumber - Pallet identification number
 * @body    { printerName?: string, copies?: number }
 */
router.post('/:palletNumber/print-label', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 20 - Label and Sticker Printing
  res.status(501).json({
    success: false,
    error: 'Pallet label printing not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Label printing will be implemented in Task 20',
    requestedPalletNumber: req.params.palletNumber
  });
}));

export default router;
