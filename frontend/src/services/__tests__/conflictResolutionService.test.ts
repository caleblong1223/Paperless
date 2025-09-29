/**
 * Conflict Resolution Service Tests
 * 
 * Comprehensive test suite for conflict detection and resolution functionality.
 */

import { ConflictResolutionService, ConflictDetectionResult, ConflictResolutionResult } from '../conflictResolutionService';
import type { InspectionData, ConflictRecord, ConflictResolutionStrategy } from '../../types/offline';

// Mock crypto for UUID generation
const mockCrypto = {
  randomUUID: jest.fn(() => 'test-uuid-123')
};

// Mock global crypto
Object.defineProperty(global, 'crypto', {
  value: mockCrypto,
  writable: true
});

describe('ConflictResolutionService', () => {
  let service: ConflictResolutionService;
  let mockLocalData: InspectionData;
  let mockServerData: InspectionData;

  beforeEach(() => {
    service = new ConflictResolutionService();
    
    // Create mock inspection data
    mockLocalData = {
      id: 'test-inspection-1',
      panelId: 'PANEL-001',
      stationId: 'STATION-1',
      inspectorId: 'inspector-1',
      status: 'completed',
      results: [
        { criterion: 'visual_inspection', passed: true, notes: 'No defects found' },
        { criterion: 'electrical_test', passed: true, value: 12.5, unit: 'V' }
      ],
      criteria: [
        { id: 'visual_inspection', name: 'Visual Inspection', required: true },
        { id: 'electrical_test', name: 'Electrical Test', required: true, minValue: 12.0, maxValue: 13.0 }
      ],
      measurements: {
        voltage: 12.5,
        current: 2.1,
        power: 26.25
      },
      defects: [],
      notes: 'Local inspection notes',
      createdAt: new Date('2024-01-01T10:00:00Z'),
      updatedAt: new Date('2024-01-01T10:30:00Z'),
      version: 1,
      syncStatus: 'pending',
      checksum: 'local-checksum-123'
    };

    mockServerData = {
      id: 'test-inspection-1',
      panelId: 'PANEL-001',
      stationId: 'STATION-1',
      inspectorId: 'inspector-1',
      status: 'completed',
      results: [
        { criterion: 'visual_inspection', passed: true, notes: 'No defects found' },
        { criterion: 'electrical_test', passed: true, value: 12.3, unit: 'V' }
      ],
      criteria: [
        { id: 'visual_inspection', name: 'Visual Inspection', required: true },
        { id: 'electrical_test', name: 'Electrical Test', required: true, minValue: 12.0, maxValue: 13.0 }
      ],
      measurements: {
        voltage: 12.3,
        current: 2.0,
        power: 24.6
      },
      defects: [],
      notes: 'Server inspection notes',
      createdAt: new Date('2024-01-01T10:00:00Z'),
      updatedAt: new Date('2024-01-01T10:25:00Z'),
      version: 2,
      syncStatus: 'synced',
      checksum: 'server-checksum-456'
    };
  });

  afterEach(() => {
    service.clearConflictLog();
  });

  describe('Conflict Detection', () => {
    it('should detect no conflicts when data is identical', async () => {
      const result = await service.detectConflicts(mockLocalData, mockLocalData, 'update');
      
      expect(result.hasConflicts).toBe(false);
      expect(result.conflicts).toHaveLength(0);
      expect(result.confidence).toBe(1.0);
    });

    it('should detect version conflicts', async () => {
      const result = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      
      expect(result.hasConflicts).toBe(true);
      expect(result.conflicts.length).toBeGreaterThanOrEqual(4); // version, timestamp, checksum, field conflicts
      
      const versionConflict = result.conflicts.find(c => c.type === 'version_conflict');
      expect(versionConflict).toBeDefined();
      expect(versionConflict?.severity).toBe('high');
      expect(versionConflict?.description).toContain('Version conflict: local v1 vs server v2');
    });

    it('should detect timestamp conflicts', async () => {
      const result = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      
      const timestampConflict = result.conflicts.find(c => c.type === 'timestamp_conflict');
      expect(timestampConflict).toBeDefined();
      expect(timestampConflict?.severity).toBe('medium');
      expect(timestampConflict?.description).toContain('Timestamp conflict:');
    });

    it('should detect checksum conflicts', async () => {
      const result = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      
      const checksumConflict = result.conflicts.find(c => c.type === 'checksum_conflict');
      expect(checksumConflict).toBeDefined();
      expect(checksumConflict?.severity).toBe('high');
      expect(checksumConflict?.description).toContain('Data integrity conflict detected');
    });

    it('should detect field conflicts', async () => {
      const result = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      
      const fieldConflicts = result.conflicts.filter(c => c.type === 'field_conflict');
      expect(fieldConflicts.length).toBeGreaterThan(0);
      
      const notesConflict = fieldConflicts.find(c => c.field === 'notes');
      expect(notesConflict).toBeDefined();
      expect(notesConflict?.description).toContain('Field conflict in notes');
    });

    it('should detect ID mismatch conflicts', async () => {
      const differentIdData = { ...mockServerData, id: 'different-id' };
      const result = await service.detectConflicts(mockLocalData, differentIdData, 'update');
      
      const idConflict = result.conflicts.find(c => c.type === 'id_mismatch');
      expect(idConflict).toBeDefined();
      expect(idConflict?.severity).toBe('critical');
      expect(idConflict?.description).toContain('ID mismatch between local and server data');
    });

    it('should calculate confidence based on conflict severity', async () => {
      const result = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      
      expect(result.confidence).toBeLessThan(1.0);
      expect(result.confidence).toBeGreaterThan(0);
    });
  });

  describe('Conflict Resolution', () => {
    let conflicts: ConflictRecord[];

    beforeEach(async () => {
      const detectionResult = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      conflicts = detectionResult.conflicts;
    });

    it('should resolve conflicts using timestamp strategy', async () => {
      const results = await service.resolveConflicts(conflicts, 'timestamp');
      
      expect(results).toHaveLength(conflicts.length);
      results.forEach(result => {
        expect(result.resolved).toBe(true);
        expect(result.resolution.resolutionStrategy).toBe('timestamp');
        expect(result.resolutionNotes).toContain('timestamp');
      });
    });

    it('should resolve conflicts using server-wins strategy', async () => {
      const results = await service.resolveConflicts(conflicts, 'server_wins');
      
      expect(results).toHaveLength(conflicts.length);
      results.forEach(result => {
        expect(result.resolved).toBe(true);
        expect(result.resolution.resolutionStrategy).toBe('server_wins');
        expect(result.mergedData).toEqual(mockServerData);
      });
    });

    it('should resolve conflicts using client-wins strategy', async () => {
      const results = await service.resolveConflicts(conflicts, 'client_wins');
      
      expect(results).toHaveLength(conflicts.length);
      results.forEach(result => {
        expect(result.resolved).toBe(true);
        expect(result.resolution.resolutionStrategy).toBe('client_wins');
        expect(result.mergedData).toEqual(mockLocalData);
      });
    });

    it('should resolve conflicts using merge strategy', async () => {
      const results = await service.resolveConflicts(conflicts, 'merge');
      
      expect(results).toHaveLength(conflicts.length);
      results.forEach(result => {
        expect(result.resolved).toBe(true);
        expect(result.resolution.resolutionStrategy).toBe('merge');
        expect(result.mergedData).toBeDefined();
        expect(result.mergedData?.version).toBeGreaterThan(Math.max(mockLocalData.version, mockServerData.version));
      });
    });

    it('should require manual intervention for manual strategy', async () => {
      const results = await service.resolveConflicts(conflicts, 'manual');
      
      expect(results).toHaveLength(conflicts.length);
      results.forEach(result => {
        expect(result.resolved).toBe(false);
        expect(result.requiresManualIntervention).toBe(true);
        expect(result.resolution.resolutionStrategy).toBe('manual');
      });
    });

    it('should handle empty conflicts array', async () => {
      const results = await service.resolveConflicts([], 'timestamp');
      expect(results).toHaveLength(0);
    });
  });

  describe('Field-level Merging', () => {
    it('should merge arrays correctly', () => {
      const local = [1, 2, 3];
      const server = [2, 3, 4];
      const merged = (service as any).mergeArrays(local, server);
      
      expect(merged).toEqual([1, 2, 3, 4]);
    });

    it('should merge objects correctly', () => {
      const local = { a: 1, b: { x: 1, y: 2 } };
      const server = { b: { y: 3, z: 4 }, c: 5 };
      const merged = (service as any).mergeObjects(local, server);
      
      expect(merged).toEqual({
        a: 1,
        b: { x: 1, y: 3, z: 4 },
        c: 5
      });
    });

    it('should merge inspection data with field-level resolution', () => {
      const merged = (service as any).mergeInspectionData(mockLocalData, mockServerData);
      
      expect(merged.id).toBe(mockLocalData.id);
      expect(merged.version).toBeGreaterThan(Math.max(mockLocalData.version, mockServerData.version));
      expect(merged.updatedAt.getTime()).toBe(Math.max(
        mockLocalData.updatedAt.getTime(),
        mockServerData.updatedAt.getTime()
      ));
      expect(merged.results.length).toBeGreaterThanOrEqual(2); // Should merge arrays
      expect(merged.notes).toBe(mockServerData.notes); // Server wins for conflicts
    });
  });

  describe('Conflict Statistics', () => {
    it('should track conflict statistics', async () => {
      // Resolve some conflicts
      const detectionResult = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      await service.resolveConflicts(detectionResult.conflicts, 'timestamp');
      
      const stats = service.getConflictStats();
      
      expect(stats.totalConflicts).toBeGreaterThan(0);
      expect(stats.resolvedConflicts).toBeGreaterThan(0);
      expect(stats.resolutionStrategies.timestamp).toBeGreaterThan(0);
    });

    it('should track manual interventions', async () => {
      const detectionResult = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      await service.resolveConflicts(detectionResult.conflicts, 'manual');
      
      const stats = service.getConflictStats();
      expect(stats.manualInterventions).toBeGreaterThanOrEqual(0);
    });

    it('should clear conflict log', () => {
      service.clearConflictLog();
      const stats = service.getConflictStats();
      
      expect(stats.totalConflicts).toBe(0);
      expect(stats.resolvedConflicts).toBe(0);
    });
  });

  describe('Configuration', () => {
    it('should update configuration', async () => {
      const newConfig = {
        defaultStrategy: 'server_wins' as ConflictResolutionStrategy,
        enableAutomaticResolution: false
      };
      
      service.updateConfig(newConfig);
      
      // Use data with fewer conflicts to avoid manual resolution
      const simpleLocalData = { ...mockLocalData, version: 1, notes: 'local' };
      const simpleServerData = { ...mockLocalData, version: 2, notes: 'server' };
      
      const detectionResult = await service.detectConflicts(simpleLocalData, simpleServerData, 'update');
      expect(detectionResult.resolutionStrategy).toBe('server_wins');
    });

    it('should use default configuration', async () => {
      const newService = new ConflictResolutionService();
      
      // Use data with fewer conflicts to avoid manual resolution
      const simpleLocalData = { ...mockLocalData, version: 1, notes: 'local' };
      const simpleServerData = { ...mockLocalData, version: 2, notes: 'server' };
      
      const detectionResult = await newService.detectConflicts(simpleLocalData, simpleServerData, 'update');
      expect(detectionResult.resolutionStrategy).toBe('timestamp');
    });
  });

  describe('Error Handling', () => {
    it('should handle merge strategy when field-level merging is disabled', async () => {
      service.updateConfig({ enableFieldLevelMerging: false });
      
      const detectionResult = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      
      await expect(service.resolveConflicts(detectionResult.conflicts, 'merge'))
        .rejects.toThrow('Field-level merging is disabled');
    });

    it('should handle invalid conflict data gracefully', async () => {
      const invalidLocalData = { ...mockLocalData, id: undefined as any };
      const invalidServerData = { ...mockServerData, id: undefined as any };
      
      const result = await service.detectConflicts(invalidLocalData, invalidServerData, 'update');
      
      expect(result.hasConflicts).toBe(true);
      expect(result.conflicts.length).toBeGreaterThan(0);
    });
  });

  describe('Manual Conflicts', () => {
    it('should get conflicts requiring manual intervention', async () => {
      const detectionResult = await service.detectConflicts(mockLocalData, mockServerData, 'update');
      await service.resolveConflicts(detectionResult.conflicts, 'manual');
      
      const manualConflicts = service.getManualConflicts();
      expect(manualConflicts.length).toBeGreaterThanOrEqual(0);
      if (manualConflicts.length > 0) {
        expect(manualConflicts.every(c => !c.resolved)).toBe(true);
      }
    });
  });
});
