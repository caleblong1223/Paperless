/**
 * Performance Monitoring Controller
 * Handles API endpoints for performance monitoring and optimization
 */

import performanceMonitoringService from '../services/performanceMonitoringService.js';
import { manufacturingLogger } from '../middleware/logger.js';
import { ManufacturingError } from '../utils/errorHandling.js';

class PerformanceMonitoringController {
  /**
   * Get performance dashboard data
   * GET /api/performance/dashboard
   */
  async getDashboard(req, res) {
    try {
      const { timeRange = '24h' } = req.query;
      
      manufacturingLogger.info('Getting performance dashboard data', { timeRange });
      
      const dashboardData = await performanceMonitoringService.getPerformanceDashboard(timeRange);
      
      res.json({
        success: true,
        data: dashboardData,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error getting performance dashboard', {
        error: error.message,
        stack: error.stack
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to get performance dashboard data',
        message: error.message
      });
    }
  }

  /**
   * Get real-time performance metrics
   * GET /api/performance/metrics
   */
  async getMetrics(req, res) {
    try {
      const { metricName, timeRange = '1h' } = req.query;
      
      manufacturingLogger.info('Getting performance metrics', { metricName, timeRange });
      
      let metrics;
      if (metricName) {
        metrics = await performanceMonitoringService.getMetricByName(metricName, timeRange);
      } else {
        metrics = await performanceMonitoringService.getAllMetrics(timeRange);
      }
      
      res.json({
        success: true,
        data: metrics,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error getting performance metrics', {
        error: error.message,
        metricName,
        timeRange
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to get performance metrics',
        message: error.message
      });
    }
  }

  /**
   * Update performance metrics
   * POST /api/performance/metrics
   */
  async updateMetrics(req, res) {
    try {
      const { metricName, value, additionalData = {} } = req.body;
      
      if (!metricName || value === undefined) {
        throw new ManufacturingError('Metric name and value are required', 'VALIDATION_ERROR');
      }
      
      manufacturingLogger.info('Updating performance metrics', { metricName, value });
      
      await performanceMonitoringService.updateMetrics(metricName, value, additionalData);
      
      res.json({
        success: true,
        message: 'Performance metrics updated successfully',
        data: { metricName, value, additionalData },
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error updating performance metrics', {
        error: error.message,
        metricName: req.body.metricName,
        value: req.body.value
      });
      
      const statusCode = error.type === 'VALIDATION_ERROR' ? 400 : 500;
      res.status(statusCode).json({
        success: false,
        error: 'Failed to update performance metrics',
        message: error.message
      });
    }
  }

  /**
   * Get active alerts
   * GET /api/performance/alerts
   */
  async getAlerts(req, res) {
    try {
      const { status = 'active', severity, limit = 50 } = req.query;
      
      manufacturingLogger.info('Getting performance alerts', { status, severity, limit });
      
      const alerts = await performanceMonitoringService.getAlerts({ status, severity, limit });
      
      res.json({
        success: true,
        data: alerts,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error getting performance alerts', {
        error: error.message,
        status: req.query.status,
        severity: req.query.severity
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to get performance alerts',
        message: error.message
      });
    }
  }

  /**
   * Acknowledge alert
   * PUT /api/performance/alerts/:alertId/acknowledge
   */
  async acknowledgeAlert(req, res) {
    try {
      const { alertId } = req.params;
      const { userId, notes } = req.body;
      
      if (!userId) {
        throw new ManufacturingError('User ID is required to acknowledge alert', 'VALIDATION_ERROR');
      }
      
      manufacturingLogger.info('Acknowledging performance alert', { alertId, userId });
      
      await performanceMonitoringService.acknowledgeAlert(alertId, userId, notes);
      
      res.json({
        success: true,
        message: 'Alert acknowledged successfully',
        data: { alertId, acknowledgedBy: userId },
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error acknowledging performance alert', {
        error: error.message,
        alertId: req.params.alertId,
        userId: req.body.userId
      });
      
      const statusCode = error.type === 'VALIDATION_ERROR' ? 400 : 500;
      res.status(statusCode).json({
        success: false,
        error: 'Failed to acknowledge alert',
        message: error.message
      });
    }
  }

  /**
   * Resolve alert
   * PUT /api/performance/alerts/:alertId/resolve
   */
  async resolveAlert(req, res) {
    try {
      const { alertId } = req.params;
      const { userId, notes } = req.body;
      
      if (!userId) {
        throw new ManufacturingError('User ID is required to resolve alert', 'VALIDATION_ERROR');
      }
      
      manufacturingLogger.info('Resolving performance alert', { alertId, userId });
      
      await performanceMonitoringService.resolveAlert(alertId, userId, notes);
      
      res.json({
        success: true,
        message: 'Alert resolved successfully',
        data: { alertId, resolvedBy: userId },
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error resolving performance alert', {
        error: error.message,
        alertId: req.params.alertId,
        userId: req.body.userId
      });
      
      const statusCode = error.type === 'VALIDATION_ERROR' ? 400 : 500;
      res.status(statusCode).json({
        success: false,
        error: 'Failed to resolve alert',
        message: error.message
      });
    }
  }

  /**
   * Get performance trends
   * GET /api/performance/trends
   */
  async getTrends(req, res) {
    try {
      const { timeRange = '7d', metricName } = req.query;
      
      manufacturingLogger.info('Getting performance trends', { timeRange, metricName });
      
      const trends = await performanceMonitoringService.getPerformanceTrends(timeRange, metricName);
      
      res.json({
        success: true,
        data: trends,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error getting performance trends', {
        error: error.message,
        timeRange: req.query.timeRange,
        metricName: req.query.metricName
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to get performance trends',
        message: error.message
      });
    }
  }

  /**
   * Get optimization recommendations
   * GET /api/performance/recommendations
   */
  async getRecommendations(req, res) {
    try {
      const { status = 'pending', priority } = req.query;
      
      manufacturingLogger.info('Getting optimization recommendations', { status, priority });
      
      const recommendations = await performanceMonitoringService.getOptimizationRecommendations({ status, priority });
      
      res.json({
        success: true,
        data: recommendations,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error getting optimization recommendations', {
        error: error.message,
        status: req.query.status,
        priority: req.query.priority
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to get optimization recommendations',
        message: error.message
      });
    }
  }

  /**
   * Update recommendation status
   * PUT /api/performance/recommendations/:recommendationId
   */
  async updateRecommendation(req, res) {
    try {
      const { recommendationId } = req.params;
      const { status, implementationNotes, userId } = req.body;
      
      if (!status) {
        throw new ManufacturingError('Status is required to update recommendation', 'VALIDATION_ERROR');
      }
      
      manufacturingLogger.info('Updating optimization recommendation', { recommendationId, status });
      
      await performanceMonitoringService.updateRecommendation(recommendationId, {
        status,
        implementationNotes,
        updatedBy: userId
      });
      
      res.json({
        success: true,
        message: 'Recommendation updated successfully',
        data: { recommendationId, status },
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error updating optimization recommendation', {
        error: error.message,
        recommendationId: req.params.recommendationId,
        status: req.body.status
      });
      
      const statusCode = error.type === 'VALIDATION_ERROR' ? 400 : 500;
      res.status(statusCode).json({
        success: false,
        error: 'Failed to update recommendation',
        message: error.message
      });
    }
  }

  /**
   * Get equipment utilization data
   * GET /api/performance/equipment-utilization
   */
  async getEquipmentUtilization(req, res) {
    try {
      const { stationId, timeRange = '24h' } = req.query;
      
      manufacturingLogger.info('Getting equipment utilization data', { stationId, timeRange });
      
      const utilization = await performanceMonitoringService.getEquipmentUtilization({ stationId, timeRange });
      
      res.json({
        success: true,
        data: utilization,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error getting equipment utilization data', {
        error: error.message,
        stationId: req.query.stationId,
        timeRange: req.query.timeRange
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to get equipment utilization data',
        message: error.message
      });
    }
  }

  /**
   * Get system health score
   * GET /api/performance/health-score
   */
  async getHealthScore(req, res) {
    try {
      manufacturingLogger.info('Getting system health score');
      
      const healthScore = await performanceMonitoringService.getHealthScore();
      
      res.json({
        success: true,
        data: { healthScore },
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error getting system health score', {
        error: error.message
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to get system health score',
        message: error.message
      });
    }
  }

  /**
   * Trigger performance data cleanup
   * POST /api/performance/cleanup
   */
  async triggerCleanup(req, res) {
    try {
      manufacturingLogger.info('Triggering performance data cleanup');
      
      await performanceMonitoringService.cleanupOldData();
      
      res.json({
        success: true,
        message: 'Performance data cleanup completed successfully',
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      manufacturingLogger.error('Error triggering performance data cleanup', {
        error: error.message
      });
      
      res.status(500).json({
        success: false,
        error: 'Failed to trigger performance data cleanup',
        message: error.message
      });
    }
  }
}

export default new PerformanceMonitoringController();
