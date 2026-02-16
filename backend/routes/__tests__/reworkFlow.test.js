/**
 * Rework Flow API Tests
 * Tests for rework flow API endpoints
 */

import request from 'supertest';
import express from 'express';
import reworkFlowRouter from '../reworkFlow.js';
import reworkFlowService from '../../services/reworkFlowService.js';

const app = express();
app.use(express.json());
app.use('/api/v1/rework-flow', reworkFlowRouter);

describe('Rework Flow API', () => {
  beforeAll(async () => {
    await reworkFlowService.initialize();
  });

  beforeEach(() => {
    reworkFlowService.resetForTests();
  });

  describe('POST /api/v1/rework-flow/create', () => {
    test('should create rework entry with valid data', async () => {
      const reworkData = {
        panelId: 'PANEL_123',
        failureStationId: 'STATION_1',
        line: 'LINE_1',
        failureReasons: ['Quality defect', 'Solder joint issue'],
        operatorId: 'OP_001',
        metadata: { notes: 'Test rework' }
      };

      const response = await request(app)
        .post('/api/v1/rework-flow/create')
        .send(reworkData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.panelId).toBe('PANEL_123');
      expect(response.body.data.failureStationId).toBe('STATION_1');
      expect(response.body.data.line).toBe('LINE_1');
      expect(response.body.data.failureReasons).toEqual(['Quality defect', 'Solder joint issue']);
      expect(response.body.data.operatorId).toBe('OP_001');
      expect(response.body.data.status).toBe('PENDING');
      expect(response.body.data.priority).toBeDefined();
      expect(response.body.data.reworkId).toBeDefined();
    });

    test('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/rework-flow/create')
        .send({
          panelId: 'PANEL_123'
          // Missing other required fields
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required fields');
      expect(response.body.code).toBe('MISSING_FIELDS');
      expect(response.body.required).toEqual(['panelId', 'failureStationId', 'line', 'failureReasons', 'operatorId']);
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .post('/api/v1/rework-flow/create')
        .send({
          panelId: 'PANEL_123',
          failureStationId: 'STATION_1',
          line: 'INVALID_LINE',
          failureReasons: ['Quality defect'],
          operatorId: 'OP_001'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
      expect(response.body.validValues).toEqual(['LINE_1', 'LINE_2']);
    });

    test('should return 400 for invalid failure reasons', async () => {
      const response = await request(app)
        .post('/api/v1/rework-flow/create')
        .send({
          panelId: 'PANEL_123',
          failureStationId: 'STATION_1',
          line: 'LINE_1',
          failureReasons: [], // Empty array
          operatorId: 'OP_001'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failure reasons must be a non-empty array');
      expect(response.body.code).toBe('INVALID_FAILURE_REASONS');
    });
  });

  describe('GET /api/v1/rework-flow/queue/:stationId', () => {
    test('should get rework queue for station', async () => {
      const response = await request(app)
        .get('/api/v1/rework-flow/queue/STATION_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('GET /api/v1/rework-flow/queues', () => {
    test('should get all rework queues', async () => {
      const response = await request(app)
        .get('/api/v1/rework-flow/queues')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(typeof response.body.data).toBe('object');
    });
  });

  describe('POST /api/v1/rework-flow/:reworkId/assign', () => {
    test('should assign rework to operator', async () => {
      // First create a rework entry
      const createResponse = await request(app)
        .post('/api/v1/rework-flow/create')
        .send({
          panelId: 'PANEL_123',
          failureStationId: 'STATION_1',
          line: 'LINE_1',
          failureReasons: ['Quality defect'],
          operatorId: 'OP_001'
        });

      const reworkId = createResponse.body.data.reworkId;

      const response = await request(app)
        .post(`/api/v1/rework-flow/${reworkId}/assign`)
        .send({
          operatorId: 'OP_002'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.assignedOperator).toBe('OP_002');
      expect(response.body.data.status).toBe('IN_PROGRESS');
    });

    test('should return 400 for missing operator ID', async () => {
      const response = await request(app)
        .post('/api/v1/rework-flow/REWORK_123/assign')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Operator ID is required');
      expect(response.body.code).toBe('MISSING_OPERATOR_ID');
    });

    test('should return 404 for non-existent rework', async () => {
      const response = await request(app)
        .post('/api/v1/rework-flow/NON_EXISTENT/assign')
        .send({
          operatorId: 'OP_002'
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Rework entry not found');
      expect(response.body.code).toBe('REWORK_NOT_FOUND');
    });
  });

  describe('POST /api/v1/rework-flow/:reworkId/complete', () => {
    test('should complete rework successfully', async () => {
      // First create and assign a rework entry
      const createResponse = await request(app)
        .post('/api/v1/rework-flow/create')
        .send({
          panelId: 'PANEL_123',
          failureStationId: 'STATION_1',
          line: 'LINE_1',
          failureReasons: ['Quality defect'],
          operatorId: 'OP_001'
        });

      const reworkId = createResponse.body.data.reworkId;

      await request(app)
        .post(`/api/v1/rework-flow/${reworkId}/assign`)
        .send({ operatorId: 'OP_002' });

      const response = await request(app)
        .post(`/api/v1/rework-flow/${reworkId}/complete`)
        .send({
          success: true,
          operatorId: 'OP_002',
          completionData: { notes: 'Rework completed successfully' }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('COMPLETED');
      expect(response.body.data.completedAt).toBeDefined();
    });

    test('should complete rework as failed', async () => {
      // First create and assign a rework entry
      const createResponse = await request(app)
        .post('/api/v1/rework-flow/create')
        .send({
          panelId: 'PANEL_123',
          failureStationId: 'STATION_1',
          line: 'LINE_1',
          failureReasons: ['Quality defect'],
          operatorId: 'OP_001'
        });

      const reworkId = createResponse.body.data.reworkId;

      await request(app)
        .post(`/api/v1/rework-flow/${reworkId}/assign`)
        .send({ operatorId: 'OP_002' });

      const response = await request(app)
        .post(`/api/v1/rework-flow/${reworkId}/complete`)
        .send({
          success: false,
          operatorId: 'OP_002',
          completionData: { notes: 'Rework failed' }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('FAILED');
    });

    test('should return 400 for missing success flag', async () => {
      const response = await request(app)
        .post('/api/v1/rework-flow/REWORK_123/complete')
        .send({
          operatorId: 'OP_002'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Success flag is required and must be boolean');
      expect(response.body.code).toBe('INVALID_SUCCESS_FLAG');
    });

    test('should return 400 for missing operator ID', async () => {
      const response = await request(app)
        .post('/api/v1/rework-flow/REWORK_123/complete')
        .send({
          success: true
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Operator ID is required');
      expect(response.body.code).toBe('MISSING_OPERATOR_ID');
    });
  });

  describe('POST /api/v1/rework-flow/:reworkId/cancel', () => {
    test('should cancel rework', async () => {
      // First create a rework entry
      const createResponse = await request(app)
        .post('/api/v1/rework-flow/create')
        .send({
          panelId: 'PANEL_123',
          failureStationId: 'STATION_1',
          line: 'LINE_1',
          failureReasons: ['Quality defect'],
          operatorId: 'OP_001'
        });

      const reworkId = createResponse.body.data.reworkId;

      const response = await request(app)
        .post(`/api/v1/rework-flow/${reworkId}/cancel`)
        .send({
          reason: 'Cancelled by operator'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('CANCELLED');
      expect(response.body.data.cancellationReason).toBe('Cancelled by operator');
    });

    test('should return 400 for missing cancellation reason', async () => {
      const response = await request(app)
        .post('/api/v1/rework-flow/REWORK_123/cancel')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Cancellation reason is required');
      expect(response.body.code).toBe('MISSING_CANCELLATION_REASON');
    });
  });

  describe('GET /api/v1/rework-flow/history/:panelId', () => {
    test('should get rework history for panel', async () => {
      const response = await request(app)
        .get('/api/v1/rework-flow/history/PANEL_123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('GET /api/v1/rework-flow/failure-reasons/:panelId', () => {
    test('should get failure reasons for panel', async () => {
      // First create a rework entry to have failure reasons
      await request(app)
        .post('/api/v1/rework-flow/create')
        .send({
          panelId: 'PANEL_123',
          failureStationId: 'STATION_1',
          line: 'LINE_1',
          failureReasons: ['Quality defect', 'Solder joint issue'],
          operatorId: 'OP_001'
        });

      const response = await request(app)
        .get('/api/v1/rework-flow/failure-reasons/PANEL_123')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.panelId).toBe('PANEL_123');
      expect(response.body.data.failureReasons).toEqual(['Quality defect', 'Solder joint issue']);
    });

    test('should return 404 for non-existent panel', async () => {
      const response = await request(app)
        .get('/api/v1/rework-flow/failure-reasons/NON_EXISTENT')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failure reasons not found');
      expect(response.body.code).toBe('FAILURE_REASONS_NOT_FOUND');
    });
  });

  describe('GET /api/v1/rework-flow/statistics', () => {
    test('should get rework statistics', async () => {
      const response = await request(app)
        .get('/api/v1/rework-flow/statistics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.totalReworks).toBeDefined();
      expect(response.body.data.pendingReworks).toBeDefined();
      expect(response.body.data.completedReworks).toBeDefined();
    });
  });

  describe('GET /api/v1/rework-flow/status', () => {
    test('should get service status', async () => {
      const response = await request(app)
        .get('/api/v1/rework-flow/status')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.initialized).toBe(true);
      expect(response.body.data.timestamp).toBeDefined();
    });
  });
});
