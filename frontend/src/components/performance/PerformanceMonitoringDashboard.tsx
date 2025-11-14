/**
 * Performance Monitoring Dashboard Component
 * Real-time performance monitoring and optimization dashboard for Station 4
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { StatusIndicator } from '../ui/StatusIndicator';
import { Toast } from '../ui/Toast';
import { performanceMonitoringService } from '../../services/performanceMonitoringService';
import { useAuth } from '../../contexts/AuthContext';

interface PerformanceMetrics {
  responseTime: {
    current: number;
    average: number;
    max: number;
    min: number;
    threshold: number;
  };
  throughput: {
    current: number;
    average: number;
    threshold: number;
  };
  errorRate: {
    current: number;
    average: number;
    threshold: number;
  };
  equipmentUtilization: {
    highPotTester: number;
    elTestEquipment: number;
    stickerPrinter: number;
  };
}

interface PerformanceAlert {
  id: string;
  name: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  timestamp: string;
  action: string;
  status: 'active' | 'acknowledged' | 'resolved';
}

interface PerformanceRecommendation {
  id: string;
  recommendationId: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  estimatedImpact: string;
  status: 'pending' | 'in_progress' | 'completed' | 'dismissed';
}

interface PerformanceTrend {
  timestamp: string;
  metricName: string;
  avgValue: number;
  maxValue: number;
  minValue: number;
}

interface PerformanceDashboardProps {
  className?: string;
}

export default function PerformanceMonitoringDashboard({ className = '' }: PerformanceDashboardProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Dashboard data state
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [alerts, setAlerts] = useState<PerformanceAlert[]>([]);
  const [recommendations, setRecommendations] = useState<PerformanceRecommendation[]>([]);
  const [trends, setTrends] = useState<PerformanceTrend[]>([]);
  const [healthScore, setHealthScore] = useState<number>(0);
  const [timeRange, setTimeRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h');

  // Load dashboard data
  const loadDashboardData = useCallback(async () => {
    try {
      setRefreshing(true);
      setError(null);

      const [dashboardData, metricsData, alertsData, recommendationsData, trendsData, healthScoreData] = await Promise.all([
        performanceMonitoringService.getDashboard(timeRange),
        performanceMonitoringService.getMetrics(timeRange),
        performanceMonitoringService.getAlerts({ status: 'active', limit: 10 }),
        performanceMonitoringService.getRecommendations({ status: 'pending' }),
        performanceMonitoringService.getTrends(timeRange),
        performanceMonitoringService.getHealthScore()
      ]);

      setMetrics(metricsData);
      setAlerts(alertsData);
      setRecommendations(recommendationsData);
      setTrends(trendsData);
      setHealthScore(healthScoreData);
    } catch (err) {
      console.error('Error loading dashboard data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [timeRange]);

  // Load data on component mount and when time range changes
  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(loadDashboardData, 30000);
    return () => clearInterval(interval);
  }, [loadDashboardData]);

  // Handle alert acknowledgment
  const handleAcknowledgeAlert = async (alertId: string) => {
    try {
      await performanceMonitoringService.acknowledgeAlert(alertId, user?.id || '', 'Acknowledged from dashboard');
      setToast({ message: 'Alert acknowledged successfully', type: 'success' });
      loadDashboardData();
    } catch (err) {
      setToast({ message: 'Failed to acknowledge alert', type: 'error' });
    }
  };

  // Handle alert resolution
  const handleResolveAlert = async (alertId: string) => {
    try {
      await performanceMonitoringService.resolveAlert(alertId, user?.id || '', 'Resolved from dashboard');
      setToast({ message: 'Alert resolved successfully', type: 'success' });
      loadDashboardData();
    } catch (err) {
      setToast({ message: 'Failed to resolve alert', type: 'error' });
    }
  };

  // Handle recommendation update
  const handleUpdateRecommendation = async (recommendationId: string, status: string) => {
    try {
      await performanceMonitoringService.updateRecommendation(recommendationId, {
        status,
        implementationNotes: `Updated from dashboard by ${user?.username}`,
        updatedBy: user?.id
      });
      setToast({ message: 'Recommendation updated successfully', type: 'success' });
      loadDashboardData();
    } catch (err) {
      setToast({ message: 'Failed to update recommendation', type: 'error' });
    }
  };

  // Get status color for health score
  const getHealthScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  // Get status color for metrics
  const getMetricStatusColor = (current: number, threshold: number) => {
    if (current <= threshold) return 'text-green-600';
    if (current <= threshold * 1.2) return 'text-yellow-600';
    return 'text-red-600';
  };

  // Get alert severity color
  const getAlertSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'text-red-600 bg-red-50 border-red-200';
      case 'warning': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'info': return 'text-blue-600 bg-blue-50 border-blue-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  // Get priority color
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'text-red-600 bg-red-50 border-red-200';
      case 'high': return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'medium': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'low': return 'text-green-600 bg-green-50 border-green-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  if (loading) {
    return (
      <div className={`flex items-center justify-center h-64 ${className}`}>
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className={`flex flex-col items-center justify-center h-64 ${className}`}>
        <div className="text-red-600 text-lg font-semibold mb-4">Error Loading Dashboard</div>
        <div className="text-gray-600 mb-4">{error}</div>
        <Button onClick={loadDashboardData} variant="outline">
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Performance Monitoring Dashboard</h1>
          <p className="text-gray-600">Real-time performance monitoring and optimization for Station 4</p>
        </div>
        <div className="flex items-center space-x-4">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value as any)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="1h">Last Hour</option>
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
          <Button
            onClick={loadDashboardData}
            disabled={refreshing}
            variant="outline"
            size="sm"
          >
            {refreshing ? <LoadingSpinner size="sm" /> : 'Refresh'}
          </Button>
        </div>
      </div>

      {/* Health Score and Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">System Health Score</p>
              <p className={`text-3xl font-bold ${getHealthScoreColor(healthScore)}`}>
                {healthScore.toFixed(1)}
              </p>
            </div>
            <StatusIndicator
              status={healthScore >= 80 ? 'success' : healthScore >= 60 ? 'warning' : 'error'}
              size="lg"
            />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Alerts</p>
              <p className="text-3xl font-bold text-gray-900">{alerts.length}</p>
            </div>
            <div className="text-sm text-gray-500">
              {alerts.filter(a => a.severity === 'critical').length} critical
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pending Recommendations</p>
              <p className="text-3xl font-bold text-gray-900">{recommendations.length}</p>
            </div>
            <div className="text-sm text-gray-500">
              {recommendations.filter(r => r.priority === 'high' || r.priority === 'critical').length} high priority
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Data Points</p>
              <p className="text-3xl font-bold text-gray-900">{trends.length}</p>
            </div>
            <div className="text-sm text-gray-500">
              {timeRange} period
            </div>
          </div>
        </Card>
      </div>

      {/* Performance Metrics */}
      {metrics && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Performance Metrics</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium text-gray-600">Response Time</span>
                <span className={`text-sm font-semibold ${getMetricStatusColor(metrics.responseTime.current, metrics.responseTime.threshold)}`}>
                  {metrics.responseTime.current.toFixed(0)}ms
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full"
                  style={{ width: `${Math.min((metrics.responseTime.current / metrics.responseTime.threshold) * 100, 100)}%` }}
                />
              </div>
              <div className="text-xs text-gray-500 mt-1">
                Threshold: {metrics.responseTime.threshold}ms | Avg: {metrics.responseTime.average.toFixed(0)}ms
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium text-gray-600">Throughput</span>
                <span className={`text-sm font-semibold ${getMetricStatusColor(metrics.throughput.threshold, metrics.throughput.current)}`}>
                  {metrics.throughput.current.toFixed(0)}/hr
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-green-600 h-2 rounded-full"
                  style={{ width: `${Math.min((metrics.throughput.current / metrics.throughput.threshold) * 100, 100)}%` }}
                />
              </div>
              <div className="text-xs text-gray-500 mt-1">
                Target: {metrics.throughput.threshold}/hr | Avg: {metrics.throughput.average.toFixed(0)}/hr
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium text-gray-600">Error Rate</span>
                <span className={`text-sm font-semibold ${getMetricStatusColor(metrics.errorRate.threshold * 100, metrics.errorRate.current * 100)}`}>
                  {(metrics.errorRate.current * 100).toFixed(2)}%
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-red-600 h-2 rounded-full"
                  style={{ width: `${Math.min((metrics.errorRate.current / metrics.errorRate.threshold) * 100, 100)}%` }}
                />
              </div>
              <div className="text-xs text-gray-500 mt-1">
                Threshold: {(metrics.errorRate.threshold * 100).toFixed(1)}% | Avg: {(metrics.errorRate.average * 100).toFixed(2)}%
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Active Alerts */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Active Alerts</h2>
        {alerts.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <div className="text-4xl mb-2">✅</div>
            <div>No active alerts</div>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-4 rounded-lg border ${getAlertSeverityColor(alert.severity)}`}
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-1">
                      <span className="font-semibold">{alert.name}</span>
                      <span className="text-xs px-2 py-1 rounded-full bg-white bg-opacity-50">
                        {alert.severity.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm mb-2">{alert.message}</p>
                    <p className="text-xs text-gray-500">
                      {new Date(alert.timestamp).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex space-x-2 ml-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAcknowledgeAlert(alert.id)}
                      disabled={alert.status !== 'active'}
                    >
                      Acknowledge
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleResolveAlert(alert.id)}
                      disabled={alert.status === 'resolved'}
                    >
                      Resolve
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Optimization Recommendations */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Optimization Recommendations</h2>
        {recommendations.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <div className="text-4xl mb-2">🎯</div>
            <div>No pending recommendations</div>
          </div>
        ) : (
          <div className="space-y-4">
            {recommendations.map((recommendation) => (
              <div
                key={recommendation.id}
                className={`p-4 rounded-lg border ${getPriorityColor(recommendation.priority)}`}
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <span className="font-semibold">{recommendation.title}</span>
                      <span className="text-xs px-2 py-1 rounded-full bg-white bg-opacity-50">
                        {recommendation.priority.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm mb-2">{recommendation.description}</p>
                    {recommendation.estimatedImpact && (
                      <p className="text-xs text-gray-600 mb-2">
                        <strong>Estimated Impact:</strong> {recommendation.estimatedImpact}
                      </p>
                    )}
                  </div>
                  <div className="flex space-x-2 ml-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleUpdateRecommendation(recommendation.recommendationId, 'in_progress')}
                      disabled={recommendation.status !== 'pending'}
                    >
                      Start
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleUpdateRecommendation(recommendation.recommendationId, 'completed')}
                      disabled={recommendation.status === 'completed'}
                    >
                      Complete
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleUpdateRecommendation(recommendation.recommendationId, 'dismissed')}
                      disabled={recommendation.status === 'dismissed'}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Toast notifications */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
