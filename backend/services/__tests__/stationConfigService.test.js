/**
 * Station Configuration Service Tests
 * Tests for station configuration management, status tracking, and workflow integration
 */

import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import stationConfigService, { STATION_TYPES, PHYSICAL_STATIONS, STATION_STATUS } from '../stationConfigService.js';

describe('StationConfigService', () => {
  beforeEach(async () => {
    stationConfigService.resetForTests();
    await stationConfigService.initialize();
  });

  afterEach(() => {
    // Clean up after each test
    stationConfigService.resetForTests();
  });

  describe('Initialization', () => {
    test('should initialize with all stations and station types', () => {
      const status = stationConfigService.getStatus();
      
      expect(status.initialized).toBe(true);
      expect(status.stationCount).toBe(8); // 4 stations per line × 2 lines
      expect(status.stationTypeCount).toBe(4); // 4 station types
    });

    test('should emit initialized event', async () => {
      stationConfigService.resetForTests();
      const emitted = new Promise((resolve) => {
        stationConfigService.once('initialized', (data) => {
          expect(data.stationCount).toBe(8);
          expect(data.stationTypeCount).toBe(4);
          expect(data.timestamp).toBeInstanceOf(Date);
          resolve();
        });
      });
      await stationConfigService.initialize();
      await emitted;
    });
  });

  describe('Station Retrieval', () => {
    test('should get all stations', () => {
      const stations = stationConfigService.getAllStations();
      
      expect(stations).toHaveLength(8);
      expect(stations.every(station => station.id && station.physicalId)).toBe(true);
    });

    test('should get stations by line', () => {
      const line1Stations = stationConfigService.getStationsByLine('LINE_1');
      const line2Stations = stationConfigService.getStationsByLine('LINE_2');
      
      expect(line1Stations).toHaveLength(4);
      expect(line2Stations).toHaveLength(4);
      expect(line1Stations.every(station => station.line === 'LINE_1')).toBe(true);
      expect(line2Stations.every(station => station.line === 'LINE_2')).toBe(true);
    });

    test('should get stations by type', () => {
      const assemblyStations = stationConfigService.getStationsByType('ASSEMBLY_EL');
      const framingStations = stationConfigService.getStationsByType('FRAMING');
      
      expect(assemblyStations).toHaveLength(2); // One per line
      expect(framingStations).toHaveLength(2); // One per line
      expect(assemblyStations.every(station => station.stationType === 'ASSEMBLY_EL')).toBe(true);
      expect(framingStations.every(station => station.stationType === 'FRAMING')).toBe(true);
    });

    test('should get station by ID', () => {
      const station = stationConfigService.getStationById('STATION_1_LINE_1');
      
      expect(station).toBeDefined();
      expect(station.id).toBe('STATION_1_LINE_1');
      expect(station.physicalId).toBe('S1L1');
      expect(station.line).toBe('LINE_1');
    });

    test('should get station by physical ID', () => {
      const station = stationConfigService.getStationByPhysicalId('S1L1');
      
      expect(station).toBeDefined();
      expect(station.physicalId).toBe('S1L1');
      expect(station.id).toBe('STATION_1_LINE_1');
    });

    test('should return null for non-existent station', () => {
      const station = stationConfigService.getStationById('NON_EXISTENT');
      expect(station).toBeNull();
    });
  });

  describe('Station Type Management', () => {
    test('should get station type configuration', () => {
      const assemblyType = stationConfigService.getStationType('ASSEMBLY_EL');
      
      expect(assemblyType).toBeDefined();
      expect(assemblyType.id).toBe('ASSEMBLY_EL');
      expect(assemblyType.name).toBe('Assembly & EL');
      expect(assemblyType.stationNumber).toBe(1);
      expect(assemblyType.qualityChecks).toContain('EL_TEST');
    });

    test('should return null for non-existent station type', () => {
      const type = stationConfigService.getStationType('NON_EXISTENT');
      expect(type).toBeNull();
    });
  });

  describe('Status Management', () => {
    test('should update station status', () => {
      const stationId = 'STATION_1_LINE_1';
      const updateData = { reason: 'Maintenance required' };
      
      const updatedStation = stationConfigService.updateStationStatus(
        stationId, 
        STATION_STATUS.MAINTENANCE, 
        updateData
      );
      
      expect(updatedStation.status).toBe(STATION_STATUS.MAINTENANCE);
      expect(updatedStation.reason).toBe('Maintenance required');
      expect(updatedStation.lastUpdate).toBeDefined();
    });

    test('should emit status change event', (done) => {
      const stationId = 'STATION_1_LINE_1';
      
      stationConfigService.once('stationStatusChanged', (data) => {
        expect(data.stationId).toBe(stationId);
        expect(data.previousStatus).toBe(STATION_STATUS.IDLE);
        expect(data.newStatus).toBe(STATION_STATUS.BUSY);
        expect(data.station).toBeDefined();
        done();
      });
      
      stationConfigService.updateStationStatus(stationId, STATION_STATUS.BUSY);
    });

    test('should throw error for invalid status', () => {
      const stationId = 'STATION_1_LINE_1';
      
      expect(() => {
        stationConfigService.updateStationStatus(stationId, 'INVALID_STATUS');
      }).toThrow('Invalid status');
    });

    test('should throw error for non-existent station', () => {
      expect(() => {
        stationConfigService.updateStationStatus('NON_EXISTENT', STATION_STATUS.BUSY);
      }).toThrow('Station not found');
    });
  });

  describe('Panel Assignment', () => {
    test('should assign panel to station', () => {
      const stationId = 'STATION_1_LINE_1';
      const panelId = 'PANEL_123';
      const operatorId = 'OPERATOR_456';
      
      const updatedStation = stationConfigService.assignPanelToStation(
        stationId, 
        panelId, 
        operatorId
      );
      
      expect(updatedStation.currentPanel).toBe(panelId);
      expect(updatedStation.operator).toBe(operatorId);
      expect(updatedStation.status).toBe(STATION_STATUS.BUSY);
      expect(updatedStation.panelAssignedAt).toBeDefined();
    });

    test('should emit panel assigned event', (done) => {
      const stationId = 'STATION_1_LINE_1';
      const panelId = 'PANEL_123';
      const operatorId = 'OPERATOR_456';
      
      stationConfigService.once('panelAssigned', (data) => {
        expect(data.stationId).toBe(stationId);
        expect(data.panelId).toBe(panelId);
        expect(data.operatorId).toBe(operatorId);
        expect(data.station).toBeDefined();
        done();
      });
      
      stationConfigService.assignPanelToStation(stationId, panelId, operatorId);
    });

    test('should throw error when station not available', () => {
      const stationId = 'STATION_1_LINE_1';
      const panelId = 'PANEL_123';
      const operatorId = 'OPERATOR_456';
      
      // First assignment
      stationConfigService.assignPanelToStation(stationId, panelId, operatorId);
      
      // Second assignment should fail
      expect(() => {
        stationConfigService.assignPanelToStation(stationId, 'PANEL_456', 'OPERATOR_789');
      }).toThrow('Station not available');
    });

    test('should release panel from station', () => {
      const stationId = 'STATION_1_LINE_1';
      const panelId = 'PANEL_123';
      const operatorId = 'OPERATOR_456';
      
      // Assign panel first
      stationConfigService.assignPanelToStation(stationId, panelId, operatorId);
      
      // Release panel
      const updatedStation = stationConfigService.releasePanelFromStation(stationId, panelId);
      
      expect(updatedStation.currentPanel).toBeNull();
      expect(updatedStation.operator).toBeNull();
      expect(updatedStation.status).toBe(STATION_STATUS.IDLE);
      expect(updatedStation.panelReleasedAt).toBeDefined();
    });

    test('should emit panel released event', (done) => {
      const stationId = 'STATION_1_LINE_1';
      const panelId = 'PANEL_123';
      const operatorId = 'OPERATOR_456';
      
      // Assign panel first
      stationConfigService.assignPanelToStation(stationId, panelId, operatorId);
      
      stationConfigService.once('panelReleased', (data) => {
        expect(data.stationId).toBe(stationId);
        expect(data.panelId).toBe(panelId);
        expect(data.station).toBeDefined();
        done();
      });
      
      stationConfigService.releasePanelFromStation(stationId, panelId);
    });

    test('should throw error when releasing wrong panel', () => {
      const stationId = 'STATION_1_LINE_1';
      const panelId = 'PANEL_123';
      const operatorId = 'OPERATOR_456';
      
      // Assign panel
      stationConfigService.assignPanelToStation(stationId, panelId, operatorId);
      
      // Try to release different panel
      expect(() => {
        stationConfigService.releasePanelFromStation(stationId, 'WRONG_PANEL');
      }).toThrow('Panel not assigned to station');
    });
  });

  describe('Workflow Configuration', () => {
    test('should get station workflow configuration', () => {
      const stationId = 'STATION_1_LINE_1';
      const config = stationConfigService.getStationWorkflowConfig(stationId);
      
      expect(config.station).toBeDefined();
      expect(config.stationType).toBeDefined();
      expect(config.lineConfig).toBeDefined();
      expect(config.qualityChecks).toBeInstanceOf(Array);
      expect(config.equipment).toBeInstanceOf(Array);
      expect(config.safetyRequirements).toBeInstanceOf(Array);
      expect(config.processingTime).toBeDefined();
      expect(config.maxConcurrentPanels).toBeDefined();
      expect(config.requiresOperator).toBeDefined();
    });

    test('should include line-specific configuration', () => {
      const line1Station = stationConfigService.getStationWorkflowConfig('STATION_1_LINE_1');
      const line2Station = stationConfigService.getStationWorkflowConfig('STATION_1_LINE_2');
      
      // LINE_1 should have mirror examination
      expect(line1Station.qualityChecks).toContain('MIRROR_EXAMINATION');
      expect(line1Station.equipment).toContain('MIRROR_TEST_DEVICE');
      
      // LINE_2 should not have mirror examination
      expect(line2Station.qualityChecks).not.toContain('MIRROR_EXAMINATION');
      expect(line2Station.equipment).not.toContain('MIRROR_TEST_DEVICE');
    });

    test('should include line-specific configuration for junction box', () => {
      const line1Station = stationConfigService.getStationWorkflowConfig('STATION_3_LINE_1');
      const line2Station = stationConfigService.getStationWorkflowConfig('STATION_3_LINE_2');
      
      // LINE_1 should not have second EL test
      expect(line1Station.qualityChecks).not.toContain('SECOND_EL_TEST');
      expect(line1Station.equipment).not.toContain('SECONDARY_EL_TESTER');
      
      // LINE_2 should have second EL test
      expect(line2Station.qualityChecks).toContain('SECOND_EL_TEST');
      expect(line2Station.equipment).toContain('SECONDARY_EL_TESTER');
    });

    test('should throw error for non-existent station', () => {
      expect(() => {
        stationConfigService.getStationWorkflowConfig('NON_EXISTENT');
      }).toThrow('Station not found');
    });
  });

  describe('Maintenance Management', () => {
    test('should get stations requiring maintenance', () => {
      const stations = stationConfigService.getStationsRequiringMaintenance(30);
      
      // All stations should require maintenance initially (no lastMaintenance set)
      expect(stations).toHaveLength(8);
    });

    test('should update maintenance record', () => {
      const stationId = 'STATION_1_LINE_1';
      const maintenanceData = {
        type: 'PREVENTIVE',
        technician: 'TECH_001',
        notes: 'Routine maintenance completed',
        partsReplaced: ['FILTER_001', 'BELT_002']
      };
      
      const updatedStation = stationConfigService.updateMaintenanceRecord(stationId, maintenanceData);
      
      expect(updatedStation.lastMaintenance).toBeDefined();
      expect(updatedStation.nextMaintenance).toBeDefined();
      expect(updatedStation.maintenanceRecord).toEqual(maintenanceData);
    });

    test('should emit maintenance updated event', (done) => {
      const stationId = 'STATION_1_LINE_1';
      const maintenanceData = { type: 'PREVENTIVE', technician: 'TECH_001' };
      
      stationConfigService.once('maintenanceUpdated', (data) => {
        expect(data.stationId).toBe(stationId);
        expect(data.maintenanceData).toEqual(maintenanceData);
        expect(data.station).toBeDefined();
        done();
      });
      
      stationConfigService.updateMaintenanceRecord(stationId, maintenanceData);
    });

    test('should filter stations by maintenance threshold', () => {
      const stationId = 'STATION_1_LINE_1';
      const maintenanceData = { type: 'PREVENTIVE', technician: 'TECH_001' };
      
      // Update maintenance for one station
      stationConfigService.updateMaintenanceRecord(stationId, maintenanceData);
      
      // Get stations requiring maintenance in last 1 day (should exclude updated station)
      const stations = stationConfigService.getStationsRequiringMaintenance(1);
      
      expect(stations).toHaveLength(7); // All except the one we just updated
      expect(stations.find(s => s.id === stationId)).toBeUndefined();
    });
  });

  describe('Service Status', () => {
    test('should get service status', () => {
      const status = stationConfigService.getStatus();
      
      expect(status.initialized).toBe(true);
      expect(status.stationCount).toBe(8);
      expect(status.stationTypeCount).toBe(4);
      expect(status.stationsByStatus).toBeDefined();
      expect(status.timestamp).toBeInstanceOf(Date);
    });

    test('should group stations by status', () => {
      const statusGroups = stationConfigService.getStationsByStatus();
      
      expect(statusGroups[STATION_STATUS.IDLE]).toHaveLength(8); // All start as idle
      expect(statusGroups[STATION_STATUS.BUSY]).toHaveLength(0);
      expect(statusGroups[STATION_STATUS.MAINTENANCE]).toHaveLength(0);
    });
  });

  describe('Error Handling', () => {
    test('should throw error when not initialized', () => {
      // Create new instance without initialization
      const { StationConfigService } = require('../stationConfigService.js');
      const uninitializedService = new StationConfigService();
      
      expect(() => {
        uninitializedService.getAllStations();
      }).toThrow('StationConfigService not initialized');
    });

    test('should throw error for invalid line', () => {
      expect(() => {
        stationConfigService.getStationsByLine('INVALID_LINE');
      }).toThrow('Invalid line identifier');
    });

    test('should throw error for invalid station type', () => {
      expect(() => {
        stationConfigService.getStationsByType('INVALID_TYPE');
      }).toThrow('Invalid station type');
    });
  });
});
