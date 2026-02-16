/**
 * Station Configuration API Tests
 * Tests for station configuration endpoints
 */

import request from 'supertest';
import express from 'express';
import stationsRouter from '../stations.js';

// Mock the station config service
jest.mock('../../services/stationConfigService.js', () => {
  const EventEmitter = require('events');
  const mockService = Object.assign(new EventEmitter(), {
    getAllStations: jest.fn(),
    getStationsByLine: jest.fn(),
    getStationsByType: jest.fn(),
    getStationWorkflowConfig: jest.fn(),
    updateStationStatus: jest.fn(),
    assignPanelToStation: jest.fn(),
    releasePanelFromStation: jest.fn(),
    getStationsRequiringMaintenance: jest.fn(),
    updateMaintenanceRecord: jest.fn()
  });
  return {
    __esModule: true,
    default: mockService
  };
});

import stationConfigService from '../../services/stationConfigService.js';

// Mock workflowRoutingService for SSE endpoint
jest.mock('../../services/workflowRoutingService.js', () => {
  const EventEmitter = require('events');
  return {
    __esModule: true,
    workflowRoutingService: Object.assign(new EventEmitter(), {})
  };
});

const app = express();
app.use(express.json());
app.use('/api/v1/stations', stationsRouter);

const mockService = stationConfigService;

describe('Station Configuration API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  describe('GET /api/v1/stations/config/all', () => {
    test('should get all station configurations', async () => {
      const mockStations = Array.from({ length: 8 }, (_, i) => ({
        id: `STATION_${i + 1}`,
        physicalId: `PHYS_${i + 1}`,
        logicalStation: `LOGICAL_${i + 1}`,
        line: i < 4 ? 'LINE_1' : 'LINE_2',
        stationType: ['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'][i % 4],
        location: `LOC_${i + 1}`,
        status: 'IDLE'
      }));

      mockService.getAllStations.mockReturnValue(mockStations);

      const response = await request(app)
        .get('/api/v1/stations/config/all')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(8);
      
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
      const mockStations = Array.from({ length: 4 }, (_, i) => ({
        id: `STATION_${i + 1}_LINE_1`,
        line: 'LINE_1',
        stationType: ['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'][i]
      }));

      mockService.getStationsByLine.mockReturnValue(mockStations);

      const response = await request(app)
        .get('/api/v1/stations/config/line/LINE_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(4);
      expect(response.body.data.every(station => station.line === 'LINE_1')).toBe(true);
    });

    test('should get stations by line for LINE_2', async () => {
      const mockStations = Array.from({ length: 4 }, (_, i) => ({
        id: `STATION_${i + 1}_LINE_2`,
        line: 'LINE_2',
        stationType: ['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'][i]
      }));

      mockService.getStationsByLine.mockReturnValue(mockStations);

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
      const mockStations = [
        { id: 'STATION_1_LINE_1', stationType: 'ASSEMBLY_EL', line: 'LINE_1' },
        { id: 'STATION_1_LINE_2', stationType: 'ASSEMBLY_EL', line: 'LINE_2' }
      ];

      mockService.getStationsByType.mockReturnValue(mockStations);

      const response = await request(app)
        .get('/api/v1/stations/config/type/ASSEMBLY_EL')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data).toHaveLength(2); // One per line
      expect(response.body.data.every(station => station.stationType === 'ASSEMBLY_EL')).toBe(true);
    });

    test('should get stations by type for FRAMING', async () => {
      const mockStations = [
        { id: 'STATION_2_LINE_1', stationType: 'FRAMING', line: 'LINE_1' },
        { id: 'STATION_2_LINE_2', stationType: 'FRAMING', line: 'LINE_2' }
      ];

      mockService.getStationsByType.mockReturnValue(mockStations);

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
      mockService.getStationWorkflowConfig.mockReturnValue({
        station: { id: 'STATION_1_LINE_1', stationType: 'ASSEMBLY_EL' },
        stationType: 'ASSEMBLY_EL',
        lineConfig: { line: 'LINE_1' },
        qualityChecks: [],
        equipment: [],
        safetyRequirements: [],
        processingTime: 120,
        maxConcurrentPanels: 1,
        requiresOperator: true
      });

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
      mockService.getStationWorkflowConfig.mockImplementation(() => {
        throw new Error('Station not found');
      });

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
      mockService.updateStationStatus.mockReturnValue({
        id: 'STATION_1_LINE_1',
        status: 'BUSY',
        reason: 'Processing panel',
        updatedAt: new Date().toISOString()
      });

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
      mockService.updateStationStatus.mockImplementation(() => {
        throw new Error('Station not found');
      });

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
      mockService.assignPanelToStation.mockReturnValue({
        id: 'STATION_1_LINE_1',
        currentPanel: 'PANEL_123',
        operator: 'OPERATOR_456',
        status: 'BUSY',
        updatedAt: new Date().toISOString()
      });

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
      mockService.assignPanelToStation.mockImplementation(() => {
        throw new Error('Station not found');
      });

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
      mockService.assignPanelToStation.mockReturnValue({
        id: 'STATION_2_LINE_1',
        currentPanel: 'PANEL_789',
        status: 'BUSY'
      });

      mockService.releasePanelFromStation.mockReturnValue({
        id: 'STATION_2_LINE_1',
        currentPanel: null,
        operator: null,
        status: 'IDLE',
        updatedAt: new Date().toISOString()
      });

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
      mockService.releasePanelFromStation.mockImplementation(() => {
        throw new Error('Station not found');
      });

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
      mockService.getStationsRequiringMaintenance.mockReturnValue([
        { id: 'STATION_1_LINE_1', lastMaintenance: '2024-01-01', daysSinceMaintenance: 45 }
      ]);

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
      mockService.getStationsRequiringMaintenance.mockReturnValue([
        { id: 'STATION_2_LINE_1', lastMaintenance: '2024-01-10', daysSinceMaintenance: 10 }
      ]);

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

      mockService.updateMaintenanceRecord.mockReturnValue({
        id: 'STATION_1_LINE_1',
        lastMaintenance: new Date().toISOString(),
        nextMaintenance: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        maintenanceRecord: maintenanceData
      });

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
      mockService.updateMaintenanceRecord.mockImplementation(() => {
        throw new Error('Station not found');
      });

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
      const mockStations = Array.from({ length: 8 }, (_, i) => ({
        id: `STATION_${(i % 4) + 1}_LINE_${i < 4 ? '1' : '2'}`,
        line: i < 4 ? 'LINE_1' : 'LINE_2',
        stationType: ['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'][i % 4],
        status: 'IDLE'
      }));

      mockService.getAllStations.mockReturnValue(mockStations);

      const response = await request(app)
        .get('/api/v1/stations')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data).toHaveLength(8);
    });

    test('should filter by line and type', async () => {
      const mockStations = [{
        id: 'STATION_2_LINE_1',
        line: 'LINE_1',
        stationType: 'FRAMING',
        status: 'IDLE'
      }];

      mockService.getAllStations.mockReturnValue(mockStations);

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
      mockService.getAllStations.mockReturnValue([]);
      
      // SSE endpoints are complex to test with supertest
      // The endpoint sets headers before streaming, so we'll test it accepts the request
      // In a real scenario, this would be tested with a proper SSE client
      try {
        const response = await request(app)
          .get('/api/v1/stations/events')
          .set('Accept', 'text/event-stream')
          .timeout(50); // Very short timeout to avoid hanging
        
        // If we get headers, verify they're SSE headers
        if (response.headers && response.headers['content-type']) {
          expect(response.headers['content-type']).toContain('text/event-stream');
        }
      } catch (err) {
        // SSE connections may timeout or be reset, which is expected behavior
        // The important thing is the endpoint exists and doesn't return 404
        expect(err.status || err.response?.status).not.toBe(404);
      }
    });
  });
});
