// Pallet Controllers
// API endpoints for pallet management operations

import palletGenerationService from '../../services/palletGenerationService.js';
import palletDataService from '../../services/palletDataService.js';
import palletSheetService from '../../services/palletSheetService.js';
import { manufacturingLogger } from '../../middleware/logger.js';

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

      const pallets = await palletDataService.getPallets({
        status,
        moId: moId ? parseInt(moId) : undefined,
        dateRange,
        limit: parsedLimit,
        offset: parsedOffset
      });

      this.logger.info('Pallets retrieved via API', {
        count: pallets.length,
        status,
        moId,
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
      this.logger.error('Failed to get pallets via API', {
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
   * Get pallet by ID
   * GET /api/v1/pallets/:id
   */
  async getPalletById(req, res) {
    try {
      const { id } = req.params;
      const palletId = parseInt(id);

      if (isNaN(palletId)) {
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

      this.logger.info('Pallet retrieved by ID via API', {
        palletId,
        palletNumber: pallet.pallet_number,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: pallet
      });

    } catch (error) {
      this.logger.error('Failed to get pallet by ID via API', {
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
      const currentPallet = await palletGenerationService.getCurrentPallet();

      if (!currentPallet) {
        return res.status(404).json({
          success: false,
          message: 'No active pallet found'
        });
      }

      this.logger.info('Current pallet retrieved via API', {
        palletId: currentPallet.id,
        palletNumber: currentPallet.pallet_number,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: currentPallet
      });

    } catch (error) {
      this.logger.error('Failed to get current pallet via API', {
        error: error.message,
        userId: req.user?.id
      });

      res.status(500).json({
        success: false,
        message: 'Failed to fetch current pallet',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
    }
  }

  /**
   * Create new pallet (automatic or manual)
   * POST /api/v1/pallets
   */
  async createPallet(req, res) {
    try {
      const { moId, capacity, manual = false } = req.body;

      if (!moId) {
        return res.status(400).json({
          success: false,
          message: 'Manufacturing order ID is required'
        });
      }

      let newPallet;
      if (manual) {
        // Manual pallet creation
        newPallet = await palletGenerationService.createManualPallet({
          moId: parseInt(moId),
          capacity: capacity ? parseInt(capacity) : undefined,
          createdBy: req.user.id
        });
      } else {
        // Automatic pallet creation
        newPallet = await palletGenerationService.createAutomaticPallet({
          moId: parseInt(moId),
          createdBy: req.user.id
        });
      }

      this.logger.info('Pallet created via API', {
        palletId: newPallet.palletId,
        palletNumber: newPallet.palletNumber,
        moId: newPallet.moId,
        manual,
        createdBy: req.user.id
      });

      res.status(201).json({
        success: true,
        message: 'Pallet created successfully',
        data: newPallet
      });

    } catch (error) {
      this.logger.error('Failed to create pallet via API', {
        error: error.message,
        userId: req.user?.id,
        body: req.body
      });

      const statusCode = error.message.includes('not found') ? 404 : 400;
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
      const { panelId, position } = req.body;
      const palletId = parseInt(id);

      if (isNaN(palletId)) {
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

      const result = await palletGenerationService.addPanelToPallet({
        palletId,
        panelId: parseInt(panelId),
        position: position ? parseInt(position) : undefined,
        addedBy: req.user.id
      });

      this.logger.info('Panel added to pallet via API', {
        palletId,
        panelId: parseInt(panelId),
        position: result.position,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Panel added to pallet successfully',
        data: result
      });

    } catch (error) {
      this.logger.error('Failed to add panel to pallet via API', {
        error: error.message,
        palletId: req.params.id,
        panelId: req.body.panelId,
        userId: req.user?.id
      });

      const statusCode = error.message.includes('not found') ? 404 : 400;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to add panel to pallet',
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
      const palletId = parseInt(id);
      const panelIdInt = parseInt(panelId);

      if (isNaN(palletId) || isNaN(panelIdInt)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID or panel ID'
        });
      }

      await palletGenerationService.removePanelFromPallet({
        palletId,
        panelId: panelIdInt,
        removedBy: req.user.id
      });

      this.logger.info('Panel removed from pallet via API', {
        palletId,
        panelId: panelIdInt,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Panel removed from pallet successfully'
      });

    } catch (error) {
      this.logger.error('Failed to remove panel from pallet via API', {
        error: error.message,
        palletId: req.params.id,
        panelId: req.params.panelId,
        userId: req.user?.id
      });

      const statusCode = error.message.includes('not found') ? 404 : 400;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to remove panel from pallet',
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
      const palletId = parseInt(id);

      if (isNaN(palletId)) {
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

      const validStatuses = ['OPEN', 'COMPLETE', 'SHIPPED'];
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

      this.logger.info('Pallet status updated via API', {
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
      this.logger.error('Failed to update pallet status via API', {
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
   * GET /api/v1/pallets/:id/sheet
   */
  async generatePalletSheet(req, res) {
    try {
      const { id } = req.params;
      const palletId = parseInt(id);

      if (isNaN(palletId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      const pdfBuffer = await palletSheetService.generatePalletSheet(palletId);

      this.logger.info('Pallet sheet generated via API', {
        palletId,
        userId: req.user.id
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="pallet-${palletId}-sheet.pdf"`);
      res.send(pdfBuffer);

    } catch (error) {
      this.logger.error('Failed to generate pallet sheet via API', {
        error: error.message,
        palletId: req.params.id,
        userId: req.user?.id
      });

      const statusCode = error.message.includes('not found') ? 404 : 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to generate pallet sheet',
        error: process.env.NODE_ENV === 'development' ? error.stack : undefined
      });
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

      this.logger.info('Pallet statistics retrieved via API', {
        dateRange,
        moId,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: statistics
      });

    } catch (error) {
      this.logger.error('Failed to get pallet statistics via API', {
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
      const palletId = parseInt(id);

      if (isNaN(palletId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      await palletGenerationService.deletePallet({
        palletId,
        deletedBy: req.user.id
      });

      this.logger.info('Pallet deleted via API', {
        palletId,
        userId: req.user.id
      });

      res.json({
        success: true,
        message: 'Pallet deleted successfully'
      });

    } catch (error) {
      this.logger.error('Failed to delete pallet via API', {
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
      const palletId = parseInt(id);

      if (isNaN(palletId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid pallet ID'
        });
      }

      const palletData = await palletDataService.compilePalletData(palletId);

      this.logger.info('Pallet data compiled via API', {
        palletId,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: palletData
      });

    } catch (error) {
      this.logger.error('Failed to compile pallet data via API', {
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
      const palletId = parseInt(id);

      if (isNaN(palletId)) {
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

      this.logger.info('Pallet summary retrieved via API', {
        palletId,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: summary
      });

    } catch (error) {
      this.logger.error('Failed to get pallet summary via API', {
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

      this.logger.info('Automatic pallet generation triggered via API', {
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
      this.logger.error('Failed to trigger automatic pallet generation via API', {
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
    return this.removePanelFromPallet(req, res);
  }

  /**
   * Update pallet status
   * PUT /api/v1/pallets/:id/status
   */
  async updatePalletStatusById(req, res) {
    return this.updatePalletStatus(req, res);
  }
}

export default new PalletController();











