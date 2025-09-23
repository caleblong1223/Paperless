/**
 * Station 4 Analytics Service
 * Handles analytics data retrieval and report generation
 */

import { logger } from '../utils/logger';
import { apiClient } from './apiClient';

export interface AnalyticsData {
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

export interface ReportData {
  reportType: string;
  timeRange: string;
  data: any;
  generatedAt: string;
  stationId: string;
}

class Station4AnalyticsService {
  private baseUrl = '/api/v1/station4';

  /**
   * Get analytics data for Station 4
   */
  async getAnalyticsData(stationId: string, timeRange: string): Promise<AnalyticsData> {
    try {
      logger.info('Fetching analytics data', { stationId, timeRange });

      const response = await apiClient.get(`${this.baseUrl}/analytics`, {
        params: { stationId, timeRange }
      });

      if (!response.data.success) {
        throw new Error(response.data.message || 'Failed to fetch analytics data');
      }

      logger.info('Analytics data fetched successfully', { stationId, timeRange });
      return response.data.data;
    } catch (error) {
      logger.error('Error fetching analytics data', { error: error.message, stationId, timeRange });
      
      // Return mock data for development
      return this.getMockAnalyticsData(timeRange);
    }
  }

  /**
   * Get quality metrics
   */
  async getQualityMetrics(stationId: string, timeRange: string): Promise<any> {
    try {
      logger.info('Fetching quality metrics', { stationId, timeRange });

      const response = await apiClient.get(`${this.baseUrl}/quality-metrics`, {
        params: { stationId, timeRange }
      });

      if (!response.data.success) {
        throw new Error(response.data.message || 'Failed to fetch quality metrics');
      }

      logger.info('Quality metrics fetched successfully', { stationId, timeRange });
      return response.data.data;
    } catch (error) {
      logger.error('Error fetching quality metrics', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Get performance analytics
   */
  async getPerformanceAnalytics(stationId: string, timeRange: string): Promise<any> {
    try {
      logger.info('Fetching performance analytics', { stationId, timeRange });

      const response = await apiClient.get(`${this.baseUrl}/performance-analytics`, {
        params: { stationId, timeRange }
      });

      if (!response.data.success) {
        throw new Error(response.data.message || 'Failed to fetch performance analytics');
      }

      logger.info('Performance analytics fetched successfully', { stationId, timeRange });
      return response.data.data;
    } catch (error) {
      logger.error('Error fetching performance analytics', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Generate and export report
   */
  async exportReport(reportType: string, timeRange: string): Promise<void> {
    try {
      logger.info('Exporting report', { reportType, timeRange });

      const response = await apiClient.post(`${this.baseUrl}/export-data`, {
        reportType,
        timeRange,
        format: 'pdf'
      }, {
        responseType: 'blob'
      });

      // Create download link
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `station4-${reportType}-report-${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      logger.info('Report exported successfully', { reportType, timeRange });
    } catch (error) {
      logger.error('Error exporting report', { error: error.message, reportType, timeRange });
      throw error;
    }
  }

  /**
   * Get statistical process control data
   */
  async getSPCData(stationId: string, metric: string, timeRange: string): Promise<any> {
    try {
      logger.info('Fetching SPC data', { stationId, metric, timeRange });

      const response = await apiClient.get(`${this.baseUrl}/spc-data`, {
        params: { stationId, metric, timeRange }
      });

      if (!response.data.success) {
        throw new Error(response.data.message || 'Failed to fetch SPC data');
      }

      logger.info('SPC data fetched successfully', { stationId, metric, timeRange });
      return response.data.data;
    } catch (error) {
      logger.error('Error fetching SPC data', { error: error.message, stationId, metric, timeRange });
      throw error;
    }
  }

  /**
   * Get predictive analytics data
   */
  async getPredictiveAnalytics(stationId: string, timeRange: string): Promise<any> {
    try {
      logger.info('Fetching predictive analytics', { stationId, timeRange });

      const response = await apiClient.get(`${this.baseUrl}/predictive-analytics`, {
        params: { stationId, timeRange }
      });

      if (!response.data.success) {
        throw new Error(response.data.message || 'Failed to fetch predictive analytics');
      }

      logger.info('Predictive analytics fetched successfully', { stationId, timeRange });
      return response.data.data;
    } catch (error) {
      logger.error('Error fetching predictive analytics', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Get mock analytics data for development
   */
  private getMockAnalyticsData(timeRange: string): AnalyticsData {
    const baseMultiplier = timeRange === 'today' ? 1 : timeRange === 'week' ? 7 : timeRange === 'month' ? 30 : 90;
    
    return {
      productionMetrics: {
        totalPanels: Math.floor(Math.random() * 100 * baseMultiplier) + 50 * baseMultiplier,
        completedToday: Math.floor(Math.random() * 20 * (timeRange === 'today' ? 1 : 0.1)) + 10,
        averageCycleTime: Math.floor(Math.random() * 30) + 15,
        efficiencyRate: Math.floor(Math.random() * 20) + 80
      },
      qualityTrends: {
        passRate: Math.floor(Math.random() * 10) + 90,
        defectRate: Math.floor(Math.random() * 5) + 2,
        trend: Math.random() > 0.5 ? 'up' : Math.random() > 0.5 ? 'down' : 'stable',
        weeklyData: Array.from({ length: 7 }, (_, i) => ({
          date: new Date(Date.now() - (6 - i) * 24 * 60 * 60 * 1000).toISOString(),
          passRate: Math.floor(Math.random() * 10) + 90,
          defectRate: Math.floor(Math.random() * 5) + 2
        }))
      },
      defectAnalysis: {
        totalDefects: Math.floor(Math.random() * 20) + 5,
        defectTypes: [
          { type: 'Cell Cracks', count: Math.floor(Math.random() * 10) + 2, percentage: 0 },
          { type: 'Hot Spots', count: Math.floor(Math.random() * 8) + 1, percentage: 0 },
          { type: 'Delamination', count: Math.floor(Math.random() * 6) + 1, percentage: 0 },
          { type: 'Busbar Issues', count: Math.floor(Math.random() * 4) + 1, percentage: 0 }
        ].map(defect => ({
          ...defect,
          percentage: Math.floor((defect.count / 20) * 100)
        }))
      },
      performanceAnalytics: {
        averageWattage: Math.floor(Math.random() * 50) + 400,
        averageVmp: Math.floor(Math.random() * 10) + 35,
        averageImp: Math.floor(Math.random() * 5) + 10,
        efficiencyDistribution: [
          { range: '>20%', count: Math.floor(Math.random() * 20) + 10 },
          { range: '18-20%', count: Math.floor(Math.random() * 30) + 20 },
          { range: '16-18%', count: Math.floor(Math.random() * 25) + 15 },
          { range: '<16%', count: Math.floor(Math.random() * 10) + 5 }
        ]
      }
    };
  }
}

export const station4AnalyticsService = new Station4AnalyticsService();
