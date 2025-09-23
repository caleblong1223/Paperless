/**
 * Performance Monitoring Dashboard
 * Real-time performance monitoring and optimization interface
 */

import React, { useState, useEffect } from 'react';
import { 
  ChartBarIcon, 
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  TrendingUpIcon,
  TrendingDownIcon,
  CpuChipIcon,
  ServerIcon
} from '@heroicons/react/24/outline';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { StatusIndicator } from '../common/StatusIndicator';
import { logger } from '../../utils/logger';

interface PerformanceMetrics {
  response_time: {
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
  error_rate: {
    current: number;
    average: number;
    threshold: number;
  };
  equipment_utilization: {
    high_pot_tester: number;
    el_test_equipment: number;
    sticker_printer: number;
    threshold: number;
  };
}

interface PerformanceAlert {
  id: string;
  name: string;
  severity: 'warning' | 'critical' | 'info';
  message: string;
  timestamp: string;
  action: string;
}

interface PerformanceTrend {
  timestamp: string;
  responseTime: number;
  throughput: number;
  errorRate: number;
}

interface OptimizationRecommendation {
  id: string;
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  estimatedImpact: string;
}

interface PerformanceDashboardData {
  overview: {
    status: 'healthy' | 'degraded' | 'critical';
    uptime: string;
    lastUpdated: string;
  };
  metrics: PerformanceMetrics;
  alerts: PerformanceAlert[];
  trends: PerformanceTrend[];
  recommendations: OptimizationRecommendation[];
}

interface PerformanceMonitoringDashboardProps {
  stationId: string;
  onOptimizationApply?: (recommendationId: string) => void;
}

export const PerformanceMonitoringDashboard: React.FC<PerformanceMonitoringDashboardProps> = ({
  stationId,
  onOptimizationApply
}) => {
  const [dashboardData, setDashboardData] = useState<PerformanceDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTimeRange, setSelectedTimeRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h');
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Load performance data
  useEffect(() => {
    loadPerformanceData();
    
    if (autoRefresh) {
      const interval = setInterval(loadPerformanceData, 30000); // Refresh every 30 seconds
      return () => clearInterval(interval);
    }
  }, [stationId, selectedTimeRange, autoRefresh]);

  const loadPerformanceData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      // Mock API call - in real implementation, this would call the backend
      const mockData: PerformanceDashboardData = {
        overview: {
          status: 'healthy',
          uptime: '15d 8h 32m',
          lastUpdated: new Date().toISOString()
        },
        metrics: {
          response_time: {
            current: 245,
            average: 280,
            max: 450,
            min: 120,
            threshold: 500
          },
          throughput: {
            current: 85,
            average: 92,
            threshold: 100
          },
          error_rate: {
            current: 0.02,
            average: 0.025,
            threshold: 0.05
          },
          equipment_utilization: {
            high_pot_tester: 0.78,
            el_test_equipment: 0.65,
            sticker_printer: 0.82,
            threshold: 0.85
          }
        },
        alerts: [
          {
            id: 'alert-1',
            name: 'high_response_time',
            severity: 'warning',
            message: 'Response time occasionally exceeds threshold',
            timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
            action: 'optimize_queries'
          }
        ],
        trends: generateMockTrends(selectedTimeRange),
        recommendations: [
          {
            id: 'db_optimization',
            title: 'Database Performance Optimization',
            description: 'Optimize database queries and add missing indexes',
            priority: 'high',
            estimatedImpact: '30-50% improvement in response times'
          }
        ]
      };
      
      setDashboardData(mockData);
      logger.info('Performance data loaded successfully', { stationId, timeRange: selectedTimeRange });
    } catch (error) {
      logger.error('Error loading performance data', { error: error.message, stationId });
      setError('Failed to load performance data');
    } finally {
      setIsLoading(false);
    }
  };

  const generateMockTrends = (timeRange: string): PerformanceTrend[] => {
    const now = new Date();
    const hours = timeRange === '1h' ? 1 : timeRange === '24h' ? 24 : timeRange === '7d' ? 168 : 720;
    const trends: PerformanceTrend[] = [];

    for (let i = hours; i >= 0; i--) {
      const timestamp = new Date(now.getTime() - i * 60 * 60 * 1000);
      trends.push({
        timestamp: timestamp.toISOString(),
        responseTime: 250 + Math.random() * 100,
        throughput: 85 + Math.random() * 20,
        errorRate: 0.02 + Math.random() * 0.03
      });
    }

    return trends;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'text-green-600';
      case 'degraded':
        return 'text-yellow-600';
      case 'critical':
        return 'text-red-600';
      default:
        return 'text-gray-600';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
        return <CheckCircleIcon className="h-6 w-6 text-green-500" />;
      case 'degraded':
        return <ExclamationTriangleIcon className="h-6 w-6 text-yellow-500" />;
      case 'critical':
        return <ExclamationTriangleIcon className="h-6 w-6 text-red-500" />;
      default:
        return <ClockIcon className="h-6 w-6 text-gray-500" />;
    }
  };

  const getAlertSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'warning':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'info':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'text-red-600 bg-red-100';
      case 'medium':
        return 'text-yellow-600 bg-yellow-100';
      case 'low':
        return 'text-green-600 bg-green-100';
      default:
        return 'text-gray-600 bg-gray-100';
    }
  };

  const handleOptimizationApply = (recommendationId: string) => {
    onOptimizationApply?.(recommendationId);
    logger.info('Optimization recommendation applied', { recommendationId });
  };

  if (isLoading) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-3 text-gray-600">Loading performance data...</span>
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="p-6">
        <div className="flex items-center text-red-600">
          <ExclamationTriangleIcon className="h-8 w-8 mr-3" />
          <div>
            <h3 className="text-lg font-medium">Error Loading Performance Data</h3>
            <p className="text-red-600">{error}</p>
            <Button onClick={loadPerformanceData} variant="outline" className="mt-3">
              Retry
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  if (!dashboardData) {
    return (
      <Card className="p-6">
        <div className="text-center text-gray-500">
          <ChartBarIcon className="h-12 w-12 mx-auto mb-3" />
          <p>No performance data available</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Performance Monitoring Dashboard</h1>
            <p className="text-gray-600 mt-1">Real-time performance metrics and optimization recommendations</p>
          </div>
          <div className="flex items-center space-x-4">
            <select
              value={selectedTimeRange}
              onChange={(e) => setSelectedTimeRange(e.target.value as any)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="1h">Last Hour</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
            <Button
              onClick={() => setAutoRefresh(!autoRefresh)}
              variant={autoRefresh ? "primary" : "outline"}
              className="flex items-center"
            >
              <ClockIcon className="h-4 w-4 mr-2" />
              {autoRefresh ? 'Auto Refresh On' : 'Auto Refresh Off'}
            </Button>
            <Button onClick={loadPerformanceData} variant="outline">
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* System Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-6">
          <div className="flex items-center">
            {getStatusIcon(dashboardData.overview.status)}
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">System Status</p>
              <p className={`text-2xl font-bold ${getStatusColor(dashboardData.overview.status)}`}>
                {dashboardData.overview.status.toUpperCase()}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center">
            <ServerIcon className="h-6 w-6 text-blue-500" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">System Uptime</p>
              <p className="text-2xl font-bold text-gray-900">{dashboardData.overview.uptime}</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center">
            <ClockIcon className="h-6 w-6 text-purple-500" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Last Updated</p>
              <p className="text-sm font-medium text-gray-900">
                {new Date(dashboardData.overview.lastUpdated).toLocaleTimeString()}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Key Performance Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Response Time</p>
              <p className="text-2xl font-bold text-gray-900">
                {dashboardData.metrics.response_time.current}ms
              </p>
              <p className="text-sm text-gray-500">
                Avg: {Math.round(dashboardData.metrics.response_time.average)}ms
              </p>
            </div>
            <div className="p-2 bg-blue-100 rounded-lg">
              <ChartBarIcon className="h-6 w-6 text-blue-600" />
            </div>
          </div>
          <div className="mt-4">
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className={`h-2 rounded-full ${
                  dashboardData.metrics.response_time.current > dashboardData.metrics.response_time.threshold 
                    ? 'bg-red-500' : 'bg-green-500'
                }`}
                style={{ 
                  width: `${Math.min(
                    (dashboardData.metrics.response_time.current / dashboardData.metrics.response_time.threshold) * 100, 
                    100
                  )}%` 
                }}
              ></div>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Threshold: {dashboardData.metrics.response_time.threshold}ms
            </p>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Throughput</p>
              <p className="text-2xl font-bold text-gray-900">
                {dashboardData.metrics.throughput.current}/hr
              </p>
              <p className="text-sm text-gray-500">
                Avg: {Math.round(dashboardData.metrics.throughput.average)}/hr
              </p>
            </div>
            <div className="p-2 bg-green-100 rounded-lg">
              <TrendingUpIcon className="h-6 w-6 text-green-600" />
            </div>
          </div>
          <div className="mt-4">
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className="bg-green-500 h-2 rounded-full"
                style={{ 
                  width: `${Math.min(
                    (dashboardData.metrics.throughput.current / dashboardData.metrics.throughput.threshold) * 100, 
                    100
                  )}%` 
                }}
              ></div>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Target: {dashboardData.metrics.throughput.threshold}/hr
            </p>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Error Rate</p>
              <p className="text-2xl font-bold text-gray-900">
                {(dashboardData.metrics.error_rate.current * 100).toFixed(2)}%
              </p>
              <p className="text-sm text-gray-500">
                Avg: {(dashboardData.metrics.error_rate.average * 100).toFixed(2)}%
              </p>
            </div>
            <div className="p-2 bg-red-100 rounded-lg">
              <ExclamationTriangleIcon className="h-6 w-6 text-red-600" />
            </div>
          </div>
          <div className="mt-4">
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className={`h-2 rounded-full ${
                  dashboardData.metrics.error_rate.current > dashboardData.metrics.error_rate.threshold 
                    ? 'bg-red-500' : 'bg-green-500'
                }`}
                style={{ 
                  width: `${Math.min(
                    (dashboardData.metrics.error_rate.current / dashboardData.metrics.error_rate.threshold) * 100, 
                    100
                  )}%` 
                }}
              ></div>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Threshold: {(dashboardData.metrics.error_rate.threshold * 100).toFixed(1)}%
            </p>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Equipment Utilization</p>
              <p className="text-2xl font-bold text-gray-900">
                {Math.round(
                  (dashboardData.metrics.equipment_utilization.high_pot_tester +
                   dashboardData.metrics.equipment_utilization.el_test_equipment +
                   dashboardData.metrics.equipment_utilization.sticker_printer) / 3 * 100
                )}%
              </p>
              <p className="text-sm text-gray-500">Average</p>
            </div>
            <div className="p-2 bg-purple-100 rounded-lg">
              <CpuChipIcon className="h-6 w-6 text-purple-600" />
            </div>
          </div>
        </Card>
      </div>

      {/* Equipment Utilization Details */}
      <Card className="p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Equipment Utilization</h3>
        <div className="space-y-4">
          {Object.entries({
            'High Pot Tester': dashboardData.metrics.equipment_utilization.high_pot_tester,
            'EL Test Equipment': dashboardData.metrics.equipment_utilization.el_test_equipment,
            'Sticker Printer': dashboardData.metrics.equipment_utilization.sticker_printer
          }).map(([equipment, utilization]) => (
            <div key={equipment} className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">{equipment}</span>
              <div className="flex items-center space-x-3">
                <div className="w-32 bg-gray-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${
                      utilization > dashboardData.metrics.equipment_utilization.threshold 
                        ? 'bg-red-500' : 'bg-green-500'
                    }`}
                    style={{ width: `${utilization * 100}%` }}
                  ></div>
                </div>
                <span className="text-sm text-gray-600 w-12 text-right">
                  {Math.round(utilization * 100)}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Active Alerts */}
      {dashboardData.alerts.length > 0 && (
        <Card className="p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Active Alerts</h3>
          <div className="space-y-3">
            {dashboardData.alerts.map((alert) => (
              <div 
                key={alert.id}
                className={`p-4 rounded-lg border ${getAlertSeverityColor(alert.severity)}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium">{alert.message}</h4>
                    <p className="text-sm opacity-75">
                      {new Date(alert.timestamp).toLocaleString()}
                    </p>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    alert.severity === 'critical' ? 'bg-red-100 text-red-800' :
                    alert.severity === 'warning' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-blue-100 text-blue-800'
                  }`}>
                    {alert.severity.toUpperCase()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Optimization Recommendations */}
      {dashboardData.recommendations.length > 0 && (
        <Card className="p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Optimization Recommendations</h3>
          <div className="space-y-4">
            {dashboardData.recommendations.map((recommendation) => (
              <div key={recommendation.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <h4 className="font-medium text-gray-900">{recommendation.title}</h4>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(recommendation.priority)}`}>
                        {recommendation.priority.toUpperCase()} PRIORITY
                      </span>
                    </div>
                    <p className="text-gray-600 mb-2">{recommendation.description}</p>
                    <p className="text-sm text-gray-500">
                      <strong>Estimated Impact:</strong> {recommendation.estimatedImpact}
                    </p>
                  </div>
                  <Button
                    onClick={() => handleOptimizationApply(recommendation.id)}
                    className="ml-4"
                  >
                    Apply
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Performance Trends Chart */}
      <Card className="p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Performance Trends</h3>
        <div className="h-64 flex items-end space-x-1">
          {dashboardData.trends.slice(-24).map((trend, index) => (
            <div key={index} className="flex-1 flex flex-col items-center">
              <div 
                className="w-full bg-blue-200 rounded-t"
                style={{ height: `${(trend.responseTime / 500) * 100}px` }}
                title={`${Math.round(trend.responseTime)}ms`}
              ></div>
              <div className="text-xs text-gray-500 mt-1">
                {index % 6 === 0 ? new Date(trend.timestamp).toLocaleTimeString() : ''}
              </div>
            </div>
          ))}
        </div>
        <p className="text-sm text-gray-500 mt-2">Response Time (ms) - Last 24 Hours</p>
      </Card>
    </div>
  );
};

export default PerformanceMonitoringDashboard;
