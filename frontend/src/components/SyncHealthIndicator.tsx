import React from 'react';
import { useSyncHealth } from '../hooks/useSyncHealth';

interface SyncHealthIndicatorProps {
  className?: string;
  showDetails?: boolean;
  onClick?: () => void;
}

export const SyncHealthIndicator: React.FC<SyncHealthIndicatorProps> = ({
  className = '',
  showDetails = false,
  onClick
}) => {
  const {
    metrics,
    isLoading,
    unreadAlerts,
    isHealthy,
    isDegraded,
    isCritical,
    getHealthStatusColor,
    getHealthStatusIcon,
    getSyncPerformanceText
  } = useSyncHealth();

  if (isLoading) {
    return (
      <div role="status" className={`flex items-center space-x-2 ${className}`}>
        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
        <span className="text-sm text-gray-600">Loading...</span>
      </div>
    );
  }

  const hasAlerts = unreadAlerts.length > 0;
  const indicatorColor = getHealthStatusColor();
  const statusIcon = getHealthStatusIcon();

  return (
    <div 
      className={`flex items-center space-x-2 ${onClick ? 'cursor-pointer hover:opacity-80' : ''} ${className}`}
      onClick={onClick}
    >
      {/* Status Icon */}
      <div 
        className="flex items-center justify-center w-6 h-6 rounded-full text-white text-sm"
        style={{ backgroundColor: indicatorColor }}
      >
        {statusIcon}
      </div>

      {/* Health Score */}
      <div className="flex flex-col">
        <div className="text-sm font-medium text-gray-900">
          {metrics.healthScore.toFixed(0)}/100
        </div>
        {showDetails && (
          <div className="text-xs text-gray-600">
            {metrics.status.toUpperCase()}
          </div>
        )}
      </div>

      {/* Alert Badge */}
      {hasAlerts && (
        <div className="bg-red-500 text-white text-xs px-2 py-1 rounded-full">
          {unreadAlerts.length}
        </div>
      )}

      {/* Performance Text (if details shown) */}
      {showDetails && (
        <div className="text-xs text-gray-500 max-w-32 truncate">
          {getSyncPerformanceText()}
        </div>
      )}
    </div>
  );
};
