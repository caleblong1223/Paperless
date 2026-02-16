/**
 * Manual Entry API Tests
 * Tests for manual entry API endpoints
 */

import request from 'supertest';
import express from 'express';
import manualEntryRouter from '../manualEntry.js';

const app = express();
app.use(express.json());
app.use('/api/v1/manual-entry', manualEntryRouter);

describe('Manual Entry API', () => {
  describe('POST /api/v1/manual-entry/:stationId/:panelId', () => {
    test('should save manual entry data successfully', async () => {
      const response = await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 350,
            vmp: 40.5,
            imp: 8.6
          },
          timestamp: '2024-01-01T00:00:00Z'
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.stationId).toBe('STATION_4');
      expect(response.body.data.panelId).toBe('PANEL_123');
      expect(response.body.data.line).toBe('LINE_1');
      expect(response.body.data.measurements.wattage).toBe(350);
      expect(response.body.data.measurements.vmp).toBe(40.5);
      expect(response.body.data.measurements.imp).toBe(8.6);
    });

    test('should return 400 for missing line', async () => {
      const response = await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          measurements: {
            wattage: 350,
            vmp: 40.5,
            imp: 8.6
          }
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required field: line');
      expect(response.body.code).toBe('MISSING_LINE');
    });

    test('should return 400 for missing measurements', async () => {
      const response = await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required field: measurements');
      expect(response.body.code).toBe('MISSING_MEASUREMENTS');
    });

    test('should return 400 for invalid wattage', async () => {
      const response = await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 1500, // Too high
            vmp: 40.5,
            imp: 8.6
          }
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Validation failed');
      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(response.body.details).toContain('Wattage must be between 0 and 1000W');
    });

    test('should return 400 for invalid Vmp', async () => {
      const response = await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 350,
            vmp: 150, // Too high
            imp: 8.6
          }
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Validation failed');
      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(response.body.details).toContain('Vmp must be between 0 and 100V');
    });

    test('should return 400 for invalid Imp', async () => {
      const response = await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 350,
            vmp: 40.5,
            imp: 25 // Too high
          }
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Validation failed');
      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(response.body.details).toContain('Imp must be between 0 and 20A');
    });

    test('should handle null values correctly', async () => {
      const response = await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: null,
            vmp: 40.5,
            imp: null
          }
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.measurements.wattage).toBe(null);
      expect(response.body.data.measurements.vmp).toBe(40.5);
      expect(response.body.data.measurements.imp).toBe(null);
    });
  });

  describe('GET /api/v1/manual-entry/:stationId/:panelId', () => {
    beforeEach(async () => {
      // Create test data
      await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 350,
            vmp: 40.5,
            imp: 8.6
          }
        });
    });

    test('should get manual entry data successfully', async () => {
      const response = await request(app)
        .get('/api/v1/manual-entry/STATION_4/PANEL_123?line=LINE_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.stationId).toBe('STATION_4');
      expect(response.body.data.panelId).toBe('PANEL_123');
      expect(response.body.data.line).toBe('LINE_1');
      expect(response.body.data.measurements.wattage).toBe(350);
    });

    test('should return 404 for non-existent data', async () => {
      const response = await request(app)
        .get('/api/v1/manual-entry/STATION_4/PANEL_999?line=LINE_1')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Manual entry data not found');
      expect(response.body.code).toBe('NOT_FOUND');
    });

    test('should return 400 for missing line parameter', async () => {
      const response = await request(app)
        .get('/api/v1/manual-entry/STATION_4/PANEL_123')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required query parameter: line');
      expect(response.body.code).toBe('MISSING_LINE');
    });

    test('should return 400 for invalid line parameter', async () => {
      const response = await request(app)
        .get('/api/v1/manual-entry/STATION_4/PANEL_123?line=INVALID_LINE')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
    });
  });

  describe('PUT /api/v1/manual-entry/:stationId/:panelId', () => {
    beforeEach(async () => {
      // Create test data
      await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 350,
            vmp: 40.5,
            imp: 8.6
          }
        });
    });

    test('should update manual entry data successfully', async () => {
      const response = await request(app)
        .put('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 400,
            vmp: 45.0,
            imp: 9.0
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.measurements.wattage).toBe(400);
      expect(response.body.data.measurements.vmp).toBe(45.0);
      expect(response.body.data.measurements.imp).toBe(9.0);
    });

    test('should return 404 for non-existent data', async () => {
      const response = await request(app)
        .put('/api/v1/manual-entry/STATION_4/PANEL_999')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 400,
            vmp: 45.0,
            imp: 9.0
          }
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Manual entry data not found');
      expect(response.body.code).toBe('NOT_FOUND');
    });

    test('should return 400 for validation errors', async () => {
      const response = await request(app)
        .put('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 1500, // Too high
            vmp: 45.0,
            imp: 9.0
          }
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Validation failed');
      expect(response.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('DELETE /api/v1/manual-entry/:stationId/:panelId', () => {
    beforeEach(async () => {
      // Create test data
      await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 350,
            vmp: 40.5,
            imp: 8.6
          }
        });
    });

    test('should delete manual entry data successfully', async () => {
      const response = await request(app)
        .delete('/api/v1/manual-entry/STATION_4/PANEL_123?line=LINE_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Manual entry data deleted successfully');
    });

    test('should return 404 for non-existent data', async () => {
      const response = await request(app)
        .delete('/api/v1/manual-entry/STATION_4/PANEL_999?line=LINE_1')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Manual entry data not found');
      expect(response.body.code).toBe('NOT_FOUND');
    });
  });

  describe('GET /api/v1/manual-entry/station/:stationId', () => {
    beforeEach(async () => {
      // Create test data for different panels
      await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_123')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 350,
            vmp: 40.5,
            imp: 8.6
          }
        });

      await request(app)
        .post('/api/v1/manual-entry/STATION_4/PANEL_456')
        .send({
          line: 'LINE_1',
          measurements: {
            wattage: 400,
            vmp: 45.0,
            imp: 9.0
          }
        });
    });

    test('should get all manual entry data for a station', async () => {
      const response = await request(app)
        .get('/api/v1/manual-entry/station/STATION_4?line=LINE_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].stationId).toBe('STATION_4');
      expect(response.body.data[1].stationId).toBe('STATION_4');
    });

    test('should return empty array for station with no data', async () => {
      const response = await request(app)
        .get('/api/v1/manual-entry/station/STATION_1?line=LINE_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(0);
    });
  });
});
