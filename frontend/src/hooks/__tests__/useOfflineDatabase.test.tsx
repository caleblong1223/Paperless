/**
 * Tests for useOfflineDatabase Hook
 */

import { renderHook, act } from '@testing-library/react';
import { useOfflineDatabase } from '../useOfflineDatabase';

// Mock the offline database
jest.mock('../../services/offlineDatabase', () => ({
  offlineDB: {
    inspections: {
      orderBy: jest.fn().mockReturnValue({
        reverse: jest.fn().mockReturnValue({
          toArray: jest.fn().mockResolvedValue([])
        })
      })
    },
    syncQueue: {
      orderBy: jest.fn().mockReturnValue({
        reverse: jest.fn().mockReturnValue({
          toArray: jest.fn().mockResolvedValue([])
        })
      })
    },
    conflicts: {
      orderBy: jest.fn().mockReturnValue({
        reverse: jest.fn().mockReturnValue({
          toArray: jest.fn().mockResolvedValue([])
        })
      })
    }
  }
}));

// Mock the storage manager
jest.mock('../../services/storageManager', () => ({
  storageManager: {
    getStorageStatus: jest.fn().mockResolvedValue({
      currentSize: 1024,
      inspectionCount: 0,
      syncQueueSize: 0,
      conflictCount: 0,
      auditLogCount: 0,
      isNearLimit: false,
      isOverLimit: false,
      lastCleanup: new Date(),
      recommendedActions: ['Storage is within normal limits']
    })
  }
}));

describe('useOfflineDatabase Hook', () => {
  it('should initialize with default values', () => {
    const { result } = renderHook(() => useOfflineDatabase());

    expect(result.current.inspections).toEqual([]);
    expect(result.current.syncQueue).toEqual([]);
    expect(result.current.conflicts).toEqual([]);
    expect(result.current.storageStatus).toBeNull();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.isSyncing).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('should provide all required methods', () => {
    const { result } = renderHook(() => useOfflineDatabase());

    expect(typeof result.current.addInspection).toBe('function');
    expect(typeof result.current.updateInspection).toBe('function');
    expect(typeof result.current.deleteInspection).toBe('function');
    expect(typeof result.current.getInspectionsByStation).toBe('function');
    expect(typeof result.current.getPendingSyncOperations).toBe('function');
    expect(typeof result.current.retryFailedSync).toBe('function');
    expect(typeof result.current.clearCompletedSync).toBe('function');
    expect(typeof result.current.performCleanup).toBe('function');
    expect(typeof result.current.getStorageUsage).toBe('function');
    expect(typeof result.current.refreshData).toBe('function');
  });
});
