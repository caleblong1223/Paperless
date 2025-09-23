import { useState, useEffect, useCallback } from 'react';
import { progressiveEnhancementService, SystemCapabilities, FeatureCapability } from '../services/progressiveEnhancementService';

export interface UseProgressiveEnhancementReturn {
  // System capabilities
  capabilities: SystemCapabilities;
  isLoading: boolean;
  error: string | null;
  
  // Feature status helpers
  isFeatureEnabled: (featureName: string) => boolean;
  isFeatureDegraded: (featureName: string) => boolean;
  isFeatureUnavailable: (featureName: string) => boolean;
  getFeatureFallback: (featureName: string) => string | undefined;
  getOptimalStrategy: (featureName: string) => 'online' | 'offline' | 'degraded';
  
  // System status helpers
  isOnline: boolean;
  isOffline: boolean;
  isLowBattery: boolean;
  isLowStorage: boolean;
  isHighMemoryUsage: boolean;
  isPoorNetwork: boolean;
  
  // Recommendations and actions
  getRecommendations: () => string[];
  refreshCapabilities: () => Promise<void>;
  
  // Feature-specific helpers
  canSync: boolean;
  canUpload: boolean;
  canUseRealTime: boolean;
  canUseNotifications: boolean;
  canUseCamera: boolean;
  canUseLocation: boolean;
  
  // UI helpers
  getFeatureStatusText: (featureName: string) => string;
  getFeatureStatusColor: (featureName: string) => string;
  getFeatureStatusIcon: (featureName: string) => string;
  getSystemStatusText: () => string;
  getSystemStatusColor: () => string;
  getSystemStatusIcon: () => string;
}

export function useProgressiveEnhancement(): UseProgressiveEnhancementReturn {
  const [capabilities, setCapabilities] = useState<SystemCapabilities>(progressiveEnhancementService.getCapabilities());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initialize service and set up listeners
  useEffect(() => {
    let isMounted = true;

    const initializeService = async () => {
      try {
        setIsLoading(true);
        setError(null);
        
        await progressiveEnhancementService.initialize();
        
        if (isMounted) {
          setCapabilities(progressiveEnhancementService.getCapabilities());
          setIsLoading(false);
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to initialize progressive enhancement');
          setIsLoading(false);
        }
      }
    };

    initializeService();

    // Set up listeners
    const unsubscribe = progressiveEnhancementService.subscribe((newCapabilities) => {
      if (isMounted) {
        setCapabilities(newCapabilities);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Feature status helpers
  const isFeatureEnabled = useCallback((featureName: string): boolean => {
    return progressiveEnhancementService.isFeatureEnabled(featureName);
  }, []);

  const isFeatureDegraded = useCallback((featureName: string): boolean => {
    return progressiveEnhancementService.isFeatureDegraded(featureName);
  }, []);

  const isFeatureUnavailable = useCallback((featureName: string): boolean => {
    return progressiveEnhancementService.isFeatureUnavailable(featureName);
  }, []);

  const getFeatureFallback = useCallback((featureName: string): string | undefined => {
    return progressiveEnhancementService.getFeatureFallback(featureName);
  }, []);

  const getOptimalStrategy = useCallback((featureName: string): 'online' | 'offline' | 'degraded' => {
    try {
      return progressiveEnhancementService.getOptimalStrategy(featureName);
    } catch (err) {
      console.warn(`Failed to get optimal strategy for ${featureName}:`, err);
      return 'offline';
    }
  }, []);

  // System status helpers
  const isOnline = capabilities.isOnline;
  const isOffline = !capabilities.isOnline;
  const isLowBattery = capabilities.batteryLevel !== undefined && capabilities.batteryLevel < 0.2;
  const isLowStorage = capabilities.storageAvailable < 100; // Less than 100MB
  const isHighMemoryUsage = capabilities.memoryUsage > 0.8;
  const isPoorNetwork = capabilities.networkQuality === 'poor' || capabilities.networkQuality === 'offline';

  // Recommendations and actions
  const getRecommendations = useCallback((): string[] => {
    return progressiveEnhancementService.getSystemRecommendations();
  }, []);

  const refreshCapabilities = useCallback(async (): Promise<void> => {
    try {
      setError(null);
      await progressiveEnhancementService.forceCapabilityCheck();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh capabilities');
    }
  }, []);

  // Feature-specific helpers
  const canSync = isFeatureEnabled('data-sync') && !isFeatureDegraded('data-sync');
  const canUpload = isFeatureEnabled('file-upload') && !isFeatureDegraded('file-upload');
  const canUseRealTime = isFeatureEnabled('real-time-updates') && !isFeatureDegraded('real-time-updates');
  const canUseNotifications = isFeatureEnabled('notifications') && !isFeatureDegraded('notifications');
  const canUseCamera = isFeatureEnabled('camera') && !isFeatureDegraded('camera');
  const canUseLocation = isFeatureEnabled('location') && !isFeatureDegraded('location');

  // UI helpers
  const getFeatureStatusText = useCallback((featureName: string): string => {
    if (isFeatureUnavailable(featureName)) {
      return 'Unavailable';
    }
    if (isFeatureDegraded(featureName)) {
      return 'Degraded';
    }
    if (isFeatureEnabled(featureName)) {
      return isOnline ? 'Online' : 'Offline';
    }
    return 'Disabled';
  }, [isFeatureEnabled, isFeatureDegraded, isFeatureUnavailable, isOnline]);

  const getFeatureStatusColor = useCallback((featureName: string): string => {
    if (isFeatureUnavailable(featureName)) {
      return '#EF4444'; // red
    }
    if (isFeatureDegraded(featureName)) {
      return '#F59E0B'; // yellow
    }
    if (isFeatureEnabled(featureName)) {
      return isOnline ? '#10B981' : '#6B7280'; // green or gray
    }
    return '#6B7280'; // gray
  }, [isFeatureEnabled, isFeatureDegraded, isFeatureUnavailable, isOnline]);

  const getFeatureStatusIcon = useCallback((featureName: string): string => {
    if (isFeatureUnavailable(featureName)) {
      return '❌';
    }
    if (isFeatureDegraded(featureName)) {
      return '⚠️';
    }
    if (isFeatureEnabled(featureName)) {
      return isOnline ? '✅' : '📱';
    }
    return '⏸️';
  }, [isFeatureEnabled, isFeatureDegraded, isFeatureUnavailable, isOnline]);

  const getSystemStatusText = useCallback((): string => {
    if (isOffline) {
      return 'Offline Mode';
    }
    if (isPoorNetwork) {
      return 'Poor Network';
    }
    if (isLowBattery) {
      return 'Low Battery';
    }
    if (isLowStorage) {
      return 'Low Storage';
    }
    if (isHighMemoryUsage) {
      return 'High Memory Usage';
    }
    return 'Optimal';
  }, [isOffline, isPoorNetwork, isLowBattery, isLowStorage, isHighMemoryUsage]);

  const getSystemStatusColor = useCallback((): string => {
    if (isOffline || isPoorNetwork) {
      return '#F59E0B'; // yellow
    }
    if (isLowBattery || isLowStorage || isHighMemoryUsage) {
      return '#F59E0B'; // yellow
    }
    return '#10B981'; // green
  }, [isOffline, isPoorNetwork, isLowBattery, isLowStorage, isHighMemoryUsage]);

  const getSystemStatusIcon = useCallback((): string => {
    if (isOffline) {
      return '📱';
    }
    if (isPoorNetwork) {
      return '📶';
    }
    if (isLowBattery) {
      return '🔋';
    }
    if (isLowStorage) {
      return '💾';
    }
    if (isHighMemoryUsage) {
      return '🧠';
    }
    return '✅';
  }, [isOffline, isPoorNetwork, isLowBattery, isLowStorage, isHighMemoryUsage]);

  return {
    // System capabilities
    capabilities,
    isLoading,
    error,
    
    // Feature status helpers
    isFeatureEnabled,
    isFeatureDegraded,
    isFeatureUnavailable,
    getFeatureFallback,
    getOptimalStrategy,
    
    // System status helpers
    isOnline,
    isOffline,
    isLowBattery,
    isLowStorage,
    isHighMemoryUsage,
    isPoorNetwork,
    
    // Recommendations and actions
    getRecommendations,
    refreshCapabilities,
    
    // Feature-specific helpers
    canSync,
    canUpload,
    canUseRealTime,
    canUseNotifications,
    canUseCamera,
    canUseLocation,
    
    // UI helpers
    getFeatureStatusText,
    getFeatureStatusColor,
    getFeatureStatusIcon,
    getSystemStatusText,
    getSystemStatusColor,
    getSystemStatusIcon,
  };
}
