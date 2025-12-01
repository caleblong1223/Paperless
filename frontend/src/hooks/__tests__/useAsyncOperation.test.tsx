import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAsyncOperation } from '../useAsyncOperation';

// Mock dependencies used by the hook
jest.mock('../useNetworkStatus');
jest.mock('../useOfflineStorage');

import { useNetworkStatus } from '../useNetworkStatus';
import { useOfflineStorage } from '../useOfflineStorage';

const mockUseNetworkStatus = useNetworkStatus as jest.MockedFunction<typeof useNetworkStatus>;
const mockUseOfflineStorage = useOfflineStorage as jest.MockedFunction<typeof useOfflineStorage>;

describe('useAsyncOperation', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockUseNetworkStatus.mockReturnValue({
      isOnline: true,
      isConnected: true,
      connectionSpeed: 'fast',
      lastSync: null,
      syncStatus: {
        isSyncing: false,
        lastSyncAttempt: null,
        lastSuccessfulSync: null,
        pendingItems: 0,
        failedItems: 0,
        syncError: null
      },
      webVitals: {
        lcp: null,
        fid: null,
        cls: null,
        fcp: null,
        ttfb: null
      },
      pwaStatus: {
        isInstalled: false,
        isStandalone: false,
        canInstall: false,
        updateReady: false,
        isOfflineReady: false,
        hasUpdate: false
      },
      updateAvailable: false,
      installPromptEvent: null
    } as any);

    mockUseOfflineStorage.mockReturnValue({
      panels: [],
      inspections: [],
      syncQueue: [],
      loadingState: { isLoading: false, isError: false, error: null },
      panelOperations: {} as any,
      inspectionOperations: {} as any,
      syncQueueOperations: {} as any,
      databaseOperations: {} as any,
      refreshAllData: jest.fn(),
      setLoading: jest.fn()
    } as any);
  });

  it('initializes with default state', () => {
    const mockOperation = jest.fn().mockResolvedValue('success');

    const { result } = renderHook(() =>
      useAsyncOperation(mockOperation, { immediate: false })
    );

    expect(result.current.state).toEqual({
      data: null,
      isLoading: false,
      isError: false,
      error: null,
      isRetrying: false,
      retryCount: 0,
      lastUpdated: null
    });
  });

  it('executes operation and updates state on success', async () => {
    const mockOperation = jest.fn().mockResolvedValue('success');

    const { result } = renderHook(() =>
      useAsyncOperation<string>(mockOperation, { immediate: false })
    );

    await act(async () => {
      const executeResult = await result.current.execute();
      expect(executeResult).toBe('success');
    });

    await waitFor(() => {
      expect(result.current.state.data).toBe('success');
      expect(result.current.state.isLoading).toBe(false);
      expect(result.current.state.isError).toBe(false);
      expect(result.current.state.error).toBeNull();
    });
  });

  it('does not execute when disabled', async () => {
    const mockOperation = jest.fn().mockResolvedValue('success');

    const { result } = renderHook(() =>
      useAsyncOperation(mockOperation, { enabled: false, immediate: false })
    );

    await act(async () => {
      const executeResult = await result.current.execute();
      expect(executeResult).toBeNull();
    });

    expect(mockOperation).not.toHaveBeenCalled();
  });

  it('resets state when reset is called', () => {
    const mockOperation = jest.fn().mockResolvedValue('success');

    const { result } = renderHook(() =>
      useAsyncOperation(mockOperation, { immediate: false })
    );

    act(() => {
      result.current.reset();
    });

    expect(result.current.state).toEqual({
      data: null,
      isLoading: false,
      isError: false,
      error: null,
      isRetrying: false,
      retryCount: 0,
      lastUpdated: null
    });
  });
});


