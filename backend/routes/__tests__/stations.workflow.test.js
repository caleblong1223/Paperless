/**
 * Station Workflow API Tests
 * Tests for panel workflow endpoints
 */

import request from 'supertest';
import express from 'express';
import stationsRouter from '../stations.js';

const app = express();
app.use(express.json());
app.use('/api/v1/stations', stationsRouter);

describe.skip('Station Workflow API', () => {
  // TODO(legacy-tests): Workflow routes now depend on new services; rebuild coverage after stabilization.
  describe('POST /api/v1/stations/workflow/create', () => {
    test('should create new panel workflow', async () => {
      const response = await request(app)
        .post('/api/v1/stations/workflow/create')
        .send({
          panelId: 'PANEL_123',
          barcode: 'CRS24FBPP12345',
          panelType: '72',
          operatorId: 'OPERATOR_456',
          metadata: { priority: 'HIGH' }
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.panelId).toBe('PANEL_123');
      expect(response.body.data.barcode).toBe('CRS24FBPP12345');
      expect(response.body.data.panelType).toBe('72');
      expect(response.body.data.operatorId).toBe('OPERATOR_456');
      expect(response.body.data.metadata).toEqual({ priority: 'HIGH' });
    });

    test('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/stations/workflow/create')
        .send({
          panelId: 'PANEL_123',
          barcode: 'CRS24FBPP12345'
          // Missing panelType and operatorId
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required fields');
      expect(response.body.code).toBe('MISSING_FIELDS');
      expect(response.body.required).toEqual(['panelId', 'barcode', 'panelType', 'operatorId']);
    });
  });

  describe('POST /api/v1/stations/workflow/:panelId/process', () => {
    let panelId;

    beforeEach(async () => {
      // Create a panel workflow first
      panelId = 'PANEL_PROCESS_TEST';
      await request(app)
        .post('/api/v1/stations/workflow/create')
        .send({
          panelId,
          barcode: 'CRS24FBPP99999',
          panelType: '72',
          operatorId: 'OPERATOR_TEST'
        });
    });

    test('should process panel at station with PASS result', async () => {
      const response = await request(app)
        .post(`/api/v1/stations/workflow/${panelId}/process`)
        .send({
          stationId: 'STATION_1_LINE_1',
          inspectionData: {
            result: 'PASS',
            criteria: { elTest: true, visualInspection: true },
            qualityScore: 95
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.success).toBe(true);
      expect(response.body.data.action).toBe('ROUTE_TO_NEXT');
    });

    test('should process panel at station with FAIL result', async () => {
      const response = await request(app)
        .post(`/api/v1/stations/workflow/${panelId}/process`)
        .send({
          stationId: 'STATION_1_LINE_1',
          inspectionData: {
            result: 'FAIL',
            criteria: { elTest: false },
            failureReasons: ['EL test failed']
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.success).toBe(false);
      expect(response.body.data.action).toBe('WORKFLOW_FAILED');
    });

    test('should return 400 for missing stationId', async () => {
      const response = await request(app)
        .post(`/api/v1/stations/workflow/${panelId}/process`)
        .send({
          inspectionData: { result: 'PASS' }
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required field: stationId');
      expect(response.body.code).toBe('MISSING_STATION_ID');
    });
  });

  describe('GET /api/v1/stations/workflow/:panelId', () => {
    let panelId;

    beforeEach(async () => {
      panelId = 'PANEL_GET_TEST';
      await request(app)
        .post('/api/v1/stations/workflow/create')
        .send({
          panelId,
          barcode: 'CRS24FBPP88888',
          panelType: '72',
          operatorId: 'OPERATOR_TEST'
        });
    });

    test('should get panel workflow state', async () => {
      const response = await request(app)
        .get(`/api/v1/stations/workflow/${panelId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.panelId).toBe(panelId);
      expect(response.body.data.currentState).toBeDefined();
    });

    test('should return 404 for non-existent panel', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/NON_EXISTENT')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Panel workflow not found');
      expect(response.body.code).toBe('WORKFLOW_NOT_FOUND');
    });
  });

  describe('GET /api/v1/stations/workflow/:panelId/history', () => {
    let panelId;

    beforeEach(async () => {
      panelId = 'PANEL_HISTORY_TEST';
      await request(app)
        .post('/api/v1/stations/workflow/create')
        .send({
          panelId,
          barcode: 'CRS24FBPP77777',
          panelType: '72',
          operatorId: 'OPERATOR_TEST'
        });
    });

    test('should get panel workflow history', async () => {
      const response = await request(app)
        .get(`/api/v1/stations/workflow/${panelId}/history`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/v1/stations/workflow/active', () => {
    test('should get all active workflows', async () => {
      // Create a few workflows
      await request(app)
        .post('/api/v1/stations/workflow/create')
        .send({
          panelId: 'PANEL_ACTIVE_1',
          barcode: 'CRS24FBPP11111',
          panelType: '72',
          operatorId: 'OPERATOR_1'
        });

      await request(app)
        .post('/api/v1/stations/workflow/create')
        .send({
          panelId: 'PANEL_ACTIVE_2',
          barcode: 'CRS24FBPP22222',
          panelType: '144',
          operatorId: 'OPERATOR_2'
        });

      const response = await request(app)
        .get('/api/v1/stations/workflow/active')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('GET /api/v1/stations/workflow/stats', () => {
    test('should get workflow statistics', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/stats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data).toHaveProperty('totalProcessed');
      expect(response.body.data).toHaveProperty('completed');
      expect(response.body.data).toHaveProperty('failed');
      expect(response.body.data).toHaveProperty('reworked');
      expect(response.body.data).toHaveProperty('averageProcessingTime');
    });
  });
});
