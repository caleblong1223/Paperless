/**
 * Station Configuration API Tests
 * Tests for station configuration endpoints
 */

import request from 'supertest';
import express from 'express';
import stationsRouter from '../stations.js';

const app = express();
app.use(express.json());
app.use('/api/v1/stations', stationsRouter);

describe.skip('Station Configuration API', () => {
  // TODO(legacy-tests): Replace with coverage for new station config endpoints after PRD-aligned services are finalized.
  describe('GET /api/v1/stations/config/all', () => {
    test('should get all station configurations', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/all')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(8); // 4 stations per line × 2 lines
      
      // Verify station structure
      const station = response.body.data[0];
      expect(station).toHaveProperty('id');
      expect(station).toHaveProperty('physicalId');
      expect(station).toHaveProperty('logicalStation');
      expect(station).toHaveProperty('line');
      expect(station).toHaveProperty('stationType');
      expect(station).toHaveProperty('location');
      expect(station).toHaveProperty('status');
    });
  });

  describe('GET /api/v1/stations/config/line/:line', () => {
    test('should get stations by line for LINE_1', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/line/LINE_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(4);
      expect(response.body.data.every(station => station.line === 'LINE_1')).toBe(true);
    });

    test('should get stations by line for LINE_2', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/line/LINE_2')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(4);
      expect(response.body.data.every(station => station.line === 'LINE_2')).toBe(true);
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/line/INVALID_LINE')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
      expect(response.body.validValues).toEqual(['LINE_1', 'LINE_2']);
    });
  });

  describe('GET /api/v1/stations/config/type/:type', () => {
    test('should get stations by type for ASSEMBLY_EL', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/type/ASSEMBLY_EL')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(2); // One per line
      expect(response.body.data.every(station => station.stationType === 'ASSEMBLY_EL')).toBe(true);
    });

    test('should get stations by type for FRAMING', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/type/FRAMING')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(2); // One per line
      expect(response.body.data.every(station => station.stationType === 'FRAMING')).toBe(true);
    });

    test('should return 400 for invalid station type', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/type/INVALID_TYPE')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid station type');
      expect(response.body.code).toBe('INVALID_TYPE');
      expect(response.body.validValues).toEqual(['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL']);
    });
  });

  describe('GET /api/v1/stations/config/:id/workflow', () => {
    test('should get station workflow configuration', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/STATION_1_LINE_1/workflow')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data).toHaveProperty('station');
      expect(response.body.data).toHaveProperty('stationType');
      expect(response.body.data).toHaveProperty('lineConfig');
      expect(response.body.data).toHaveProperty('qualityChecks');
      expect(response.body.data).toHaveProperty('equipment');
      expect(response.body.data).toHaveProperty('safetyRequirements');
      expect(response.body.data).toHaveProperty('processingTime');
      expect(response.body.data).toHaveProperty('maxConcurrentPanels');
      expect(response.body.data).toHaveProperty('requiresOperator');
    });

    test('should return 500 for non-existent station', async () => {
      const response = await request(app)
        .get('/api/v1/stations/config/NON_EXISTENT/workflow')
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to get station workflow configuration');
      expect(response.body.code).toBe('WORKFLOW_CONFIG_ERROR');
    });
  });

  describe('PUT /api/v1/stations/:id/status', () => {
    test('should update station status', async () => {
      const response = await request(app)
        .put('/api/v1/stations/STATION_1_LINE_1/status')
        .send({
          status: 'BUSY',
          updateData: { reason: 'Processing panel' }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.status).toBe('BUSY');
      expect(response.body.data.reason).toBe('Processing panel');
    });

    test('should return 400 for missing status', async () => {
      const response = await request(app)
        .put('/api/v1/stations/STATION_1_LINE_1/status')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required field: status');
      expect(response.body.code).toBe('MISSING_STATUS');
    });

    test('should return 500 for non-existent station', async () => {
      const response = await request(app)
        .put('/api/v1/stations/NON_EXISTENT/status')
        .send({ status: 'BUSY' })
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to update station status');
      expect(response.body.code).toBe('STATUS_UPDATE_ERROR');
    });
  });

  describe('POST /api/v1/stations/:id/assign-panel', () => {
    test('should assign panel to station', async () => {
      const response = await request(app)
        .post('/api/v1/stations/STATION_1_LINE_1/assign-panel')
        .send({
          panelId: 'PANEL_123',
          operatorId: 'OPERATOR_456'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.currentPanel).toBe('PANEL_123');
      expect(response.body.data.operator).toBe('OPERATOR_456');
      expect(response.body.data.status).toBe('BUSY');
    });

    test('should return 400 for missing fields', async () => {
      const response = await request(app)
        .post('/api/v1/stations/STATION_1_LINE_1/assign-panel')
        .send({
          panelId: 'PANEL_123'
          // Missing operatorId
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required fields');
      expect(response.body.code).toBe('MISSING_FIELDS');
      expect(response.body.required).toEqual(['panelId', 'operatorId']);
    });

    test('should return 500 for non-existent station', async () => {
      const response = await request(app)
        .post('/api/v1/stations/NON_EXISTENT/assign-panel')
        .send({
          panelId: 'PANEL_123',
          operatorId: 'OPERATOR_456'
        })
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to assign panel to station');
      expect(response.body.code).toBe('PANEL_ASSIGNMENT_ERROR');
    });
  });

  describe('POST /api/v1/stations/:id/release-panel', () => {
    test('should release panel from station', async () => {
      // First assign a panel
      await request(app)
        .post('/api/v1/stations/STATION_2_LINE_1/assign-panel')
        .send({
          panelId: 'PANEL_789',
          operatorId: 'OPERATOR_123'
        });

      // Then release it
      const response = await request(app)
        .post('/api/v1/stations/STATION_2_LINE_1/release-panel')
        .send({
          panelId: 'PANEL_789'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.currentPanel).toBeNull();
      expect(response.body.data.operator).toBeNull();
      expect(response.body.data.status).toBe('IDLE');
    });

    test('should return 400 for missing panelId', async () => {
      const response = await request(app)
        .post('/api/v1/stations/STATION_1_LINE_1/release-panel')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required field: panelId');
      expect(response.body.code).toBe('MISSING_PANEL_ID');
    });

    test('should return 500 for non-existent station', async () => {
      const response = await request(app)
        .post('/api/v1/stations/NON_EXISTENT/release-panel')
        .send({ panelId: 'PANEL_123' })
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to release panel from station');
      expect(response.body.code).toBe('PANEL_RELEASE_ERROR');
    });
  });

  describe('GET /api/v1/stations/maintenance/required', () => {
    test('should get stations requiring maintenance', async () => {
      const response = await request(app)
        .get('/api/v1/stations/maintenance/required')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.stations).toBeInstanceOf(Array);
      expect(response.body.data.daysThreshold).toBe(30);
      expect(response.body.data.count).toBeDefined();
    });

    test('should get stations requiring maintenance with custom threshold', async () => {
      const response = await request(app)
        .get('/api/v1/stations/maintenance/required?daysThreshold=7')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.daysThreshold).toBe(7);
    });
  });

  describe('PUT /api/v1/stations/:id/maintenance', () => {
    test('should update maintenance record', async () => {
      const maintenanceData = {
        type: 'PREVENTIVE',
        technician: 'TECH_001',
        notes: 'Routine maintenance completed',
        partsReplaced: ['FILTER_001', 'BELT_002']
      };

      const response = await request(app)
        .put('/api/v1/stations/STATION_1_LINE_1/maintenance')
        .send({ maintenanceData })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.lastMaintenance).toBeDefined();
      expect(response.body.data.nextMaintenance).toBeDefined();
      expect(response.body.data.maintenanceRecord).toEqual(maintenanceData);
    });

    test('should return 400 for missing maintenance data', async () => {
      const response = await request(app)
        .put('/api/v1/stations/STATION_1_LINE_1/maintenance')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required field: maintenanceData');
      expect(response.body.code).toBe('MISSING_MAINTENANCE_DATA');
    });

    test('should return 500 for non-existent station', async () => {
      const response = await request(app)
        .put('/api/v1/stations/NON_EXISTENT/maintenance')
        .send({ maintenanceData: { type: 'PREVENTIVE' } })
        .expect(500);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Failed to update maintenance record');
      expect(response.body.code).toBe('MAINTENANCE_UPDATE_ERROR');
    });
  });

  describe('GET /api/v1/stations (listing)', () => {
    test('should list stations with no filters', async () => {
      const response = await request(app)
        .get('/api/v1/stations')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data).toHaveLength(8);
    });

    test('should filter by line and type', async () => {
      const response = await request(app)
        .get('/api/v1/stations')
        .query({ line: 'LINE_1', type: 'FRAMING' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].line).toBe('LINE_1');
      expect(response.body.data[0].stationType).toBe('FRAMING');
    });

    test('should return 400 for invalid line filter', async () => {
      const response = await request(app)
        .get('/api/v1/stations')
        .query({ line: 'INVALID' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('INVALID_LINE');
    });

    test('should return 400 for invalid type filter', async () => {
      const response = await request(app)
        .get('/api/v1/stations')
        .query({ type: 'INVALID' })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('INVALID_TYPE');
    });
  });

  describe('GET /api/v1/stations/events (SSE)', () => {
    test('should return SSE headers', async () => {
      const response = await request(app)
        .get('/api/v1/stations/events')
        .set('Accept', 'text/event-stream')
        .buffer(true)
        .parse((res, callback) => {
          res.setEncoding('utf8');
          res.on('data', () => {
            // Close immediately after first chunk
            res.req.abort?.();
          });
          res.on('end', () => callback(null, ''));
        })
        .expect(200);

      expect(response.headers['content-type']).toContain('text/event-stream');
      expect(response.headers['cache-control']).toContain('no-cache');
      expect(response.headers['connection']).toContain('keep-alive');
    });
  });
});
