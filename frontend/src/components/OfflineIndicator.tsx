import React, { useState, useEffect } from 'react';
import { 
  WifiIcon, 
  NoSymbolIcon, 
  CloudArrowUpIcon, 
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  ArrowPathIcon
} from '@heroicons/react/24/outline';
import { useBackgroundSync } from '../hooks/useBackgroundSync';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { Button } from './ui/Button';
import { LoadingSpinner } from './ui/LoadingSpinner';
import { StatusIndicator } from './ui/StatusIndicator';

interface OfflineIndicatorProps {
  isOnline: boolean;
  /** Show sync status and controls */
  showSyncStatus?: boolean;
  /** Show manual sync button */
  showSyncButton?: boolean;
  /** Show pending items count */
  showPendingCount?: boolean;
  /** Custom className for styling */
  className?: string;
  /** Callback when sync is triggered */
  onSyncTriggered?: () => void;
}

export default function OfflineIndicator({ 
  isOnline, 
  showSyncStatus = true,
  showSyncButton = true,
  showPendingCount = true,
  className = '',
  onSyncTriggered
}: OfflineIndicatorProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  // Get network status
  const { isOffline, connectionSpeed, effectiveType } = useNetworkStatus();

  // Get sync functionality
  const {
    isSyncing,
    progress,
    syncStats,
    error,
    triggerSync,
    retryFailedItems,
    hasPendingItems,
    hasFailedItems,
    syncHealth
  } = useBackgroundSync({
    autoSyncOnOnline: true,
    syncInterval: 30000,
    enableNotifications: true,
    onSyncStart: onSyncTriggered
  });

  // Auto-expand when there are sync issues
  useEffect(() => {
    if (error || hasFailedItems) {
      setIsExpanded(true);
    }
  }, [error, hasFailedItems]);

  // Get status color based on current state
  const getStatusColor = () => {
    if (error) return 'error';
    if (isSyncing) return 'warning';
    if (hasFailedItems) return 'error';
    if (hasPendingItems) return 'warning';
    if (isOffline) return 'warning';
    return 'success';
  };

  // Get status text
  const getStatusText = () => {
    if (error) return 'Sync Error';
    if (isSyncing) return 'Syncing...';
    if (hasFailedItems) return 'Sync Conflicts';
    if (hasPendingItems) return 'Pending Sync';
    if (isOffline) return 'Offline Mode';
    return 'Online & Synced';
  };

  // Handle manual sync
  const handleManualSync = async () => {
    try {
      await triggerSync();
    } catch (error) {
      console.error('Manual sync failed:', error);
    }
  };

  // Handle retry failed items
  const handleRetryFailed = async () => {
    try {
      await retryFailedItems();
    } catch (error) {
      console.error('Retry failed:', error);
    }
  };

  // Format time ago
  const formatTimeAgo = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return 'Just now';
  };

  // Don't show anything if online and no sync issues
  if (isOnline && !hasPendingItems && !hasFailedItems && !error) {
    return null;
  }

  return (
    <div className={`offline-indicator ${className}`}>
      {/* Main Status Bar */}
      <div className={`flex items-center justify-between p-3 rounded-lg border transition-all duration-200 ${
        isOffline 
          ? 'bg-yellow-50 border-yellow-200' 
          : getStatusColor() === 'error'
          ? 'bg-red-50 border-red-200'
          : getStatusColor() === 'warning'
          ? 'bg-yellow-50 border-yellow-200'
          : 'bg-green-50 border-green-200'
      }`}>
        {/* Left side - Status and Icon */}
        <div className="flex items-center space-x-3">
          {/* Network Status Icon */}
          <div className="flex items-center">
            {isOffline ? (
              <NoSymbolIcon className="h-5 w-5 text-yellow-600" />
            ) : (
              <WifiIcon className="h-5 w-5 text-green-600" />
            )}
          </div>

          {/* Status Text */}
          <div className="flex items-center space-x-2">
            <StatusIndicator
              status={getStatusColor()}
              size="sm"
            >
              {getStatusText()}
            </StatusIndicator>

            {/* Sync Progress Indicator */}
            {isSyncing && (
              <div className="flex items-center space-x-2">
                <LoadingSpinner size="sm" />
                <span className="text-sm text-gray-600">
                  {progress.processed} / {progress.total}
                </span>
              </div>
            )}
          </div>

          {/* Pending Items Count */}
          {showPendingCount && syncStats && syncStats.pending > 0 && (
            <div className="flex items-center space-x-1 text-yellow-600">
              <ClockIcon className="h-4 w-4" />
              <span className="text-sm font-medium">{syncStats.pending}</span>
            </div>
          )}

          {/* Failed Items Count */}
          {showPendingCount && syncStats && syncStats.failed > 0 && (
            <div className="flex items-center space-x-1 text-red-600">
              <ExclamationTriangleIcon className="h-4 w-4" />
              <span className="text-sm font-medium">{syncStats.failed}</span>
            </div>
          )}

          {/* Connection Speed (when online) */}
          {isOnline && connectionSpeed && (
            <div className="text-xs text-gray-500">
              {connectionSpeed} ({effectiveType})
            </div>
          )}
        </div>

        {/* Right side - Controls */}
        {showSyncStatus && (
          <div className="flex items-center space-x-2">
            {/* Last Sync Time */}
            {syncStats?.lastSync && (
              <div className="text-xs text-gray-500">
                Last sync: {formatTimeAgo(syncStats.lastSync)}
              </div>
            )}

            {/* Manual Sync Button */}
            {showSyncButton && isOnline && (
              <Button
                size="sm"
                variant={hasPendingItems || hasFailedItems ? "primary" : "secondary"}
                onClick={handleManualSync}
                disabled={isSyncing}
                className="flex items-center space-x-1"
              >
                {isSyncing ? (
                  <>
                    <LoadingSpinner size="sm" />
                    <span>Syncing...</span>
                  </>
                ) : (
                  <>
                    <CloudArrowUpIcon className="h-4 w-4" />
                    <span>Sync</span>
                  </>
                )}
              </Button>
            )}

            {/* Retry Failed Button */}
            {showSyncButton && hasFailedItems && (
              <Button
                size="sm"
                variant="secondary"
                onClick={handleRetryFailed}
                disabled={isSyncing}
                className="flex items-center space-x-1"
              >
                <ArrowPathIcon className="h-4 w-4" />
                <span>Retry</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Error Display */}
      {error && (
        <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
          <div className="flex items-start space-x-2">
            <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mt-0.5" />
            <div>
              <h4 className="text-sm font-medium text-red-800">Sync Error</h4>
              <p className="text-sm text-red-700 mt-1">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Progress Bar */}
      {isSyncing && progress.total > 0 && (
        <div className="mt-2">
          <div className="flex justify-between text-sm text-gray-600 mb-1">
            <span>Sync Progress</span>
            <span>{progress.processed} / {progress.total}</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{
                width: `${(progress.processed / progress.total) * 100}%`
              }}
            />
          </div>
          {progress.current && (
            <div className="text-xs text-gray-500 mt-1">
              Current: {progress.current.operation} {progress.current.table}
            </div>
          )}
        </div>
      )}

      {/* Sync Health Indicator */}
      {showSyncStatus && syncStats && (
        <div className="mt-2 flex items-center justify-between text-xs text-gray-600">
          <div className="flex items-center space-x-2">
            <span>Sync Health:</span>
            <StatusIndicator
              status={syncHealth === 'critical' ? 'error' : syncHealth === 'warning' ? 'warning' : 'success'}
              size="sm"
            >
              {syncHealth === 'critical' ? 'Critical' : syncHealth === 'warning' ? 'Warning' : 'Good'}
            </StatusIndicator>
          </div>
          {isOffline && (
            <div className="text-yellow-600">
              Working offline - data will sync when connection is restored
            </div>
          )}
        </div>
      )}
    </div>
  );
}
