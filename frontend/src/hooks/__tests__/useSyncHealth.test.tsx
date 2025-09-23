import { renderHook, act } from '@testing-library/react-hooks';
import { useSyncHealth } from '../useSyncHealth';
import { syncHealthService } from '../../services/syncHealthService';

// Mock the sync health service
jest.mock('../../services/syncHealthService', () => ({
  syncHealthService: {
    initialize: jest.fn(),
    getMetrics: jest.fn(),
    getAlerts: jest.fn(),
    getActiveAlerts: jest.fn(),
    forceHealthCheck: jest.fn(),
    resolveAlert: jest.fn(),
    getHistoricalData: jest.fn(),
    subscribe: jest.fn(),
    subscribeToAlerts: jest.fn()
  }
}));

const mockSyncHealthService = syncHealthService as jest.Mocked<typeof syncHealthService>;

describe('useSyncHealth', () => {
  const mockMetrics = {
    healthScore: 85,
    status: 'healthy' as const,
    lastUpdated: new Date(),
    syncSuccessRate: 0.95,
    averageSyncDuration: 3000,
    totalSyncs: 100,
    successfulSyncs: 95,
    failedSyncs: 5,
    dataThroughput: 2.5,
    totalDataSynced: 250,
    averageDataPerSync: 2.5,
    errorRate: 0.05,
    errorCount: 5,
    errorTypes: { 'NetworkError': 3, 'ValidationError': 2 },
    lastError: {
      message: 'Network timeout',
      timestamp: new Date(),
      type: 'NetworkError'
    },
    conflictRate: 0.02,
    totalConflicts: 2,
    resolvedConflicts: 2,
    unresolvedConflicts: 0,
    conflictResolutionSuccessRate: 1,
    networkQuality: 'excellent' as const,
    averageNetworkLatency: 50,
    networkUtilization: 0.3,
    queueLength: 0,
    averageQueueProcessingTime: 500,
    storageUsage: 50,
    storageLimit: 100,
    storageUtilization: 0.5
  };

  const mockAlerts = [
    {
      id: 'alert-1',
      type: 'warning' as const,
      severity: 'medium' as const,
      title: 'High Conflict Rate',
      message: 'Sync conflict rate is above threshold',
      timestamp: new Date(),
      resolved: false
    },
    {
      id: 'alert-2',
      type: 'error' as const,
      severity: 'high' as const,
      title: 'Sync Failed',
      message: 'Last sync attempt failed',
      timestamp: new Date(),
      resolved: true,
      resolvedAt: new Date()
    }
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockSyncHealthService.initialize.mockResolvedValue(undefined);
    mockSyncHealthService.getMetrics.mockReturnValue(mockMetrics);
    mockSyncHealthService.getAlerts.mockReturnValue(mockAlerts);
    mockSyncHealthService.getActiveAlerts.mockReturnValue(mockAlerts.filter(a => !a.resolved));
    mockSyncHealthService.forceHealthCheck.mockResolvedValue(undefined);
    mockSyncHealthService.resolveAlert.mockResolvedValue(undefined);
    mockSyncHealthService.getHistoricalData.mockReturnValue([]);
    mockSyncHealthService.subscribe.mockReturnValue(() => {});
    mockSyncHealthService.subscribeToAlerts.mockReturnValue(() => {});
  });

  it('should initialize and return metrics', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBe(null);

    await waitForNextUpdate();

    expect(mockSyncHealthService.initialize).toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe(null);
    expect(result.current.metrics).toEqual(mockMetrics);
  });

  it('should handle initialization errors', async () => {
    const errorMessage = 'Failed to initialize';
    mockSyncHealthService.initialize.mockRejectedValue(new Error(errorMessage));

    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe(errorMessage);
  });

  it('should provide health status helpers', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(result.current.isHealthy).toBe(true);
    expect(result.current.isDegraded).toBe(false);
    expect(result.current.isCritical).toBe(false);
  });

  it('should provide performance helper functions', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(result.current.getSyncPerformanceText()).toBe('95.0% success rate, 3.0s avg duration');
    expect(result.current.getDataThroughputText()).toBe('2.50 MB/s throughput, 250.0 MB total');
    expect(result.current.getStorageUsageText()).toBe('50.0% used (50.0/100.0 MB)');
    expect(result.current.getNetworkQualityText()).toBe('excellent quality, 50ms latency');
  });

  it('should provide health status styling helpers', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(result.current.getHealthStatusColor()).toBe('#10B981'); // green for healthy
    expect(result.current.getHealthStatusIcon()).toBe('✅');
  });

  it('should handle different health statuses', async () => {
    const degradedMetrics = { ...mockMetrics, status: 'degraded' as const, healthScore: 75 };
    mockSyncHealthService.getMetrics.mockReturnValue(degradedMetrics);

    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(result.current.isHealthy).toBe(false);
    expect(result.current.isDegraded).toBe(true);
    expect(result.current.isCritical).toBe(false);
    expect(result.current.getHealthStatusColor()).toBe('#F59E0B'); // yellow for degraded
    expect(result.current.getHealthStatusIcon()).toBe('⚠️');
  });

  it('should handle critical health status', async () => {
    const criticalMetrics = { ...mockMetrics, status: 'critical' as const, healthScore: 30 };
    mockSyncHealthService.getMetrics.mockReturnValue(criticalMetrics);

    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(result.current.isHealthy).toBe(false);
    expect(result.current.isDegraded).toBe(false);
    expect(result.current.isCritical).toBe(true);
    expect(result.current.getHealthStatusColor()).toBe('#EF4444'); // red for critical
    expect(result.current.getHealthStatusIcon()).toBe('🚨');
  });

  it('should provide alerts data', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(result.current.alerts).toEqual(mockAlerts);
    expect(result.current.activeAlerts).toEqual(mockAlerts.filter(a => !a.resolved));
    expect(result.current.unreadAlerts).toEqual(mockAlerts.filter(a => !a.resolved && !a.resolvedAt));
  });

  it('should refresh metrics', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    await act(async () => {
      await result.current.refreshMetrics();
    });

    expect(mockSyncHealthService.forceHealthCheck).toHaveBeenCalled();
  });

  it('should handle refresh errors', async () => {
    const errorMessage = 'Refresh failed';
    mockSyncHealthService.forceHealthCheck.mockRejectedValue(new Error(errorMessage));

    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    await act(async () => {
      await result.current.refreshMetrics();
    });

    expect(result.current.error).toBe(errorMessage);
  });

  it('should resolve alerts', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    await act(async () => {
      await result.current.resolveAlert('alert-1');
    });

    expect(mockSyncHealthService.resolveAlert).toHaveBeenCalledWith('alert-1');
  });

  it('should handle resolve alert errors', async () => {
    const errorMessage = 'Resolve failed';
    mockSyncHealthService.resolveAlert.mockRejectedValue(new Error(errorMessage));

    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    await act(async () => {
      await result.current.resolveAlert('alert-1');
    });

    expect(result.current.error).toBe(errorMessage);
  });

  it('should provide historical data', async () => {
    const historicalData = [
      { timestamp: new Date(), metrics: { healthScore: 80 } },
      { timestamp: new Date(), metrics: { healthScore: 85 } }
    ];
    mockSyncHealthService.getHistoricalData.mockReturnValue(historicalData);

    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(result.current.historicalData).toEqual(historicalData);
    expect(result.current.getHistoricalData(7)).toEqual(historicalData);
  });

  it('should set up and cleanup listeners', async () => {
    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    expect(mockSyncHealthService.subscribe).toHaveBeenCalled();
    expect(mockSyncHealthService.subscribeToAlerts).toHaveBeenCalled();

    // Cleanup should call unsubscribe functions
    const { unmount } = renderHook(() => useSyncHealth());
    unmount();
  });

  it('should update metrics when service notifies', async () => {
    let metricsListener: (metrics: any) => void;
    mockSyncHealthService.subscribe.mockImplementation((listener) => {
      metricsListener = listener;
      return () => {};
    });

    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    const newMetrics = { ...mockMetrics, healthScore: 90 };
    
    act(() => {
      metricsListener!(newMetrics);
    });

    expect(result.current.metrics.healthScore).toBe(90);
  });

  it('should update alerts when service notifies', async () => {
    let alertListener: (alert: any) => void;
    mockSyncHealthService.subscribeToAlerts.mockImplementation((listener) => {
      alertListener = listener;
      return () => {};
    });

    const { result, waitForNextUpdate } = renderHook(() => useSyncHealth());

    await waitForNextUpdate();

    const newAlert = {
      id: 'alert-3',
      type: 'info' as const,
      severity: 'low' as const,
      title: 'New Alert',
      message: 'Test alert',
      timestamp: new Date(),
      resolved: false
    };
    
    act(() => {
      alertListener!(newAlert);
    });

    expect(result.current.alerts).toContain(newAlert);
  });
});
