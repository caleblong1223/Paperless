/**
 * Station Performance API Tests
 * Tests for station performance API endpoints
 */

import request from 'supertest';
import express from 'express';
import stationPerformanceRouter from '../stationPerformance.js';

// Mock the station performance service
jest.mock('../../services/stationPerformanceService.js', () => ({
  __esModule: true,
  default: {
    recordInspectionStart: jest.fn(),
    recordInspectionComplete: jest.fn(),
    recordError: jest.fn(),
    getStationMetrics: jest.fn(),
    getAllStationsMetrics: jest.fn(),
    getOperatorMetrics: jest.fn(),
    getHistoricalData: jest.fn(),
    getStationOperators: jest.fn(),
    getAlerts: jest.fn(),
    getStatus: jest.fn()
  }
}));

import stationPerformanceService from '../../services/stationPerformanceService.js';

const app = express();
app.use(express.json());
app.use('/api/v1/station-performance', stationPerformanceRouter);

const mockService = stationPerformanceService;

describe('Station Performance API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/station-performance/inspection/start', () => {
    test('should record inspection start with valid data', async () => {
      mockService.recordInspectionStart.mockReturnValue('INSP_123');

      const inspectionData = {
        stationId: 'STATION_1',
        panelId: 'PANEL_123',
        operatorId: 'OP_001',
        metadata: { notes: 'Test inspection' }
      };

      const response = await request(app)
        .post('/api/v1/station-performance/inspection/start')
        .send(inspectionData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.inspectionId).toBeDefined();
    });

    test('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/station-performance/inspection/start')
        .send({
          stationId: 'STATION_1'
          // Missing other required fields
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required fields');
      expect(response.body.code).toBe('MISSING_FIELDS');
      expect(response.body.required).toEqual(['stationId', 'panelId', 'operatorId']);
    });
  });

  describe('POST /api/v1/station-performance/inspection/complete', () => {
    test('should record inspection completion with valid data', async () => {
      const inspectionId = 'INSP_123';
      mockService.recordInspectionStart.mockReturnValue(inspectionId);
      mockService.recordInspectionComplete.mockReturnValue({
        inspectionId,
        status: 'COMPLETED',
        completedAt: new Date().toISOString()
      });

      // First start an inspection
      const startResponse = await request(app)
        .post('/api/v1/station-performance/inspection/start')
        .send({
          stationId: 'STATION_1',
          panelId: 'PANEL_123',
          operatorId: 'OP_001'
        });

      const actualInspectionId = startResponse.body.data.inspectionId;

      const response = await request(app)
        .post('/api/v1/station-performance/inspection/complete')
        .send({
          inspectionId: actualInspectionId,
          success: true,
          results: { qualityScore: 85, defects: [] }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.inspectionId).toBe(actualInspectionId);
      expect(response.body.data.status).toBe('COMPLETED');
    });

    test('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/station-performance/inspection/complete')
        .send({
          inspectionId: 'INSP_123'
          // Missing success field
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required fields');
      expect(response.body.code).toBe('MISSING_FIELDS');
      expect(response.body.required).toEqual(['inspectionId', 'success']);
    });

    test('should return 404 for non-existent inspection', async () => {
      const error = new Error('Inspection not found');
      error.code = 'INSPECTION_NOT_FOUND';
      mockService.recordInspectionComplete.mockImplementation(() => {
        throw error;
      });

      const response = await request(app)
        .post('/api/v1/station-performance/inspection/complete')
        .send({
          inspectionId: 'NON_EXISTENT',
          success: true
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Inspection not found');
      expect(response.body.code).toBe('INSPECTION_NOT_FOUND');
    });
  });

  describe('POST /api/v1/station-performance/error', () => {
    test('should record error with valid data', async () => {
      mockService.recordError.mockReturnValue(undefined);

      const errorData = {
        stationId: 'STATION_1',
        errorType: 'CRITICAL',
        operatorId: 'OP_001',
        errorData: { message: 'Equipment malfunction' }
      };

      const response = await request(app)
        .post('/api/v1/station-performance/error')
        .send(errorData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Error recorded successfully');
    });

    test('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/station-performance/error')
        .send({
          stationId: 'STATION_1'
          // Missing other required fields
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required fields');
      expect(response.body.code).toBe('MISSING_FIELDS');
      expect(response.body.required).toEqual(['stationId', 'errorType', 'operatorId']);
    });
  });

  describe('GET /api/v1/station-performance/metrics/:stationId', () => {
    test('should get station metrics for valid station', async () => {
      mockService.getStationMetrics.mockReturnValue({
        stationId: 'STATION_1',
        timePeriod: 'REAL_TIME',
        throughput: 10,
        errorRate: 0.05,
        averageProcessingTime: 120
      });

      const response = await request(app)
        .get('/api/v1/station-performance/metrics/STATION_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.stationId).toBe('STATION_1');
      expect(response.body.data.timePeriod).toBe('REAL_TIME');
    });

    test('should get station metrics with custom time period', async () => {
      mockService.getStationMetrics.mockReturnValue({
        stationId: 'STATION_1',
        timePeriod: 'DAILY',
        throughput: 100,
        errorRate: 0.03,
        averageProcessingTime: 115
      });

      const response = await request(app)
        .get('/api/v1/station-performance/metrics/STATION_1?timePeriod=DAILY')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.timePeriod).toBe('DAILY');
    });

    test('should return 400 for invalid time period', async () => {
      const response = await request(app)
        .get('/api/v1/station-performance/metrics/STATION_1?timePeriod=INVALID')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid time period');
      expect(response.body.code).toBe('INVALID_TIME_PERIOD');
      expect(response.body.validValues).toEqual(['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY']);
    });
  });

  describe('GET /api/v1/station-performance/metrics', () => {
    test('should get all stations metrics', async () => {
      mockService.getAllStationsMetrics.mockReturnValue({
        totalStations: 4,
        overallThroughput: 400,
        overallErrorRate: 0.04,
        stations: [
          { stationId: 'STATION_1', throughput: 100 },
          { stationId: 'STATION_2', throughput: 100 },
          { stationId: 'STATION_3', throughput: 100 },
          { stationId: 'STATION_4', throughput: 100 }
        ]
      });

      const response = await request(app)
        .get('/api/v1/station-performance/metrics')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.totalStations).toBeDefined();
      expect(response.body.data.overallThroughput).toBeDefined();
      expect(response.body.data.overallErrorRate).toBeDefined();
      expect(response.body.data.stations).toBeDefined();
      expect(Array.isArray(response.body.data.stations)).toBe(true);
    });

    test('should get all stations metrics with custom time period', async () => {
      mockService.getAllStationsMetrics.mockReturnValue({
        timePeriod: 'WEEKLY',
        totalStations: 4,
        overallThroughput: 2800,
        overallErrorRate: 0.03
      });

      const response = await request(app)
        .get('/api/v1/station-performance/metrics?timePeriod=WEEKLY')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.timePeriod).toBe('WEEKLY');
    });
  });

  describe('GET /api/v1/station-performance/operator/:operatorId', () => {
    test('should get operator metrics for valid operator', async () => {
      mockService.getOperatorMetrics.mockReturnValue({
        operatorId: 'OP_001',
        timePeriod: 'REAL_TIME',
        panelsProcessed: 50,
        averageProcessingTime: 110,
        errorRate: 0.02
      });

      const response = await request(app)
        .get('/api/v1/station-performance/operator/OP_001')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.operatorId).toBe('OP_001');
      expect(response.body.data.timePeriod).toBe('REAL_TIME');
    });

    test('should get operator metrics with custom time period', async () => {
      mockService.getOperatorMetrics.mockReturnValue({
        operatorId: 'OP_001',
        timePeriod: 'HOURLY',
        panelsProcessed: 5,
        averageProcessingTime: 108
      });

      const response = await request(app)
        .get('/api/v1/station-performance/operator/OP_001?timePeriod=HOURLY')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.timePeriod).toBe('HOURLY');
    });
  });

  describe('GET /api/v1/station-performance/historical/:stationId', () => {
    test('should get historical data for station', async () => {
      mockService.getHistoricalData.mockReturnValue([
        { timestamp: new Date().toISOString(), throughput: 10, errorRate: 0.05 },
        { timestamp: new Date().toISOString(), throughput: 12, errorRate: 0.03 }
      ]);

      const response = await request(app)
        .get('/api/v1/station-performance/historical/STATION_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    test('should get historical data with custom parameters', async () => {
      mockService.getHistoricalData.mockReturnValue([
        { timestamp: new Date().toISOString(), throughput: 100 }
      ]);

      const response = await request(app)
        .get('/api/v1/station-performance/historical/STATION_1?timePeriod=WEEKLY&limit=10')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    test('should return 400 for invalid time period', async () => {
      const response = await request(app)
        .get('/api/v1/station-performance/historical/STATION_1?timePeriod=INVALID')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid time period');
      expect(response.body.code).toBe('INVALID_TIME_PERIOD');
    });
  });

  describe('GET /api/v1/station-performance/historical', () => {
    test('should get historical data for all stations', async () => {
      mockService.getHistoricalData.mockReturnValue([
        { stationId: 'STATION_1', timestamp: new Date().toISOString(), throughput: 10 },
        { stationId: 'STATION_2', timestamp: new Date().toISOString(), throughput: 12 }
      ]);

      const response = await request(app)
        .get('/api/v1/station-performance/historical')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('GET /api/v1/station-performance/operators/:stationId', () => {
    test('should get station operators', async () => {
      // This endpoint returns hardcoded operators, no service mock needed
      const response = await request(app)
        .get('/api/v1/station-performance/operators/STATION_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data).toContain('OP_001');
      expect(response.body.data).toContain('OP_002');
    });
  });

  describe('GET /api/v1/station-performance/alerts', () => {
    test('should get performance alerts', async () => {
      mockService.getAllStationsMetrics.mockReturnValue({
        alerts: [
          { id: 'ALERT_1', type: 'HIGH_ERROR_RATE', stationId: 'STATION_1' },
          { id: 'ALERT_2', type: 'LOW_THROUGHPUT', stationId: 'STATION_2' }
        ]
      });

      const response = await request(app)
        .get('/api/v1/station-performance/alerts')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('GET /api/v1/station-performance/status', () => {
    test('should get service status', async () => {
      mockService.getStatus.mockReturnValue({
        initialized: true,
        timestamp: new Date().toISOString()
      });

      const response = await request(app)
        .get('/api/v1/station-performance/status')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.initialized).toBe(true);
      expect(response.body.data.timestamp).toBeDefined();
    });
  });
});
