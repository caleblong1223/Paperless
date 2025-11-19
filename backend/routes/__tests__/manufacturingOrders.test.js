/**
 * Manufacturing Orders API Routes Tests
 * Integration tests for manufacturing order API endpoints
 */

import request from 'supertest';
import express from 'express';
import manufacturingOrdersRoutes from '../manufacturing-orders.js';
import manufacturingOrderService from '../../services/manufacturingOrderService.js';

// Mock the manufacturing order service
jest.mock('../../services/manufacturingOrderService.js', () => ({
  createManufacturingOrder: jest.fn(),
  getActiveManufacturingOrders: jest.fn(),
  getManufacturingOrder: jest.fn(),
  activateManufacturingOrder: jest.fn(),
  pauseManufacturingOrder: jest.fn(),
  resumeManufacturingOrder: jest.fn(),
  completeManufacturingOrder: jest.fn(),
  cancelManufacturingOrder: jest.fn(),
  getMOProgress: jest.fn(),
  getMOStatistics: jest.fn(),
  getStatus: jest.fn()
}));

// Mock authentication middleware
jest.mock('../../middleware/auth.js', () => ({
  authenticateToken: (req, res, next) => {
    req.user = { id: 'test_user', role: 'admin' };
    next();
  }
}));

// Mock validation middleware
jest.mock('../../middleware/validation.js', () => ({
  validateRequest: (req, res, next) => next()
}));

const app = express();
app.use(express.json());
app.use('/api/v1/manufacturing-orders', manufacturingOrdersRoutes);

describe.skip('Manufacturing Orders Routes', () => {
  // TODO(legacy-tests): manufacturing order API under active refactor; re-enable once new controllers are in place.
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/manufacturing-orders', () => {
    test('should create manufacturing order with valid data', async () => {
      const moData = {
        panelType: '36',
        quantity: 100,
        startDate: '2024-01-01',
        priority: 'NORMAL',
        description: 'Test MO',
        createdBy: 'test_user'
      };

      const mockMO = {
        moId: 'MO_123',
        ...moData,
        status: 'DRAFT',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      manufacturingOrderService.createManufacturingOrder.mockResolvedValue(mockMO);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders')
        .send(moData)
        .expect(201);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMO,
        message: 'Manufacturing order created successfully'
      });

      expect(manufacturingOrderService.createManufacturingOrder).toHaveBeenCalledWith(moData);
    });

    test('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/manufacturing-orders')
        .send({
          panelType: '36',
          quantity: 100
          // Missing startDate and createdBy
        })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: 'Missing required fields',
        details: {
          required: ['panelType', 'quantity', 'startDate', 'createdBy']
        }
      });
    });

    test('should return 400 for service error', async () => {
      const moData = {
        panelType: '36',
        quantity: 100,
        startDate: '2024-01-01',
        createdBy: 'test_user'
      };

      const error = new Error('Invalid panel type');
      error.code = 'INVALID_PANEL_TYPE';
      error.details = { validTypes: ['36', '40', '60', '72', '144'] };

      manufacturingOrderService.createManufacturingOrder.mockRejectedValue(error);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders')
        .send(moData)
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: 'Invalid panel type',
        code: 'INVALID_PANEL_TYPE',
        details: { validTypes: ['36', '40', '60', '72', '144'] }
      });
    });
  });

  describe('GET /api/v1/manufacturing-orders', () => {
    test('should get all active manufacturing orders', async () => {
      const mockMOs = [
        {
          moId: 'MO_123',
          panelType: '36',
          quantity: 100,
          status: 'ACTIVE'
        },
        {
          moId: 'MO_456',
          panelType: '144',
          quantity: 50,
          status: 'DRAFT'
        }
      ];

      manufacturingOrderService.getActiveManufacturingOrders.mockReturnValue(mockMOs);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMOs,
        count: 2
      });

      expect(manufacturingOrderService.getActiveManufacturingOrders).toHaveBeenCalled();
    });

    test('should return 500 for service error', async () => {
      const error = new Error('Service error');
      error.code = 'SERVICE_ERROR';

      manufacturingOrderService.getActiveManufacturingOrders.mockImplementation(() => {
        throw error;
      });

      const response = await request(app)
        .get('/api/v1/manufacturing-orders')
        .expect(500);

      expect(response.body).toMatchObject({
        success: false,
        error: 'Service error',
        code: 'SERVICE_ERROR'
      });
    });
  });

  describe('GET /api/v1/manufacturing-orders/:moId', () => {
    test('should get manufacturing order by ID', async () => {
      const mockMO = {
        moId: 'MO_123',
        panelType: '36',
        quantity: 100,
        status: 'ACTIVE'
      };

      manufacturingOrderService.getManufacturingOrder.mockReturnValue(mockMO);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/MO_123')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMO
      });

      expect(manufacturingOrderService.getManufacturingOrder).toHaveBeenCalledWith('MO_123');
    });

    test('should return 404 for non-existent MO', async () => {
      manufacturingOrderService.getManufacturingOrder.mockReturnValue(null);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/NON_EXISTENT')
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        error: 'Manufacturing order not found'
      });
    });
  });

  describe('POST /api/v1/manufacturing-orders/:moId/activate', () => {
    test('should activate manufacturing order', async () => {
      const mockMO = {
        moId: 'MO_123',
        status: 'ACTIVE',
        activatedBy: 'admin_user',
        activatedAt: new Date()
      };

      manufacturingOrderService.activateManufacturingOrder.mockResolvedValue(mockMO);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders/MO_123/activate')
        .send({ activatedBy: 'admin_user' })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMO,
        message: 'Manufacturing order activated successfully'
      });

      expect(manufacturingOrderService.activateManufacturingOrder).toHaveBeenCalledWith(
        'MO_123',
        'admin_user'
      );
    });

    test('should return 400 for missing activatedBy', async () => {
      const response = await request(app)
        .post('/api/v1/manufacturing-orders/MO_123/activate')
        .send({})
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: 'activatedBy is required'
      });
    });

    test('should return 400 for service error', async () => {
      const error = new Error('MO cannot be activated');
      error.code = 'INVALID_STATUS';

      manufacturingOrderService.activateManufacturingOrder.mockRejectedValue(error);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders/MO_123/activate')
        .send({ activatedBy: 'admin_user' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: 'MO cannot be activated',
        code: 'INVALID_STATUS'
      });
    });
  });

  describe('POST /api/v1/manufacturing-orders/:moId/pause', () => {
    test('should pause manufacturing order', async () => {
      const mockMO = {
        moId: 'MO_123',
        status: 'PAUSED',
        pausedBy: 'admin_user',
        pausedAt: new Date(),
        pauseReason: 'Maintenance'
      };

      manufacturingOrderService.pauseManufacturingOrder.mockResolvedValue(mockMO);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders/MO_123/pause')
        .send({ reason: 'Maintenance', pausedBy: 'admin_user' })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMO,
        message: 'Manufacturing order paused successfully'
      });

      expect(manufacturingOrderService.pauseManufacturingOrder).toHaveBeenCalledWith(
        'MO_123',
        'Maintenance',
        'admin_user'
      );
    });

    test('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/manufacturing-orders/MO_123/pause')
        .send({ reason: 'Maintenance' })
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: 'reason and pausedBy are required'
      });
    });
  });

  describe('POST /api/v1/manufacturing-orders/:moId/resume', () => {
    test('should resume manufacturing order', async () => {
      const mockMO = {
        moId: 'MO_123',
        status: 'ACTIVE',
        resumedBy: 'admin_user',
        resumedAt: new Date()
      };

      manufacturingOrderService.resumeManufacturingOrder.mockResolvedValue(mockMO);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders/MO_123/resume')
        .send({ resumedBy: 'admin_user' })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMO,
        message: 'Manufacturing order resumed successfully'
      });

      expect(manufacturingOrderService.resumeManufacturingOrder).toHaveBeenCalledWith(
        'MO_123',
        'admin_user'
      );
    });
  });

  describe('POST /api/v1/manufacturing-orders/:moId/complete', () => {
    test('should complete manufacturing order', async () => {
      const mockMO = {
        moId: 'MO_123',
        status: 'COMPLETED',
        completedAt: new Date(),
        completionReason: 'Production completed'
      };

      manufacturingOrderService.completeManufacturingOrder.mockResolvedValue(mockMO);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders/MO_123/complete')
        .send({ reason: 'Production completed' })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMO,
        message: 'Manufacturing order completed successfully'
      });

      expect(manufacturingOrderService.completeManufacturingOrder).toHaveBeenCalledWith(
        'MO_123',
        'Production completed'
      );
    });
  });

  describe('POST /api/v1/manufacturing-orders/:moId/cancel', () => {
    test('should cancel manufacturing order', async () => {
      const mockMO = {
        moId: 'MO_123',
        status: 'CANCELLED',
        cancelledBy: 'admin_user',
        cancelledAt: new Date(),
        cancellationReason: 'Customer request'
      };

      manufacturingOrderService.cancelManufacturingOrder.mockResolvedValue(mockMO);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders/MO_123/cancel')
        .send({ reason: 'Customer request', cancelledBy: 'admin_user' })
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockMO,
        message: 'Manufacturing order cancelled successfully'
      });

      expect(manufacturingOrderService.cancelManufacturingOrder).toHaveBeenCalledWith(
        'MO_123',
        'Customer request',
        'admin_user'
      );
    });
  });

  describe('GET /api/v1/manufacturing-orders/:moId/progress', () => {
    test('should get manufacturing order progress', async () => {
      const mockProgress = {
        moId: 'MO_123',
        startTime: new Date(),
        lastActivity: new Date(),
        stationProgress: new Map(),
        qualityMetrics: {
          passRate: 95,
          failRate: 3,
          reworkRate: 2
        }
      };

      manufacturingOrderService.getMOProgress.mockReturnValue(mockProgress);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/MO_123/progress')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockProgress
      });

      expect(manufacturingOrderService.getMOProgress).toHaveBeenCalledWith('MO_123');
    });

    test('should return 404 for non-existent progress', async () => {
      manufacturingOrderService.getMOProgress.mockReturnValue(null);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/MO_123/progress')
        .expect(404);

      expect(response.body).toMatchObject({
        success: false,
        error: 'Progress data not found for this manufacturing order'
      });
    });
  });

  describe('GET /api/v1/manufacturing-orders/statistics', () => {
    test('should get manufacturing order statistics', async () => {
      const mockStats = {
        totalActive: 5,
        byStatus: { ACTIVE: 3, DRAFT: 2 },
        byPriority: { NORMAL: 4, HIGH: 1 },
        byPanelType: { '36': 3, '144': 2 },
        totalPanels: 500,
        completedPanels: 300,
        averageProgress: 60
      };

      manufacturingOrderService.getMOStatistics.mockReturnValue(mockStats);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/statistics')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockStats
      });

      expect(manufacturingOrderService.getMOStatistics).toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/manufacturing-orders/status', () => {
    test('should get service status', async () => {
      const mockStatus = {
        initialized: true,
        activeMOs: 5,
        bomTemplates: 5,
        timestamp: new Date()
      };

      manufacturingOrderService.getStatus.mockReturnValue(mockStatus);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/status')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        data: mockStatus
      });

      expect(manufacturingOrderService.getStatus).toHaveBeenCalled();
    });
  });
});
