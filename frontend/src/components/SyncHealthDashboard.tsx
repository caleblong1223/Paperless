import React, { useState } from 'react';
import { useSyncHealth } from '../hooks/useSyncHealth';
import { SyncHealthAlert } from '../services/syncHealthService';

interface SyncHealthDashboardProps {
  className?: string;
  showAlerts?: boolean;
  showHistoricalData?: boolean;
  compact?: boolean;
}

export const SyncHealthDashboard: React.FC<SyncHealthDashboardProps> = ({
  className = '',
  showAlerts = true,
  showHistoricalData = false,
  compact = false
}) => {
  const {
    metrics,
    isLoading,
    error,
    activeAlerts,
    unreadAlerts,
    refreshMetrics,
    resolveAlert,
    isHealthy,
    isDegraded,
    isCritical,
    getHealthStatusColor,
    getHealthStatusIcon,
    getSyncPerformanceText,
    getDataThroughputText,
    getStorageUsageText,
    getNetworkQualityText
  } = useSyncHealth();

  const [selectedTab, setSelectedTab] = useState<'overview' | 'alerts' | 'performance'>('overview');
  const [expandedAlerts, setExpandedAlerts] = useState<Set<string>>(new Set());

  const toggleAlertExpansion = (alertId: string) => {
    setExpandedAlerts(prev => {
      const newSet = new Set(prev);
      if (newSet.has(alertId)) {
        newSet.delete(alertId);
      } else {
        newSet.add(alertId);
      }
      return newSet;
    });
  };

  const getAlertSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'text-red-600 bg-red-100';
      case 'high': return 'text-red-500 bg-red-50';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-blue-600 bg-blue-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getAlertTypeIcon = (type: string) => {
    switch (type) {
      case 'error': return '🚨';
      case 'warning': return '⚠️';
      case 'info': return 'ℹ️';
      default: return '📋';
    }
  };

  if (isLoading) {
    return (
      <div role="status" className={`p-4 ${className}`}>
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-2 text-gray-600">Loading sync health...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`p-4 ${className}`}>
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center">
            <span className="text-red-500 text-xl mr-2">❌</span>
            <div>
              <h3 className="text-red-800 font-medium">Sync Health Error</h3>
              <p className="text-red-600 text-sm mt-1">{error}</p>
              <button
                onClick={refreshMetrics}
                className="mt-2 px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700"
              >
                Retry
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (compact) {
    return (
      <div className={`p-3 bg-white rounded-lg border ${className}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <span className="text-2xl mr-2">{getHealthStatusIcon()}</span>
            <div>
              <div className="font-medium text-gray-900">
                Sync Health: {metrics.healthScore.toFixed(0)}/100
              </div>
              <div className="text-sm text-gray-600">
                {metrics.status.toUpperCase()}
              </div>
            </div>
          </div>
          {unreadAlerts.length > 0 && (
            <div className="bg-red-500 text-white text-xs px-2 py-1 rounded-full">
              {unreadAlerts.length} alert{unreadAlerts.length !== 1 ? 's' : ''}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg border ${className}`}>
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <span className="text-3xl mr-3">{getHealthStatusIcon()}</span>
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Sync Health Dashboard</h2>
              <p className="text-sm text-gray-600">
                Health Score: <span style={{ color: getHealthStatusColor() }}>
                  {metrics.healthScore.toFixed(1)}/100
                </span> • {metrics.status.toUpperCase()}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {unreadAlerts.length > 0 && (
              <div className="bg-red-500 text-white text-sm px-3 py-1 rounded-full">
                {unreadAlerts.length} New Alert{unreadAlerts.length !== 1 ? 's' : ''}
              </div>
            )}
            <button
              onClick={refreshMetrics}
              className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700"
            >
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-6 py-3 border-b border-gray-200">
        <nav className="flex space-x-8">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'alerts', label: `Alerts (${activeAlerts.length})` },
            { id: 'performance', label: 'Performance' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setSelectedTab(tab.id as any)}
              className={`py-2 px-1 border-b-2 font-medium text-sm ${
                selectedTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Content */}
      <div className="p-6">
        {selectedTab === 'overview' && (
          <div className="space-y-6">
            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="text-sm font-medium text-gray-600">Sync Success Rate</div>
                <div className="text-2xl font-bold text-gray-900">
                  {(metrics.syncSuccessRate * 100).toFixed(1)}%
                </div>
                <div className="text-sm text-gray-500">
                  {metrics.successfulSyncs} of {metrics.totalSyncs} syncs
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-4">
                <div className="text-sm font-medium text-gray-600">Data Throughput</div>
                <div className="text-2xl font-bold text-gray-900">
                  {metrics.dataThroughput.toFixed(2)} MB/s
                </div>
                <div className="text-sm text-gray-500">
                  {metrics.totalDataSynced.toFixed(1)} MB total
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-4">
                <div className="text-sm font-medium text-gray-600">Storage Usage</div>
                <div className="text-2xl font-bold text-gray-900">
                  {(metrics.storageUtilization * 100).toFixed(1)}%
                </div>
                <div className="text-sm text-gray-500">
                  {metrics.storageUsage.toFixed(1)} / {metrics.storageLimit.toFixed(1)} MB
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-4">
                <div className="text-sm font-medium text-gray-600">Network Quality</div>
                <div className="text-2xl font-bold text-gray-900 capitalize">
                  {metrics.networkQuality}
                </div>
                <div className="text-sm text-gray-500">
                  {metrics.averageNetworkLatency.toFixed(0)}ms latency
                </div>
              </div>
            </div>

            {/* Recent Activity */}
            <div>
              <h3 className="text-lg font-medium text-gray-900 mb-4">Recent Activity</h3>
              <div className="space-y-2">
                <div className="flex justify-between items-center py-2 px-3 bg-gray-50 rounded">
                  <span className="text-sm text-gray-600">Last Successful Sync</span>
                  <span className="text-sm font-medium text-gray-900">
                    {metrics.lastSuccessfulSync 
                      ? new Date(metrics.lastSuccessfulSync).toLocaleString()
                      : 'Never'
                    }
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 px-3 bg-gray-50 rounded">
                  <span className="text-sm text-gray-600">Last Sync Attempt</span>
                  <span className="text-sm font-medium text-gray-900">
                    {metrics.lastSyncAttempt 
                      ? new Date(metrics.lastSyncAttempt).toLocaleString()
                      : 'Never'
                    }
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 px-3 bg-gray-50 rounded">
                  <span className="text-sm text-gray-600">Queue Length</span>
                  <span className="text-sm font-medium text-gray-900">
                    {metrics.queueLength} pending
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {selectedTab === 'alerts' && showAlerts && (
          <div className="space-y-4">
            {activeAlerts.length === 0 ? (
              <div className="text-center py-8">
                <span className="text-4xl mb-4 block">✅</span>
                <h3 className="text-lg font-medium text-gray-900">No Active Alerts</h3>
                <p className="text-gray-600">All sync systems are operating normally.</p>
              </div>
            ) : (
              activeAlerts.map(alert => (
                <div key={alert.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start">
                      <span className="text-2xl mr-3">{getAlertTypeIcon(alert.type)}</span>
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-2">
                          <h4 className="font-medium text-gray-900">{alert.title}</h4>
                          <span className={`px-2 py-1 text-xs rounded-full ${getAlertSeverityColor(alert.severity)}`}>
                            {alert.severity.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 mb-2">{alert.message}</p>
                        <div className="text-xs text-gray-500">
                          {new Date(alert.timestamp).toLocaleString()}
                        </div>
                        {alert.metadata && Object.keys(alert.metadata).length > 0 && (
                          <button
                            onClick={() => toggleAlertExpansion(alert.id)}
                            className="mt-2 text-xs text-blue-600 hover:text-blue-800"
                          >
                            {expandedAlerts.has(alert.id) ? 'Hide' : 'Show'} Details
                          </button>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => resolveAlert(alert.id)}
                      className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700"
                    >
                      Resolve
                    </button>
                  </div>
                  {expandedAlerts.has(alert.id) && alert.metadata && (
                    <div className="mt-3 p-3 bg-gray-50 rounded">
                      <pre className="text-xs text-gray-700">
                        {JSON.stringify(alert.metadata, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {selectedTab === 'performance' && (
          <div className="space-y-6">
            {/* Performance Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h4 className="text-lg font-medium text-gray-900 mb-4">Sync Performance</h4>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Success Rate</span>
                    <span className="text-sm font-medium">{(metrics.syncSuccessRate * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Average Duration</span>
                    <span className="text-sm font-medium">{(metrics.averageSyncDuration / 1000).toFixed(1)}s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Total Syncs</span>
                    <span className="text-sm font-medium">{metrics.totalSyncs}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Failed Syncs</span>
                    <span className="text-sm font-medium text-red-600">{metrics.failedSyncs}</span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-lg font-medium text-gray-900 mb-4">Data Metrics</h4>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Throughput</span>
                    <span className="text-sm font-medium">{metrics.dataThroughput.toFixed(2)} MB/s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Total Data</span>
                    <span className="text-sm font-medium">{metrics.totalDataSynced.toFixed(1)} MB</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Avg per Sync</span>
                    <span className="text-sm font-medium">{metrics.averageDataPerSync.toFixed(1)} MB</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Conflict Resolution */}
            <div>
              <h4 className="text-lg font-medium text-gray-900 mb-4">Conflict Resolution</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="text-sm font-medium text-gray-600">Total Conflicts</div>
                  <div className="text-2xl font-bold text-gray-900">{metrics.totalConflicts}</div>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="text-sm font-medium text-gray-600">Resolved</div>
                  <div className="text-2xl font-bold text-green-600">{metrics.resolvedConflicts}</div>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <div className="text-sm font-medium text-gray-600">Success Rate</div>
                  <div className="text-2xl font-bold text-gray-900">
                    {(metrics.conflictResolutionSuccessRate * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
