/**
 * Basic Tests for Offline Database Service
 * 
 * Tests core functionality without complex validation
 */

import { offlineDB, InspectionData, InspectionCriteria } from '../offlineDatabase';

// Mock crypto for testing
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: () => 'test-uuid-123',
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
      }
    }
  }
});

describe('OfflineDatabase - Basic Functionality', () => {
  beforeEach(async () => {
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

  describe('Core Database Operations', () => {
    it('should create database instance', () => {
      expect(offlineDB).toBeDefined();
      expect(offlineDB.inspections).toBeDefined();
      expect(offlineDB.syncQueue).toBeDefined();
      expect(offlineDB.conflicts).toBeDefined();
    });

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
  });
});
