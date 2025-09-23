/**
 * Barcode Scanning Performance Dashboard
 * Real-time performance monitoring and optimization interface for barcode scanning
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  ChartBarIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  CpuChipIcon,
  BatteryIcon,
  WifiIcon,
  CameraIcon,
  QrCodeIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  Cog6ToothIcon,
  LightBulbIcon
} from '@heroicons/react/24/outline';
import { barcodePerformanceService, PerformanceReport, PerformanceAlert } from '../services/barcodePerformanceService';
import { offlineSyncService, SyncStatus } from '../services/offlineSyncService';

interface BarcodePerformanceDashboardProps {
  className?: string;
}

export default function BarcodePerformanceDashboard({ className = '' }: BarcodePerformanceDashboardProps) {
  const [performanceReport, setPerformanceReport] = useState<PerformanceReport | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTimeRange, setSelectedTimeRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h');
  const [showAlerts, setShowAlerts] = useState(false);

  // Load performance data
  const loadPerformanceData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [report, status] = await Promise.all([
        barcodePerformanceService.generatePerformanceReport(selectedTimeRange),
        offlineSyncService.getSyncStatus()
      ]);
      
      setPerformanceReport(report);
      setSyncStatus(status);
    } catch (error) {
      console.error('Failed to load performance data:', error);
    } finally {
      setIsLoading(false);
    }
  }, [selectedTimeRange]);

  // Load data on mount and when time range changes
  useEffect(() => {
    loadPerformanceData();
  }, [loadPerformanceData]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(loadPerformanceData, 30000);
    return () => clearInterval(interval);
  }, [loadPerformanceData]);

  // Handle alert resolution
  const handleResolveAlert = useCallback((alertId: string) => {
    barcodePerformanceService.resolveAlert(alertId);
    loadPerformanceData();
  }, [loadPerformanceData]);

  // Handle clear resolved alerts
  const handleClearResolvedAlerts = useCallback(() => {
    barcodePerformanceService.clearResolvedAlerts();
    loadPerformanceData();
  }, [loadPerformanceData]);

  // Get performance status color
  const getPerformanceStatusColor = (score: number) => {
    if (score >= 90) return 'text-green-600 bg-green-100';
    if (score >= 70) return 'text-yellow-600 bg-yellow-100';
    if (score >= 50) return 'text-orange-600 bg-orange-100';
    return 'text-red-600 bg-red-100';
  };

  // Get alert severity color
  const getAlertSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'text-red-600 bg-red-100';
      case 'high': return 'text-orange-600 bg-orange-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-blue-600 bg-blue-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  if (isLoading) {
    return (
      <div className={`space-y-6 ${className}`}>
        <div className="card">
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            <span className="ml-3 text-gray-600">Loading performance data...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!performanceReport || !syncStatus) {
    return (
      <div className={`space-y-6 ${className}`}>
        <div className="card">
          <div className="text-center py-8">
            <ExclamationTriangleIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No Performance Data</h3>
            <p className="text-gray-600">No performance data available for the selected time range.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <QrCodeIcon className="h-8 w-8 text-primary-600 mr-3" />
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Barcode Scanning Performance</h2>
              <p className="text-sm text-gray-600">Real-time monitoring and optimization</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            <select
              value={selectedTimeRange}
              onChange={(e) => setSelectedTimeRange(e.target.value as any)}
              className="input text-sm"
            >
              <option value="1h">Last Hour</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
            
            <button
              onClick={() => setShowAlerts(!showAlerts)}
              className={`btn-secondary text-sm ${showAlerts ? 'bg-primary-100 text-primary-800' : ''}`}
            >
              <ExclamationTriangleIcon className="h-4 w-4 mr-2" />
              Alerts ({performanceReport.alerts.filter(a => !a.resolved).length})
            </button>
          </div>
        </div>
      </div>

      {/* Performance Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Performance Score */}
        <div className="card">
          <div className="flex items-center">
            <ChartBarIcon className="h-8 w-8 text-primary-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-600">Performance Score</p>
              <div className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium ${getPerformanceStatusColor(performanceReport.performanceScore)}`}>
                {performanceReport.performanceScore}/100
              </div>
            </div>
          </div>
        </div>

        {/* Total Scans */}
        <div className="card">
          <div className="flex items-center">
            <QrCodeIcon className="h-8 w-8 text-green-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-600">Total Scans</p>
              <p className="text-2xl font-bold text-gray-900">{performanceReport.totalScans}</p>
            </div>
          </div>
        </div>

        {/* Success Rate */}
        <div className="card">
          <div className="flex items-center">
            <CheckCircleIcon className="h-8 w-8 text-green-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-600">Success Rate</p>
              <p className="text-2xl font-bold text-gray-900">
                {performanceReport.totalScans > 0 
                  ? Math.round((performanceReport.successfulScans / performanceReport.totalScans) * 100)
                  : 0}%
              </p>
            </div>
          </div>
        </div>

        {/* Average Scan Time */}
        <div className="card">
          <div className="flex items-center">
            <ClockIcon className="h-8 w-8 text-blue-600 mr-3" />
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Scan Time</p>
              <p className="text-2xl font-bold text-gray-900">
                {Math.round(performanceReport.averageScanTime)}ms
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Scan Performance */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Scan Performance</h3>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Average Processing Time</span>
              <span className="font-medium">{Math.round(performanceReport.averageProcessingTime)}ms</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Error Rate</span>
              <span className="font-medium text-red-600">{performanceReport.errorRate.toFixed(1)}%</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Memory Usage</span>
              <span className="font-medium">{performanceReport.averageMemoryUsage.toFixed(1)}%</span>
            </div>
          </div>
        </div>

        {/* Offline Sync Status */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Offline Sync Status</h3>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Total Offline Scans</span>
              <span className="font-medium">{syncStatus.total}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Synced</span>
              <span className="font-medium text-green-600">{syncStatus.synced}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Pending</span>
              <span className="font-medium text-yellow-600">{syncStatus.pending}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Failed</span>
              <span className="font-medium text-red-600">{syncStatus.failed}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Connection Status</span>
              <span className={`font-medium ${syncStatus.isOnline ? 'text-green-600' : 'text-red-600'}`}>
                {syncStatus.isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Recommendations */}
      {performanceReport.recommendations.length > 0 && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4 flex items-center">
            <LightBulbIcon className="h-5 w-5 mr-2 text-yellow-500" />
            Performance Recommendations
          </h3>
          <div className="space-y-2">
            {performanceReport.recommendations.map((recommendation, index) => (
              <div key={index} className="flex items-start">
                <div className="flex-shrink-0">
                  <div className="w-2 h-2 bg-yellow-400 rounded-full mt-2"></div>
                </div>
                <p className="ml-3 text-sm text-gray-700">{recommendation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Alerts */}
      {showAlerts && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-medium text-gray-900">Performance Alerts</h3>
            <div className="flex space-x-2">
              <button
                onClick={handleClearResolvedAlerts}
                className="btn-secondary text-sm"
              >
                Clear Resolved
              </button>
              <button
                onClick={() => setShowAlerts(false)}
                className="btn-secondary text-sm"
              >
                Hide Alerts
              </button>
            </div>
          </div>
          
          {performanceReport.alerts.length === 0 ? (
            <div className="text-center py-4">
              <CheckCircleIcon className="h-12 w-12 text-green-400 mx-auto mb-2" />
              <p className="text-gray-600">No active alerts</p>
            </div>
          ) : (
            <div className="space-y-3">
              {performanceReport.alerts
                .filter(alert => !alert.resolved)
                .map((alert) => (
                  <div key={alert.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center">
                      <div className={`w-3 h-3 rounded-full mr-3 ${
                        alert.severity === 'critical' ? 'bg-red-500' :
                        alert.severity === 'high' ? 'bg-orange-500' :
                        alert.severity === 'medium' ? 'bg-yellow-500' : 'bg-blue-500'
                      }`}></div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">{alert.message}</p>
                        <p className="text-xs text-gray-500">
                          {alert.metric}: {alert.value} (threshold: {alert.threshold})
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleResolveAlert(alert.id)}
                      className="btn-primary text-xs"
                    >
                      Resolve
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
