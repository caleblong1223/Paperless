// Pallet Controllers
// API endpoints for pallet management operations

import palletGenerationService, { PalletGenerationError } from '../../services/palletGenerationService.js';
import palletDataService from '../../services/palletDataService.js';
import palletSheetService from '../../services/palletSheetService.js';
import { excelPalletSheetService, ExcelPalletSheetError } from '../../services/excelPalletSheetService.js';
import { manufacturingLogger } from '../../middleware/logger.js';

// Use logger directly in catch blocks to avoid context binding issues
const logger = manufacturingLogger;

// Verify service import on module load and capture method reference
let removePanelFromPalletMethod = null;

// Getter function to safely retrieve the method, with lazy initialization if needed
function getRemovePanelFromPalletMethod() {
  if (removePanelFromPalletMethod) {
    return removePanelFromPalletMethod;
  }
  
  // Fallback: try to capture it now if it wasn't captured at module load
  try {
    if (palletGenerationService && typeof palletGenerationService?.removePanelFromPallet === 'function') {
      removePanelFromPalletMethod = palletGenerationService.removePanelFromPallet.bind(palletGenerationService);
      logger.info('Lazy-captured removePanelFromPallet method reference');
      return removePanelFromPalletMethod;
    }
  } catch (error) {
    logger.error('Error accessing palletGenerationService.removePanelFromPallet in getter', {
      error: error.message,
      serviceExists: !!palletGenerationService,
      serviceType: typeof palletGenerationService
    });
  }
  
  return null;
}

const normalizePalletId = (id) => {
  if (typeof id === 'number') {
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  const normalized = String(id).trim();
  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const numericId = Number(normalized);
  return numericId > 0 ? numericId : null;
};

try {
  if (!palletGenerationService) {
    logger.error('CRITICAL: palletGenerationService import failed - service is undefined');
  } else {
    logger.info('palletGenerationService loaded successfully', {
      serviceType: typeof palletGenerationService,
      hasRemoveMethod: typeof palletGenerationService?.removePanelFromPallet === 'function',
      availableMethods: Object.keys(palletGenerationService).filter(key => typeof palletGenerationService[key] === 'function').slice(0, 10)
    });
    if (typeof palletGenerationService?.removePanelFromPallet === 'function') {
      // Capture method reference at module load time to avoid module reload issues
      removePanelFromPalletMethod = palletGenerationService.removePanelFromPallet.bind(palletGenerationService);
      logger.info('Captured removePanelFromPallet method reference at module load');
    } else {
      logger.warn('palletGenerationService.removePanelFromPallet method not found on service instance', {
        availableMethods: Object.keys(palletGenerationService).filter(key => typeof palletGenerationService[key] === 'function')
      });
    }
  }
} catch (error) {
  logger.error('Error during module load-time service verification', {
    error: error.message,
    stack: error.stack
  });
}

class PalletController {
  constructor() {
    this.logger = manufacturingLogger;
  }

  /**
   * Get all pallets with filtering and pagination
   * GET /api/v1/pallets
   */
  async getPallets(req, res) {
    try {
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

      // Parse moId - ensure it's a valid number or undefined
      let parsedMoId = undefined;
      if (moId) {
        const parsed = parseInt(moId);
        if (!isNaN(parsed) && parsed > 0) {
          parsedMoId = parsed;
        }
      }

      const pallets = await palletDataService.getPallets({
        status,
        moId: parsedMoId,
        dateRange,
        limit: parsedLimit,
        offset: parsedOffset
      });

      logger.info('Pallets retrieved via API', {
        count: pallets.data?.length || 0,
        status,
        moId: parsedMoId,
        originalMoId: moId,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: {
          pallets: pallets.data,
          pagination: pallets.pagination
        }
      });

    } catch (error) {
      logger.error('Failed to get pallets via API', {
        error: error.message,
        userId: req.user?.id,
        query: req.query
      });

      res.status(500).json({
        success: false,
        message: 'Failed to fetch pallets',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Get pallets by manufacturing order ID
   * GET /api/v1/pallets/mo/:moId
   */
  async getPalletsByMoId(req, res) {
    try {
      const { moId } = req.params;
      const moIdNum = parseInt(moId);

      if (isNaN(moIdNum)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid manufacturing order ID'
        });
      }

      const pallets = await palletDataService.getPallets({
        moId: moIdNum,
        limit: 100,
        offset: 0
      });

      logger.info('Pallets retrieved by MO ID via API', {
        moId: moIdNum,
        count: pallets.data.length,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: {
          pallets: pallets.data,
          pagination: pallets.pagination
        }
      });

    } catch (error) {
      logger.error('Failed to get pallets by MO ID via API', {
        error: error.message,
        moId: req.params.moId,
        userId: req.user?.id
      });

      res.status(500).json({
        success: false,
        message: 'Failed to fetch pallets for manufacturing order',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Get pallet by ID
   * GET /api/v1/pallets/:id
   */
  async getPalletById(req, res) {
    try {
      const { id } = req.params;
      const palletId = normalizePalletId(id);

      if (palletId === null) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      const pallet = await palletDataService.getPalletById(palletId);

      if (!pallet) {
        return res.status(404).json({
          success: false,
          message: 'Pallet not found'
        });
      }

      logger.info('Pallet retrieved by ID via API', {
        palletId,
        palletNumber: pallet.pallet_number,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: pallet
      });

    } catch (error) {
      logger.error('Failed to get pallet by ID via API', {
        error: error.message,
        palletId: req.params.id,
        userId: req.user?.id
      });

      res.status(500).json({
        success: false,
        message: 'Failed to retrieve pallet',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Get current open pallet
   * GET /api/v1/pallets/current
   */
  async getCurrentPallet(req, res) {
    try {
      console.log('Getting current pallet for user:', req.user?.id);
      const currentPallet = await palletGenerationService.getCurrentPallet({ userId: req.user?.id ?? null });
      console.log('Current pallet result:', currentPallet ? 'found' : 'not found');

      if (!currentPallet) {
        return res.status(404).json({
          success: false,
          message: 'No active pallet found'
        });
      }

      logger.info('Current pallet retrieved via API', {
        palletId: currentPallet.id,
        palletNumber: currentPallet.pallet_number,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: currentPallet
      });

    } catch (error) {
      console.error('getCurrentPallet error:', error.message);
      console.error('Stack:', error.stack);
      logger.error('Failed to get current pallet via API', {
        error: error.message,
        userId: req.user?.id,
        stack: error.stack
      });

      res.status(500).json({
        success: false,
        message: 'Failed to fetch current pallet',
        error: process.env.NODE_ENV === 'development' ? error.stack : error.message
      });
    }
  }

  /**
   * Set the current active pallet
   * POST /api/v1/pallets/:id/activate
   */
  async setCurrentPallet(req, res) {
    try {
      const palletId = parseInt(req.params.id, 10);

      if (Number.isNaN(palletId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      const result = await palletGenerationService.setCurrentPallet({
        palletId,
        updatedBy: req.user?.id ?? null
      });

      const currentPallet = await palletGenerationService.getCurrentPallet({ userId: req.user?.id ?? null });

      return res.json({
        success: true,
        message: `Pallet ${result.palletNumber} is now the active pallet`,
        data: currentPallet ?? {
          id: result.palletId,
          palletNumber: result.palletNumber,
          status: result.status,
          moId: result.moId
        }
      });
    } catch (error) {
      const statusCode = error instanceof PalletGenerationError
        ? (error.code === 'PALLET_NOT_FOUND' ? 404 : 400)
        : 500;

      logger.error('Failed to set current pallet via API', {
        error: error.message,
        errorCode: error.code,
        palletId: req.params.id,
        userId: req.user?.id
      });

      return res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to set current pallet',
        code: error.code,
        details: error.details
      });
    }
  }

  /**
   * Create new pallet (automatic or manual)
   * POST /api/v1/pallets
   */
  async createPallet(req, res) {
    try {
      const { moId, capacity, quantity, manual = false } = req.body;

      if (!moId) {
        return res.status(400).json({
          success: false,
          message: 'Manufacturing order ID is required'
        });
      }

      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      let newPallet;
      if (manual) {
        // Manual pallet creation
        const capacityNum = capacity ? parseInt(capacity) : undefined;
        const quantityNum = quantity !== undefined && quantity !== null ? parseInt(quantity) : capacityNum;
        
        // Validate capacity is provided for manual pallets
        if (!capacityNum || isNaN(capacityNum)) {
          return res.status(400).json({
            success: false,
            message: 'Capacity is required for manual pallet creation'
          });
        }
        
        // Validate quantity doesn't exceed capacity
        if (quantityNum && capacityNum && quantityNum > capacityNum) {
          return res.status(400).json({
            success: false,
            message: `Quantity (${quantityNum}) cannot exceed capacity (${capacityNum})`
          });
        }
        
        newPallet = await palletGenerationService.createManualPallet(parseInt(moId), {
          capacity: capacityNum,
          quantity: quantityNum,
          createdBy: req.user.id
        });
      } else {
        // Automatic pallet creation
        newPallet = await palletGenerationService.createAutomaticPallet({
          moId: parseInt(moId),
          createdBy: req.user.id
        });
      }

      logger.info('Pallet created via API', {
        palletId: newPallet.palletId,
        palletNumber: newPallet.palletNumber,
        moId: newPallet.moId,
        manual,
        createdBy: req.user.id
      });

      let activationResult = null;
      try {
        activationResult = await palletGenerationService.setCurrentPallet({
          palletId: newPallet.palletId,
          updatedBy: req.user.id
        });
        logger.info('Newly created pallet set as active', {
          palletId: newPallet.palletId,
          palletNumber: newPallet.palletNumber,
          moId: newPallet.moId
        });
      } catch (activationError) {
        logger.warn('Created pallet but failed to set as active', {
          palletId: newPallet.palletId,
          error: activationError.message
        });
      }

      res.status(201).json({
        success: true,
        message: 'Pallet created successfully',
        data: {
          ...newPallet,
          activated: Boolean(activationResult)
        }
      });

    } catch (error) {
      logger.error('Failed to create pallet via API', {
        error: error.message,
        errorCode: error.code,
        errorDetails: error.details,
        userId: req.user?.id,
        body: req.body,
        stack: error.stack
      });

      // Handle PalletGenerationError specifically
      if (error instanceof PalletGenerationError) {
        const statusCode = error.code === 'MO_NOT_FOUND' ? 404 : 
                          error.code === 'PALLET_NUMBER_GENERATION_FAILED' ? 500 : 400;
        return res.status(statusCode).json({
          success: false,
          message: error.message || 'Failed to create pallet',
          code: error.code,
          details: error.details,
          error: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
      }

      // Handle other errors
      const statusCode = error.message && error.message.includes('not found') ? 404 : 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to create pallet',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Add panel to pallet
   * POST /api/v1/pallets/:id/panels
   */
  async addPanelToPallet(req, res) {
    try {
      const { id } = req.params;
      const { panelId, position, panelBarcode, finalGrade } = req.body;
      const palletId = normalizePalletId(id);

      logger.debug('Add panel to pallet request', {
        palletId: id,
        parsedPalletId: palletId,
        panelId,
        panelBarcode,
        finalGrade,
        body: req.body
      });

      if (isNaN(palletId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID',
          details: `Received pallet ID: ${id}`
        });
      }

      if (!panelId) {
        return res.status(400).json({
          success: false,
          message: 'Panel ID is required',
          details: 'panelId field is missing from request body'
        });
      }

      const result = await palletGenerationService.addPanelToPallet({
        palletId,
        panelId: panelId, // UUID string, not integer
        position: position ? parseInt(position) : undefined,
        addedBy: req.user?.id || null,
        finalGrade: finalGrade
      });

      logger.info('Panel added to pallet via API', {
        palletId,
        panelId: panelId,
        position: result.position,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Panel added to pallet successfully',
        data: result
      });

    } catch (error) {
      logger.error('Failed to add panel to pallet via API', {
        error: error.message,
        errorCode: error.code,
        errorDetails: error.details,
        palletId: req.params.id,
        panelId: req.body?.panelId,
        userId: req.user?.id,
        stack: error.stack
      });

      const statusCode = error.message.includes('not found') ? 404 : 400;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to add panel to pallet',
        code: error.code || 'ADD_PANEL_FAILED',
        details: error.details || undefined,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Remove panel from pallet
   * DELETE /api/v1/pallets/:id/panels/:panelId
   */
  async removePanelFromPallet(req, res) {
    try {
      const { id, panelId } = req.params;
      const palletId = normalizePalletId(id);

      if (palletId === null) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      if (!panelId) {
        return res.status(400).json({
          success: false,
          message: 'Panel ID is required'
        });
      }

      // Verify service is available (with safe checks to avoid errors)
      if (typeof palletGenerationService === 'undefined' || palletGenerationService === null) {
        logger.error('palletGenerationService is undefined', {
          palletId,
          panelId,
          importPath: '../../services/palletGenerationService.js'
        });
        return res.status(500).json({
          success: false,
          message: 'Pallet generation service is not available. Server may need to be restarted.',
          code: 'SERVICE_UNAVAILABLE',
          details: 'The palletGenerationService module failed to load. Please restart the backend server.'
        });
      }

      // Direct service call with comprehensive error handling
      try {
        // Try to use captured method reference first
        const method = getRemovePanelFromPalletMethod();
        if (method) {
          await method({
            palletId,
            panelId: panelId, // UUID string
            removedBy: req.user?.id || null
          });
        } else {
          // Fallback: try direct service access with extra safety
          if (!palletGenerationService) {
            throw new Error('palletGenerationService is undefined');
          }
          
          // Safely check if method exists
          let methodExists = false;
          try {
            methodExists = typeof palletGenerationService?.removePanelFromPallet === 'function';
          } catch (checkError) {
            logger.error('Error checking for removePanelFromPallet method', {
              error: checkError.message,
              serviceType: typeof palletGenerationService
            });
            throw new Error('Cannot access removePanelFromPallet method on service');
          }
          
          if (!methodExists) {
            throw new Error('palletGenerationService.removePanelFromPallet is not a function');
          }
          
          await palletGenerationService.removePanelFromPallet({
            palletId,
            panelId: panelId, // UUID string
            removedBy: req.user?.id || null
          });
        }
      } catch (serviceError) {
        logger.error('Failed to call removePanelFromPallet', {
          error: serviceError.message,
          stack: serviceError.stack,
          palletId,
          panelId,
          serviceExists: !!palletGenerationService,
          serviceType: typeof palletGenerationService,
          methodReferenceExists: !!removePanelFromPalletMethod
        });
        throw serviceError; // Re-throw to be caught by outer try-catch
      }

      logger.info('Panel removed from pallet via API', {
        palletId,
        panelId,
        userId: req.user?.id
      });

      res.json({
        success: true,
        message: 'Panel removed from pallet successfully'
      });

    } catch (error) {
      logger.error('Failed to remove panel from pallet via API', {
        error: error.message,
        errorCode: error.code,
        errorDetail: error.details,
        palletId: req.params.id,
        panelId: req.params.panelId,
        userId: req.user?.id
      });

      const statusCode = error.code === 'PANEL_NOT_ON_PALLET' ? 404 : 
                        error.code === 'REMOVE_PANEL_FAILED' ? 500 : 400;
      
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to remove panel from pallet',
        code: error.code,
        details: error.details,
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Update pallet status
   * PUT /api/v1/pallets/:id/status
   */
  async updatePalletStatus(req, res) {
    try {
      const { id } = req.params;
      const { status, notes } = req.body;
      const palletId = normalizePalletId(id);

      if (palletId === null) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      if (!status) {
        return res.status(400).json({
          success: false,
          message: 'Status is required'
        });
      }

      const validStatuses = ['OPEN', 'FULL', 'ACTIVE', 'CLOSED', 'SHIPPED'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
        });
      }

      const updatedPallet = await palletGenerationService.updatePalletStatus({
        palletId,
        status,
        notes,
        updatedBy: req.user.id
      });

      logger.info('Pallet status updated via API', {
        palletId,
        oldStatus: updatedPallet.previousStatus,
        newStatus: status,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Pallet status updated successfully',
        data: updatedPallet
      });

    } catch (error) {
      logger.error('Failed to update pallet status via API', {
        error: error.message,
        palletId: req.params.id,
        status: req.body.status,
        userId: req.user?.id
      });

      const statusCode = error.message.includes('not found') ? 404 : 400;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to update pallet status',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Generate pallet sheet PDF
   * POST /api/v1/pallets/:id/generate-sheet - Generate and return metadata
   * GET /api/v1/pallets/:id/sheet - Download PDF file
   */
  async generatePalletSheet(req, res) {
    try {
      console.log(`Excel ${req.method} request for pallet:`, req.params.id);
      const { id } = req.params;
      const palletId = normalizePalletId(id);
      console.log('Normalized pallet ID:', palletId);
      
      // Parse options from body (POST) or query string (GET)
      let options = {};
      if (req.method === 'POST') {
        options = req.body?.options || req.body || {};
      } else {
        // For GET requests, parse options from query string
        // Support both JSON string in query param or individual query params
        if (req.query && req.query.options) {
          try {
            options = typeof req.query.options === 'string' 
              ? JSON.parse(req.query.options) 
              : req.query.options;
          } catch (e) {
            console.warn('Failed to parse options from query string, using empty object');
            options = {};
          }
        }
        // Also support individual query parameters that might override defaults
        if (req.query && req.query.format) options.format = req.query.format;
        if (req.query && req.query.includeSunData !== undefined) {
          options.includeSunData = req.query.includeSunData === 'true' || req.query.includeSunData === true;
        }
      }

      if (palletId === null) {
        console.log('Invalid pallet ID');
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      // POST request: Generate and return metadata
      if (req.method === 'POST') {
        const result = await excelPalletSheetService.generatePalletSheet(palletId, options);

        logger.info('Excel pallet sheet generated via API', {
          palletId,
          userId: req.user?.id,
          options
        });

        return res.status(201).json({
          success: true,
          data: result
        });
      }

      // GET request: Download Excel file
      console.log('Generating Excel for pallet:', palletId, 'with options:', options);
      const startTime = Date.now();
      let result;
      let timeoutId;
      try {
        // Add timeout wrapper for Excel generation (2 minutes)
        const generationPromise = excelPalletSheetService.generatePalletSheet(palletId, options);
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(new Error('Excel generation timed out after 2 minutes'));
          }, 120000); // 2 minute timeout
        });
        
        result = await Promise.race([generationPromise, timeoutPromise]);
        const elapsedTime = ((Date.now() - startTime) / 1000).toFixed(2);
        console.log(`Excel generation successful in ${elapsedTime}s, path:`, result.excelPath);
      } catch (genError) {
        const elapsedTime = ((Date.now() - startTime) / 1000).toFixed(2);
        console.error(`Excel generation failed after ${elapsedTime}s:`, genError.message);
        console.error('Error stack:', genError.stack);
        return res.status(500).json({
          success: false,
          message: 'Failed to generate Excel file',
          error: genError.message,
          elapsedTime: `${elapsedTime}s`
        });
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }

      logger.info('Excel pallet sheet downloaded via API', {
        palletId,
        userId: req.user?.id
      });

      // Read and send the Excel file
      const fs = await import('fs');
      // Use pallet number as-is (format like PLTMO-2025-001001 or P2024120110001 is already safe)
      const palletNumber = result.palletNumber;
      if (!palletNumber) {
        console.error('⚠️ Pallet number is missing from result:', result);
        return res.status(500).json({
          success: false,
          message: 'Pallet number not found in generated sheet',
          error: 'Missing pallet number'
        });
      }
      const filename = `${palletNumber}.xlsx`;

      console.log('📄 Reading Excel file:', result.excelPath);
      console.log('📝 Using filename:', filename);
      console.log('🔢 Pallet number:', palletNumber);

      let excelBuffer;
      try {
        excelBuffer = await fs.promises.readFile(result.excelPath);
        console.log('File read successfully, size:', excelBuffer.length);
      } catch (readError) {
        console.error('File read error:', readError.message);
        return res.status(500).json({
          success: false,
          message: 'Failed to read Excel file',
          error: readError.message
        });
      }

      // Set headers
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', excelBuffer.length);
      res.setHeader('Cache-Control', 'no-cache');

      console.log('Sending Excel file buffer');
      res.status(200).send(excelBuffer);

    } catch (error) {
      logger.error('Failed to generate pallet sheet via API', {
        error: error.message,
        palletId: req.params.id,
        userId: req.user?.id,
        stack: error.stack
      });

      // Make sure we haven't already sent a response
      if (!res.headersSent) {
        const statusCode = error.message.includes('not found') ? 404 : 500;
        res.status(statusCode).json({
          success: false,
          message: error.message || 'Failed to generate pallet sheet',
          code: error.code || 'PALLET_SHEET_GENERATION_FAILED',
          error: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
      } else {
        // If headers were already sent, we can't send JSON, so log the error
        console.error('Error occurred after response headers were sent:', error);
      }
    }
  }

  /**
   * Get pallet statistics
   * GET /api/v1/pallets/statistics
   */
  async getPalletStatistics(req, res) {
    try {
      const { dateRange, moId } = req.query;

      const statistics = await palletDataService.getPalletStatistics({
        dateRange,
        moId: moId ? parseInt(moId) : undefined
      });

      logger.info('Pallet statistics retrieved via API', {
        dateRange,
        moId,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: statistics
      });

    } catch (error) {
      logger.error('Failed to get pallet statistics via API', {
        error: error.message,
        userId: req.user?.id,
        query: req.query
      });

      res.status(500).json({
        success: false,
        message: 'Failed to retrieve pallet statistics',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Delete pallet
   * DELETE /api/v1/pallets/:id
   */
  async deletePallet(req, res) {
    try {
      const { id } = req.params;
      const palletId = normalizePalletId(id);

      if (palletId === null) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      await palletGenerationService.deletePallet({
        palletId,
        deletedBy: req.user.id
      });

      logger.info('Pallet deleted via API', {
        palletId,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Pallet deleted successfully'
      });

    } catch (error) {
      logger.error('Failed to delete pallet via API', {
        error: error.message,
        palletId: req.params.id,
        userId: req.user?.id
      });

      const statusCode = error.message.includes('not found') ? 404 : 400;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to delete pallet',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Get pallet by ID (alias for getPalletById)
   * GET /api/v1/pallets/:id
   */
  async getPallet(req, res) {
    return this.getPalletById(req, res);
  }

  /**
   * Get comprehensive pallet data compilation
   * GET /api/v1/pallets/:id/data
   */
  async getPalletData(req, res) {
    try {
      const { id } = req.params;
      const palletId = normalizePalletId(id);

      if (palletId === null) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      const palletData = await palletDataService.compilePalletData(palletId);

      logger.info('Pallet data compiled via API', {
        palletId,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: palletData
      });

    } catch (error) {
      logger.error('Failed to compile pallet data via API', {
        error: error.message,
        palletId: req.params.id,
        userId: req.user?.id
      });

      const statusCode = error.message.includes('not found') ? 404 : 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to compile pallet data',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Get pallet data summary
   * GET /api/v1/pallets/:id/summary
   */
  async getPalletSummary(req, res) {
    try {
      const { id } = req.params;
      const palletId = normalizePalletId(id);

      if (palletId === null) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      const summary = await palletDataService.getPalletDataSummary(palletId);

      if (!summary) {
        return res.status(404).json({
          success: false,
          message: 'Pallet not found'
        });
      }

      logger.info('Pallet summary retrieved via API', {
        palletId,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: summary
      });

    } catch (error) {
      logger.error('Failed to get pallet summary via API', {
        error: error.message,
        palletId: req.params.id,
        userId: req.user?.id
      });

      res.status(500).json({
        success: false,
        message: 'Failed to retrieve pallet summary',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Trigger automatic pallet generation
   * POST /api/v1/pallets/generate-automatic
   */
  async generateAutomaticPallets(req, res) {
    try {
      await palletGenerationService.checkForAutomaticGeneration();
      
      const statistics = await palletGenerationService.getGenerationStatistics();

      logger.info('Automatic pallet generation triggered via API', {
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: {
          message: 'Automatic pallet generation completed',
          statistics
        }
      });

    } catch (error) {
      logger.error('Failed to trigger automatic pallet generation via API', {
        error: error.message,
        userId: req.user?.id
      });

      res.status(500).json({
        success: false,
        message: 'Failed to trigger automatic pallet generation',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Remove panel from pallet
   * DELETE /api/v1/pallets/:id/panels/:panelId
   */
  async removePanelFromPalletById(req, res) {
    // Verify service is available before proceeding
    if (typeof palletGenerationService === 'undefined' || palletGenerationService === null) {
      logger.error('palletGenerationService is undefined in removePanelFromPalletById', {
        palletId: req.params?.id,
        panelId: req.params?.panelId
      });
      return res.status(500).json({
        success: false,
        message: 'Pallet generation service is not available. Server may need to be restarted.',
        code: 'SERVICE_UNAVAILABLE',
        details: 'The palletGenerationService module failed to load. Please restart the backend server.'
      });
    }

    // Use getter function to safely retrieve the method reference
    const method = getRemovePanelFromPalletMethod();
    if (!method) {
      logger.error('removePanelFromPalletMethod not available via getter', {
        palletId: req.params?.id,
        panelId: req.params?.panelId,
        serviceExists: !!palletGenerationService,
        serviceType: typeof palletGenerationService,
        methodReferenceExists: !!removePanelFromPalletMethod,
        hasMethod: palletGenerationService ? typeof palletGenerationService.removePanelFromPallet : 'N/A'
      });
      return res.status(500).json({
        success: false,
        message: 'Remove panel method not available. Server may need to be restarted to load new method.',
        code: 'METHOD_UNAVAILABLE',
        details: 'The removePanelFromPallet method reference could not be retrieved. Please restart the server.'
      });
    }

    // Call removePanelFromPallet directly instead of going through this.removePanelFromPallet
    // to avoid any context issues
    const { id, panelId } = req.params;
    const palletId = normalizePalletId(id);

    if (palletId === null) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pallet ID'
      });
    }

    if (!panelId) {
      return res.status(400).json({
        success: false,
        message: 'Panel ID is required'
      });
    }

    // Use the captured method reference directly
    const removeMethod = getRemovePanelFromPalletMethod();
    if (!removeMethod) {
      logger.error('removePanelFromPalletMethod not available via getter in removePanelFromPalletById', {
        palletId,
        panelId,
        serviceExists: !!palletGenerationService,
        serviceType: typeof palletGenerationService,
        methodReferenceExists: !!removePanelFromPalletMethod
      });
      return res.status(500).json({
        success: false,
        message: 'Remove panel method not available. Server may need to be restarted.',
        code: 'METHOD_UNAVAILABLE',
        details: 'The removePanelFromPallet method reference could not be retrieved.'
      });
    }

    try {
      await removeMethod({
        palletId,
        panelId: panelId, // UUID string
        removedBy: req.user?.id || null
      });

      logger.info('Panel removed from pallet via API', {
        palletId,
        panelId,
        userId: req.user?.id
      });

      return res.json({
        success: true,
        message: 'Panel removed from pallet successfully'
      });
    } catch (error) {
      logger.error('Failed to remove panel from pallet via API', {
        error: error.message,
        errorCode: error.code,
        errorDetail: error.details,
        palletId,
        panelId,
        stack: error.stack
      });

      return res.status(500).json({
        success: false,
        message: error.message || 'Failed to remove panel from pallet',
        code: error.code || 'REMOVE_PANEL_FAILED',
        details: error.details
      });
    }
  }

}

export default new PalletController();








