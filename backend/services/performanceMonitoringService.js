/**
 * Performance Monitoring Service
 * Real-time monitoring and optimization for Station 4 operations
 */

import databaseManager from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';
import { ManufacturingError } from '../utils/errorHandling.js';

class PerformanceMonitoringService {
  constructor() {
    this.metrics = new Map();
    this.alerts = new Map();
      this.initializeMetrics();
    this.initializeAlerts();
  }

  /**
   * Initialize performance metrics
   */
  initializeMetrics() {
    this.metrics.set('response_time', {
      current: 0,
      average: 0,
      max: 0,
      min: Infinity,
      count: 0,
      threshold: 500 // ms
    });

    this.metrics.set('throughput', {
      current: 0,
      average: 0,
      count: 0,
      threshold: 100 // panels/hour
    });

    this.metrics.set('error_rate', {
      current: 0,
      average: 0,
      count: 0,
      threshold: 0.05 // 5%
    });

    this.metrics.set('equipment_utilization', {
      high_pot_tester: 0,
      el_test_equipment: 0,
      sticker_printer: 0,
      threshold: 0.85 // 85%
    });
  }

  /**
   * Initialize alert rules
   */
  initializeAlerts() {
    this.alerts.set('high_response_time', {
      condition: (metric) => metric.current > metric.threshold,
      severity: 'warning',
      message: 'Response time exceeds threshold',
      action: 'optimize_queries'
    });

    this.alerts.set('low_throughput', {
      condition: (metric) => metric.current < metric.threshold * 0.5,
      severity: 'critical',
      message: 'Throughput significantly below target',
      action: 'investigate_bottleneck'
    });

    this.alerts.set('high_error_rate', {
      condition: (metric) => metric.current > metric.threshold,
      severity: 'critical',
      message: 'Error rate exceeds acceptable threshold',
      action: 'investigate_errors'
    });
  }

  /**
   * Update performance metrics
   */
  async updateMetrics(metricName, value, additionalData = {}) {
    try {
      const metric = this.metrics.get(metricName);
      if (!metric) {
        throw new ManufacturingError(`Unknown metric: ${metricName}`, 'VALIDATION_ERROR');
      }

      // Update metric values
      metric.current = value;
      metric.count++;
      
      // Update averages
      if (metric.average === 0) {
        metric.average = value;
      } else {
        metric.average = (metric.average * (metric.count - 1) + value) / metric.count;
      }

      // Update min/max
      if (value > metric.max) metric.max = value;
      if (value < metric.min) metric.min = value;

      // Update specific metric properties
      Object.assign(metric, additionalData);

      // Check for alerts
      await this.checkAlerts(metricName, metric);

      // Store metrics in database
      await this.storeMetrics(metricName, metric);

      manufacturingLogger.info('Performance metric updated', {
        metric: metricName,
        value,
        additionalData
      });
      
    } catch (error) {
      manufacturingLogger.error('Error updating performance metrics', {
        error: error.message,
        metric: metricName,
        value
      });
      throw error;
    }
  }

  /**
   * Check for alert conditions
   */
  async checkAlerts(metricName, metric) {
    const alertRules = Array.from(this.alerts.entries())
      .filter(([name, rule]) => name.includes(metricName.split('_')[0]));

    for (const [alertName, alert] of alertRules) {
      if (alert.condition(metric)) {
        await this.triggerAlert(alertName, alert, metric);
      }
    }
  }

  /**
   * Trigger alert
   */
  async triggerAlert(alertName, alert, metric) {
    try {
      const alertData = {
        id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        name: alertName,
        severity: alert.severity,
        message: alert.message,
        metric: metric,
        timestamp: new Date().toISOString(),
        action: alert.action,
        status: 'active'
      };

      // Store alert in database
      await databaseManager.query(
        'INSERT INTO performance_alerts (id, name, severity, message, metric_data, timestamp, action, status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
        [
          alertData.id,
          alertData.name,
          alertData.severity,
          alertData.message,
          JSON.stringify(metric),
          alertData.timestamp,
          alertData.action,
          alertData.status
        ]
      );

      manufacturingLogger.warn('Performance alert triggered', alertData);

    } catch (error) {
      manufacturingLogger.error('Error triggering alert', {
        error: error.message,
        alertName,
        metric
      });
    }
  }

  /**
   * Get performance dashboard data
   */
  async getPerformanceDashboard(timeRange = '24h') {
    try {
      const dashboardData = {
        overview: {
          status: await this.getSystemStatus(),
          uptime: await this.getSystemUptime(),
          lastUpdated: new Date().toISOString()
        },
        metrics: Object.fromEntries(this.metrics),
        alerts: await this.getActiveAlerts(),
        trends: await this.getPerformanceTrends(timeRange),
        recommendations: await this.generateRuntimeRecommendations()
      };

      return dashboardData;

    } catch (error) {
      manufacturingLogger.error('Error getting performance dashboard', {
        error: error.message,
        timeRange
      });
      throw error;
    }
  }

  /**
   * Get system status
   */
  async getSystemStatus() {
    const responseTime = this.metrics.get('response_time');
    const errorRate = this.metrics.get('error_rate');
    const throughput = this.metrics.get('throughput');

    let status = 'healthy';
    if (responseTime.current > responseTime.threshold || 
        errorRate.current > errorRate.threshold ||
        throughput.current < throughput.threshold * 0.5) {
      status = 'degraded';
    }
    if (errorRate.current > errorRate.threshold * 2) {
      status = 'critical';
    }

    return status;
  }

  /**
   * Get system uptime
   */
  async getSystemUptime() {
    try {
      const result = await databaseManager.query(
        'SELECT EXTRACT(EPOCH FROM (NOW() - MIN(created_at))) as uptime_seconds FROM performance_metrics'
      );
      
      const uptimeSeconds = result.rows[0]?.uptime_seconds || 0;
      const days = Math.floor(uptimeSeconds / 86400);
      const hours = Math.floor((uptimeSeconds % 86400) / 3600);
      const minutes = Math.floor((uptimeSeconds % 3600) / 60);

      return `${days}d ${hours}h ${minutes}m`;
    } catch (error) {
      return 'Unknown';
    }
  }

  /**
   * Get active alerts
   */
  async getActiveAlerts() {
    try {
      const result = await databaseManager.query(
        'SELECT * FROM performance_alerts WHERE status = $1 ORDER BY timestamp DESC LIMIT 10',
        ['active']
      );

      return result.rows.map(row => ({
        id: row.id,
        name: row.name,
        severity: row.severity,
        message: row.message,
        timestamp: row.timestamp,
        action: row.action
      }));
    } catch (error) {
      manufacturingLogger.error('Error getting active alerts', { error: error.message });
      return [];
    }
  }

  /**
   * Get performance trends
   */
  async getPerformanceTrends(timeRange) {
    try {
      const timeCondition = this.getTimeCondition(timeRange);
      
      const result = await databaseManager.query(`
        SELECT 
          DATE_TRUNC('hour', timestamp) as hour,
          AVG(response_time) as avg_response_time,
          AVG(throughput) as avg_throughput,
          AVG(error_rate) as avg_error_rate
        FROM performance_metrics 
        WHERE timestamp >= $1
        GROUP BY hour
        ORDER BY hour
      `, [timeCondition]);

      return result.rows.map(row => ({
        timestamp: row.hour.toISOString(),
        responseTime: parseFloat(row.avg_response_time || 0),
        throughput: parseFloat(row.avg_throughput || 0),
        errorRate: parseFloat(row.avg_error_rate || 0)
      }));
    } catch (error) {
      manufacturingLogger.error('Error getting performance trends', { error: error.message });
      return [];
    }
  }

  /**
   * Generate runtime optimization recommendations based on in-memory metrics
   */
  async generateRuntimeRecommendations() {
    const recommendations = [];

    const responseMetric = this.metrics.get('response_time');
    // Database optimization
    if (
      responseMetric &&
      (responseMetric.average > 300 || responseMetric.current > responseMetric.threshold)
    ) {
      recommendations.push({
        id: 'response_time_optimization',
        title: 'Database Performance Optimization',
        description: 'Optimize database queries and add missing indexes',
        priority: 'high',
        estimatedImpact: '30-50% improvement in response times'
      });
    }

    const equipmentMetric = this.metrics.get('equipment_utilization');
    // Equipment scheduling
    if (equipmentMetric && equipmentMetric.high_pot_tester > 0.9) {
      recommendations.push({
        id: 'equipment_scheduling',
        title: 'Equipment Scheduling Optimization',
        description: 'Balance workload across equipment',
        priority: 'high',
        estimatedImpact: '20-40% improvement in throughput'
      });
    }

    return recommendations;
  }

  /**
   * Store metrics in database
   */
  async storeMetrics(metricName, metric) {
    try {
      await databaseManager.query(`
        INSERT INTO performance_metrics (
          metric_name, current_value, average_value, max_value, min_value, 
          count, threshold, additional_data, timestamp
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `, [
        metricName,
        metric.current,
        metric.average,
        metric.max,
        metric.min,
        metric.count,
        metric.threshold,
        JSON.stringify(metric),
        new Date().toISOString()
      ]);
    } catch (error) {
      manufacturingLogger.error('Error storing performance metrics', {
        error: error.message,
        metric: metricName
      });
    }
  }

  /**
   * Get metric by name
   */
  async getMetricByName(metricName, timeRange = '1h') {
    try {
      const timeCondition = this.getTimeCondition(timeRange);
      
      const result = await databaseManager.query(`
        SELECT 
          metric_name,
          current_value,
          average_value,
          max_value,
          min_value,
          count,
          threshold,
          additional_data,
          timestamp
        FROM performance_metrics 
        WHERE metric_name = $1 AND timestamp >= $2
        ORDER BY timestamp DESC
      `, [metricName, timeCondition]);

      return result.rows.map(row => ({
        metricName: row.metric_name,
        currentValue: parseFloat(row.current_value),
        averageValue: parseFloat(row.average_value),
        maxValue: parseFloat(row.max_value),
        minValue: parseFloat(row.min_value),
        count: row.count,
        threshold: parseFloat(row.threshold),
        additionalData: row.additional_data,
        timestamp: row.timestamp
      }));
    } catch (error) {
      manufacturingLogger.error('Error getting metric by name', { error: error.message, metricName });
      throw error;
    }
  }

  /**
   * Get all metrics
   */
  async getAllMetrics(timeRange = '1h') {
    try {
      const timeCondition = this.getTimeCondition(timeRange);
      
      const result = await databaseManager.query(`
        SELECT 
          metric_name,
          current_value,
          average_value,
          max_value,
          min_value,
          count,
          threshold,
          additional_data,
          timestamp
        FROM performance_metrics 
        WHERE timestamp >= $1
        ORDER BY metric_name, timestamp DESC
      `, [timeCondition]);

      // Group by metric name and get latest values
      const metricsMap = new Map();
      result.rows.forEach(row => {
        if (!metricsMap.has(row.metric_name)) {
          metricsMap.set(row.metric_name, {
            metricName: row.metric_name,
            currentValue: parseFloat(row.current_value),
            averageValue: parseFloat(row.average_value),
            maxValue: parseFloat(row.max_value),
            minValue: parseFloat(row.min_value),
            count: row.count,
            threshold: parseFloat(row.threshold),
            additionalData: row.additional_data,
            timestamp: row.timestamp
          });
        }
      });

      return Array.from(metricsMap.values());
    } catch (error) {
      manufacturingLogger.error('Error getting all metrics', { error: error.message });
      throw error;
    }
  }

  /**
   * Get alerts with filters
   */
  async getAlerts({ status = 'active', severity, limit = 50 }) {
    try {
      let query = `
        SELECT 
          id,
          name,
          severity,
          message,
          metric_data,
          timestamp,
          action,
          status,
          acknowledged_by,
          acknowledged_at,
          resolved_by,
          resolved_at
        FROM performance_alerts 
        WHERE status = $1
      `;
      const params = [status];

      if (severity) {
        query += ' AND severity = $2';
        params.push(severity);
      }

      query += ' ORDER BY timestamp DESC LIMIT $' + (params.length + 1);
      params.push(limit);

      const result = await databaseManager.query(query, params);

      return result.rows.map(row => ({
        id: row.id,
        name: row.name,
        severity: row.severity,
        message: row.message,
        metricData: row.metric_data,
        timestamp: row.timestamp,
        action: row.action,
        status: row.status,
        acknowledgedBy: row.acknowledged_by,
        acknowledgedAt: row.acknowledged_at,
        resolvedBy: row.resolved_by,
        resolvedAt: row.resolved_at
      }));
    } catch (error) {
      manufacturingLogger.error('Error getting alerts', { error: error.message, status, severity });
      throw error;
    }
  }

  /**
   * Acknowledge alert
   */
  async acknowledgeAlert(alertId, userId, notes = null) {
    try {
      await databaseManager.query(`
        UPDATE performance_alerts 
        SET status = 'acknowledged', 
            acknowledged_by = $1, 
            acknowledged_at = NOW(),
            notes = COALESCE($2, notes)
        WHERE id = $3 AND status = 'active'
      `, [userId, notes, alertId]);

      manufacturingLogger.info('Alert acknowledged', { alertId, userId });
    } catch (error) {
      manufacturingLogger.error('Error acknowledging alert', { error: error.message, alertId, userId });
      throw error;
    }
  }

  /**
   * Resolve alert
   */
  async resolveAlert(alertId, userId, notes = null) {
    try {
      await databaseManager.query(`
        UPDATE performance_alerts 
        SET status = 'resolved', 
            resolved_by = $1, 
            resolved_at = NOW(),
            resolution_notes = COALESCE($2, resolution_notes)
        WHERE id = $3 AND status IN ('active', 'acknowledged')
      `, [userId, notes, alertId]);

      manufacturingLogger.info('Alert resolved', { alertId, userId });
    } catch (error) {
      manufacturingLogger.error('Error resolving alert', { error: error.message, alertId, userId });
      throw error;
    }
  }

  /**
   * Get performance trends with optional metric filter
   */
  async getPerformanceTrends(timeRange = '7d', metricName = null) {
    try {
      const timeCondition = this.getTimeCondition(timeRange);
      
      let query = `
        SELECT 
          DATE_TRUNC('hour', timestamp) as hour,
          metric_name,
          AVG(current_value) as avg_value,
          MAX(current_value) as max_value,
          MIN(current_value) as min_value,
          COUNT(*) as count
        FROM performance_metrics 
        WHERE timestamp >= $1
      `;
      const params = [timeCondition];

      if (metricName) {
        query += ' AND metric_name = $2';
        params.push(metricName);
      }

      query += `
        GROUP BY hour, metric_name
        ORDER BY hour, metric_name
      `;

      const result = await databaseManager.query(query, params);

      return result.rows.map(row => ({
        timestamp: row.hour.toISOString(),
        metricName: row.metric_name,
        avgValue: parseFloat(row.avg_value || 0),
        maxValue: parseFloat(row.max_value || 0),
        minValue: parseFloat(row.min_value || 0),
        count: row.count
      }));
    } catch (error) {
      manufacturingLogger.error('Error getting performance trends', { error: error.message, timeRange, metricName });
      throw error;
    }
  }

  /**
   * Get optimization recommendations with filters
   */
  async getOptimizationRecommendations({ status = 'pending', priority } = {}) {
    try {
      let query = `
        SELECT 
          id,
          recommendation_id,
          title,
          description,
          priority,
          estimated_impact,
          status,
          implementation_notes,
          created_by,
          created_at,
          updated_at
        FROM performance_recommendations 
        WHERE status = $1
      `;
      const params = [status];

      if (priority) {
        query += ' AND priority = $2';
        params.push(priority);
      }

      query += ' ORDER BY created_at DESC';

      const result = await databaseManager.query(query, params);

      return result.rows.map(row => ({
        id: row.id,
        recommendationId: row.recommendation_id,
        title: row.title,
        description: row.description,
        priority: row.priority,
        estimatedImpact: row.estimated_impact,
        status: row.status,
        implementationNotes: row.implementation_notes,
        createdBy: row.created_by,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
    } catch (error) {
      manufacturingLogger.error('Error getting optimization recommendations', { error: error.message, status, priority });
      throw error;
    }
  }

  /**
   * Update recommendation
   */
  async updateRecommendation(recommendationId, { status, implementationNotes, updatedBy }) {
    try {
      await databaseManager.query(`
        UPDATE performance_recommendations 
        SET status = $1, 
            implementation_notes = COALESCE($2, implementation_notes),
            updated_at = NOW()
        WHERE recommendation_id = $3
      `, [status, implementationNotes, recommendationId]);

      manufacturingLogger.info('Recommendation updated', { recommendationId, status, updatedBy });
    } catch (error) {
      manufacturingLogger.error('Error updating recommendation', { error: error.message, recommendationId, status });
      throw error;
    }
  }

  /**
   * Get equipment utilization data
   */
  async getEquipmentUtilization({ stationId, timeRange = '24h' }) {
    try {
      const timeCondition = this.getTimeCondition(timeRange);
      
      let query = `
        SELECT 
          equipment_name,
          AVG(utilization_percentage) as avg_utilization,
          MAX(utilization_percentage) as max_utilization,
          MIN(utilization_percentage) as min_utilization,
          SUM(active_time_seconds) as total_active_time,
          SUM(total_time_seconds) as total_time,
          station_id,
          COUNT(*) as measurements
        FROM equipment_utilization 
        WHERE timestamp >= $1
      `;
      const params = [timeCondition];

      if (stationId) {
        query += ' AND station_id = $2';
        params.push(stationId);
      }

      query += `
        GROUP BY equipment_name, station_id
        ORDER BY avg_utilization DESC
      `;

      const result = await databaseManager.query(query, params);

      return result.rows.map(row => ({
        equipmentName: row.equipment_name,
        avgUtilization: parseFloat(row.avg_utilization || 0),
        maxUtilization: parseFloat(row.max_utilization || 0),
        minUtilization: parseFloat(row.min_utilization || 0),
        totalActiveTime: row.total_active_time,
        totalTime: row.total_time,
        stationId: row.station_id,
        measurements: row.measurements
      }));
    } catch (error) {
      manufacturingLogger.error('Error getting equipment utilization', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Get system health score
   */
  async getHealthScore() {
    try {
      const result = await databaseManager.query('SELECT get_performance_health_score() as health_score');
      return parseFloat(result.rows[0]?.health_score || 0);
    } catch (error) {
      manufacturingLogger.error('Error getting system health score', { error: error.message });
      return 0;
    }
  }

  /**
   * Cleanup old performance data
   */
  async cleanupOldData() {
    try {
      await databaseManager.query('SELECT cleanup_old_performance_data()');
      manufacturingLogger.info('Performance data cleanup completed');
    } catch (error) {
      manufacturingLogger.error('Error cleaning up old performance data', { error: error.message });
      throw error;
    }
  }

  /**
   * Helper method to get time condition
   */
  getTimeCondition(timeRange) {
    const now = new Date();
    switch (timeRange) {
      case '1h':
        return new Date(now.getTime() - 60 * 60 * 1000);
      case '24h':
        return new Date(now.getTime() - 24 * 60 * 60 * 1000);
      case '7d':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      case '30d':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now.getTime() - 24 * 60 * 60 * 1000);
    }
  }
}

export default new PerformanceMonitoringService();