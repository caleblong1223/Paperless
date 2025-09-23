import { useState, useEffect, useCallback } from 'react';
import { syncHealthService, SyncHealthMetrics, SyncHealthAlert } from '../services/syncHealthService';

export interface UseSyncHealthReturn {
  // Metrics
  metrics: SyncHealthMetrics;
  isLoading: boolean;
  error: string | null;
  
  // Alerts
  alerts: SyncHealthAlert[];
  activeAlerts: SyncHealthAlert[];
  unreadAlerts: SyncHealthAlert[];
  
  // Historical data
  historicalData: Array<{ timestamp: Date; metrics: Partial<SyncHealthMetrics> }>;
  
  // Actions
  refreshMetrics: () => Promise<void>;
  resolveAlert: (alertId: string) => Promise<void>;
  getHistoricalData: (days?: number) => Array<{ timestamp: Date; metrics: Partial<SyncHealthMetrics> }>;
  
  // Health status helpers
  isHealthy: boolean;
  isDegraded: boolean;
  isCritical: boolean;
  getHealthStatusColor: () => string;
  getHealthStatusIcon: () => string;
  
  // Performance helpers
  getSyncPerformanceText: () => string;
  getDataThroughputText: () => string;
  getStorageUsageText: () => string;
  getNetworkQualityText: () => string;
}

export function useSyncHealth(): UseSyncHealthReturn {
  const [metrics, setMetrics] = useState<SyncHealthMetrics>(syncHealthService.getMetrics());
  const [alerts, setAlerts] = useState<SyncHealthAlert[]>(syncHealthService.getAlerts());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initialize service and set up listeners
  useEffect(() => {
    let isMounted = true;

    const initializeService = async () => {
      try {
        setIsLoading(true);
        setError(null);
        
        await syncHealthService.initialize();
        
        if (isMounted) {
          setMetrics(syncHealthService.getMetrics());
          setAlerts(syncHealthService.getAlerts());
          setIsLoading(false);
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to initialize sync health monitoring');
          setIsLoading(false);
        }
      }
    };

    initializeService();

    // Set up listeners
    const unsubscribeMetrics = syncHealthService.subscribe((newMetrics) => {
      if (isMounted) {
        setMetrics(newMetrics);
      }
    });

    const unsubscribeAlerts = syncHealthService.subscribeToAlerts((newAlert) => {
      if (isMounted) {
        setAlerts(prev => [...prev, newAlert]);
      }
    });

    return () => {
      isMounted = false;
      unsubscribeMetrics();
      unsubscribeAlerts();
    };
  }, []);

  // Helper functions
  const refreshMetrics = useCallback(async () => {
    try {
      setError(null);
      await syncHealthService.forceHealthCheck();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh metrics');
    }
  }, []);

  const resolveAlert = useCallback(async (alertId: string) => {
    try {
      await syncHealthService.resolveAlert(alertId);
      setAlerts(syncHealthService.getAlerts());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve alert');
    }
  }, []);

  const getHistoricalData = useCallback((days: number = 7) => {
    return syncHealthService.getHistoricalData(days);
  }, []);

  // Health status helpers
  const isHealthy = metrics.status === 'healthy';
  const isDegraded = metrics.status === 'degraded';
  const isCritical = metrics.status === 'critical';

  const getHealthStatusColor = useCallback(() => {
    switch (metrics.status) {
      case 'healthy': return '#10B981'; // green
      case 'degraded': return '#F59E0B'; // yellow
      case 'critical': return '#EF4444'; // red
      default: return '#6B7280'; // gray
    }
  }, [metrics.status]);

  const getHealthStatusIcon = useCallback(() => {
    switch (metrics.status) {
      case 'healthy': return '✅';
      case 'degraded': return '⚠️';
      case 'critical': return '🚨';
      default: return '❓';
    }
  }, [metrics.status]);

  // Performance helpers
  const getSyncPerformanceText = useCallback(() => {
    const successRate = (metrics.syncSuccessRate * 100).toFixed(1);
    const avgDuration = (metrics.averageSyncDuration / 1000).toFixed(1);
    return `${successRate}% success rate, ${avgDuration}s avg duration`;
  }, [metrics.syncSuccessRate, metrics.averageSyncDuration]);

  const getDataThroughputText = useCallback(() => {
    const throughput = metrics.dataThroughput.toFixed(2);
    const totalData = metrics.totalDataSynced.toFixed(1);
    return `${throughput} MB/s throughput, ${totalData} MB total`;
  }, [metrics.dataThroughput, metrics.totalDataSynced]);

  const getStorageUsageText = useCallback(() => {
    const usage = (metrics.storageUtilization * 100).toFixed(1);
    const used = metrics.storageUsage.toFixed(1);
    const limit = metrics.storageLimit.toFixed(1);
    return `${usage}% used (${used}/${limit} MB)`;
  }, [metrics.storageUtilization, metrics.storageUsage, metrics.storageLimit]);

  const getNetworkQualityText = useCallback(() => {
    const quality = metrics.networkQuality;
    const latency = metrics.averageNetworkLatency.toFixed(0);
    return `${quality} quality, ${latency}ms latency`;
  }, [metrics.networkQuality, metrics.averageNetworkLatency]);

  // Computed values
  const activeAlerts = alerts.filter(alert => !alert.resolved);
  const unreadAlerts = alerts.filter(alert => !alert.resolved && !alert.resolvedAt);
  const historicalData = getHistoricalData();

  return {
    // Metrics
    metrics,
    isLoading,
    error,
    
    // Alerts
    alerts,
    activeAlerts,
    unreadAlerts,
    
    // Historical data
    historicalData,
    
    // Actions
    refreshMetrics,
    resolveAlert,
    getHistoricalData,
    
    // Health status helpers
    isHealthy,
    isDegraded,
    isCritical,
    getHealthStatusColor,
    getHealthStatusIcon,
    
    // Performance helpers
    getSyncPerformanceText,
    getDataThroughputText,
    getStorageUsageText,
    getNetworkQualityText,
  };
}
