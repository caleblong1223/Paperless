/**
 * Station Performance API Tests
 * Tests for station performance API endpoints
 */

import request from 'supertest';
import express from 'express';
import stationPerformanceRouter from '../stationPerformance.js';

const app = express();
app.use(express.json());
app.use('/api/v1/station-performance', stationPerformanceRouter);

describe('Station Performance API', () => {
  describe('POST /api/v1/station-performance/inspection/start', () => {
    test('should record inspection start with valid data', async () => {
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
      // First start an inspection
      const startResponse = await request(app)
        .post('/api/v1/station-performance/inspection/start')
        .send({
          stationId: 'STATION_1',
          panelId: 'PANEL_123',
          operatorId: 'OP_001'
        });

      const inspectionId = startResponse.body.data.inspectionId;

      const response = await request(app)
        .post('/api/v1/station-performance/inspection/complete')
        .send({
          inspectionId,
          success: true,
          results: { qualityScore: 85, defects: [] }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.inspectionId).toBe(inspectionId);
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
      const response = await request(app)
        .get('/api/v1/station-performance/metrics/STATION_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.stationId).toBe('STATION_1');
      expect(response.body.data.timePeriod).toBe('REAL_TIME');
    });

    test('should get station metrics with custom time period', async () => {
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
      const response = await request(app)
        .get('/api/v1/station-performance/metrics?timePeriod=WEEKLY')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.timePeriod).toBe('WEEKLY');
    });
  });

  describe('GET /api/v1/station-performance/operator/:operatorId', () => {
    test('should get operator metrics for valid operator', async () => {
      const response = await request(app)
        .get('/api/v1/station-performance/operator/OP_001')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.operatorId).toBe('OP_001');
      expect(response.body.data.timePeriod).toBe('REAL_TIME');
    });

    test('should get operator metrics with custom time period', async () => {
      const response = await request(app)
        .get('/api/v1/station-performance/operator/OP_001?timePeriod=HOURLY')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.timePeriod).toBe('HOURLY');
    });
  });

  describe('GET /api/v1/station-performance/historical/:stationId', () => {
    test('should get historical data for station', async () => {
      const response = await request(app)
        .get('/api/v1/station-performance/historical/STATION_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    test('should get historical data with custom parameters', async () => {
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
