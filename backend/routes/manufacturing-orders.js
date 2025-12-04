// Manufacturing Order Routes
// API endpoints for manufacturing order management

import express from 'express';
import manufacturingOrderController from '../controllers/manufacturing-orders/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { validateRole } from '../middleware/authorization.js';
import fbPanelReportingService from '../services/fbPanelReportingService.js';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticateToken);

// Create manufacturing order
// POST /api/manufacturing-orders
router.post('/', 
  validateRole(['PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  manufacturingOrderController.createManufacturingOrder
);

// Get all manufacturing orders with optional filtering
// GET /api/manufacturing-orders
router.get('/', 
  validateRole(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  manufacturingOrderController.getManufacturingOrders
);

// Get next manufacturing order number
// GET /api/manufacturing-orders/next-order-number
router.get('/next-order-number',
  validateRole(['PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  manufacturingOrderController.getNextOrderNumber
);

// Get F/B (Failed/B-grade) panels for a manufacturing order
// GET /api/manufacturing-orders/:id/failed-panels
router.get('/:id/failed-panels',
  validateRole(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  async (req, res) => {
    try {
      const moId = parseInt(req.params.id, 10);
      if (isNaN(moId)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid manufacturing order ID'
        });
      }

      const options = {
        includeDetails: req.query.includeDetails !== 'false',
        includeReworkHistory: req.query.includeReworkHistory !== 'false',
        includeQualityAnalysis: req.query.includeQualityAnalysis === 'true',
        includeStationBreakdown: req.query.includeStationBreakdown === 'true'
      };

      const report = await fbPanelReportingService.generateFBReportByMO(moId, options);
      
      res.json({
        success: true,
        data: report
      });
    } catch (error) {
      console.error('Error fetching F/B panels:', error);
      res.status(error.message.includes('not found') ? 404 : 500).json({
        success: false,
        error: error.message
      });
    }
  }
);

// Get manufacturing order by ID
// GET /api/manufacturing-orders/:id
router.get('/:id', 
  validateRole(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  manufacturingOrderController.getManufacturingOrderById
);

// Get manufacturing order by order number
// GET /api/manufacturing-orders/number/:orderNumber
router.get('/number/:orderNumber', 
  validateRole(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  manufacturingOrderController.getManufacturingOrderByNumber
);

// Get manufacturing order statistics
// GET /api/manufacturing-orders/:id/statistics
router.get('/:id/statistics', 
  validateRole(['PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  manufacturingOrderController.getMOStatistics
);

// Update manufacturing order
// PUT /api/manufacturing-orders/:id
router.put('/:id', 
  validateRole(['PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  manufacturingOrderController.updateManufacturingOrder
);

// Delete manufacturing order (soft delete - set status to CANCELLED)
// DELETE /api/manufacturing-orders/:id
router.delete('/:id', 
  validateRole(['QC_MANAGER', 'SYSTEM_ADMIN']),
  manufacturingOrderController.deleteManufacturingOrder
);

export default router;
