/**
 * Performance Dashboard Component
 * Real-time performance monitoring dashboard for Station 3 operations
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  ChartBarIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  CpuChipIcon,
  ServerIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  ArrowTrendingDownIcon as MinusIcon
} from '@heroicons/react/24/outline';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { StatusIndicator } from '../ui/StatusIndicator';

interface PerformanceMetrics {
  api_calls_total: number;
  api_calls_success: number;
  api_calls_error: number;
  api_response_time_avg: number;
  api_response_time_max: number;
  operations_total: number;
  operations_success: number;
  operations_error: number;
  operation_processing_time_avg: number;
  operation_processing_time_max: number;
  memory_usage_percent: number;
  cpu_usage_percent: number;
  error_rate_percent: number;
  throughput_ops_per_minute: number;
}

interface PerformanceAlert {
  id: string;
  metricName: string;
  severity: 'warning' | 'critical';
  currentValue: number;
  threshold: number;
  message: string;
  timestamp: string;
}

interface PerformanceTrend {
  direction: 'increasing' | 'decreasing' | 'stable';
  magnitude: number;
  change: number;
}

interface PerformanceDashboardProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function PerformanceDashboard({
  isOpen,
  onClose
}: PerformanceDashboardProps) {
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [alerts, setAlerts] = useState<PerformanceAlert[]>([]);
  const [trends, setTrends] = useState<Record<string, PerformanceTrend>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(5000); // 5 seconds

  // Load performance data
  const loadPerformanceData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const [metricsResponse, alertsResponse] = await Promise.all([
        fetch('/api/v1/performance/metrics', {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`,
            'Content-Type': 'application/json'
          }
        }),
        fetch('/api/v1/performance/alerts', {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`,
            'Content-Type': 'application/json'
          }
        })
      ]);

      if (metricsResponse.ok) {
        const metricsData = await metricsResponse.json();
        setMetrics(metricsData.data.metrics);
      }

      if (alertsResponse.ok) {
        const alertsData = await alertsResponse.json();
        setAlerts(alertsData.data.alerts);
      }

      // Load trends (simplified - would normally come from analytics endpoint)
      setTrends({
        memoryUsage: { direction: 'stable', magnitude: 2.5, change: 1.2 },
        responseTime: { direction: 'decreasing', magnitude: 8.3, change: -5.7 },
        errorRate: { direction: 'stable', magnitude: 0.8, change: 0.3 }
      });

    } catch (error) {
      console.error('Failed to load performance data:', error);
      setError(error instanceof Error ? error.message : 'Failed to load performance data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Auto-refresh effect
  useEffect(() => {
    if (!isOpen || !autoRefresh) return;

    loadPerformanceData();

    const interval = setInterval(loadPerformanceData, refreshInterval);
    return () => clearInterval(interval);
  }, [isOpen, autoRefresh, refreshInterval, loadPerformanceData]);

  // Load data on mount
  useEffect(() => {
    if (isOpen) {
      loadPerformanceData();
    }
  }, [isOpen, loadPerformanceData]);

  // Get trend icon
  const getTrendIcon = (direction: string) => {
    switch (direction) {
      case 'increasing':
        return <ArrowTrendingUpIcon className="h-4 w-4 text-red-500" />;
      case 'decreasing':
        return <ArrowTrendingDownIcon className="h-4 w-4 text-green-500" />;
      default:
        return <MinusIcon className="h-4 w-4 text-gray-500" />;
    }
  };

  // Get status color
  const getStatusColor = (value: number, warning: number, critical: number) => {
    if (value >= critical) return 'text-red-600';
    if (value >= warning) return 'text-yellow-600';
    return 'text-green-600';
  };

  // Format number
  const formatNumber = (value: number, decimals = 2) => {
    return value.toFixed(decimals);
  };

  // Format percentage
  const formatPercentage = (value: number) => {
    return `${formatNumber(value)}%`;
  };

  // Format time
  const formatTime = (value: number) => {
    return `${formatNumber(value)}ms`;
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Performance Dashboard"
      size="xl"
    >
      <div className="space-y-6">
        {/* Controls */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button
              variant="outline"
              size="sm"
              onClick={loadPerformanceData}
              disabled={isLoading}
            >
              {isLoading ? <LoadingSpinner size="sm" /> : 'Refresh'}
            </Button>
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="rounded border-gray-300"
              />
              <span className="text-sm text-gray-700">Auto-refresh</span>
            </label>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-700">Refresh interval:</span>
            <select
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
              className="text-sm border border-gray-300 rounded px-2 py-1"
            >
              <option value={2000}>2s</option>
              <option value={5000}>5s</option>
              <option value={10000}>10s</option>
              <option value={30000}>30s</option>
            </select>
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
            <div className="flex items-center">
              <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mr-2" />
              <p className="text-red-800">{error}</p>
            </div>
          </div>
        )}

        {/* Performance Overview */}
        {metrics && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* API Performance */}
            <div className="bg-white p-4 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-700">API Response Time</p>
                  <p className={`text-2xl font-bold ${getStatusColor(metrics.api_response_time_avg, 500, 1000)}`}>
                    {formatTime(metrics.api_response_time_avg)}
                  </p>
                  <p className="text-xs text-gray-500">Max: {formatTime(metrics.api_response_time_max)}</p>
                </div>
                <ServerIcon className="h-8 w-8 text-blue-600" />
              </div>
              {trends.responseTime && (
                <div className="flex items-center mt-2">
                  {getTrendIcon(trends.responseTime.direction)}
                  <span className="text-xs text-gray-600 ml-1">
                    {trends.responseTime.magnitude.toFixed(1)}%
                  </span>
                </div>
              )}
            </div>

            {/* Operations Performance */}
            <div className="bg-white p-4 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-700">Operation Processing</p>
                  <p className={`text-2xl font-bold ${getStatusColor(metrics.operation_processing_time_avg, 2000, 5000)}`}>
                    {formatTime(metrics.operation_processing_time_avg)}
                  </p>
                  <p className="text-xs text-gray-500">Max: {formatTime(metrics.operation_processing_time_max)}</p>
                </div>
                <ClockIcon className="h-8 w-8 text-green-600" />
              </div>
              <div className="mt-2">
                <p className="text-xs text-gray-600">
                  {metrics.operations_total} total, {formatPercentage((metrics.operations_success / metrics.operations_total) * 100)} success
                </p>
              </div>
            </div>

            {/* System Resources */}
            <div className="bg-white p-4 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-700">Memory Usage</p>
                  <p className={`text-2xl font-bold ${getStatusColor(metrics.memory_usage_percent, 80, 95)}`}>
                    {formatPercentage(metrics.memory_usage_percent)}
                  </p>
                  <p className="text-xs text-gray-500">CPU: {formatPercentage(metrics.cpu_usage_percent)}</p>
                </div>
                <CpuChipIcon className="h-8 w-8 text-purple-600" />
              </div>
              {trends.memoryUsage && (
                <div className="flex items-center mt-2">
                  {getTrendIcon(trends.memoryUsage.direction)}
                  <span className="text-xs text-gray-600 ml-1">
                    {trends.memoryUsage.magnitude.toFixed(1)}%
                  </span>
                </div>
              )}
            </div>

            {/* Error Rate */}
            <div className="bg-white p-4 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-700">Error Rate</p>
                  <p className={`text-2xl font-bold ${getStatusColor(metrics.error_rate_percent, 5, 10)}`}>
                    {formatPercentage(metrics.error_rate_percent)}
                  </p>
                  <p className="text-xs text-gray-500">Throughput: {formatNumber(metrics.throughput_ops_per_minute, 1)} ops/min</p>
                </div>
                <ChartBarIcon className="h-8 w-8 text-orange-600" />
              </div>
              {trends.errorRate && (
                <div className="flex items-center mt-2">
                  {getTrendIcon(trends.errorRate.direction)}
                  <span className="text-xs text-gray-600 ml-1">
                    {trends.errorRate.magnitude.toFixed(1)}%
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Performance Alerts */}
        {alerts.length > 0 && (
          <div>
            <h3 className="text-lg font-medium text-gray-900 mb-4">Active Alerts</h3>
            <div className="space-y-3">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-4 rounded-lg border ${
                    alert.severity === 'critical'
                      ? 'bg-red-50 border-red-200'
                      : 'bg-yellow-50 border-yellow-200'
                  }`}
                >
                  <div className="flex items-start">
                    <ExclamationTriangleIcon
                      className={`h-5 w-5 mr-3 mt-0.5 ${
                        alert.severity === 'critical' ? 'text-red-600' : 'text-yellow-600'
                      }`}
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className={`font-medium ${
                          alert.severity === 'critical' ? 'text-red-800' : 'text-yellow-800'
                        }`}>
                          {alert.severity === 'critical' ? 'Critical Alert' : 'Warning'}
                        </h4>
                        <span className="text-xs text-gray-500">
                          {new Date(alert.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className={`text-sm mt-1 ${
                        alert.severity === 'critical' ? 'text-red-700' : 'text-yellow-700'
                      }`}>
                        {alert.message}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Detailed Metrics */}
        {metrics && (
          <div>
            <h3 className="text-lg font-medium text-gray-900 mb-4">Detailed Metrics</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* API Metrics */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <h4 className="font-medium text-gray-900 mb-3">API Performance</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Total Calls:</span>
                    <span className="font-medium">{metrics.api_calls_total.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Success Rate:</span>
                    <span className="font-medium">
                      {formatPercentage((metrics.api_calls_success / metrics.api_calls_total) * 100)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Error Rate:</span>
                    <span className="font-medium">
                      {formatPercentage((metrics.api_calls_error / metrics.api_calls_total) * 100)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Avg Response Time:</span>
                    <span className="font-medium">{formatTime(metrics.api_response_time_avg)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Max Response Time:</span>
                    <span className="font-medium">{formatTime(metrics.api_response_time_max)}</span>
                  </div>
                </div>
              </div>

              {/* Operations Metrics */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <h4 className="font-medium text-gray-900 mb-3">Operations Performance</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Total Operations:</span>
                    <span className="font-medium">{metrics.operations_total.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Success Rate:</span>
                    <span className="font-medium">
                      {formatPercentage((metrics.operations_success / metrics.operations_total) * 100)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Error Rate:</span>
                    <span className="font-medium">
                      {formatPercentage((metrics.operations_error / metrics.operations_total) * 100)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Avg Processing Time:</span>
                    <span className="font-medium">{formatTime(metrics.operation_processing_time_avg)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Max Processing Time:</span>
                    <span className="font-medium">{formatTime(metrics.operation_processing_time_max)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex space-x-3 pt-4 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="flex-1"
          >
            Close
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => window.open('/api/v1/performance/export?format=json', '_blank')}
            className="flex-1"
          >
            Export Data
          </Button>
        </div>
      </div>
    </Modal>
  );
}
