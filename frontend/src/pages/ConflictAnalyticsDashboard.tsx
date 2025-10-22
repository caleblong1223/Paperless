/**
 * Conflict Analytics Dashboard
 * 
 * Displays comprehensive analytics and statistics about sync conflicts,
 * including resolution rates, performance metrics, and historical trends.
 */

import React, { useState, useEffect } from 'react';
import {
  ChartBarIcon,
  ClockIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  FunnelIcon
} from '@heroicons/react/24/outline';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { StatusIndicator } from '../components/ui/StatusIndicator';

interface ConflictAnalytics {
  overview: {
    totalConflicts: number;
    resolvedAuto: number;
    resolvedManual: number;
    pendingResolution: number;
    resolutionRate: number;
  };
  performance: {
    avgResolutionTime: number;
    avgAutoResolutionTime: number;
    avgManualResolutionTime: number;
  };
  recent: {
    last24Hours: number;
    last7Days: number;
    last30Days: number;
  };
  byType: {
    timestampConflicts: number;
    dataConflicts: number;
    statusConflicts: number;
  };
  byResolution: {
    useServer: number;
    useClient: number;
    merge: number;
  };
  timestamp: string;
}

export const ConflictAnalyticsDashboard: React.FC = () => {
  const [analytics, setAnalytics] = useState<ConflictAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [timeRange, setTimeRange] = useState<'24h' | '7d' | '30d'>('7d');

  // Fetch analytics data
  const fetchAnalytics = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch('/api/v1/sync/conflicts/analytics');
      
      if (!response.ok) {
        throw new Error('Failed to fetch conflict analytics');
      }

      const result = await response.json();
      
      if (result.success && result.data) {
        setAnalytics(result.data);
        setLastRefresh(new Date());
      } else {
        throw new Error('Invalid response format');
      }
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch analytics');
    } finally {
      setIsLoading(false);
    }
  };

  // Initial load and periodic refresh
  useEffect(() => {
    fetchAnalytics();

    // Refresh every 5 minutes
    const interval = setInterval(fetchAnalytics, 300000);

    return () => clearInterval(interval);
  }, []);

  // Handle manual refresh
  const handleRefresh = () => {
    fetchAnalytics();
  };

  // Format time
  const formatTime = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  // Format date
  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(date);
  };

  // Get health status based on resolution rate
  const getHealthStatus = (): 'success' | 'warning' | 'error' => {
    if (!analytics) return 'warning';
    if (analytics.overview.resolutionRate >= 95) return 'success';
    if (analytics.overview.resolutionRate >= 80) return 'warning';
    return 'error';
  };

  // Calculate percentage
  const calcPercentage = (value: number, total: number): number => {
    if (total === 0) return 0;
    return Math.round((value / total) * 100);
  };

  if (isLoading && !analytics) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <LoadingSpinner size="lg" />
          <p className="mt-4 text-gray-600">Loading conflict analytics...</p>
        </div>
      </div>
    );
  }

  if (error && !analytics) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center p-8 bg-red-50 border border-red-200 rounded-lg max-w-md">
          <ExclamationTriangleIcon className="h-12 w-12 text-red-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-red-900 mb-2">Error Loading Analytics</h3>
          <p className="text-sm text-red-700 mb-4">{error}</p>
          <Button onClick={handleRefresh} variant="primary">
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                Conflict Analytics Dashboard
              </h1>
              <p className="text-sm text-gray-600">
                Real-time monitoring of sync conflict resolution and performance metrics
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <p className="text-xs text-gray-500">Last Updated</p>
                <p className="text-sm font-medium text-gray-900">{formatDate(lastRefresh)}</p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={handleRefresh}
                disabled={isLoading}
                className="flex items-center space-x-2"
              >
                <ArrowPathIcon className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
            </div>
          </div>
        </div>

        {analytics && (
          <>
            {/* Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
              {/* Total Conflicts */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium text-gray-600">Total Conflicts</h3>
                  <ChartBarIcon className="h-5 w-5 text-gray-400" />
                </div>
                <p className="text-3xl font-bold text-gray-900 mb-1">
                  {analytics.overview.totalConflicts.toLocaleString()}
                </p>
                <p className="text-xs text-gray-500">All time</p>
              </div>

              {/* Resolution Rate */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium text-gray-600">Resolution Rate</h3>
                  <StatusIndicator status={getHealthStatus()} size="sm" />
                </div>
                <p className="text-3xl font-bold text-gray-900 mb-1">
                  {analytics.overview.resolutionRate}%
                </p>
                <p className="text-xs text-gray-500">
                  {analytics.overview.resolvedAuto + analytics.overview.resolvedManual} resolved
                </p>
              </div>

              {/* Pending Conflicts */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium text-gray-600">Pending</h3>
                  <ClockIcon className="h-5 w-5 text-yellow-500" />
                </div>
                <p className="text-3xl font-bold text-gray-900 mb-1">
                  {analytics.overview.pendingResolution}
                </p>
                <p className="text-xs text-gray-500">Awaiting resolution</p>
              </div>

              {/* Avg Resolution Time */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium text-gray-600">Avg Time</h3>
                  <ClockIcon className="h-5 w-5 text-blue-500" />
                </div>
                <p className="text-3xl font-bold text-gray-900 mb-1">
                  {formatTime(analytics.performance.avgResolutionTime)}
                </p>
                <p className="text-xs text-gray-500">Per conflict</p>
              </div>
            </div>

            {/* Resolution Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              {/* Auto vs Manual Resolution */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Resolution Method</h3>
                <div className="space-y-4">
                  {/* Auto Resolution */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <CheckCircleIcon className="h-5 w-5 text-green-500" />
                        <span className="text-sm font-medium text-gray-700">Automatic</span>
                      </div>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.overview.resolvedAuto} ({calcPercentage(analytics.overview.resolvedAuto, analytics.overview.totalConflicts)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-green-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.overview.resolvedAuto, analytics.overview.totalConflicts)}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Avg: {formatTime(analytics.performance.avgAutoResolutionTime)}
                    </p>
                  </div>

                  {/* Manual Resolution */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <ChartBarIcon className="h-5 w-5 text-blue-500" />
                        <span className="text-sm font-medium text-gray-700">Manual</span>
                      </div>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.overview.resolvedManual} ({calcPercentage(analytics.overview.resolvedManual, analytics.overview.totalConflicts)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.overview.resolvedManual, analytics.overview.totalConflicts)}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Avg: {formatTime(analytics.performance.avgManualResolutionTime)}
                    </p>
                  </div>

                  {/* Pending */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <ExclamationTriangleIcon className="h-5 w-5 text-yellow-500" />
                        <span className="text-sm font-medium text-gray-700">Pending</span>
                      </div>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.overview.pendingResolution} ({calcPercentage(analytics.overview.pendingResolution, analytics.overview.totalConflicts)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-yellow-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.overview.pendingResolution, analytics.overview.totalConflicts)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Conflict Types */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Conflict Types</h3>
                <div className="space-y-4">
                  {/* Timestamp Conflicts */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">Timestamp</span>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.byType.timestampConflicts} ({calcPercentage(analytics.byType.timestampConflicts, analytics.overview.totalConflicts)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-purple-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.byType.timestampConflicts, analytics.overview.totalConflicts)}%` }}
                      />
                    </div>
                  </div>

                  {/* Data Conflicts */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">Data Mismatch</span>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.byType.dataConflicts} ({calcPercentage(analytics.byType.dataConflicts, analytics.overview.totalConflicts)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-orange-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.byType.dataConflicts, analytics.overview.totalConflicts)}%` }}
                      />
                    </div>
                  </div>

                  {/* Status Conflicts */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">Status</span>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.byType.statusConflicts} ({calcPercentage(analytics.byType.statusConflicts, analytics.overview.totalConflicts)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-red-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.byType.statusConflicts, analytics.overview.totalConflicts)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Activity & Resolution Strategy */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              {/* Recent Activity */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-sm font-medium text-gray-700">Last 24 Hours</span>
                    <span className="text-lg font-bold text-gray-900">{analytics.recent.last24Hours}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-sm font-medium text-gray-700">Last 7 Days</span>
                    <span className="text-lg font-bold text-gray-900">{analytics.recent.last7Days}</span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="text-sm font-medium text-gray-700">Last 30 Days</span>
                    <span className="text-lg font-bold text-gray-900">{analytics.recent.last30Days}</span>
                  </div>
                </div>
              </div>

              {/* Resolution Strategy */}
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Resolution Strategy</h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">Use Server Version</span>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.byResolution.useServer} ({calcPercentage(analytics.byResolution.useServer, analytics.overview.resolvedAuto + analytics.overview.resolvedManual)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.byResolution.useServer, analytics.overview.resolvedAuto + analytics.overview.resolvedManual)}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">Use Client Version</span>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.byResolution.useClient} ({calcPercentage(analytics.byResolution.useClient, analytics.overview.resolvedAuto + analytics.overview.resolvedManual)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-green-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.byResolution.useClient, analytics.overview.resolvedAuto + analytics.overview.resolvedManual)}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-700">Merge Both</span>
                      <span className="text-sm font-bold text-gray-900">
                        {analytics.byResolution.merge} ({calcPercentage(analytics.byResolution.merge, analytics.overview.resolvedAuto + analytics.overview.resolvedManual)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-purple-600 h-2 rounded-full transition-all duration-300"
                        style={{ width: `${calcPercentage(analytics.byResolution.merge, analytics.overview.resolvedAuto + analytics.overview.resolvedManual)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Health Summary */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">System Health</h3>
              <div className="flex items-center space-x-4">
                <StatusIndicator status={getHealthStatus()} size="lg" />
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {getHealthStatus() === 'success' && 'Excellent - System operating normally'}
                    {getHealthStatus() === 'warning' && 'Warning - Resolution rate below optimal'}
                    {getHealthStatus() === 'error' && 'Critical - Immediate attention required'}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    Resolution rate: {analytics.overview.resolutionRate}% | 
                    Pending: {analytics.overview.pendingResolution} conflicts
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ConflictAnalyticsDashboard;

