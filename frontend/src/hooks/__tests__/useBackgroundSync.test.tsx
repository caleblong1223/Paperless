import { renderHook, act } from '@testing-library/react';
import { useBackgroundSync } from '../useBackgroundSync';
import { backgroundSyncService } from '../../services/BackgroundSyncService';
import type { SyncProgress, SyncStats } from '../../services/BackgroundSyncService';

jest.mock('../../services/BackgroundSyncService', () => {
  const progressListeners = new Set<any>();
  const statsListeners = new Set<any>();

  const defaultProgress = {
    total: 0,
    completed: 0,
    failed: 0,
    pending: 0,
    conflicts: 0,
    percentage: 0,
    averageDuration: 0,
    thresholdBreaches: 0,
    slaThreshold: 30000,
    slaBreached: false
  };

  const defaultStats = {
    totalOperations: 0,
    successfulOperations: 0,
    failedOperations: 0,
    conflictOperations: 0,
    averageSyncTime: 0,
    syncSuccessRate: 0,
    thresholdBreaches: 0,
    slaThreshold: 30000
  };

  const addProgressListener = jest.fn((listener: any) => {
    progressListeners.add(listener);
    return () => progressListeners.delete(listener);
  });

  const addStatsListener = jest.fn((listener: any) => {
    statsListeners.add(listener);
    return () => statsListeners.delete(listener);
  });

  const mockService = {
    start: jest.fn(async () => {}),
    stop: jest.fn(),
    forceSync: jest.fn(async () => ({ ...defaultProgress, total: 1, completed: 1 })),
    updateConfig: jest.fn(),
    addProgressListener,
    addStatsListener,
    getSyncProgress: jest.fn(() => ({ ...defaultProgress })),
    getSyncStats: jest.fn(() => ({ ...defaultStats })),
    isServiceRunning: jest.fn(() => false),
    __listeners: {
      progress: progressListeners,
      stats: statsListeners,
      reset: () => {
        progressListeners.clear();
        statsListeners.clear();
      }
    }
  };

  return { backgroundSyncService: mockService };
});

const mockedService = backgroundSyncService as jest.Mocked<typeof backgroundSyncService> & {
  __listeners: {
    progress: Set<(progress: SyncProgress) => void>;
    stats: Set<(stats: SyncStats) => void>;
    reset: () => void;
  };
};

describe('useBackgroundSync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedService.__listeners.reset();
    mockedService.getSyncProgress.mockReturnValue({
      total: 0,
      completed: 0,
      failed: 0,
      pending: 0,
      conflicts: 0,
      percentage: 0,
      averageDuration: 0,
      thresholdBreaches: 0,
      slaThreshold: 30000,
      slaBreached: false
    });
    mockedService.getSyncStats.mockReturnValue({
      totalOperations: 0,
      successfulOperations: 0,
      failedOperations: 0,
      conflictOperations: 0,
      averageSyncTime: 0,
      syncSuccessRate: 0,
      thresholdBreaches: 0,
      slaThreshold: 30000
    });
    mockedService.isServiceRunning.mockReturnValue(false);
  });

  it('returns initial state from the service', () => {
    const { result } = renderHook(() => useBackgroundSync());

    expect(mockedService.getSyncProgress).toHaveBeenCalled();
    expect(mockedService.getSyncStats).toHaveBeenCalled();
    expect(result.current.isRunning).toBe(false);
    expect(result.current.progress.total).toBe(0);
    expect(result.current.stats.totalOperations).toBe(0);
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('starts and stops the service', async () => {
    const { result } = renderHook(() => useBackgroundSync());

    await act(async () => {
      await result.current.start();
    });
    expect(mockedService.start).toHaveBeenCalled();
    expect(result.current.isRunning).toBe(true);

    act(() => {
      result.current.stop();
    });
    expect(mockedService.stop).toHaveBeenCalled();
    expect(result.current.isRunning).toBe(false);
  });

  it('updates progress when listeners emit new data', () => {
    const { result } = renderHook(() => useBackgroundSync());
    const update: SyncProgress = {
      total: 5,
      completed: 3,
      failed: 1,
      pending: 1,
      conflicts: 0,
      percentage: 60,
      averageDuration: 1200,
      thresholdBreaches: 0,
      slaThreshold: 30000,
      slaBreached: false
    };

    act(() => {
      mockedService.__listeners.progress.forEach(listener => listener(update));
    });

    expect(result.current.progress).toEqual(update);
  });

  it('updates stats when listeners emit new data', () => {
    const { result } = renderHook(() => useBackgroundSync());
    const statsUpdate: SyncStats = {
      totalOperations: 10,
      successfulOperations: 8,
      failedOperations: 2,
      conflictOperations: 1,
      averageSyncTime: 1500,
      syncSuccessRate: 80,
      thresholdBreaches: 0,
      slaThreshold: 30000
    };

    act(() => {
      mockedService.__listeners.stats.forEach(listener => listener(statsUpdate));
    });

    expect(result.current.stats).toEqual(statsUpdate);
  });

  it('forces sync and updates progress', async () => {
    const newProgress: SyncProgress = {
      total: 2,
      completed: 2,
      failed: 0,
      pending: 0,
      conflicts: 0,
      percentage: 100,
      averageDuration: 500,
      thresholdBreaches: 0,
      slaThreshold: 30000,
      slaBreached: false
    };
    mockedService.forceSync.mockResolvedValue(newProgress);

    const { result } = renderHook(() => useBackgroundSync());

    await act(async () => {
      await result.current.forceSync();
    });

    expect(mockedService.forceSync).toHaveBeenCalled();
    expect(result.current.progress).toEqual(newProgress);
  });

  it('captures errors thrown by forceSync', async () => {
    const error = new Error('force sync failed');
    mockedService.forceSync.mockRejectedValue(error);

    const { result } = renderHook(() => useBackgroundSync());

    await act(async () => {
      await expect(result.current.forceSync()).rejects.toThrow('force sync failed');
    });

    expect(result.current.error).toBe('force sync failed');
  });

  it('updates configuration through the service', () => {
    const { result } = renderHook(() => useBackgroundSync());
    const newConfig = { batchSize: 50, enableAutoSync: false };

    act(() => {
      result.current.updateConfig(newConfig);
    });

    expect(mockedService.updateConfig).toHaveBeenCalledWith(newConfig);
  });

  it('cleans up listeners on unmount', () => {
    const { unmount } = renderHook(() => useBackgroundSync());
    expect(mockedService.addProgressListener).toHaveBeenCalled();
    expect(mockedService.addStatsListener).toHaveBeenCalled();

    unmount();

    expect(mockedService.__listeners.progress.size).toBe(0);
    expect(mockedService.__listeners.stats.size).toBe(0);
  });
});
