/**
 * useConflictResolution Hook Tests
 * 
 * Test suite for the useConflictResolution React hook.
 */

import { renderHook, act } from '@testing-library/react-hooks';
import { useConflictResolution } from '../useConflictResolution';
import type { ConflictRecord, InspectionData, ConflictResolutionStrategy } from '../../types/offline';
import { conflictResolutionService } from '../../services/conflictResolutionService';

// Mock the conflict resolution service
jest.mock('../../services/conflictResolutionService', () => ({
  conflictResolutionService: {
    detectConflicts: jest.fn(),
    resolveConflicts: jest.fn(),
    getConflictStats: jest.fn(),
    getManualConflicts: jest.fn(),
    updateConfig: jest.fn(),
    clearConflictLog: jest.fn()
  }
}));

const mockInspectionData: InspectionData = {
  id: 'test-inspection-1',
  panelId: 'PANEL-001',
  stationId: 'STATION-1',
  inspectorId: 'inspector-1',
  status: 'completed',
  results: [
    { criterion: 'visual_inspection', passed: true, notes: 'No defects found' }
  ],
  criteria: [
    { id: 'visual_inspection', name: 'Visual Inspection', required: true }
  ],
  measurements: { voltage: 12.5 },
  defects: [],
  notes: 'Test inspection',
  createdAt: new Date('2024-01-01T10:00:00Z'),
  updatedAt: new Date('2024-01-01T10:30:00Z'),
  version: 1,
  syncStatus: 'pending',
  checksum: 'test-checksum'
};

const mockConflict: ConflictRecord = {
  id: 'conflict-1',
  type: 'version_conflict',
  severity: 'high',
  localData: mockInspectionData,
  serverData: { ...mockInspectionData, version: 2 },
  field: 'version',
  description: 'Version conflict: local v1 vs server v2',
  detectedAt: new Date('2024-01-01T10:30:00Z'),
  resolved: false
};

const mockResolutionResult = {
  resolved: true,
  resolution: {
    ...mockConflict,
    resolved: true,
    resolvedAt: new Date(),
    resolutionStrategy: 'timestamp' as ConflictResolutionStrategy,
    resolutionNotes: 'Resolved using timestamp priority'
  },
  mergedData: mockInspectionData,
  requiresManualIntervention: false,
  resolutionNotes: 'Resolved using timestamp priority'
};

describe('useConflictResolution', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup default mocks
    (conflictResolutionService.getConflictStats as jest.Mock).mockReturnValue({
      totalConflicts: 0,
      resolvedConflicts: 0,
      manualInterventions: 0,
      resolutionStrategies: {},
      averageResolutionTime: 0
    });
    
    (conflictResolutionService.getManualConflicts as jest.Mock).mockReturnValue([]);
  });

  it('should initialize with empty state', () => {
    const { result } = renderHook(() => useConflictResolution());

    expect(result.current.conflicts).toEqual([]);
    expect(result.current.unresolvedConflicts).toEqual([]);
    expect(result.current.isResolving).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.lastSyncTime).toBeNull();
  });

  it('should detect conflicts', async () => {
    const mockDetectionResult = {
      hasConflicts: true,
      conflicts: [mockConflict],
      resolutionStrategy: 'timestamp' as ConflictResolutionStrategy,
      confidence: 0.8
    };

    (conflictResolutionService.detectConflicts as jest.Mock).mockResolvedValue(mockDetectionResult);

    const { result } = renderHook(() => useConflictResolution());

    await act(async () => {
      await result.current.detectConflicts(mockInspectionData, mockInspectionData, 'update');
    });

    expect(result.current.conflicts).toHaveLength(1);
    expect(result.current.conflicts[0]).toEqual(mockConflict);
    expect(conflictResolutionService.detectConflicts).toHaveBeenCalledWith(
      mockInspectionData,
      mockInspectionData,
      'update'
    );
  });

  it('should handle conflict detection errors', async () => {
    const errorMessage = 'Detection failed';
    (conflictResolutionService.detectConflicts as jest.Mock).mockRejectedValue(new Error(errorMessage));

    const { result } = renderHook(() => useConflictResolution());

    await act(async () => {
      try {
        await result.current.detectConflicts(mockInspectionData, mockInspectionData, 'update');
      } catch (error) {
        // Expected to throw
      }
    });

    expect(result.current.error).toBe(errorMessage);
  });

  it('should resolve conflicts', async () => {
    const mockResults = [mockResolutionResult];
    (conflictResolutionService.resolveConflicts as jest.Mock).mockResolvedValue(mockResults);

    const { result } = renderHook(() => useConflictResolution());

    // First add a conflict
    await act(async () => {
      result.current.conflicts.push(mockConflict);
    });

    await act(async () => {
      await result.current.resolveConflicts([mockConflict], 'timestamp');
    });

    expect(conflictResolutionService.resolveConflicts).toHaveBeenCalledWith(
      [mockConflict],
      'timestamp'
    );
    expect(result.current.isResolving).toBe(false);
    expect(result.current.lastSyncTime).toBeInstanceOf(Date);
  });

  it('should resolve single conflict', async () => {
    const mockResults = [mockResolutionResult];
    (conflictResolutionService.resolveConflicts as jest.Mock).mockResolvedValue(mockResults);

    const { result } = renderHook(() => useConflictResolution());

    // Add a conflict
    await act(async () => {
      result.current.conflicts.push(mockConflict);
    });

    await act(async () => {
      await result.current.resolveConflict('conflict-1', 'timestamp', 'Test notes');
    });

    expect(conflictResolutionService.resolveConflicts).toHaveBeenCalledWith(
      [mockConflict],
      'timestamp'
    );
  });

  it('should handle resolve conflict when conflict not found', async () => {
    const { result } = renderHook(() => useConflictResolution());

    await act(async () => {
      try {
        await result.current.resolveConflict('non-existent', 'timestamp');
      } catch (error) {
        expect(error.message).toBe('Conflict not found');
      }
    });
  });

  it('should bulk resolve conflicts', async () => {
    const mockResults = [mockResolutionResult];
    (conflictResolutionService.resolveConflicts as jest.Mock).mockResolvedValue(mockResults);

    const { result } = renderHook(() => useConflictResolution());

    // Add conflicts
    await act(async () => {
      result.current.conflicts.push(mockConflict);
    });

    await act(async () => {
      await result.current.bulkResolveConflicts('server_wins');
    });

    expect(conflictResolutionService.resolveConflicts).toHaveBeenCalledWith(
      [mockConflict],
      'server_wins'
    );
  });

  it('should clear resolved conflicts', () => {
    const { result } = renderHook(() => useConflictResolution());

    // Add resolved and unresolved conflicts
    act(() => {
      result.current.conflicts.push(
        { ...mockConflict, resolved: true },
        { ...mockConflict, id: 'conflict-2', resolved: false }
      );
    });

    act(() => {
      result.current.clearResolvedConflicts();
    });

    expect(result.current.conflicts).toHaveLength(1);
    expect(result.current.conflicts[0].resolved).toBe(false);
  });

  it('should refresh conflicts', () => {
    const mockManualConflicts = [mockConflict];
    (conflictResolutionService.getManualConflicts as jest.Mock).mockReturnValue(mockManualConflicts);

    const { result } = renderHook(() => useConflictResolution());

    act(() => {
      result.current.refreshConflicts();
    });

    expect(conflictResolutionService.getManualConflicts).toHaveBeenCalled();
    expect(result.current.conflicts).toEqual(mockManualConflicts);
  });

  it('should handle refresh conflicts errors', () => {
    const errorMessage = 'Refresh failed';
    (conflictResolutionService.getManualConflicts as jest.Mock).mockImplementation(() => {
      throw new Error(errorMessage);
    });

    const { result } = renderHook(() => useConflictResolution());

    act(() => {
      result.current.refreshConflicts();
    });

    expect(result.current.error).toBe(errorMessage);
  });

  it('should update configuration', () => {
    const { result } = renderHook(() => useConflictResolution());

    act(() => {
      result.current.updateConfig({
        defaultStrategy: 'server_wins',
        enableAutomaticResolution: false
      });
    });

    expect(conflictResolutionService.updateConfig).toHaveBeenCalledWith({
      defaultStrategy: 'server_wins',
      enableAutomaticResolution: false
    });
  });

  it('should track resolution statistics', () => {
    const mockStats = {
      totalConflicts: 5,
      resolvedConflicts: 3,
      manualInterventions: 1,
      resolutionStrategies: { timestamp: 2, server_wins: 1 },
      averageResolutionTime: 1500
    };

    (conflictResolutionService.getConflictStats as jest.Mock).mockReturnValue(mockStats);

    const { result } = renderHook(() => useConflictResolution());

    expect(result.current.resolutionStats).toEqual(mockStats);
  });

  it('should filter unresolved conflicts', () => {
    const { result } = renderHook(() => useConflictResolution());

    // Add resolved and unresolved conflicts
    act(() => {
      result.current.conflicts.push(
        { ...mockConflict, resolved: true },
        { ...mockConflict, id: 'conflict-2', resolved: false }
      );
    });

    expect(result.current.unresolvedConflicts).toHaveLength(1);
    expect(result.current.unresolvedConflicts[0].resolved).toBe(false);
  });

  it('should handle resolution errors', async () => {
    const errorMessage = 'Resolution failed';
    (conflictResolutionService.resolveConflicts as jest.Mock).mockRejectedValue(new Error(errorMessage));

    const { result } = renderHook(() => useConflictResolution());

    // Add a conflict
    await act(async () => {
      result.current.conflicts.push(mockConflict);
    });

    await act(async () => {
      try {
        await result.current.resolveConflicts([mockConflict], 'timestamp');
      } catch (error) {
        // Expected to throw
      }
    });

    expect(result.current.error).toBe(errorMessage);
    expect(result.current.isResolving).toBe(false);
  });

  it('should set isResolving state during resolution', async () => {
    let resolvePromise: Promise<any>;
    (conflictResolutionService.resolveConflicts as jest.Mock).mockImplementation(() => {
      resolvePromise = new Promise(resolve => setTimeout(resolve, 100));
      return resolvePromise;
    });

    const { result } = renderHook(() => useConflictResolution());

    // Add a conflict
    await act(async () => {
      result.current.conflicts.push(mockConflict);
    });

    // Start resolution
    act(() => {
      result.current.resolveConflicts([mockConflict], 'timestamp');
    });

    expect(result.current.isResolving).toBe(true);

    // Wait for resolution to complete
    await act(async () => {
      await resolvePromise!;
    });

    expect(result.current.isResolving).toBe(false);
  });
});
