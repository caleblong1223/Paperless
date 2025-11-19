/**
 * Station 3 Service Tests
 * Comprehensive unit tests for Station 3 service functionality
 */

import { describe, test, expect, beforeEach, afterEach, beforeAll, jest } from '@jest/globals';

const mockOfflineOperationsService = {};
const mockSyncEngineService = {};
const mockStationCriteriaValidation = {
  initialize: jest.fn().mockResolvedValue(),
  validateStationCriteria: jest.fn()
};

jest.unstable_mockModule('../../services/offlineOperationsService.js', () => ({
  __esModule: true,
  default: mockOfflineOperationsService
}));

jest.unstable_mockModule('../../services/syncEngineService.js', () => ({
  __esModule: true,
  default: mockSyncEngineService
}));

jest.unstable_mockModule('../../services/stationCriteriaValidation.js', () => ({
  __esModule: true,
  default: mockStationCriteriaValidation
}));

let station3Service;
let offlineOperationsModule;
let syncEngineModule;

beforeAll(async () => {
  offlineOperationsModule = await import('../../services/offlineOperationsService.js');
  syncEngineModule = await import('../../services/syncEngineService.js');
  ({ default: station3Service } = await import('../../services/station3Service.js'));
});

describe('Station 3 Service Integration', () => {

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    mockStationCriteriaValidation.initialize.mockReset();
    mockStationCriteriaValidation.validateStationCriteria.mockReset();
    mockStationCriteriaValidation.initialized = false;
    mockStationCriteriaValidation.initialize.mockImplementation(async () => {
      mockStationCriteriaValidation.initialized = true;
    });
    
    // Mock offline operations service
    Object.assign(mockOfflineOperationsService, {
      isInitialized: false,
      initialize: jest.fn().mockResolvedValue(),
      createPanel: jest.fn().mockResolvedValue(1),
      createStation3Operation: jest.fn().mockResolvedValue(1),
      createInspection: jest.fn().mockResolvedValue(1),
      updatePanel: jest.fn().mockResolvedValue(),
      getOfflineStatistics: jest.fn().mockResolvedValue({
        panels: 10,
        pendingSync: 5,
        syncQueueHealth: 'good'
      })
    });

    // Mock sync engine service
    Object.assign(mockSyncEngineService, {
      isInitialized: false,
      initialize: jest.fn().mockResolvedValue(),
      getSyncStatus: jest.fn().mockReturnValue({
        networkMonitor: { isOnline: true, connectionQuality: 'good' },
        isSyncing: false,
        syncStats: { totalSyncs: 10, successfulSyncs: 9, failedSyncs: 1 }
      }),
      syncWhenOnline: jest.fn().mockResolvedValue()
    });

    // Apply mocks to module singletons
    Object.assign(offlineOperationsModule.default, mockOfflineOperationsService);
    Object.assign(syncEngineModule.default, mockSyncEngineService);
    mockStationCriteriaValidation.validateStationCriteria.mockReturnValue({
      overallResult: 'PASS',
      score: 100,
      maxScore: 100,
      percentageScore: 100,
      details: [],
      errors: []
    });

    // Reset service state between tests
    station3Service.isInitialized = false;
    station3Service.operationStats = new Map();
    station3Service.initializeOperationStats();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Initialization', () => {
    test('should initialize successfully', async () => {
      await station3Service.initialize();
      
      expect(mockOfflineOperationsService.initialize).toHaveBeenCalled();
      expect(mockSyncEngineService.initialize).toHaveBeenCalled();
      expect(station3Service.isInitialized).toBe(true);
    });

    test('should handle initialization errors', async () => {
      mockOfflineOperationsService.initialize.mockRejectedValue(new Error('Init failed'));
      
      await expect(station3Service.initialize()).rejects.toThrow('Init failed');
    });
  });

  describe('Barcode Validation', () => {
    test('should validate correct barcode format', () => {
      const validBarcodes = [
        'CRS25WB14400001',
        'CRS24BT3600002',
        'CRS26WW6000003'
      ];

      validBarcodes.forEach(barcode => {
        const result = station3Service.validateBarcode(barcode);
        expect(result).not.toBeNull();
        expect(result.barcode).toBe(barcode);
      });
    });

    test('should reject invalid barcode format', () => {
      const invalidBarcodes = [
        'INVALID123',
        'CRS25WB144', // Too short
        'CRS25WB14400001EXTRA', // Too long
        'CRS25ZZ14400001', // Invalid frame/backsheet combo
        'CRS25WB99900001', // Unsupported panel type
        'crs25wb14400001' // lowercase prefix
      ];

      invalidBarcodes.forEach(barcode => {
        expect(() => station3Service.validateBarcode(barcode)).toThrow();
      });
    });

    test('should extract panel information correctly', () => {
      const barcode = 'CRS25WB14400001';
      const info = station3Service.validateBarcode(barcode);
      
      expect(info).toEqual({
        barcode: 'CRS25WB14400001',
        year: 25,
        frameType: 'silver',
        backsheetType: 'black',
        panelType: 144,
        sequence: 1,
        line: 2
      });
    });
  });

  describe('Barcode Processing', () => {
    beforeEach(async () => {
      await station3Service.initialize();
    });

    test('should process barcode scan successfully', async () => {
      const barcode = 'CRS25WB14400001';
      const operatorId = 'operator123';
      const line = 2;

      const result = await station3Service.processBarcodeScan(barcode, operatorId, line);

      expect(result).toHaveProperty('panel');
      expect(result).toHaveProperty('workflow');
      expect(result).toHaveProperty('barcodeInfo');
      expect(result.panel.barcode).toBe(barcode);
      expect(result.panel.line_number).toBe(line);
      expect(mockOfflineOperationsService.createPanel).toHaveBeenCalled();
    });

    test('should handle invalid barcode in processing', async () => {
      const invalidBarcode = 'INVALID123';

      await expect(
        station3Service.processBarcodeScan(invalidBarcode, 'operator123')
      ).rejects.toThrow('Invalid barcode format');
    });

    test('should calculate panel specifications correctly', async () => {
      const barcode = 'CRS25WB14400001';
      const result = await station3Service.processBarcodeScan(barcode, 'operator123');

      expect(result.panel.wattage).toBe(500); // 144-cell panel
      expect(result.panel.voltage).toBe(72);
      expect(result.panel.current).toBe(6.9);
    });
  });

  describe('Operation Recording', () => {
    beforeEach(async () => {
      await station3Service.initialize();
    });

    test('should record operation successfully', async () => {
      const panelId = 1;
      const operationType = 'potting_gel';
      const result = 'pass';
      const data = { coverage: 95, thickness: 2.5 };
      const operatorId = 'operator123';

      const operationResult = await station3Service.recordOperation(
        panelId, operationType, result, data, operatorId
      );

      expect(operationResult).toHaveProperty('operationId');
      expect(operationResult.panelId).toBe(panelId);
      expect(operationResult.operationType).toBe(operationType);
      expect(operationResult.result).toBe(result);
      expect(operationResult.nextStep).toBeDefined();
      expect(mockOfflineOperationsService.createStation3Operation).toHaveBeenCalled();
    });

    test('should handle invalid operation type', async () => {
      const panelId = 1;
      const invalidOperationType = 'invalid_operation';
      const result = 'pass';
      const operatorId = 'operator123';

      await expect(
        station3Service.recordOperation(panelId, invalidOperationType, result, {}, operatorId)
      ).rejects.toThrow('Invalid operation type');
    });

    test('should update operation statistics', async () => {
      const panelId = 1;
      const operationType = 'potting_gel';
      const result = 'pass';
      const operatorId = 'operator123';

      await station3Service.recordOperation(panelId, operationType, result, {}, operatorId);

      const stats = station3Service.getOperationStatistics(operationType);
      expect(stats).toBeDefined();
      expect(stats.completed).toBe(1);
      expect(stats.passed).toBe(1);
      expect(stats.passRate).toBe(100);
    });
  });

  describe('Inspection Submission', () => {
    beforeEach(async () => {
      await station3Service.initialize();
    });

    test('should submit inspection successfully', async () => {
      const panelId = 1;
      const criteria = {
        pottingGelApplied: true,
        jboxSoldered: true,
        jboxCapped: true,
        elTested: true,
        barcodeVerified: true,
        evaBacksheetAlignment: true
      };
      const result = 'pass';
      const notes = 'All criteria met';
      const operatorId = 'operator123';
      const line = 1;

      const inspectionResult = await station3Service.submitInspection(
        panelId, criteria, result, notes, operatorId, line
      );

      expect(inspectionResult).toHaveProperty('inspectionId');
      expect(inspectionResult.panelId).toBe(panelId);
      expect(inspectionResult.result).toBe(result);
      expect(inspectionResult.nextStation).toBe('Station 4 - Performance & Final');
      expect(mockOfflineOperationsService.createInspection).toHaveBeenCalled();
      expect(mockOfflineOperationsService.updatePanel).toHaveBeenCalled();
    });

    test('should handle failed inspection', async () => {
      const panelId = 1;
      const criteria = {
        pottingGelApplied: false,
        jboxSoldered: true,
        jboxCapped: true,
        elTested: true,
        barcodeVerified: true,
        evaBacksheetAlignment: true
      };
      const result = 'fail';
      const operatorId = 'operator123';
      const line = 1;

      const inspectionResult = await station3Service.submitInspection(
        panelId, criteria, result, '', operatorId, line
      );

      expect(inspectionResult.nextStation).toBe('Rework');
    });

    test('should trigger sync when online', async () => {
      jest.useFakeTimers();
      try {
        const panelId = 1;
        const criteria = {
          pottingGelApplied: true,
          jboxSoldered: true,
          jboxCapped: true,
          elTested: true,
          barcodeVerified: true,
          evaBacksheetAlignment: true
        };
        const result = 'pass';
        const operatorId = 'operator123';
        const line = 1;

        // Mock online status
        mockSyncEngineService.getSyncStatus.mockReturnValue({
          networkMonitor: { isOnline: true },
          isSyncing: false
        });

        const inspectionPromise = station3Service.submitInspection(
          panelId, criteria, result, '', operatorId, line
        );

        await jest.advanceTimersByTimeAsync(1100);
        await inspectionPromise;
        await Promise.resolve(); // flush microtasks from timer callback

        expect(mockSyncEngineService.syncWhenOnline).toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('Workflow Management', () => {
    beforeEach(async () => {
      await station3Service.initialize();
    });

    test('should get next step correctly', () => {
      const nextStep1 = station3Service.getNextStep('potting_gel', 'pass');
      expect(nextStep1.action).toBe('continue');
      expect(nextStep1.step).toBe('soldering');

      const nextStep2 = station3Service.getNextStep('alignment', 'pass');
      expect(nextStep2.action).toBe('complete');
      expect(nextStep2.step).toBe('station_3_complete');

      const failStep = station3Service.getNextStep('potting_gel', 'fail');
      expect(failStep.action).toBe('rework');
      expect(failStep.step).toBe('rework_required');
    });

    test('should get panel workflow status', async () => {
      const panelId = 1;
      const workflowStatus = await station3Service.getPanelWorkflowStatus(panelId);

      expect(workflowStatus).toHaveProperty('panelId');
      expect(workflowStatus).toHaveProperty('stationId');
      expect(workflowStatus).toHaveProperty('currentStep');
      expect(workflowStatus).toHaveProperty('totalSteps');
      expect(workflowStatus).toHaveProperty('steps');
      expect(workflowStatus.stationId).toBe(3);
      expect(workflowStatus.totalSteps).toBe(6);
    });
  });

  describe('Performance Statistics', () => {
    beforeEach(async () => {
      await station3Service.initialize();
    });

    test('should get performance statistics', () => {
      const stats = station3Service.getPerformanceStatistics('today', 1);

      expect(stats).toHaveProperty('period');
      expect(stats).toHaveProperty('line');
      expect(stats).toHaveProperty('summary');
      expect(stats).toHaveProperty('operations');
      expect(stats).toHaveProperty('qualityMetrics');
      expect(stats.period).toBe('today');
      expect(stats.line).toBe(1);
    });

    test('should calculate quality metrics correctly', () => {
      // Record some operations to test metrics
      station3Service.updateOperationStats('potting_gel', 'pass');
      station3Service.updateOperationStats('potting_gel', 'pass');
      station3Service.updateOperationStats('potting_gel', 'fail');

      const metrics = station3Service.getQualityMetrics();
      expect(metrics.overallPassRate).toBeCloseTo(66.67, 2); // 2 pass out of 3 total
      expect(metrics.totalOperations).toBe(3);
    });
  });

  describe('Health Check', () => {
    beforeEach(async () => {
      await station3Service.initialize();
    });

    test('should return healthy status when initialized', async () => {
      const health = await station3Service.healthCheck();

      expect(health.healthy).toBe(true);
      expect(health.serviceStatus).toBe('operational');
      expect(health).toHaveProperty('qualityMetrics');
      expect(health).toHaveProperty('performanceStats');
      expect(health).toHaveProperty('workflowSteps');
    });

    test('should return unhealthy status when not initialized', async () => {
      // Reset initialization
      station3Service.isInitialized = false;
      
      const health = await station3Service.healthCheck();

      expect(health.healthy).toBe(false);
      expect(health.error).toBe('Service not initialized');
      expect(health.serviceStatus).toBeUndefined();
    });
  });

  describe('Utility Functions', () => {
    test('should calculate wattage correctly', () => {
      expect(station3Service.calculateWattage(36)).toBe(150);
      expect(station3Service.calculateWattage(40)).toBe(180);
      expect(station3Service.calculateWattage(60)).toBe(250);
      expect(station3Service.calculateWattage(72)).toBe(300);
      expect(station3Service.calculateWattage(144)).toBe(500);
      expect(station3Service.calculateWattage(999)).toBe(250); // Default
    });

    test('should calculate voltage correctly', () => {
      expect(station3Service.calculateVoltage(36)).toBe(18);
      expect(station3Service.calculateVoltage(40)).toBe(20);
      expect(station3Service.calculateVoltage(60)).toBe(30);
      expect(station3Service.calculateVoltage(72)).toBe(36);
      expect(station3Service.calculateVoltage(144)).toBe(72);
      expect(station3Service.calculateVoltage(999)).toBe(30); // Default
    });

    test('should calculate current correctly', () => {
      expect(station3Service.calculateCurrent(36)).toBe(8.3);
      expect(station3Service.calculateCurrent(40)).toBe(9.0);
      expect(station3Service.calculateCurrent(60)).toBe(8.3);
      expect(station3Service.calculateCurrent(72)).toBe(8.3);
      expect(station3Service.calculateCurrent(144)).toBe(6.9);
      expect(station3Service.calculateCurrent(999)).toBe(8.3); // Default
    });

    test('should calculate estimated completion time', () => {
      const estimated = station3Service.calculateEstimatedCompletion();
      const now = new Date();
      const estimatedDate = new Date(estimated);
      
      // Should be approximately 18 minutes from now (6 steps * 3 minutes)
      const timeDiff = estimatedDate.getTime() - now.getTime();
      expect(timeDiff).toBeGreaterThan(15 * 60 * 1000); // At least 15 minutes
      expect(timeDiff).toBeLessThan(25 * 60 * 1000); // At most 25 minutes
    });
  });
});
