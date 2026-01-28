/**
 * Performance Monitoring Service
 * Frontend service for performance monitoring API integration
 */

import { apiClient } from './apiClient';

export interface PerformanceDashboardData {
  overview: {
    status: string;
    uptime: string;
    lastUpdated: string;
  };
  metrics: Record<string, any>;
  alerts: PerformanceAlert[];
  trends: PerformanceTrend[];
  recommendations: PerformanceRecommendation[];
}

export interface PerformanceAlert {
  id: string;
  name: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  metricData: any;
  timestamp: string;
  action: string;
  status: 'active' | 'acknowledged' | 'resolved';
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface PerformanceTrend {
  timestamp: string;
  metricName: string;
  avgValue: number;
  maxValue: number;
  minValue: number;
  count: number;
}

export interface PerformanceRecommendation {
  id: string;
  recommendationId: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  estimatedImpact: string;
  status: 'pending' | 'in_progress' | 'completed' | 'dismissed';
  implementationNotes?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PerformanceMetric {
  metricName: string;
  currentValue: number;
  averageValue: number;
  maxValue: number;
  minValue: number;
  count: number;
  threshold: number;
  additionalData: any;
  timestamp: string;
}

export interface EquipmentUtilization {
  equipmentName: string;
  avgUtilization: number;
  maxUtilization: number;
  minUtilization: number;
  totalActiveTime: number;
  totalTime: number;
  stationId?: number;
  measurements: number;
}

export interface PerformanceMetrics {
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

export interface K6TrendEntry {
  scenario: string;
  file: string;
  recordedAt: string;
  metrics: {
    successPercent: string;
    p95LatencyMs: string;
    avgLatencyMs: string;
    iterations: number | string;
    thresholdBreaches: Array<{ metric: string; thresholds: string[] }>;
  };
}

export interface K6TrendScenario {
  latest: K6TrendEntry | null;
  history: K6TrendEntry[];
  totalRuns: number;
}

export interface K6TrendSummary {
  generatedAt: string | null;
  scenarios: Record<string, K6TrendScenario>;
  available: boolean;
  missingScenario?: string;
  cacheUnavailable?: boolean;
}

// Re-export types for easier importing
export type { K6TrendScenario, K6TrendSummary, K6TrendEntry };

class PerformanceMonitoringService {
  private baseUrl = '/api/v1/performance-monitoring';

  /**
   * Get performance dashboard data
   */
  async getDashboard(timeRange: string = '24h'): Promise<PerformanceDashboardData> {
    const response = await apiClient.get(`${this.baseUrl}/dashboard`, {
      params: { timeRange }
    });
    return response.data.data;
  }

  /**
   * Get performance metrics
   */
  async getMetrics(timeRange: string = '1h', metricName?: string): Promise<PerformanceMetric[]> {
    const response = await apiClient.get(`${this.baseUrl}/metrics`, {
      params: { timeRange, metricName }
    });
    return response.data.data;
  }

  /**
   * Update performance metrics
   */
  async updateMetrics(metricName: string, value: number, additionalData: any = {}): Promise<void> {
    await apiClient.post(`${this.baseUrl}/metrics`, {
      metricName,
      value,
      additionalData
    });
  }

  /**
   * Get performance alerts
   */
  async getAlerts(params: {
    status?: string;
    severity?: string;
    limit?: number;
  } = {}): Promise<PerformanceAlert[]> {
    const response = await apiClient.get(`${this.baseUrl}/alerts`, {
      params
    });
    return response.data.data;
  }

  /**
   * Acknowledge alert
   */
  async acknowledgeAlert(alertId: string, userId: string, notes?: string): Promise<void> {
    await apiClient.put(`${this.baseUrl}/alerts/${alertId}/acknowledge`, {
      userId,
      notes
    });
  }

  /**
   * Resolve alert
   */
  async resolveAlert(alertId: string, userId: string, notes?: string): Promise<void> {
    await apiClient.put(`${this.baseUrl}/alerts/${alertId}/resolve`, {
      userId,
      notes
    });
  }

  /**
   * Get performance trends
   */
  async getTrends(timeRange: string = '7d', metricName?: string): Promise<PerformanceTrend[]> {
    const response = await apiClient.get(`${this.baseUrl}/trends`, {
      params: { timeRange, metricName }
    });
    return response.data.data;
  }

  /**
   * Get optimization recommendations
   */
  async getRecommendations(params: {
    status?: string;
    priority?: string;
  } = {}): Promise<PerformanceRecommendation[]> {
    const response = await apiClient.get(`${this.baseUrl}/recommendations`, {
      params
    });
    return response.data.data;
  }

  /**
   * Update recommendation
   */
  async updateRecommendation(recommendationId: string, updateData: {
    status: string;
    implementationNotes?: string;
    updatedBy?: string;
  }): Promise<void> {
    await apiClient.put(`${this.baseUrl}/recommendations/${recommendationId}`, updateData);
  }

  /**
   * Get equipment utilization data
   */
  async getEquipmentUtilization(params: {
    stationId?: number;
    timeRange?: string;
  } = {}): Promise<EquipmentUtilization[]> {
    const response = await apiClient.get(`${this.baseUrl}/equipment-utilization`, {
      params
    });
    return response.data.data;
  }

  /**
   * Get system health score
   */
  async getHealthScore(): Promise<number> {
    const response = await apiClient.get(`${this.baseUrl}/health-score`);
    return response.data.data.healthScore;
  }

  async getK6Trends(params: { scenario?: string; limit?: number } = {}): Promise<K6TrendSummary> {
    try {
      const response = await apiClient.get(`/api/v1/performance/k6/trends`, {
        params
      });
      
      // Handle empty or invalid responses gracefully
      if (!response || !response.data) {
        return {
          available: false,
          generatedAt: new Date().toISOString(),
          scenarios: {}
        };
      }
      
      // Handle both response.data.data and response.data structures
      const data = response.data.data || response.data;
      
      if (!data || typeof data !== 'object') {
        return {
          available: false,
          generatedAt: new Date().toISOString(),
          scenarios: {}
        };
      }
      
      return data;
    } catch (error: any) {
      // Handle JSON parse errors or network errors
      console.warn('Failed to fetch k6 trends:', error);
      return {
        available: false,
        generatedAt: new Date().toISOString(),
        scenarios: {}
      };
    }
  }

  /**
   * Trigger performance data cleanup
   */
  async triggerCleanup(): Promise<void> {
    await apiClient.post(`${this.baseUrl}/cleanup`);
  }

  /**
   * Transform metrics data to the expected format
   */
  transformMetricsData(metrics: PerformanceMetric[]): PerformanceMetrics {
    const metricsMap = new Map();
    
    metrics.forEach(metric => {
      metricsMap.set(metric.metricName, {
        current: metric.currentValue,
        average: metric.averageValue,
        max: metric.maxValue,
        min: metric.minValue,
        threshold: metric.threshold
      });
    });

    return {
      responseTime: metricsMap.get('response_time') || { current: 0, average: 0, max: 0, min: 0, threshold: 500 },
      throughput: metricsMap.get('throughput') || { current: 0, average: 0, threshold: 100 },
      errorRate: metricsMap.get('error_rate') || { current: 0, average: 0, threshold: 0.05 },
      equipmentUtilization: {
        highPotTester: metricsMap.get('equipment_utilization')?.high_pot_tester || 0,
        elTestEquipment: metricsMap.get('equipment_utilization')?.el_test_equipment || 0,
        stickerPrinter: metricsMap.get('equipment_utilization')?.sticker_printer || 0
      }
    };
  }

  /**
   * Get real-time metrics (for WebSocket integration)
   */
  async getRealTimeMetrics(): Promise<PerformanceMetric[]> {
    return this.getMetrics('1h');
  }

  /**
   * Get critical alerts only
   */
  async getCriticalAlerts(): Promise<PerformanceAlert[]> {
    return this.getAlerts({ status: 'active', severity: 'critical' });
  }

  /**
   * Get high priority recommendations
   */
  async getHighPriorityRecommendations(): Promise<PerformanceRecommendation[]> {
    return this.getRecommendations({ status: 'pending', priority: 'high' });
  }

  /**
   * Get system status summary
   */
  async getSystemStatus(): Promise<{
    healthScore: number;
    activeAlerts: number;
    criticalAlerts: number;
    pendingRecommendations: number;
    highPriorityRecommendations: number;
  }> {
    const [healthScore, alerts, recommendations] = await Promise.all([
      this.getHealthScore(),
      this.getAlerts({ status: 'active' }),
      this.getRecommendations({ status: 'pending' })
    ]);

    return {
      healthScore,
      activeAlerts: alerts.length,
      criticalAlerts: alerts.filter(a => a.severity === 'critical').length,
      pendingRecommendations: recommendations.length,
      highPriorityRecommendations: recommendations.filter(r => r.priority === 'high' || r.priority === 'critical').length
    };
  }
}

export const performanceMonitoringService = new PerformanceMonitoringService();
