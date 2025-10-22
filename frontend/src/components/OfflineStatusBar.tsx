import React, { useState, useEffect } from 'react';
import { 
  WifiIcon, 
  NoSymbolIcon, 
  CloudArrowUpIcon, 
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  ArrowPathIcon,
  XMarkIcon,
  ChevronDownIcon,
  ChevronUpIcon
} from '@heroicons/react/24/outline';
import { useBackgroundSync } from '../hooks/useBackgroundSync';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { offlineDB } from '../services/offlineDatabase';
import { Button } from './ui/Button';
import { LoadingSpinner } from './ui/LoadingSpinner';
import { StatusIndicator } from './ui/StatusIndicator';

export interface OfflineStatusBarProps {
  /** Show detailed sync information */
  showDetails?: boolean;
  /** Show manual sync controls */
  showControls?: boolean;
  /** Show sync statistics */
  showStats?: boolean;
  /** Show conflict resolution options */
  showConflictResolution?: boolean;
  /** Custom className for styling */
  className?: string;
  /** Callback when sync is triggered */
  onSyncTriggered?: () => void;
  /** Callback when sync completes */
  onSyncComplete?: (result: any) => void;
}

export const OfflineStatusBar: React.FC<OfflineStatusBarProps> = ({
  showDetails = true,
  showControls = true,
  showStats = true,
  showConflictResolution = true,
  className = '',
  onSyncTriggered,
  onSyncComplete
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [conflictItems, setConflictItems] = useState<any[]>([]);
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [storageUsage, setStorageUsage] = useState<number>(0);
  const [storageWarning, setStorageWarning] = useState<boolean>(false);

  // Get network status
  const { isOnline, isOffline, connectionSpeed, effectiveType } = useNetworkStatus();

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
    syncHealth,
    refreshSyncStats,
    cleanupOldItems
  } = useBackgroundSync({
    autoSyncOnOnline: true,
    syncInterval: 30000,
    enableNotifications: true,
    onSyncStart: onSyncTriggered,
    onSyncComplete: onSyncComplete
  });

  // Load conflict items (simulated for now)
  useEffect(() => {
    const loadConflictItems = async () => {
      // This would typically come from a service
      // For now, we'll simulate some conflict data
      if (hasFailedItems) {
        setConflictItems([
          {
            id: '1',
            type: 'inspection',
            timestamp: new Date(),
            localData: { status: 'passed', notes: 'Local changes' },
            serverData: { status: 'failed', notes: 'Server changes' },
            conflict: 'status_mismatch'
          }
        ]);
      }
    };

    loadConflictItems();
  }, [hasFailedItems]);

  // Check storage usage periodically
  useEffect(() => {
    const checkStorageUsage = async () => {
      try {
        const usage = await offlineDB.getStorageUsagePercentage(800);
        const isNearLimit = await offlineDB.isStorageNearLimit(80, 800);
        
        setStorageUsage(usage);
        setStorageWarning(isNearLimit);
      } catch (error) {
        console.error('Failed to check storage usage:', error);
      }
    };

    // Check immediately
    checkStorageUsage();

    // Check every 60 seconds
    const interval = setInterval(checkStorageUsage, 60000);

    return () => clearInterval(interval);
  }, [isSyncing]); // Re-check after sync operations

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

  // Get sync health color
  const getSyncHealthColor = () => {
    switch (syncHealth) {
      case 'critical': return 'error';
      case 'warning': return 'warning';
      default: return 'success';
    }
  };

  // Get sync health text
  const getSyncHealthText = () => {
    switch (syncHealth) {
      case 'critical': return 'Critical';
      case 'warning': return 'Warning';
      default: return 'Good';
    }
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

  // Handle conflict resolution
  const handleResolveConflict = async (itemId: string, resolution: 'local' | 'server' | 'merge') => {
    try {
      // This would typically call a service to resolve conflicts
      console.log(`Resolving conflict for ${itemId} with resolution: ${resolution}`);
      
      // Remove from conflict list
      setConflictItems(prev => prev.filter(item => item.id !== itemId));
      
      // Refresh sync stats
      await refreshSyncStats();
    } catch (error) {
      console.error('Failed to resolve conflict:', error);
    }
  };

  // Handle cleanup old items
  const handleCleanup = async () => {
    try {
      const count = await cleanupOldItems(7);
      console.log(`Cleaned up ${count} old items`);
    } catch (error) {
      console.error('Cleanup failed:', error);
    }
  };

  // Format file size
  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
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

  return (
    <div className={`offline-status-bar ${className}`}>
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

          {/* Connection Speed (when online) */}
          {isOnline && connectionSpeed && (
            <div className="text-xs text-gray-500">
              {connectionSpeed} ({effectiveType})
            </div>
          )}
        </div>

        {/* Right side - Controls */}
        <div className="flex items-center space-x-2">
          {/* Storage Warning */}
          {storageWarning && (
            <div className="flex items-center space-x-1 px-2 py-1 bg-orange-100 border border-orange-300 rounded-md">
              <ExclamationTriangleIcon className="h-4 w-4 text-orange-600" />
              <span className="text-xs font-medium text-orange-700">
                Storage {storageUsage}% full
              </span>
            </div>
          )}

          {/* Sync Stats Summary */}
          {showStats && syncStats && (
            <div className="flex items-center space-x-4 text-sm">
              {syncStats.pending > 0 && (
                <div className="flex items-center space-x-1 text-yellow-600">
                  <ClockIcon className="h-4 w-4" />
                  <span>{syncStats.pending}</span>
                </div>
              )}
              {syncStats.failed > 0 && (
                <div className="flex items-center space-x-1 text-red-600">
                  <ExclamationTriangleIcon className="h-4 w-4" />
                  <span>{syncStats.failed}</span>
                </div>
              )}
              {syncStats.lastSync && (
                <div className="text-xs text-gray-500">
                  {formatTimeAgo(syncStats.lastSync)}
                </div>
              )}
            </div>
          )}

          {/* Manual Sync Button */}
          {showControls && isOnline && (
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
          {showControls && hasFailedItems && (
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

          {/* Expand/Collapse Button */}
          {showDetails && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1"
            >
              {isExpanded ? (
                <ChevronUpIcon className="h-4 w-4" />
              ) : (
                <ChevronDownIcon className="h-4 w-4" />
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Expanded Details */}
      {isExpanded && showDetails && (
        <div className="mt-3 p-4 bg-white rounded-lg border border-gray-200 shadow-sm">
          {/* Error Display */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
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
            <div className="mb-4">
              <div className="flex justify-between text-sm text-gray-600 mb-2">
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

          {/* Sync Statistics */}
          {showStats && syncStats && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
              <div className="text-center p-3 bg-gray-50 rounded-lg">
                <div className="text-2xl font-bold text-gray-900">{syncStats.pending}</div>
                <div className="text-sm text-gray-600">Pending</div>
              </div>
              <div className="text-center p-3 bg-gray-50 rounded-lg">
                <div className="text-2xl font-bold text-gray-900">{syncStats.failed}</div>
                <div className="text-sm text-gray-600">Failed</div>
              </div>
              <div className="text-center p-3 bg-gray-50 rounded-lg">
                <div className="flex items-center justify-center space-x-1">
                  <StatusIndicator
                    status={getSyncHealthColor()}
                    size="sm"
                  />
                  <span className="text-sm font-medium">{getSyncHealthText()}</span>
                </div>
                <div className="text-sm text-gray-600">Health</div>
              </div>
              <div className="text-center p-3 bg-gray-50 rounded-lg">
                <div className="text-sm font-medium text-gray-900">
                  {syncStats.lastSync ? formatTimeAgo(syncStats.lastSync) : 'Never'}
                </div>
                <div className="text-sm text-gray-600">Last Sync</div>
              </div>
            </div>
          )}

          {/* Storage Usage Warning */}
          {storageWarning && (
            <div className="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
              <div className="flex items-start space-x-2">
                <ExclamationTriangleIcon className="h-5 w-5 text-orange-600 mt-0.5" />
                <div className="flex-1">
                  <h4 className="text-sm font-medium text-orange-800">Storage Approaching Limit</h4>
                  <p className="text-sm text-orange-700 mt-1">
                    Local storage is at {storageUsage}% capacity (800 panels max). 
                    {isOnline && ' Sync recommended to free up space.'}
                    {isOffline && ' Old synced records will be automatically removed when limit is reached.'}
                  </p>
                  <div className="mt-2">
                    <div className="w-full bg-orange-200 rounded-full h-2">
                      <div
                        className="bg-orange-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${storageUsage}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Conflict Resolution */}
          {showConflictResolution && conflictItems.length > 0 && (
            <div className="mb-4">
              <h4 className="text-sm font-medium text-gray-900 mb-3">Sync Conflicts</h4>
              <div className="space-y-2">
                {conflictItems.map((item) => (
                  <div key={item.id} className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {item.type} - {item.conflict}
                        </div>
                        <div className="text-xs text-gray-600">
                          {formatTimeAgo(item.timestamp)}
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleResolveConflict(item.id, 'local')}
                        >
                          Use Local
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleResolveConflict(item.id, 'server')}
                        >
                          Use Server
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => handleResolveConflict(item.id, 'merge')}
                        >
                          Merge
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Advanced Controls */}
          <div className="flex items-center justify-between pt-3 border-t border-gray-200">
            <div className="text-sm text-gray-600">
              {isOffline ? 'Working offline - data will sync when connection is restored' : 'All systems operational'}
            </div>
            <div className="flex space-x-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={handleCleanup}
                className="text-xs"
              >
                Cleanup Old Data
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowConflictModal(true)}
                className="text-xs"
                disabled={conflictItems.length === 0}
              >
                View All Conflicts
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Conflict Resolution Modal */}
      {showConflictModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-96 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-900">Sync Conflicts</h3>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowConflictModal(false)}
              >
                <XMarkIcon className="h-5 w-5" />
              </Button>
            </div>
            
            <div className="space-y-3">
              {conflictItems.map((item) => (
                <div key={item.id} className="p-4 border border-gray-200 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-medium text-gray-900">
                      {item.type} - {item.conflict}
                    </div>
                    <div className="text-xs text-gray-500">
                      {formatTimeAgo(item.timestamp)}
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 mb-3">
                    <div>
                      <div className="text-xs font-medium text-gray-600 mb-1">Local Data</div>
                      <div className="text-xs text-gray-800 bg-gray-50 p-2 rounded">
                        {JSON.stringify(item.localData, null, 2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-gray-600 mb-1">Server Data</div>
                      <div className="text-xs text-gray-800 bg-gray-50 p-2 rounded">
                        {JSON.stringify(item.serverData, null, 2)}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex space-x-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleResolveConflict(item.id, 'local')}
                    >
                      Use Local
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleResolveConflict(item.id, 'server')}
                    >
                      Use Server
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleResolveConflict(item.id, 'merge')}
                    >
                      Merge
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OfflineStatusBar;
