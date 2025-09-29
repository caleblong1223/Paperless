/**
 * Offline Status Panel
 * 
 * Comprehensive panel showing offline status, sync progress, errors, warnings,
 * and degraded features. Provides manual sync controls and error management.
 */

import React, { useState } from 'react';
import type { OfflineState, OfflineError, OfflineWarning, OptimisticUpdate } from '../types/offline';
import { useOfflineState } from '../hooks/useOfflineState';

interface OfflineStatusPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OfflineStatusPanel: React.FC<OfflineStatusPanelProps> = ({
  isOpen,
  onClose
}) => {
  const {
    isOnline,
    networkStatus,
    syncStats,
    queueStatus,
    lastSyncTime,
    isSyncing,
    syncProgress,
    errors,
    warnings,
    degradedFeatures,
    optimisticUpdates,
    forceSync,
    resolveError,
    dismissWarning,
    clearResolvedItems,
    refreshState
  } = useOfflineState();

  const [activeTab, setActiveTab] = useState<'overview' | 'errors' | 'warnings' | 'optimistic'>('overview');

  const formatTimestamp = (date: Date) => {
    return date.toLocaleString();
  };

  const getErrorIcon = (severity: OfflineError['severity']) => {
    switch (severity) {
      case 'critical': return '🔴';
      case 'high': return '🟠';
      case 'medium': return '🟡';
      case 'low': return '🔵';
      default: return '⚪';
    }
  };

  const getWarningIcon = (type: OfflineWarning['type']) => {
    switch (type) {
      case 'storage': return '💾';
      case 'performance': return '⚡';
      case 'sync': return '🔄';
      case 'network': return '🌐';
      default: return '⚠️';
    }
  };

  const getOptimisticUpdateIcon = (status: OptimisticUpdate['status']) => {
    switch (status) {
      case 'pending': return '⏳';
      case 'syncing': return '🔄';
      case 'completed': return '✅';
      case 'failed': return '❌';
      case 'rolled_back': return '↩️';
      default: return '❓';
    }
  };

  const getSyncHealthScore = () => {
    let score = 100;
    
    errors.forEach(error => {
      if (!error.resolved) {
        switch (error.severity) {
          case 'critical': score -= 30; break;
          case 'high': score -= 20; break;
          case 'medium': score -= 10; break;
          case 'low': score -= 5; break;
        }
      }
    });

    const totalOps = queueStatus.pending + queueStatus.completed + queueStatus.failed;
    if (totalOps > 0) {
      const failureRate = queueStatus.failed / totalOps;
      score -= failureRate * 40;
    }

    if (!isOnline) score -= 20;

    return Math.max(0, Math.min(100, score));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg max-w-4xl w-full mx-4 max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="border-b border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                Offline Status & Sync
              </h2>
              <p className="text-gray-600 mt-1">
                {isOnline ? 'Online' : 'Offline'} • {networkStatus.quality} connection
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <span className="sr-only">Close</span>
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6">
            {[
              { id: 'overview', label: 'Overview', count: null },
              { id: 'errors', label: 'Errors', count: errors.filter(e => !e.resolved).length },
              { id: 'warnings', label: 'Warnings', count: warnings.filter(w => !w.dismissed).length },
              { id: 'optimistic', label: 'Optimistic Updates', count: optimisticUpdates.length }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab.label}
                {tab.count !== null && tab.count > 0 && (
                  <span className="ml-2 bg-red-100 text-red-600 py-1 px-2 rounded-full text-xs">
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-200px)]">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Connection Status */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h3 className="text-lg font-medium text-gray-900 mb-3">Connection Status</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Status</span>
                      <span className={`font-medium ${isOnline ? 'text-green-600' : 'text-red-600'}`}>
                        {isOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Quality</span>
                      <span className="font-medium capitalize">{networkStatus.quality}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Type</span>
                      <span className="font-medium capitalize">{networkStatus.connectionType}</span>
                    </div>
                    {networkStatus.downlink > 0 && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Speed</span>
                        <span className="font-medium">{networkStatus.downlink} Mbps</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-gray-50 p-4 rounded-lg">
                  <h3 className="text-lg font-medium text-gray-900 mb-3">Sync Status</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Pending</span>
                      <span className="font-medium">{queueStatus.pending}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Completed</span>
                      <span className="font-medium text-green-600">{queueStatus.completed}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Failed</span>
                      <span className="font-medium text-red-600">{queueStatus.failed}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Conflicts</span>
                      <span className="font-medium text-orange-600">{queueStatus.conflicts}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sync Progress */}
              {isSyncing && (
                <div className="bg-blue-50 p-4 rounded-lg">
                  <h3 className="text-lg font-medium text-gray-900 mb-3">Sync Progress</h3>
                  <div className="w-full bg-gray-200 rounded-full h-3 mb-2">
                    <div
                      className="bg-blue-500 h-3 rounded-full transition-all duration-300"
                      style={{ width: `${syncProgress}%` }}
                    />
                  </div>
                  <p className="text-sm text-gray-600">{syncProgress}% complete</p>
                </div>
              )}

              {/* Health Score */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <h3 className="text-lg font-medium text-gray-900 mb-3">System Health</h3>
                <div className="flex items-center space-x-4">
                  <div className="flex-1">
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div
                        className={`h-3 rounded-full transition-all duration-300 ${
                          getSyncHealthScore() >= 80 ? 'bg-green-500' :
                          getSyncHealthScore() >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                        }`}
                        style={{ width: `${getSyncHealthScore()}%` }}
                      />
                    </div>
                  </div>
                  <span className={`text-2xl font-bold ${
                    getSyncHealthScore() >= 80 ? 'text-green-600' :
                    getSyncHealthScore() >= 60 ? 'text-yellow-600' : 'text-red-600'
                  }`}>
                    {getSyncHealthScore()}%
                  </span>
                </div>
              </div>

              {/* Degraded Features */}
              {degradedFeatures.length > 0 && (
                <div className="bg-yellow-50 p-4 rounded-lg">
                  <h3 className="text-lg font-medium text-gray-900 mb-3">Limited Features</h3>
                  <div className="flex flex-wrap gap-2">
                    {degradedFeatures.map((feature, index) => (
                      <span
                        key={index}
                        className="bg-yellow-100 text-yellow-800 px-3 py-1 rounded-full text-sm"
                      >
                        {feature.replace('-', ' ')}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Last Sync */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <h3 className="text-lg font-medium text-gray-900 mb-3">Last Sync</h3>
                <p className="text-gray-600">
                  {lastSyncTime ? formatTimestamp(lastSyncTime) : 'Never synced'}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'errors' && (
            <div className="space-y-4">
              {errors.filter(e => !e.resolved).length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <div className="text-4xl mb-2">✅</div>
                  <p>No unresolved errors</p>
                </div>
              ) : (
                errors.filter(e => !e.resolved).map((error) => (
                  <div key={error.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3">
                        <span className="text-2xl">{getErrorIcon(error.severity)}</span>
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-1">
                            <h4 className="font-medium text-gray-900 capitalize">
                              {error.type.replace('_', ' ')} Error
                            </h4>
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              error.severity === 'critical' ? 'bg-red-100 text-red-800' :
                              error.severity === 'high' ? 'bg-orange-100 text-orange-800' :
                              error.severity === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-blue-100 text-blue-800'
                            }`}>
                              {error.severity}
                            </span>
                          </div>
                          <p className="text-gray-600 mb-2">{error.message}</p>
                          <p className="text-sm text-gray-500">
                            {formatTimestamp(error.timestamp)}
                          </p>
                          {error.details && (
                            <details className="mt-2">
                              <summary className="text-sm text-gray-600 cursor-pointer">
                                View Details
                              </summary>
                              <pre className="mt-2 text-xs bg-gray-100 p-2 rounded overflow-auto">
                                {JSON.stringify(error.details, null, 2)}
                              </pre>
                            </details>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => resolveError(error.id)}
                        className="text-green-600 hover:text-green-800 text-sm font-medium"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'warnings' && (
            <div className="space-y-4">
              {warnings.filter(w => !w.dismissed).length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <div className="text-4xl mb-2">✅</div>
                  <p>No active warnings</p>
                </div>
              ) : (
                warnings.filter(w => !w.dismissed).map((warning) => (
                  <div key={warning.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3">
                        <span className="text-2xl">{getWarningIcon(warning.type)}</span>
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-1">
                            <h4 className="font-medium text-gray-900 capitalize">
                              {warning.type} Warning
                            </h4>
                          </div>
                          <p className="text-gray-600 mb-2">{warning.message}</p>
                          <p className="text-sm text-gray-500">
                            {formatTimestamp(warning.timestamp)}
                          </p>
                          {warning.details && (
                            <details className="mt-2">
                              <summary className="text-sm text-gray-600 cursor-pointer">
                                View Details
                              </summary>
                              <pre className="mt-2 text-xs bg-gray-100 p-2 rounded overflow-auto">
                                {JSON.stringify(warning.details, null, 2)}
                              </pre>
                            </details>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => dismissWarning(warning.id)}
                        className="text-gray-600 hover:text-gray-800 text-sm font-medium"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'optimistic' && (
            <div className="space-y-4">
              {optimisticUpdates.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <div className="text-4xl mb-2">📝</div>
                  <p>No optimistic updates</p>
                </div>
              ) : (
                optimisticUpdates.map((update) => (
                  <div key={update.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-3">
                        <span className="text-2xl">{getOptimisticUpdateIcon(update.status)}</span>
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-1">
                            <h4 className="font-medium text-gray-900 capitalize">
                              {update.type} {update.tableName}
                            </h4>
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                              update.status === 'completed' ? 'bg-green-100 text-green-800' :
                              update.status === 'failed' ? 'bg-red-100 text-red-800' :
                              update.status === 'syncing' ? 'bg-blue-100 text-blue-800' :
                              update.status === 'rolled_back' ? 'bg-gray-100 text-gray-800' :
                              'bg-yellow-100 text-yellow-800'
                            }`}>
                              {update.status}
                            </span>
                          </div>
                          <p className="text-gray-600 mb-2">
                            Record ID: {update.recordId}
                          </p>
                          <p className="text-sm text-gray-500">
                            {formatTimestamp(update.timestamp)}
                          </p>
                          {update.error && (
                            <p className="text-sm text-red-600 mt-2">
                              Error: {update.error}
                            </p>
                          )}
                        </div>
                      </div>
                      {update.status === 'failed' && (
                        <button
                          onClick={() => {/* Implement rollback */}}
                          className="text-red-600 hover:text-red-800 text-sm font-medium"
                        >
                          Rollback
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 p-6 bg-gray-50">
          <div className="flex items-center justify-between">
            <div className="flex space-x-3">
              <button
                onClick={forceSync}
                disabled={isSyncing || !isOnline}
                className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSyncing ? 'Syncing...' : 'Force Sync'}
              </button>
              
              <button
                onClick={refreshState}
                className="bg-gray-600 text-white px-4 py-2 rounded-md hover:bg-gray-700"
              >
                Refresh
              </button>
              
              <button
                onClick={clearResolvedItems}
                className="bg-gray-300 text-gray-700 px-4 py-2 rounded-md hover:bg-gray-400"
              >
                Clear Resolved
              </button>
            </div>
            
            <button
              onClick={onClose}
              className="bg-gray-600 text-white px-4 py-2 rounded-md hover:bg-gray-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OfflineStatusPanel;
