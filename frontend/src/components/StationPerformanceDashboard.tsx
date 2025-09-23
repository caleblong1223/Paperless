/**
 * Station Performance Dashboard Component
 * Real-time metrics display and historical reporting for station performance
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Activity, 
  Clock, 
  TrendingUp, 
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  Users,
  BarChart3,
  RefreshCw,
  Filter,
  Download,
  Eye,
  EyeOff
} from 'lucide-react';
import stationPerformanceService from '../services/stationPerformanceService';

interface StationPerformanceDashboardProps {
  stationId?: string;
  line?: 'LINE_1' | 'LINE_2';
  onStationSelect?: (stationId: string) => void;
  className?: string;
}

interface PerformanceMetrics {
  stationId: string;
  timePeriod: string;
  timestamp: string;
  inspectionDuration: {
    current: number;
    average: number;
    min: number;
    max: number;
    trend: number;
  };
  throughput: {
    current: number;
    trend: number;
    completed: number;
  };
  errorRate: {
    current: number;
    trend: number;
    total: number;
  };
  qualityScore: {
    current: number;
    average: number;
    trend: number;
  };
  efficiency: {
    current: number;
    average: number;
    trend: number;
  };
  realTime: {
    activeInspections: number;
    currentThroughput: number;
    recentErrors: number;
  };
  trends: {
    inspectionDuration: number;
    throughput: number;
    errorRate: number;
    qualityScore: number;
    efficiency: number;
  };
  performance: string;
}

interface OperatorMetrics {
  operatorId: string;
  timePeriod: string;
  timestamp: string;
  totalInspections: number;
  averageDuration: number;
  successRate: number;
  errorRate: number;
  qualityScore: number;
  efficiency: number;
  performance: string;
  trends: {
    inspectionDuration: number;
    successRate: number;
    errorRate: number;
    qualityScore: number;
    efficiency: number;
  };
}

const TIME_PERIODS = [
  { value: 'REAL_TIME', label: 'Real-time (5min)' },
  { value: 'HOURLY', label: 'Hourly' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' }
];

const PERFORMANCE_LEVELS = {
  EXCELLENT: { color: 'text-green-600', bg: 'bg-green-100', label: 'Excellent' },
  GOOD: { color: 'text-blue-600', bg: 'bg-blue-100', label: 'Good' },
  AVERAGE: { color: 'text-yellow-600', bg: 'bg-yellow-100', label: 'Average' },
  POOR: { color: 'text-orange-600', bg: 'bg-orange-100', label: 'Poor' },
  CRITICAL: { color: 'text-red-600', bg: 'bg-red-100', label: 'Critical' }
};

const MetricCard: React.FC<{
  title: string;
  value: string | number;
  trend?: number;
  icon: React.ReactNode;
  color?: string;
  subtitle?: string;
  onClick?: () => void;
}> = ({ title, value, trend, icon, color = 'text-gray-600', subtitle, onClick }) => {
  const getTrendIcon = () => {
    if (!trend) return null;
    return trend > 0 ? (
      <TrendingUp className="h-4 w-4 text-green-500" />
    ) : (
      <TrendingDown className="h-4 w-4 text-red-500" />
    );
  };

  const getTrendColor = () => {
    if (!trend) return 'text-gray-500';
    return trend > 0 ? 'text-green-500' : 'text-red-500';
  };

  return (
    <div 
      className={`p-4 bg-white rounded-lg border border-gray-200 hover:shadow-md transition-shadow ${
        onClick ? 'cursor-pointer' : ''
      }`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-medium text-gray-600">{title}</h3>
        <div className={`p-2 rounded-lg ${color}`}>
          {icon}
        </div>
      </div>
      
      <div className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-bold text-gray-900">{value}</div>
          {subtitle && (
            <div className="text-sm text-gray-500">{subtitle}</div>
          )}
        </div>
        
        {trend !== undefined && (
          <div className={`flex items-center space-x-1 ${getTrendColor()}`}>
            {getTrendIcon()}
            <span className="text-sm font-medium">
              {Math.abs(trend).toFixed(1)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

const StationPerformanceDashboard: React.FC<StationPerformanceDashboardProps> = ({
  stationId,
  line,
  onStationSelect,
  className = ''
}) => {
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [operatorMetrics, setOperatorMetrics] = useState<OperatorMetrics[]>([]);
  const [timePeriod, setTimePeriod] = useState('REAL_TIME');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [showHistorical, setShowHistorical] = useState(false);

  // Load performance metrics
  const loadMetrics = useCallback(async () => {
    if (!stationId) return;
    
    setIsLoading(true);
    setError(null);

    try {
      const stationMetrics = await stationPerformanceService.getStationMetrics(stationId, timePeriod);
      setMetrics(stationMetrics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load metrics');
    } finally {
      setIsLoading(false);
    }
  }, [stationId, timePeriod]);

  // Load operator metrics
  const loadOperatorMetrics = useCallback(async () => {
    if (!stationId) return;
    
    try {
      const operators = await stationPerformanceService.getStationOperators(stationId);
      const operatorMetricsPromises = operators.map(operatorId => 
        stationPerformanceService.getOperatorMetrics(operatorId, timePeriod)
      );
      const operatorMetricsData = await Promise.all(operatorMetricsPromises);
      setOperatorMetrics(operatorMetricsData);
    } catch (err) {
      console.error('Failed to load operator metrics:', err);
    }
  }, [stationId, timePeriod]);

  // Load metrics on mount and when dependencies change
  useEffect(() => {
    loadMetrics();
    loadOperatorMetrics();
  }, [loadMetrics, loadOperatorMetrics]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      loadMetrics();
      loadOperatorMetrics();
    }, 30000);

    return () => clearInterval(interval);
  }, [autoRefresh, loadMetrics, loadOperatorMetrics]);

  // Format duration
  const formatDuration = (seconds: number) => {
    if (seconds < 60) {
      return `${Math.round(seconds)}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.round(seconds % 60);
    return `${minutes}m ${remainingSeconds}s`;
  };

  // Format percentage
  const formatPercentage = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  // Get performance level styling
  const getPerformanceLevel = (level: string) => {
    return PERFORMANCE_LEVELS[level as keyof typeof PERFORMANCE_LEVELS] || PERFORMANCE_LEVELS.AVERAGE;
  };

  // Export metrics data
  const exportMetrics = useCallback(async () => {
    if (!metrics) return;
    
    try {
      const data = {
        stationId: metrics.stationId,
        timePeriod: metrics.timePeriod,
        timestamp: metrics.timestamp,
        metrics: {
          inspectionDuration: metrics.inspectionDuration,
          throughput: metrics.throughput,
          errorRate: metrics.errorRate,
          qualityScore: metrics.qualityScore,
          efficiency: metrics.efficiency,
          performance: metrics.performance
        },
        operatorMetrics: operatorMetrics
      };

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `station-performance-${metrics.stationId}-${timePeriod}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError('Failed to export metrics');
    }
  }, [metrics, operatorMetrics, timePeriod]);

  if (!stationId) {
    return (
      <div className={`p-8 text-center text-gray-500 ${className}`}>
        <Activity className="h-12 w-12 mx-auto mb-4 text-gray-400" />
        <h3 className="text-lg font-medium mb-2">No Station Selected</h3>
        <p>Select a station to view performance metrics</p>
      </div>
    );
  }

  return (
    <div className={`station-performance-dashboard ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-3">
          <Activity className="h-6 w-6 text-blue-600" />
          <div>
            <h2 className="text-xl font-semibold text-gray-900">
              Performance Dashboard
            </h2>
            <p className="text-sm text-gray-600">
              {stationId} • {line} • {timePeriod.replace('_', ' ').toLowerCase()}
            </p>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`p-2 rounded-lg transition-colors ${
              autoRefresh 
                ? 'bg-green-100 text-green-600' 
                : 'bg-gray-100 text-gray-600'
            }`}
            title={autoRefresh ? 'Auto-refresh enabled' : 'Auto-refresh disabled'}
          >
            {autoRefresh ? <RefreshCw className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          </button>
          
          <button
            onClick={loadMetrics}
            disabled={isLoading}
            className="p-2 text-gray-500 hover:text-gray-700 disabled:opacity-50"
            title="Refresh metrics"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          
          <button
            onClick={exportMetrics}
            className="p-2 text-gray-500 hover:text-gray-700"
            title="Export metrics"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="mb-6 flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <select
            value={timePeriod}
            onChange={(e) => setTimePeriod(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            {TIME_PERIODS.map(period => (
              <option key={period.value} value={period.value}>
                {period.label}
              </option>
            ))}
          </select>
        </div>
        
        <div className="flex space-x-2">
          <button
            onClick={() => setShowHistorical(!showHistorical)}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
              showHistorical
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {showHistorical ? <EyeOff className="h-4 w-4 mr-2" /> : <Eye className="h-4 w-4 mr-2" />}
            {showHistorical ? 'Hide' : 'Show'} Historical
          </button>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="h-4 w-4 text-red-500" />
            <span className="text-sm text-red-700">{error}</span>
            <button
              onClick={() => setError(null)}
              className="ml-auto text-red-400 hover:text-red-600"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-8">
          <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
          <span className="ml-2 text-gray-600">Loading metrics...</span>
        </div>
      )}

      {/* Metrics Grid */}
      {metrics && !isLoading && (
        <div className="space-y-6">
          {/* Performance Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              title="Inspection Duration"
              value={formatDuration(metrics.inspectionDuration.current)}
              trend={metrics.trends.inspectionDuration}
              icon={<Clock className="h-5 w-5" />}
              subtitle={`Avg: ${formatDuration(metrics.inspectionDuration.average)}`}
            />
            
            <MetricCard
              title="Throughput"
              value={`${metrics.throughput.current.toFixed(1)}/hr`}
              trend={metrics.trends.throughput}
              icon={<TrendingUp className="h-5 w-5" />}
              subtitle={`${metrics.throughput.completed} completed`}
            />
            
            <MetricCard
              title="Error Rate"
              value={formatPercentage(metrics.errorRate.current)}
              trend={metrics.trends.errorRate}
              icon={<AlertTriangle className="h-5 w-5" />}
              color="text-red-600"
              subtitle={`${metrics.errorRate.total} errors`}
            />
            
            <MetricCard
              title="Quality Score"
              value={formatPercentage(metrics.qualityScore.current)}
              trend={metrics.trends.qualityScore}
              icon={<CheckCircle className="h-5 w-5" />}
              color="text-green-600"
              subtitle={`Avg: ${formatPercentage(metrics.qualityScore.average)}`}
            />
          </div>

          {/* Performance Level */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Performance Level</h3>
            <div className="flex items-center space-x-4">
              <div className={`px-4 py-2 rounded-lg ${getPerformanceLevel(metrics.performance).bg}`}>
                <span className={`text-lg font-bold ${getPerformanceLevel(metrics.performance).color}`}>
                  {getPerformanceLevel(metrics.performance).label}
                </span>
              </div>
              <div className="text-sm text-gray-600">
                Based on quality score, error rate, and efficiency metrics
              </div>
            </div>
          </div>

          {/* Real-time Status */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Real-time Status</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">
                  {metrics.realTime.activeInspections}
                </div>
                <div className="text-sm text-gray-600">Active Inspections</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {metrics.realTime.currentThroughput.toFixed(1)}
                </div>
                <div className="text-sm text-gray-600">Current Throughput/hr</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600">
                  {metrics.realTime.recentErrors}
                </div>
                <div className="text-sm text-gray-600">Recent Errors</div>
              </div>
            </div>
          </div>

          {/* Operator Performance */}
          {operatorMetrics.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Operator Performance</h3>
              <div className="space-y-4">
                {operatorMetrics.map(operator => (
                  <div key={operator.operatorId} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <Users className="h-5 w-5 text-gray-400" />
                      <div>
                        <div className="font-medium text-gray-900">{operator.operatorId}</div>
                        <div className="text-sm text-gray-600">
                          {operator.totalInspections} inspections • {formatDuration(operator.averageDuration)} avg
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-4">
                      <div className="text-center">
                        <div className="text-sm font-medium text-gray-900">
                          {formatPercentage(operator.successRate)}
                        </div>
                        <div className="text-xs text-gray-600">Success Rate</div>
                      </div>
                      <div className="text-center">
                        <div className="text-sm font-medium text-gray-900">
                          {formatPercentage(operator.qualityScore)}
                        </div>
                        <div className="text-xs text-gray-600">Quality</div>
                      </div>
                      <div className={`px-2 py-1 rounded text-xs font-medium ${
                        getPerformanceLevel(operator.performance).bg
                      }`}>
                        <span className={getPerformanceLevel(operator.performance).color}>
                          {getPerformanceLevel(operator.performance).label}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Historical Data */}
          {showHistorical && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Historical Trends</h3>
              <div className="text-center text-gray-500 py-8">
                <BarChart3 className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                <p>Historical data visualization would be implemented here</p>
                <p className="text-sm">Charts and graphs showing trends over time</p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default StationPerformanceDashboard;
