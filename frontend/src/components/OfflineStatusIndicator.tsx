/**
 * Offline Status Indicator
 * 
 * Displays real-time offline status, connection quality, and sync progress.
 * Provides visual feedback for offline operations and degraded features.
 */

import React, { useState, useEffect } from 'react';
import type { OfflineState, NetworkStatus } from '../types/offline';
import { offlineStateManager } from '../services/offlineStateManager';

interface OfflineStatusIndicatorProps {
  showDetails?: boolean;
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  compact?: boolean;
}

export const OfflineStatusIndicator: React.FC<OfflineStatusIndicatorProps> = ({
  showDetails = false,
  position = 'top-right',
  compact = false
}) => {
  const [state, setState] = useState<OfflineState>(offlineStateManager.getState());
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const unsubscribe = offlineStateManager.subscribe(setState);
    return unsubscribe;
  }, []);

  const getStatusIcon = () => {
    if (!state.isOnline) return '📴';
    if (state.isSyncing) return '🔄';
    if (state.errors.some(e => !e.resolved && e.severity === 'critical')) return '❌';
    if (state.warnings.some(w => !w.dismissed)) return '⚠️';
    if (state.queueStatus.pending > 0) return '⏳';
    return '✅';
  };

  const getStatusColor = () => {
    if (!state.isOnline) return 'bg-gray-500';
    if (state.isSyncing) return 'bg-blue-500';
    if (state.errors.some(e => !e.resolved && e.severity === 'critical')) return 'bg-red-500';
    if (state.warnings.some(w => !w.dismissed)) return 'bg-yellow-500';
    if (state.queueStatus.pending > 0) return 'bg-orange-500';
    return 'bg-green-500';
  };

  const getConnectionQualityColor = () => {
    switch (state.networkStatus.quality) {
      case 'excellent': return 'text-green-600';
      case 'good': return 'text-blue-600';
      case 'fair': return 'text-yellow-600';
      case 'poor': return 'text-orange-600';
      case 'offline': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  const getPositionClasses = () => {
    switch (position) {
      case 'top-left': return 'top-4 left-4';
      case 'top-right': return 'top-4 right-4';
      case 'bottom-left': return 'bottom-4 left-4';
      case 'bottom-right': return 'bottom-4 right-4';
      default: return 'top-4 right-4';
    }
  };

  const getStatusMessage = () => {
    if (!state.isOnline) {
      return 'You are currently offline. Some features may be limited.';
    }

    if (state.isSyncing) {
      return `Syncing data... ${state.syncProgress}% complete`;
    }

    if (state.queueStatus.pending > 0) {
      return `${state.queueStatus.pending} operations pending sync`;
    }

    if (state.errors.some(error => !error.resolved && error.severity === 'critical')) {
      return 'Critical errors detected. Please check the error log.';
    }

    if (state.warnings.some(warning => !warning.dismissed)) {
      return 'Warnings detected. Check the status panel for details.';
    }

    return 'All systems operational';
  };

  const formatFeatureList = (features: string[]) => {
    return features.map(feature => feature.replace(/[-_]/g, ' ')).join(', ');
  };

  const formatLastSyncTime = (date: Date | null) => {
    if (!date) return 'Never';
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const getSyncHealthScore = () => {
    let score = 100;
    
    // Deduct for errors
    state.errors.forEach(error => {
      if (!error.resolved) {
        switch (error.severity) {
          case 'critical': score -= 30; break;
          case 'high': score -= 20; break;
          case 'medium': score -= 10; break;
          case 'low': score -= 5; break;
        }
      }
    });

    // Deduct for failed operations
    const totalOps = state.queueStatus.pending + state.queueStatus.completed + state.queueStatus.failed;
    if (totalOps > 0) {
      const failureRate = state.queueStatus.failed / totalOps;
      score -= failureRate * 40;
    }

    return Math.max(0, Math.min(100, score));
  };

  if (compact) {
    return (
      <div className={`fixed ${getPositionClasses()} z-50`} data-testid="offline-status-indicator">
        <div
          className={`w-3 h-3 rounded-full ${getStatusColor()} shadow-lg cursor-pointer`}
          title={state.isOnline ? 'Online' : 'Offline'}
          onClick={() => setIsExpanded(!isExpanded)}
        />
      </div>
    );
  }

  return (
    <div className={`fixed ${getPositionClasses()} z-50`} data-testid="offline-status-indicator">
      <div className="bg-white rounded-lg shadow-lg border border-gray-200 max-w-sm">
        {/* Main Status Bar */}
        <div
          className={`px-4 py-3 rounded-t-lg cursor-pointer ${getStatusColor()} text-white`}
          onClick={() => setIsExpanded(!isExpanded)}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="text-lg">{getStatusIcon()}</span>
              <div>
                <div className="font-medium">
                  {state.isOnline ? 'Online' : 'Offline'}
                </div>
                <div className="text-sm opacity-90">
                  {state.isSyncing ? `Syncing... ${state.syncProgress}%` : getStatusMessage()}
                </div>
              </div>
            </div>
            <div className="text-sm opacity-90">
              {isExpanded ? '▲' : '▼'}
            </div>
          </div>
        </div>

        {/* Expanded Details */}
        {isExpanded && showDetails && (
          <div className="p-4 space-y-3 border-t border-gray-200">
            {/* Connection Quality */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">Connection</span>
              <span className={`text-sm font-medium ${getConnectionQualityColor()}`}>
                {state.networkStatus.quality.charAt(0).toUpperCase() + state.networkStatus.quality.slice(1)}
              </span>
            </div>

            {/* Sync Status */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Sync Status</span>
                <span className="text-sm text-gray-600">
                  {state.queueStatus.pending} pending
                </span>
              </div>
              
              {state.isSyncing && (
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    role="progressbar"
                    aria-valuenow={state.syncProgress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${state.syncProgress}%` }}
                  />
                </div>
              )}
            </div>

            {/* Last Sync */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">Last Sync</span>
              <span className="text-sm text-gray-600">
                {formatLastSyncTime(state.lastSyncTime)}
              </span>
            </div>

            {/* Health Score */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">Health Score</span>
                <span className={`text-sm font-medium ${
                  getSyncHealthScore() >= 80 ? 'text-green-600' :
                  getSyncHealthScore() >= 60 ? 'text-yellow-600' : 'text-red-600'
                }`}>
                  {getSyncHealthScore()}%
                </span>
              </div>
              
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all duration-300 ${
                    getSyncHealthScore() >= 80 ? 'bg-green-500' :
                    getSyncHealthScore() >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                  }`}
                  style={{ width: `${getSyncHealthScore()}%` }}
                />
              </div>
            </div>

            {/* Errors and Warnings */}
            {(state.errors.length > 0 || state.warnings.length > 0) && (
              <div className="space-y-2">
                {state.errors.filter(e => !e.resolved).length > 0 && (
                  <div className="flex items-center space-x-2">
                    <span className="text-red-500">❌</span>
                    <span className="text-sm text-red-600">
                      {state.errors.filter(e => !e.resolved).length} errors
                    </span>
                  </div>
                )}
                
                {state.warnings.filter(w => !w.dismissed).length > 0 && (
                  <div className="flex items-center space-x-2">
                    <span className="text-yellow-500">⚠️</span>
                    <span className="text-sm text-yellow-600">
                      {state.warnings.filter(w => !w.dismissed).length} warnings
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Degraded Features */}
            {state.degradedFeatures.length > 0 && (
              <div className="space-y-1">
                <span className="text-sm font-medium text-gray-700">Limited Features</span>
                <div className="text-xs text-gray-600">
                  {formatFeatureList(state.degradedFeatures)}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex space-x-2 pt-2 border-t border-gray-200">
              <button
                onClick={() => offlineStateManager.forceSync()}
                disabled={state.isSyncing || !state.isOnline}
                className="flex-1 bg-blue-600 text-white px-3 py-2 rounded text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {state.isSyncing ? 'Syncing...' : 'Sync Now'}
              </button>
              
              <button
                onClick={() => setIsExpanded(false)}
                className="px-3 py-2 text-gray-600 hover:text-gray-800 text-sm"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OfflineStatusIndicator;
