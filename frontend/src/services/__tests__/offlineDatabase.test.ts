/**
 * Tests for Offline Database Service
 */

import { offlineDB, InspectionData, InspectionCriteria } from '../offlineDatabase';
import { encryptionService } from '../encryptionService';
import { storageManager } from '../storageManager';

let uuidCounter = 0;

// Mock crypto for testing
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: () => {
      uuidCounter += 1;
      return `test-uuid-${uuidCounter}`;
    },
    getRandomValues: (arr: Uint8Array) => {
      for (let i = 0; i < arr.length; i++) {
        arr[i] = Math.floor(Math.random() * 256);
      }
      return arr;
    },
    subtle: {
      digest: async (algorithm: string, data: ArrayBuffer) => {
        // Mock SHA-256 digest
        return new ArrayBuffer(32);
      },
      importKey: async (format: string, keyData: ArrayBuffer, algorithm: any, extractable: boolean, keyUsages: string[]) => {
        return {} as CryptoKey;
      },
      deriveKey: async (algorithm: any, baseKey: CryptoKey, derivedKeyType: any, extractable: boolean, keyUsages: string[]) => {
        return {} as CryptoKey;
      },
      exportKey: async (format: string, key: CryptoKey) => {
        return new ArrayBuffer(32);
      },
      encrypt: async (algorithm: any, key: CryptoKey, data: ArrayBuffer) => {
        return new ArrayBuffer(64);
      },
      decrypt: async (algorithm: any, key: CryptoKey, data: ArrayBuffer) => {
        return new ArrayBuffer(32);
      },
      sign: async (algorithm: string, key: CryptoKey, data: ArrayBuffer) => {
        return new ArrayBuffer(32);
      }
    }
  }
});

describe('OfflineDatabase', () => {
  beforeEach(async () => {
    uuidCounter = 0;
    // Clear database before each test
    try {
      await offlineDB.inspections.clear();
      await offlineDB.syncQueue.clear();
      await offlineDB.conflicts.clear();
      await offlineDB.auditLogs.clear();
      await offlineDB.userSessions.clear();
      await offlineDB.storageMetrics.clear();
    } catch (error) {
      // Database might not be initialized yet, ignore errors
      console.log('Database clear error (expected):', error);
    }
  });

  describe('Inspection Data Operations', () => {
    it('should add inspection data', async () => {
      const inspectionData = {
        panelId: 'PANEL-001',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [
          {
            id: 'criteria-1',
            name: 'Visual Inspection',
            value: 'Pass',
            status: 'pass' as const
          }
        ] as InspectionCriteria[],
        operatorId: 'operator-123'
      };

      const id = await offlineDB.addInspection(inspectionData);
      
      expect(id).toBeDefined();
      expect(typeof id).toBe('string');

      const savedInspection = await offlineDB.inspections.get(id);
      expect(savedInspection).toBeDefined();
      expect(savedInspection?.panelId).toBe('PANEL-001');
      expect(savedInspection?.stationId).toBe(1);
      expect(savedInspection?.status).toBe('pass');
      expect(savedInspection?.syncStatus).toBe('pending');
      expect(savedInspection?.version).toBe(1);
    });

    it('should update inspection data', async () => {
      // First add an inspection
      const inspectionData = {
        panelId: 'PANEL-001',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      };

      const id = await offlineDB.addInspection(inspectionData);
      
      // Update the inspection
      const updates = {
        status: 'fail' as const,
        criteria: [
          {
            id: 'criteria-1',
            name: 'Visual Inspection',
            value: 'Fail',
            status: 'fail' as const
          }
        ] as InspectionCriteria[]
      };

      await offlineDB.updateInspection(id, updates);

      const updatedInspection = await offlineDB.inspections.get(id);
      expect(updatedInspection?.status).toBe('fail');
      expect(updatedInspection?.version).toBe(2);
      expect(updatedInspection?.criteria).toHaveLength(1);
    });

    it('should delete inspection data', async () => {
      // First add an inspection
      const inspectionData = {
        panelId: 'PANEL-001',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      };

      const id = await offlineDB.addInspection(inspectionData);
      
      // Delete the inspection
      await offlineDB.deleteInspection(id);

      const deletedInspection = await offlineDB.inspections.get(id);
      expect(deletedInspection).toBeUndefined();
    });

    it('should get inspections by station', async () => {
      // Add multiple inspections for different stations
      const inspection1 = {
        panelId: 'PANEL-001',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      };

      const inspection2 = {
        panelId: 'PANEL-002',
        stationId: 2,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      };

      await offlineDB.addInspection(inspection1);
      await offlineDB.addInspection(inspection2);

      const station1Inspections = await offlineDB.getInspectionsByStation(1);
      const station2Inspections = await offlineDB.getInspectionsByStation(2);

      expect(station1Inspections).toHaveLength(1);
      expect(station1Inspections[0].panelId).toBe('PANEL-001');
      expect(station2Inspections).toHaveLength(1);
      expect(station2Inspections[0].panelId).toBe('PANEL-002');
    });
  });

  describe('Sync Queue Operations', () => {
    it('should add operations to sync queue', async () => {
      const inspectionData = {
        panelId: 'PANEL-001',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      };

      await offlineDB.addInspection(inspectionData);

      const syncOperations = await offlineDB.getPendingSyncOperations();
      expect(syncOperations).toHaveLength(1);
      expect(syncOperations[0].operation).toBe('create');
      expect(syncOperations[0].tableName).toBe('inspections');
      expect(syncOperations[0].status).toBe('pending');
    });

    it('should get pending sync operations', async () => {
      // Add multiple operations
      await offlineDB.addInspection({
        panelId: 'PANEL-001',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      });

      await offlineDB.addInspection({
        panelId: 'PANEL-002',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      });

      const pendingOperations = await offlineDB.getPendingSyncOperations();
      expect(pendingOperations).toHaveLength(2);
      expect(pendingOperations.every(op => op.status === 'pending')).toBe(true);
    });
  });

  describe('Storage Metrics', () => {
    it('should get storage metrics', async () => {
      // Add some test data
      await offlineDB.addInspection({
        panelId: 'PANEL-001',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      });

      const metrics = await offlineDB.getStorageMetrics();
      
      expect(metrics).toBeDefined();
      expect(metrics.inspectionCount).toBe(1);
      expect(metrics.totalSize).toBeGreaterThan(0);
      expect(metrics.timestamp).toBeInstanceOf(Date);
    });
  });

  describe('Data Validation', () => {
    it('should validate required fields', async () => {
      const invalidInspection = {
        panelId: '', // Empty panel ID
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'pass' as const,
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      };

      try {
        await offlineDB.addInspection(invalidInspection);
        fail('Expected validation to throw an error');
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain('Missing required fields');
      }
    });

    it('should validate status values', async () => {
      const invalidInspection = {
        panelId: 'PANEL-001',
        stationId: 1,
        lineId: 1,
        timestamp: new Date(),
        status: 'invalid' as any, // Invalid status
        criteria: [] as InspectionCriteria[],
        operatorId: 'operator-123'
      };

      try {
        await offlineDB.addInspection(invalidInspection);
        fail('Expected validation to throw an error');
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toContain('Invalid inspection status');
      }
    });
  });
});

describe('StorageManager', () => {
  beforeEach(async () => {
    uuidCounter = 0;
    // Clear all data
    await offlineDB.inspections.clear();
    await offlineDB.syncQueue.clear();
    await offlineDB.conflicts.clear();
    await offlineDB.auditLogs.clear();
  });

  it('should get storage status', async () => {
    const status = await storageManager.getStorageStatus();
    
    expect(status).toBeDefined();
    expect(status.currentSize).toBeGreaterThanOrEqual(0);
    expect(status.inspectionCount).toBe(0);
    expect(status.syncQueueSize).toBe(0);
    expect(status.conflictCount).toBe(0);
    expect(typeof status.isNearLimit).toBe('boolean');
    expect(typeof status.isOverLimit).toBe('boolean');
  });

  it('should perform cleanup', async () => {
    // Add some test data
    await offlineDB.addInspection({
      panelId: 'PANEL-001',
      stationId: 1,
      lineId: 1,
      timestamp: new Date(),
      status: 'pass' as const,
      criteria: [],
      operatorId: 'operator-123'
    });

    const result = await storageManager.performCleanup();
    
    expect(result).toBeDefined();
    expect(typeof result.cleaned).toBe('number');
    expect(typeof result.freedSpace).toBe('number');
    expect(Array.isArray(result.errors)).toBe(true);
  });

  it('should get storage usage percentage', async () => {
    const usage = await storageManager.getStorageUsagePercentage();
    
    expect(usage).toBeDefined();
    expect(typeof usage.size).toBe('number');
    expect(typeof usage.inspections).toBe('number');
    expect(typeof usage.syncQueue).toBe('number');
    expect(typeof usage.conflicts).toBe('number');
    
    expect(usage.size).toBeGreaterThanOrEqual(0);
    expect(usage.inspections).toBeGreaterThanOrEqual(0);
    expect(usage.syncQueue).toBeGreaterThanOrEqual(0);
    expect(usage.conflicts).toBeGreaterThanOrEqual(0);
  });
});

describe('EncryptionService', () => {
  it('should check if encryption is available', () => {
    const isAvailable = encryptionService.isEncryptionAvailable();
    expect(typeof isAvailable).toBe('boolean');
  });

  it('should get encryption configuration', () => {
    const config = encryptionService.getConfig();
    expect(config).toBeDefined();
    expect(config.algorithm).toBe('AES-GCM');
    expect(config.keyLength).toBe(256);
  });
});
