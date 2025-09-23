import React, { useState, useEffect, useCallback } from 'react';
import {
  HeartIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  ChartBarIcon,
  BellIcon,
  CogIcon,
  ArrowPathIcon,
  EyeIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import SyncHealthMonitor, { SyncHealthMetrics, SyncHealthAlert, SyncHealthThresholds } from '../services/SyncHealthMonitor';
import { Button } from './ui/Button';
import { LoadingSpinner } from './ui/LoadingSpinner';
import { StatusIndicator } from './ui/StatusIndicator';
import { Card } from './ui/Card';

export interface SyncHealthMonitorProps {
  /** Show detailed health information */
  showDetails?: boolean;
  /** Show alert notifications */
  showAlerts?: boolean;
  /** Show health trends */
  showTrends?: boolean;
  /** Show threshold configuration */
  showThresholds?: boolean;
  /** Custom className for styling */
  className?: string;
  /** Callback when health status changes */
  onHealthChange?: (status: 'good' | 'warning' | 'critical') => void;
  /** Callback when new alert is generated */
  onAlert?: (alert: SyncHealthAlert) => void;
}

export const SyncHealthMonitorComponent: React.FC<SyncHealthMonitorProps> = ({
  showDetails = true,
  showAlerts = true,
  showTrends = true,
  showThresholds = false,
  className = '',
  onHealthChange,
  onAlert
}) => {
  const [metrics, setMetrics] = useState<SyncHealthMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showThresholdModal, setShowThresholdModal] = useState(false);
  const [thresholds, setThresholds] = useState<SyncHealthThresholds | null>(null);
  const [alerts, setAlerts] = useState<SyncHealthAlert[]>([]);
  const [showAlertsModal, setShowAlertsModal] = useState(false);

  // Get sync health monitor instance
  const healthMonitor = SyncHealthMonitor.getInstance();

  // Load initial metrics
  const loadMetrics = useCallback(async () => {
    try {
      setIsLoading(true);
      const currentMetrics = await healthMonitor.calculateHealthMetrics();
      setMetrics(currentMetrics);
      setAlerts(currentMetrics.alerts);
      
      // Notify parent of health change
      onHealthChange?.(currentMetrics.healthStatus);
    } catch (error) {
      console.error('Failed to load sync health metrics:', error);
    } finally {
      setIsLoading(false);
    }
  }, [healthMonitor, onHealthChange]);

  // Load thresholds
  const loadThresholds = useCallback(() => {
    const currentThresholds = healthMonitor.getThresholds();
    setThresholds(currentThresholds);
  }, [healthMonitor]);

  // Update thresholds
  const updateThresholds = useCallback((newThresholds: Partial<SyncHealthThresholds>) => {
    healthMonitor.updateThresholds(newThresholds);
    loadThresholds();
  }, [healthMonitor, loadThresholds]);

  // Handle alert callback
  const handleAlert = useCallback((alert: SyncHealthAlert) => {
    setAlerts(prev => [alert, ...prev.filter(a => a.id !== alert.id)]);
    onAlert?.(alert);
  }, [onAlert]);

  // Load initial data
  useEffect(() => {
    loadMetrics();
    loadThresholds();
  }, [loadMetrics, loadThresholds]);

  // Subscribe to alerts
  useEffect(() => {
    const unsubscribe = healthMonitor.onAlert(handleAlert);
    return unsubscribe;
  }, [healthMonitor, handleAlert]);

  // Start monitoring
  useEffect(() => {
    healthMonitor.startMonitoring(30000); // Check every 30 seconds
    return () => {
      healthMonitor.stopMonitoring();
    };
  }, [healthMonitor]);

  // Get health status color
  const getHealthStatusColor = (status: string) => {
    switch (status) {
      case 'good': return 'success';
      case 'warning': return 'warning';
      case 'critical': return 'error';
      default: return 'warning';
    }
  };

  // Get health status text
  const getHealthStatusText = (status: string) => {
    switch (status) {
      case 'good': return 'Healthy';
      case 'warning': return 'Warning';
      case 'critical': return 'Critical';
      default: return 'Unknown';
    }
  };

  // Get alert type color
  const getAlertTypeColor = (type: string) => {
    switch (type) {
      case 'error': return 'error';
      case 'warning': return 'warning';
      case 'info': return 'success';
      default: return 'warning';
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

  // Handle refresh
  const handleRefresh = async () => {
    await loadMetrics();
  };

  // Handle resolve alert
  const handleResolveAlert = (alertId: string) => {
    setAlerts(prev => prev.map(alert => 
      alert.id === alertId ? { ...alert, resolved: true } : alert
    ));
  };

  if (isLoading) {
    return (
      <div className={`sync-health-monitor ${className}`}>
        <Card className="p-4">
          <div className="flex items-center justify-center space-x-2">
            <LoadingSpinner size="sm" />
            <span className="text-sm text-gray-600">Loading sync health...</span>
          </div>
        </Card>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className={`sync-health-monitor ${className}`}>
        <Card className="p-4">
          <div className="text-center text-gray-500">
            Failed to load sync health metrics
          </div>
        </Card>
      </div>
    );
  }

  const activeAlerts = alerts.filter(alert => !alert.resolved);
  const criticalAlerts = activeAlerts.filter(alert => alert.type === 'error');
  const warningAlerts = activeAlerts.filter(alert => alert.type === 'warning');

  return (
    <div className={`sync-health-monitor ${className}`}>
      {/* Main Health Status */}
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <HeartIcon className="h-6 w-6 text-gray-600" />
            <div>
              <h3 className="text-lg font-medium text-gray-900">Sync Health</h3>
              <div className="flex items-center space-x-2">
                <StatusIndicator
                  status={getHealthStatusColor(metrics.healthStatus)}
                  size="sm"
                >
                  {getHealthStatusText(metrics.healthStatus)}
                </StatusIndicator>
                <span className="text-sm text-gray-600">
                  Score: {metrics.healthScore.toFixed(0)}/100
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Alert Count */}
            {showAlerts && activeAlerts.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowAlertsModal(true)}
                className="flex items-center space-x-1"
              >
                <BellIcon className="h-4 w-4" />
                <span>{activeAlerts.length}</span>
                {criticalAlerts.length > 0 && (
                  <div className="w-2 h-2 bg-red-500 rounded-full" />
                )}
              </Button>
            )}

            {/* Refresh Button */}
            <Button
              size="sm"
              variant="ghost"
              onClick={handleRefresh}
              className="p-1"
            >
              <ArrowPathIcon className="h-4 w-4" />
            </Button>

            {/* Expand Button */}
            {showDetails && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsExpanded(!isExpanded)}
                className="p-1"
              >
                <EyeIcon className="h-4 w-4" />
              </Button>
            )}

            {/* Thresholds Button */}
            {showThresholds && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowThresholdModal(true)}
                className="p-1"
              >
                <CogIcon className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Quick Stats */}
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">{metrics.totalItems}</div>
            <div className="text-sm text-gray-600">Total Items</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-yellow-600">{metrics.pendingItems}</div>
            <div className="text-sm text-gray-600">Pending</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-red-600">{metrics.failedItems}</div>
            <div className="text-sm text-gray-600">Failed</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-600">{metrics.syncedItems}</div>
            <div className="text-sm text-gray-600">Synced</div>
          </div>
        </div>
      </Card>

      {/* Expanded Details */}
      {isExpanded && showDetails && (
        <div className="mt-4 space-y-4">
          {/* Detailed Metrics */}
          <Card className="p-4">
            <h4 className="text-lg font-medium text-gray-900 mb-4">Detailed Metrics</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium text-gray-600">Failure Rate</label>
                <div className="text-lg text-gray-900">
                  {(metrics.failureRate * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">Average Sync Time</label>
                <div className="text-lg text-gray-900">
                  {(metrics.averageSyncTime / 1000).toFixed(1)}s
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">Sync Frequency</label>
                <div className="text-lg text-gray-900">
                  {metrics.syncFrequency.toFixed(2)} syncs/min
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">Storage Usage</label>
                <div className="text-lg text-gray-900">
                  {formatFileSize(metrics.storageUsage)}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">Oldest Pending Item</label>
                <div className="text-lg text-gray-900">
                  {metrics.oldestPendingItem 
                    ? formatTimeAgo(metrics.oldestPendingItem)
                    : 'None'
                  }
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">Health Score</label>
                <div className="text-lg text-gray-900">
                  {metrics.healthScore.toFixed(0)}/100
                </div>
              </div>
            </div>
          </Card>

          {/* Health Trends */}
          {showTrends && (
            <Card className="p-4">
              <h4 className="text-lg font-medium text-gray-900 mb-4">Health Trends</h4>
              <div className="text-center text-gray-500 py-8">
                <ChartBarIcon className="h-12 w-12 mx-auto mb-2 text-gray-400" />
                <p>Health trend charts would be displayed here</p>
                <p className="text-sm">This would show historical health metrics over time</p>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Alerts Modal */}
      {showAlertsModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-96 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-900">Sync Health Alerts</h3>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowAlertsModal(false)}
              >
                <XMarkIcon className="h-5 w-5" />
              </Button>
            </div>
            
            <div className="space-y-3">
              {activeAlerts.length === 0 ? (
                <div className="text-center text-gray-500 py-8">
                  <CheckCircleIcon className="h-12 w-12 mx-auto mb-2 text-green-500" />
                  <p>No active alerts</p>
                </div>
              ) : (
                activeAlerts.map((alert) => (
                  <div key={alert.id} className="p-4 border border-gray-200 rounded-lg">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3">
                        <StatusIndicator
                          status={getAlertTypeColor(alert.type)}
                          size="sm"
                        >
                          {alert.type}
                        </StatusIndicator>
                        <div>
                          <h4 className="text-sm font-medium text-gray-900">{alert.title}</h4>
                          <p className="text-sm text-gray-600 mt-1">{alert.message}</p>
                          {alert.actionRequired && (
                            <p className="text-xs text-blue-600 mt-1">
                              Action: {alert.actionRequired}
                            </p>
                          )}
                          <p className="text-xs text-gray-500 mt-1">
                            {formatTimeAgo(alert.timestamp)}
                          </p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleResolveAlert(alert.id)}
                        className="text-gray-400 hover:text-gray-600"
                      >
                        <XMarkIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Thresholds Modal */}
      {showThresholdModal && thresholds && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-96 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-medium text-gray-900">Health Thresholds</h3>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setShowThresholdModal(false)}
              >
                <XMarkIcon className="h-5 w-5" />
              </Button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-600">Max Failure Rate (%)</label>
                <input
                  type="number"
                  value={thresholds.maxFailureRate * 100}
                  onChange={(e) => updateThresholds({ maxFailureRate: parseFloat(e.target.value) / 100 })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="text-sm font-medium text-gray-600">Max Pending Items</label>
                <input
                  type="number"
                  value={thresholds.maxPendingItems}
                  onChange={(e) => updateThresholds({ maxPendingItems: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="text-sm font-medium text-gray-600">Max Average Sync Time (ms)</label>
                <input
                  type="number"
                  value={thresholds.maxAverageSyncTime}
                  onChange={(e) => updateThresholds({ maxAverageSyncTime: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="text-sm font-medium text-gray-600">Max Storage Usage (bytes)</label>
                <input
                  type="number"
                  value={thresholds.maxStorageUsage}
                  onChange={(e) => updateThresholds({ maxStorageUsage: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="text-sm font-medium text-gray-600">Min Sync Frequency (syncs/min)</label>
                <input
                  type="number"
                  step="0.1"
                  value={thresholds.minSyncFrequency}
                  onChange={(e) => updateThresholds({ minSyncFrequency: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="text-sm font-medium text-gray-600">Max Oldest Pending Age (hours)</label>
                <input
                  type="number"
                  value={thresholds.maxOldestPendingAge}
                  onChange={(e) => updateThresholds({ maxOldestPendingAge: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SyncHealthMonitorComponent;
