/**
 * Station Workflow API Tests
 * Tests for panel workflow endpoints
 */

import request from 'supertest';
import express from 'express';

jest.mock('../../services/panelWorkflowEngine.js', () => {
  const createPanelWorkflow = jest.fn();
  const processPanelAtStation = jest.fn();
  const getWorkflowState = jest.fn();
  const getWorkflowHistory = jest.fn();
  const getAllActiveWorkflows = jest.fn();
  const getCompletionStats = jest.fn();

  return {
    __esModule: true,
    default: {
      createPanelWorkflow,
      processPanelAtStation,
      getWorkflowState,
      getWorkflowHistory,
      getAllActiveWorkflows,
      getCompletionStats,
      resetForTests: jest.fn()
    }
  };
});

import stationsRouter from '../stations.js';
import panelWorkflowEngine from '../../services/panelWorkflowEngine.js';

const app = express();
app.use(express.json());
app.use('/api/v1/stations', stationsRouter);

describe('Station Workflow API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/stations/workflow/create', () => {
    test('should create new panel workflow', async () => {
      const mockWorkflow = {
        panelId: 'PANEL_123',
        barcode: 'CRS24FBPP12345',
        panelType: '72',
        operatorId: 'OPERATOR_456',
        metadata: { priority: 'HIGH' }
      };
      panelWorkflowEngine.createPanelWorkflow.mockReturnValue(mockWorkflow);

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
      expect(response.body.data).toEqual(mockWorkflow);
      expect(panelWorkflowEngine.createPanelWorkflow).toHaveBeenCalledWith(
        'PANEL_123',
        'CRS24FBPP12345',
        '72',
        'OPERATOR_456',
        { priority: 'HIGH' }
      );
    });

    test('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/stations/workflow/create')
        .send({
          panelId: 'PANEL_123',
          barcode: 'CRS24FBPP12345'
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
      panelWorkflowEngine.createPanelWorkflow.mockReturnValue({ panelId: 'PANEL_PROCESS_TEST' });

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
      panelWorkflowEngine.processPanelAtStation.mockReturnValue({
        success: true,
        action: 'ROUTE_TO_NEXT',
        nextStation: 'STATION_2_LINE_1'
      });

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
      expect(response.body.data.action).toBe('ROUTE_TO_NEXT');
      expect(panelWorkflowEngine.processPanelAtStation).toHaveBeenCalledWith(
        panelId,
        'STATION_1_LINE_1',
        expect.objectContaining({ result: 'PASS' })
      );
    });

    test('should process panel at station with FAIL result', async () => {
      panelWorkflowEngine.processPanelAtStation.mockReturnValue({
        success: false,
        action: 'WORKFLOW_FAILED',
        failureReasons: ['EL test failed']
      });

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
      panelWorkflowEngine.createPanelWorkflow.mockReturnValue({ panelId: 'PANEL_GET_TEST' });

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
      panelWorkflowEngine.getWorkflowState.mockReturnValue({
        panelId,
        currentState: 'IN_PROGRESS'
      });

      const response = await request(app)
        .get(`/api/v1/stations/workflow/${panelId}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.panelId).toBe(panelId);
      expect(response.body.data.currentState).toBe('IN_PROGRESS');
    });

    test('should return 404 for non-existent panel', async () => {
      panelWorkflowEngine.getWorkflowState.mockReturnValue(null);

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
      panelWorkflowEngine.createPanelWorkflow.mockReturnValue({ panelId: 'PANEL_HISTORY_TEST' });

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
      panelWorkflowEngine.getWorkflowHistory.mockReturnValue([
        { action: 'WORKFLOW_CREATED' },
        { action: 'PANEL_PROCESSED' }
      ]);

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
      panelWorkflowEngine.createPanelWorkflow.mockImplementation(({ panelId }) => ({ panelId }));
      panelWorkflowEngine.getAllActiveWorkflows.mockReturnValue([
        { panelId: 'PANEL_ACTIVE_1', status: 'IN_PROGRESS' },
        { panelId: 'PANEL_ACTIVE_2', status: 'IN_PROGRESS' }
      ]);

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
      expect(response.body.data).toHaveLength(2);
      expect(panelWorkflowEngine.getAllActiveWorkflows).toHaveBeenCalled();
    });
  });

  describe('GET /api/v1/stations/workflow/stats', () => {
    test('should get workflow statistics', async () => {
      panelWorkflowEngine.getCompletionStats.mockReturnValue({
        totalProcessed: 10,
        completed: 8,
        failed: 1,
        reworked: 1,
        averageProcessingTime: 120
      });

      const response = await request(app)
        .get('/api/v1/stations/workflow/stats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.totalProcessed).toBe(10);
      expect(panelWorkflowEngine.getCompletionStats).toHaveBeenCalled();
    });
  });
});
