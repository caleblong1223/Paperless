/**
 * Manufacturing Orders API Routes Tests
 * Integration tests for manufacturing order API endpoints
 */

import request from 'supertest';
import express from 'express';
import manufacturingOrdersRoutes from '../manufacturing-orders.js';

// Mock the manufacturing order service
jest.mock('../../services/manufacturingOrderService.js', () => ({
  __esModule: true,
  default: {
    createManufacturingOrder: jest.fn(),
    getManufacturingOrders: jest.fn(),
    getManufacturingOrderById: jest.fn(),
    getManufacturingOrderByNumber: jest.fn(),
    getNextOrderNumber: jest.fn(),
    updateManufacturingOrder: jest.fn(),
    deleteManufacturingOrder: jest.fn(),
    getMOStatistics: jest.fn()
  }
}));

import manufacturingOrderService from '../../services/manufacturingOrderService.js';

// Mock authentication middleware
jest.mock('../../middleware/auth.js', () => ({
  authenticateToken: (req, res, next) => {
    req.user = { id: 'test_user', role: 'PRODUCTION_SUPERVISOR' };
    next();
  }
}));

// Mock authorization middleware
jest.mock('../../middleware/authorization.js', () => ({
  validateRole: () => (req, res, next) => next()
}));

// Mock validation middleware
jest.mock('../../middleware/validation.js', () => ({
  validateRequest: (req, res, next) => next()
}));

const app = express();
app.use(express.json());
app.use('/api/v1/manufacturing-orders', manufacturingOrdersRoutes);

describe('Manufacturing Orders Routes', () => {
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
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      manufacturingOrderService.createManufacturingOrder.mockResolvedValue(mockMO);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders')
        .send(moData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Manufacturing order created successfully');
      expect(response.body.data).toBeDefined();
      expect(response.body.data.moId).toBe('MO_123');
      expect(response.body.data.panelType).toBe('36');

      // Controller adds created_by from req.user.id
      expect(manufacturingOrderService.createManufacturingOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          ...moData,
          created_by: 'test_user'
        })
      );
    });

    test('should return 400 for missing required fields', async () => {
      const error = new Error('Missing required fields: startDate');
      manufacturingOrderService.createManufacturingOrder.mockRejectedValue(error);

      const response = await request(app)
        .post('/api/v1/manufacturing-orders')
        .send({
          panelType: '36',
          quantity: 100
          // Missing startDate
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Missing required fields: startDate');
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

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid panel type');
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

      manufacturingOrderService.getManufacturingOrders.mockResolvedValue(mockMOs);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockMOs);
      expect(response.body.meta).toBeDefined();
      expect(response.body.meta.count).toBe(2);

      expect(manufacturingOrderService.getManufacturingOrders).toHaveBeenCalled();
    });

    test('should return 500 for service error', async () => {
      const error = new Error('Service error');
      error.code = 'SERVICE_ERROR';

      manufacturingOrderService.getManufacturingOrders.mockRejectedValue(error);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Failed to retrieve manufacturing orders');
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

      manufacturingOrderService.getManufacturingOrderById.mockResolvedValue(mockMO);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockMO);

      expect(manufacturingOrderService.getManufacturingOrderById).toHaveBeenCalledWith(123);
    });

    test('should return 404 for non-existent MO', async () => {
      manufacturingOrderService.getManufacturingOrderById.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/999')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Manufacturing order not found');
    });

    test('should return 400 for invalid MO ID', async () => {
      const response = await request(app)
        .get('/api/v1/manufacturing-orders/invalid')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid manufacturing order ID');
    });
  });

  describe('GET /api/v1/manufacturing-orders/number/:orderNumber', () => {
    test('should get manufacturing order by order number', async () => {
      const mockMO = {
        id: 123,
        order_number: 'MO-2024-001',
        panel_type: '36',
        target_quantity: 100,
        status: 'ACTIVE'
      };

      manufacturingOrderService.getManufacturingOrderByNumber.mockResolvedValue(mockMO);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/number/MO-2024-001')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockMO);
      expect(manufacturingOrderService.getManufacturingOrderByNumber).toHaveBeenCalledWith('MO-2024-001');
    });

    test('should return 404 for non-existent order number', async () => {
      manufacturingOrderService.getManufacturingOrderByNumber.mockResolvedValue(null);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/number/NON_EXISTENT')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Manufacturing order not found');
    });
  });

  describe('GET /api/v1/manufacturing-orders/next-order-number', () => {
    test('should get next order number', async () => {
      manufacturingOrderService.getNextOrderNumber.mockResolvedValue('MO-2024-002');

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/next-order-number')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.orderNumber).toBe('MO-2024-002');
      expect(manufacturingOrderService.getNextOrderNumber).toHaveBeenCalledWith(null);
    });

    test('should get next order number for specific year', async () => {
      manufacturingOrderService.getNextOrderNumber.mockResolvedValue('MO-2025-001');

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/next-order-number?year=2025')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.orderNumber).toBe('MO-2025-001');
      expect(manufacturingOrderService.getNextOrderNumber).toHaveBeenCalledWith(2025);
    });
  });

  describe('PUT /api/v1/manufacturing-orders/:id', () => {
    test('should update manufacturing order', async () => {
      const updateData = { status: 'ACTIVE', priority: 'HIGH' };
      const mockUpdatedMO = {
        id: 123,
        order_number: 'MO-2024-001',
        status: 'ACTIVE',
        priority: 'HIGH'
      };

      manufacturingOrderService.updateManufacturingOrder.mockResolvedValue(mockUpdatedMO);

      const response = await request(app)
        .put('/api/v1/manufacturing-orders/123')
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Manufacturing order updated successfully');
      expect(response.body.data).toEqual(mockUpdatedMO);
      expect(manufacturingOrderService.updateManufacturingOrder).toHaveBeenCalledWith(123, updateData);
    });

    test('should return 400 for invalid MO ID', async () => {
      const response = await request(app)
        .put('/api/v1/manufacturing-orders/invalid')
        .send({ status: 'ACTIVE' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid manufacturing order ID');
    });

    test('should return 404 for non-existent MO', async () => {
      const error = new Error('Manufacturing order not found');
      manufacturingOrderService.updateManufacturingOrder.mockRejectedValue(error);

      const response = await request(app)
        .put('/api/v1/manufacturing-orders/999')
        .send({ status: 'ACTIVE' })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Manufacturing order not found');
    });
  });

  describe('DELETE /api/v1/manufacturing-orders/:id', () => {
    test('should cancel (delete) manufacturing order', async () => {
      const mockCancelledMO = {
        id: 123,
        order_number: 'MO-2024-001',
        status: 'CANCELLED'
      };

      manufacturingOrderService.deleteManufacturingOrder.mockResolvedValue(mockCancelledMO);

      const response = await request(app)
        .delete('/api/v1/manufacturing-orders/123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Manufacturing order cancelled successfully');
      expect(response.body.data).toEqual(mockCancelledMO);
      expect(manufacturingOrderService.deleteManufacturingOrder).toHaveBeenCalledWith(123);
    });

    test('should return 400 for invalid MO ID', async () => {
      const response = await request(app)
        .delete('/api/v1/manufacturing-orders/invalid')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid manufacturing order ID');
    });
  });

  describe('GET /api/v1/manufacturing-orders/:id/statistics', () => {
    test('should get manufacturing order statistics', async () => {
      const mockStats = {
        moId: 123,
        totalPanels: 100,
        completedPanels: 75,
        progress: 75
      };

      manufacturingOrderService.getMOStatistics.mockResolvedValue(mockStats);

      const response = await request(app)
        .get('/api/v1/manufacturing-orders/123/statistics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockStats);
      expect(manufacturingOrderService.getMOStatistics).toHaveBeenCalledWith(123);
    });
  });
});
