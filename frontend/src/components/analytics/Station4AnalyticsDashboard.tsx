/**
 * Station 4 Analytics Dashboard
 * Comprehensive analytics and reporting interface for Station 4
 */

import React, { useState, useEffect } from 'react';
import { 
  ChartBarIcon, 
  DocumentTextIcon, 
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  TrendingUpIcon,
  TrendingDownIcon
} from '@heroicons/react/24/outline';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { StatusIndicator } from '../common/StatusIndicator';
import { logger } from '../../utils/logger';
import { station4AnalyticsService } from '../../services/station4AnalyticsService';

interface AnalyticsData {
  productionMetrics: {
    totalPanels: number;
    completedToday: number;
    averageCycleTime: number;
    efficiencyRate: number;
  };
  qualityTrends: {
    passRate: number;
    defectRate: number;
    trend: 'up' | 'down' | 'stable';
    weeklyData: Array<{
      date: string;
      passRate: number;
      defectRate: number;
    }>;
  };
  defectAnalysis: {
    totalDefects: number;
    defectTypes: Array<{
      type: string;
      count: number;
      percentage: number;
    }>;
  };
  performanceAnalytics: {
    averageWattage: number;
    averageVmp: number;
    averageImp: number;
    efficiencyDistribution: Array<{
      range: string;
      count: number;
    }>;
  };
}

interface Station4AnalyticsDashboardProps {
  stationId: string;
  onExportReport?: (reportType: string) => void;
}

export const Station4AnalyticsDashboard: React.FC<Station4AnalyticsDashboardProps> = ({
  stationId,
  onExportReport
}) => {
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTimeRange, setSelectedTimeRange] = useState<'today' | 'week' | 'month' | 'quarter'>('week');
  const [selectedReportType, setSelectedReportType] = useState<string>('summary');

  // Load analytics data
  useEffect(() => {
    loadAnalyticsData();
  }, [stationId, selectedTimeRange]);

  const loadAnalyticsData = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const data = await station4AnalyticsService.getAnalyticsData(stationId, selectedTimeRange);
      setAnalyticsData(data);
      
      logger.info('Analytics data loaded successfully', { stationId, timeRange: selectedTimeRange });
    } catch (error) {
      logger.error('Error loading analytics data', { error: error.message, stationId });
      setError('Failed to load analytics data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportReport = async () => {
    try {
      await station4AnalyticsService.exportReport(selectedReportType, selectedTimeRange);
      onExportReport?.(selectedReportType);
      logger.info('Report exported successfully', { reportType: selectedReportType });
    } catch (error) {
      logger.error('Error exporting report', { error: error.message });
      setError('Failed to export report');
    }
  };

  const getTrendIcon = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up':
        return <TrendingUpIcon className="h-5 w-5 text-green-500" />;
      case 'down':
        return <TrendingDownIcon className="h-5 w-5 text-red-500" />;
      default:
        return <div className="h-5 w-5" />;
    }
  };

  const getTrendColor = (trend: 'up' | 'down' | 'stable') => {
    switch (trend) {
      case 'up':
        return 'text-green-600';
      case 'down':
        return 'text-red-600';
      default:
        return 'text-gray-600';
    }
  };

  if (isLoading) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-3 text-gray-600">Loading analytics data...</span>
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
            <h3 className="text-lg font-medium">Error Loading Analytics</h3>
            <p className="text-red-600">{error}</p>
            <Button onClick={loadAnalyticsData} variant="outline" className="mt-3">
              Retry
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  if (!analyticsData) {
    return (
      <Card className="p-6">
        <div className="text-center text-gray-500">
          <ChartBarIcon className="h-12 w-12 mx-auto mb-3" />
          <p>No analytics data available</p>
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
            <h1 className="text-2xl font-bold text-gray-900">Station 4 Analytics Dashboard</h1>
            <p className="text-gray-600 mt-1">Production metrics, quality trends, and performance analytics</p>
          </div>
          <div className="flex items-center space-x-4">
            <select
              value={selectedTimeRange}
              onChange={(e) => setSelectedTimeRange(e.target.value as any)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="quarter">This Quarter</option>
            </select>
            <Button onClick={loadAnalyticsData} variant="outline">
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Production Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="p-6">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <ChartBarIcon className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Panels</p>
              <p className="text-2xl font-bold text-gray-900">{analyticsData.productionMetrics.totalPanels}</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <CheckCircleIcon className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Completed Today</p>
              <p className="text-2xl font-bold text-gray-900">{analyticsData.productionMetrics.completedToday}</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center">
            <div className="p-2 bg-yellow-100 rounded-lg">
              <ClockIcon className="h-6 w-6 text-yellow-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Avg Cycle Time</p>
              <p className="text-2xl font-bold text-gray-900">{analyticsData.productionMetrics.averageCycleTime}m</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center">
            <div className="p-2 bg-purple-100 rounded-lg">
              <TrendingUpIcon className="h-6 w-6 text-purple-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Efficiency Rate</p>
              <p className="text-2xl font-bold text-gray-900">{analyticsData.productionMetrics.efficiencyRate}%</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Quality Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-medium text-gray-900">Quality Trends</h3>
            <div className="flex items-center space-x-2">
              {getTrendIcon(analyticsData.qualityTrends.trend)}
              <span className={`text-sm font-medium ${getTrendColor(analyticsData.qualityTrends.trend)}`}>
                {analyticsData.qualityTrends.trend.toUpperCase()}
              </span>
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <p className="text-3xl font-bold text-green-600">{analyticsData.qualityTrends.passRate}%</p>
              <p className="text-sm text-gray-600">Pass Rate</p>
            </div>
            <div className="text-center">
              <p className="text-3xl font-bold text-red-600">{analyticsData.qualityTrends.defectRate}%</p>
              <p className="text-sm text-gray-600">Defect Rate</p>
            </div>
          </div>

          {/* Simple trend visualization */}
          <div className="mt-4">
            <div className="flex items-end space-x-1 h-16">
              {analyticsData.qualityTrends.weeklyData.map((data, index) => (
                <div key={index} className="flex-1 flex flex-col items-center">
                  <div 
                    className="w-full bg-green-200 rounded-t"
                    style={{ height: `${(data.passRate / 100) * 48}px` }}
                  ></div>
                  <div className="text-xs text-gray-500 mt-1">
                    {new Date(data.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Defect Analysis</h3>
          
          <div className="space-y-3">
            {analyticsData.defectAnalysis.defectTypes.map((defect, index) => (
              <div key={index} className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-700">{defect.type}</span>
                <div className="flex items-center space-x-2">
                  <div className="w-24 bg-gray-200 rounded-full h-2">
                    <div 
                      className="bg-red-500 h-2 rounded-full"
                      style={{ width: `${defect.percentage}%` }}
                    ></div>
                  </div>
                  <span className="text-sm text-gray-600 w-12 text-right">{defect.count}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-gray-200">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Total Defects:</span>
              <span className="font-medium text-gray-900">{analyticsData.defectAnalysis.totalDefects}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Performance Analytics */}
      <Card className="p-6">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Performance Analytics</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center">
            <p className="text-2xl font-bold text-blue-600">{analyticsData.performanceAnalytics.averageWattage}W</p>
            <p className="text-sm text-gray-600">Average Wattage</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-green-600">{analyticsData.performanceAnalytics.averageVmp}V</p>
            <p className="text-sm text-gray-600">Average Vmp</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-purple-600">{analyticsData.performanceAnalytics.averageImp}A</p>
            <p className="text-sm text-gray-600">Average Imp</p>
          </div>
        </div>

        {/* Efficiency Distribution */}
        <div className="mt-6">
          <h4 className="text-md font-medium text-gray-900 mb-3">Efficiency Distribution</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {analyticsData.performanceAnalytics.efficiencyDistribution.map((range, index) => (
              <div key={index} className="text-center">
                <div className="w-16 h-16 mx-auto bg-gradient-to-br from-blue-100 to-blue-200 rounded-full flex items-center justify-center mb-2">
                  <span className="text-lg font-bold text-blue-600">{range.count}</span>
                </div>
                <p className="text-sm text-gray-600">{range.range}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Report Generation */}
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-medium text-gray-900">Generate Reports</h3>
            <p className="text-sm text-gray-600">Export detailed analytics and quality reports</p>
          </div>
          <div className="flex items-center space-x-4">
            <select
              value={selectedReportType}
              onChange={(e) => setSelectedReportType(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="summary">Summary Report</option>
              <option value="quality">Quality Analysis</option>
              <option value="performance">Performance Report</option>
              <option value="defects">Defect Analysis</option>
              <option value="trends">Trend Analysis</option>
            </select>
            <Button onClick={handleExportReport} className="flex items-center">
              <DocumentTextIcon className="h-5 w-5 mr-2" />
              Export Report
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default Station4AnalyticsDashboard;
