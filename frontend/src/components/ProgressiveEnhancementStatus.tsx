import React, { useState } from 'react';
import { useProgressiveEnhancement } from '../hooks/useProgressiveEnhancement';

interface ProgressiveEnhancementStatusProps {
  className?: string;
  showDetails?: boolean;
  showRecommendations?: boolean;
  compact?: boolean;
}

export const ProgressiveEnhancementStatus: React.FC<ProgressiveEnhancementStatusProps> = ({
  className = '',
  showDetails = false,
  showRecommendations = true,
  compact = false
}) => {
  const {
    capabilities,
    isLoading,
    error,
    isOnline,
    isOffline,
    isLowBattery,
    isLowStorage,
    isHighMemoryUsage,
    isPoorNetwork,
    getRecommendations,
    refreshCapabilities,
    getSystemStatusText,
    getSystemStatusColor,
    getSystemStatusIcon,
    getFeatureStatusText,
    getFeatureStatusColor,
    getFeatureStatusIcon,
    isFeatureEnabled,
    isFeatureDegraded,
    isFeatureUnavailable
  } = useProgressiveEnhancement();

  const [expandedFeatures, setExpandedFeatures] = useState<Set<string>>(new Set());

  const toggleFeatureExpansion = (featureName: string) => {
    setExpandedFeatures(prev => {
      const newSet = new Set(prev);
      if (newSet.has(featureName)) {
        newSet.delete(featureName);
      } else {
        newSet.add(featureName);
      }
      return newSet;
    });
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'Unavailable': return 'bg-red-100 text-red-800';
      case 'Degraded': return 'bg-yellow-100 text-yellow-800';
      case 'Online': return 'bg-green-100 text-green-800';
      case 'Offline': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (isLoading) {
    return (
      <div className={`p-4 ${className}`}>
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-2 text-gray-600">Loading system capabilities...</span>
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
              <h3 className="text-red-800 font-medium">Capability Check Error</h3>
              <p className="text-red-600 text-sm mt-1">{error}</p>
              <button
                onClick={refreshCapabilities}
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
            <span 
              className="text-2xl mr-2"
              style={{ color: getSystemStatusColor() }}
            >
              {getSystemStatusIcon()}
            </span>
            <div>
              <div className="font-medium text-gray-900">
                {getSystemStatusText()}
              </div>
              <div className="text-sm text-gray-600">
                {isOnline ? 'Online' : 'Offline'} • {capabilities.networkQuality}
              </div>
            </div>
          </div>
          <div className="text-right text-sm text-gray-500">
            {Object.values(capabilities.features).filter(Boolean).length} features enabled
          </div>
        </div>
      </div>
    );
  }

  const recommendations = getRecommendations();
  const features = [
    { key: 'data-storage', name: 'Data Storage' },
    { key: 'data-sync', name: 'Data Sync' },
    { key: 'real-time-updates', name: 'Real-time Updates' },
    { key: 'file-upload', name: 'File Upload' },
    { key: 'analytics', name: 'Analytics' },
    { key: 'notifications', name: 'Notifications' },
    { key: 'camera', name: 'Camera' },
    { key: 'barcode-scanning', name: 'Barcode Scanning' },
    { key: 'location', name: 'Location' },
    { key: 'printing', name: 'Printing' }
  ];

  return (
    <div className={`bg-white rounded-lg border ${className}`}>
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <span 
              className="text-3xl mr-3"
              style={{ color: getSystemStatusColor() }}
            >
              {getSystemStatusIcon()}
            </span>
            <div>
              <h2 className="text-xl font-semibold text-gray-900">System Capabilities</h2>
              <p className="text-sm text-gray-600">
                Status: <span style={{ color: getSystemStatusColor() }}>
                  {getSystemStatusText()}
                </span>
              </p>
            </div>
          </div>
          <button
            onClick={refreshCapabilities}
            className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* System Overview */}
      <div className="px-6 py-4 border-b border-gray-200">
        <h3 className="text-lg font-medium text-gray-900 mb-4">System Overview</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="text-sm font-medium text-gray-600">Network Status</div>
            <div className="text-2xl font-bold text-gray-900">
              {isOnline ? 'Online' : 'Offline'}
            </div>
            <div className="text-sm text-gray-500 capitalize">
              {capabilities.networkQuality} quality
            </div>
          </div>

          <div className="bg-gray-50 rounded-lg p-4">
            <div className="text-sm font-medium text-gray-600">Storage Available</div>
            <div className="text-2xl font-bold text-gray-900">
              {capabilities.storageAvailable.toFixed(0)} MB
            </div>
            <div className={`text-sm ${isLowStorage ? 'text-red-600' : 'text-gray-500'}`}>
              {isLowStorage ? 'Low storage' : 'Available'}
            </div>
          </div>

          <div className="bg-gray-50 rounded-lg p-4">
            <div className="text-sm font-medium text-gray-600">Battery Level</div>
            <div className="text-2xl font-bold text-gray-900">
              {capabilities.batteryLevel 
                ? `${(capabilities.batteryLevel * 100).toFixed(0)}%`
                : 'Unknown'
              }
            </div>
            <div className={`text-sm ${isLowBattery ? 'text-red-600' : 'text-gray-500'}`}>
              {isLowBattery ? 'Low battery' : 'Good'}
            </div>
          </div>

          <div className="bg-gray-50 rounded-lg p-4">
            <div className="text-sm font-medium text-gray-600">Memory Usage</div>
            <div className="text-2xl font-bold text-gray-900">
              {(capabilities.memoryUsage * 100).toFixed(0)}%
            </div>
            <div className={`text-sm ${isHighMemoryUsage ? 'text-red-600' : 'text-gray-500'}`}>
              {isHighMemoryUsage ? 'High usage' : 'Normal'}
            </div>
          </div>
        </div>
      </div>

      {/* Feature Status */}
      {showDetails && (
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Feature Status</h3>
          <div className="space-y-2">
            {features.map(feature => {
              const isEnabled = isFeatureEnabled(feature.key);
              const isDegraded = isFeatureDegraded(feature.key);
              const isUnavailable = isFeatureUnavailable(feature.key);
              const statusText = getFeatureStatusText(feature.key);
              const statusColor = getFeatureStatusColor(feature.key);
              const statusIcon = getFeatureStatusIcon(feature.key);

              return (
                <div key={feature.key} className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded">
                  <div className="flex items-center">
                    <span className="text-xl mr-3" style={{ color: statusColor }}>
                      {statusIcon}
                    </span>
                    <div>
                      <div className="font-medium text-gray-900">{feature.name}</div>
                      <div className="text-sm text-gray-600">
                        {isEnabled ? `${Object.keys(capabilities.features).length} features enabled` : 'Feature disabled'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`px-2 py-1 text-xs rounded-full ${getStatusBadgeColor(statusText)}`}>
                      {statusText}
                    </span>
                    {(isDegraded || isUnavailable) && (
                      <button
                        onClick={() => toggleFeatureExpansion(feature.key)}
                        className="text-blue-600 hover:text-blue-800 text-sm"
                      >
                        {expandedFeatures.has(feature.key) ? 'Hide' : 'Show'} Details
                      </button>
                    )}
                  </div>
                  
                  {expandedFeatures.has(feature.key) && (isDegraded || isUnavailable) && (
                    <div className="mt-2 p-3 bg-yellow-50 rounded border-l-4 border-yellow-400">
                      <div className="text-sm text-yellow-800">
                        {isUnavailable ? (
                          <p>This feature is not available on your device or browser.</p>
                        ) : (
                          <p>This feature is running in degraded mode due to system limitations.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recommendations */}
      {showRecommendations && recommendations.length > 0 && (
        <div className="px-6 py-4">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Recommendations</h3>
          <div className="space-y-2">
            {recommendations.map((recommendation, index) => (
              <div key={index} className="flex items-start">
                <span className="text-yellow-500 text-lg mr-2">💡</span>
                <p className="text-sm text-gray-700">{recommendation}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
