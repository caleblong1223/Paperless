import React, { ReactNode } from 'react';
import { useProgressiveEnhancement } from '../hooks/useProgressiveEnhancement';

interface GracefulDegradationWrapperProps {
  children: ReactNode;
  featureName: string;
  fallbackComponent?: ReactNode;
  showDegradedNotice?: boolean;
  className?: string;
}

export const GracefulDegradationWrapper: React.FC<GracefulDegradationWrapperProps> = ({
  children,
  featureName,
  fallbackComponent,
  showDegradedNotice = true,
  className = ''
}) => {
  const {
    isFeatureEnabled,
    isFeatureDegraded,
    isFeatureUnavailable,
    getFeatureFallback,
    getOptimalStrategy
  } = useProgressiveEnhancement();

  const isEnabled = isFeatureEnabled(featureName);
  const isDegraded = isFeatureDegraded(featureName);
  const isUnavailable = isFeatureUnavailable(featureName);
  const fallback = getFeatureFallback(featureName);

  // If feature is unavailable, show fallback or nothing
  if (isUnavailable) {
    if (fallbackComponent) {
      return <div className={className}>{fallbackComponent}</div>;
    }
    return null;
  }

  // If feature is degraded, show degraded notice and the component
  if (isDegraded && showDegradedNotice) {
    return (
      <div className={className}>
        <div className="mb-2 p-2 bg-yellow-50 border border-yellow-200 rounded text-sm text-yellow-800">
          <div className="flex items-center">
            <span className="text-yellow-500 mr-2">⚠️</span>
            <span>
              <strong>{featureName}</strong> is running in degraded mode. {fallback}
            </span>
          </div>
        </div>
        {children}
      </div>
    );
  }

  // Feature is fully available
  return <div className={className}>{children}</div>;
};

interface ConditionalFeatureProps {
  children: ReactNode;
  featureName: string;
  requireOnline?: boolean;
  requireOffline?: boolean;
  fallbackComponent?: ReactNode;
  className?: string;
}

export const ConditionalFeature: React.FC<ConditionalFeatureProps> = ({
  children,
  featureName,
  requireOnline = false,
  requireOffline = false,
  fallbackComponent,
  className = ''
}) => {
  const {
    isFeatureEnabled,
    isOnline,
    getOptimalStrategy
  } = useProgressiveEnhancement();

  const isEnabled = isFeatureEnabled(featureName);
  
  // Check online/offline requirements
  if (requireOnline && !isOnline) {
    return fallbackComponent ? <div className={className}>{fallbackComponent}</div> : null;
  }
  
  if (requireOffline && isOnline) {
    return fallbackComponent ? <div className={className}>{fallbackComponent}</div> : null;
  }

  // Check if feature is enabled
  if (!isEnabled) {
    return fallbackComponent ? <div className={className}>{fallbackComponent}</div> : null;
  }

  return <div className={className}>{children}</div>;
};

interface OfflineFallbackProps {
  children: ReactNode;
  offlineComponent: ReactNode;
  className?: string;
}

export const OfflineFallback: React.FC<OfflineFallbackProps> = ({
  children,
  offlineComponent,
  className = ''
}) => {
  const { isOnline } = useProgressiveEnhancement();

  return (
    <div className={className}>
      {isOnline ? children : offlineComponent}
    </div>
  );
};

interface NetworkQualityGateProps {
  children: ReactNode;
  minQuality: 'excellent' | 'good' | 'fair' | 'poor';
  fallbackComponent?: ReactNode;
  className?: string;
}

export const NetworkQualityGate: React.FC<NetworkQualityGateProps> = ({
  children,
  minQuality,
  fallbackComponent,
  className = ''
}) => {
  const { capabilities } = useProgressiveEnhancement();
  
  const qualityLevels = {
    'excellent': 4,
    'good': 3,
    'fair': 2,
    'poor': 1,
    'offline': 0
  };

  const currentQuality = qualityLevels[capabilities.networkQuality] || 0;
  const requiredQuality = qualityLevels[minQuality] || 0;

  if (currentQuality < requiredQuality) {
    return fallbackComponent ? <div className={className}>{fallbackComponent}</div> : null;
  }

  return <div className={className}>{children}</div>;
};

interface BatteryOptimizedProps {
  children: ReactNode;
  lowBatteryComponent?: ReactNode;
  className?: string;
}

export const BatteryOptimized: React.FC<BatteryOptimizedProps> = ({
  children,
  lowBatteryComponent,
  className = ''
}) => {
  const { isLowBattery } = useProgressiveEnhancement();

  if (isLowBattery && lowBatteryComponent) {
    return <div className={className}>{lowBatteryComponent}</div>;
  }

  return <div className={className}>{children}</div>;
};

interface StorageOptimizedProps {
  children: ReactNode;
  lowStorageComponent?: ReactNode;
  className?: string;
}

export const StorageOptimized: React.FC<StorageOptimizedProps> = ({
  children,
  lowStorageComponent,
  className = ''
}) => {
  const { isLowStorage } = useProgressiveEnhancement();

  if (isLowStorage && lowStorageComponent) {
    return <div className={className}>{lowStorageComponent}</div>;
  }

  return <div className={className}>{children}</div>;
};
