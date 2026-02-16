/**
 * Performance Monitoring API Routes
 * API endpoints for performance monitoring and analytics
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import performanceMonitoringService from '../services/performanceMonitoringService.js';
import { getTrendSummary } from '../services/performanceTrendService.js';

const router = express.Router();

/**
 * @route   GET /api/v1/performance/dashboard
 * @desc    Get performance dashboard data
 * @access  Private (All roles)
 */
router.get('/dashboard', asyncHandler(async (req, res) => {
  try {
    const dashboardData = performanceMonitoringService.getDashboardData();
    
    return res.status(200).json({
      success: true,
      data: dashboardData
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get performance dashboard data',
      code: 'PERFORMANCE_DASHBOARD_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/performance/metrics
 * @desc    Get current performance metrics
 * @access  Private (All roles)
 */
router.get('/metrics', asyncHandler(async (req, res) => {
  try {
    const metrics = performanceMonitoringService.getMetrics();
    
    return res.status(200).json({
      success: true,
      data: {
        metrics,
        timestamp: new Date().toISOString(),
        count: Object.keys(metrics).length
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get performance metrics',
      code: 'PERFORMANCE_METRICS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/performance/k6/trends
 * @desc    Get aggregated k6 performance trend data
 * @access  Private (All roles)
 * @query   ?scenario=name&limit=number
 */
router.get('/k6/trends', asyncHandler(async (req, res) => {
  const { scenario, limit } = req.query;

  try {
    const numericLimit = limit ? parseInt(limit, 10) : undefined;
    const trend = await getTrendSummary({
      scenario: scenario ? String(scenario) : undefined,
      limit: Number.isNaN(numericLimit) ? undefined : numericLimit
    });

    return res.status(200).json({
      success: true,
      data: trend
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to load k6 performance trends',
      code: 'PERFORMANCE_TRENDS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/performance/history
 * @desc    Get performance history
 * @access  Private (All roles)
 * @query   ?limit=number&hours=number
 */
router.get('/history', asyncHandler(async (req, res) => {
  const { limit = 100, hours = 24 } = req.query;

  try {
    const history = performanceMonitoringService.getPerformanceHistory(parseInt(limit));
    
    // Filter by hours if specified
    const cutoffTime = new Date(Date.now() - (parseInt(hours) * 60 * 60 * 1000));
    const filteredHistory = history.filter(entry => 
      new Date(entry.timestamp) >= cutoffTime
    );
    
    return res.status(200).json({
      success: true,
      data: {
        history: filteredHistory,
        total: filteredHistory.length,
        requestedLimit: parseInt(limit),
        hoursFilter: parseInt(hours)
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get performance history',
      code: 'PERFORMANCE_HISTORY_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/performance/alerts
 * @desc    Get active performance alerts
 * @access  Private (All roles)
 * @query   ?severity=warning|critical
 */
router.get('/alerts', asyncHandler(async (req, res) => {
  const { severity } = req.query;

  try {
    let alerts = await performanceMonitoringService.getActiveAlerts();
    
    // Filter by severity if specified
    if (severity && ['warning', 'critical'].includes(severity)) {
      alerts = alerts.filter(alert => alert.severity === severity);
    }
    
    return res.status(200).json({
      success: true,
      data: {
        alerts,
        total: alerts.length,
        severityFilter: severity || 'all',
        breakdown: {
          warning: alerts.filter(a => a.severity === 'warning').length,
          critical: alerts.filter(a => a.severity === 'critical').length
        }
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get performance alerts',
      code: 'PERFORMANCE_ALERTS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   DELETE /api/v1/performance/alerts/:alertId
 * @desc    Clear a specific performance alert
 * @access  Private (Supervisor role)
 * @param   alertId - ID of the alert to clear
 */
router.delete('/alerts/:alertId', asyncHandler(async (req, res) => {
  const { alertId } = req.params;

  if (!alertId) {
    return res.status(400).json({
      success: false,
      error: 'Alert ID is required',
      code: 'MISSING_ALERT_ID'
    });
  }

  try {
    performanceMonitoringService.clearAlert(alertId);
    
    return res.status(200).json({
      success: true,
      data: {
        alertId,
        message: 'Alert cleared successfully'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to clear alert',
      code: 'ALERT_CLEAR_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/performance/analytics
 * @desc    Get performance analytics and trends
 * @access  Private (All roles)
 * @query   ?period=hour|day|week|month
 */
router.get('/analytics', asyncHandler(async (req, res) => {
  const { period = 'day' } = req.query;

  try {
    const history = performanceMonitoringService.getPerformanceHistory(1000);
    const analytics = generateAnalytics(history, period);
    
    return res.status(200).json({
      success: true,
      data: {
        period,
        analytics,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to generate performance analytics',
      code: 'PERFORMANCE_ANALYTICS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/performance/health
 * @desc    Get performance monitoring service health
 * @access  Private (All roles)
 */
router.get('/health', asyncHandler(async (req, res) => {
  try {
    const health = await performanceMonitoringService.healthCheck();
    
    return res.status(200).json({
      success: true,
      data: health
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Performance monitoring health check failed',
      code: 'PERFORMANCE_HEALTH_CHECK_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/performance/export
 * @desc    Export performance data
 * @access  Private (Supervisor role)
 * @query   ?format=csv|json&period=hour|day|week
 */
router.get('/export', asyncHandler(async (req, res) => {
  const { format = 'json', period = 'day' } = req.query;

  if (!['csv', 'json'].includes(format)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid format. Supported formats: csv, json',
      code: 'INVALID_EXPORT_FORMAT'
    });
  }

  try {
    const history = performanceMonitoringService.getPerformanceHistory(1000);
    const exportData = generateExportData(history, period, format);
    
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="performance_data_${period}.csv"`);
      return res.send(exportData);
    } else {
      return res.status(200).json({
        success: true,
        data: exportData
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to export performance data',
      code: 'PERFORMANCE_EXPORT_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * Generate performance analytics
 */
function generateAnalytics(history, period) {
  if (history.length === 0) {
    return {
      summary: 'No data available',
      trends: {},
      insights: []
    };
  }

  const analytics = {
    summary: {
      totalDataPoints: history.length,
      timeRange: {
        start: history[0].timestamp,
        end: history[history.length - 1].timestamp
      },
      averageMetrics: calculateAverageMetrics(history)
    },
    trends: calculateTrends(history),
    insights: generateInsights(history),
    performance: {
      best: findBestPerformance(history),
      worst: findWorstPerformance(history),
      stability: calculateStability(history)
    }
  };

  return analytics;
}

/**
 * Calculate average metrics
 */
function calculateAverageMetrics(history) {
  const metrics = {};
  const metricKeys = Object.keys(history[0].metrics);
  
  metricKeys.forEach(key => {
    const values = history.map(h => h.metrics[key]).filter(v => v !== null && v !== undefined);
    if (values.length > 0) {
      metrics[key] = values.reduce((sum, val) => sum + val, 0) / values.length;
    }
  });
  
  return metrics;
}

/**
 * Calculate performance trends
 */
function calculateTrends(history) {
  if (history.length < 2) return {};
  
  const trends = {};
  const metricKeys = Object.keys(history[0].metrics);
  
  metricKeys.forEach(key => {
    const values = history.map(h => h.metrics[key]).filter(v => v !== null && v !== undefined);
    if (values.length >= 2) {
      const firstHalf = values.slice(0, Math.floor(values.length / 2));
      const secondHalf = values.slice(Math.floor(values.length / 2));
      
      const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
      
      const change = ((secondAvg - firstAvg) / firstAvg) * 100;
      
      trends[key] = {
        direction: change > 5 ? 'increasing' : change < -5 ? 'decreasing' : 'stable',
        magnitude: Math.abs(change),
        change: change
      };
    }
  });
  
  return trends;
}

/**
 * Generate performance insights
 */
function generateInsights(history) {
  const insights = [];
  
  if (history.length === 0) return insights;
  
  const latest = history[history.length - 1];
  const averages = calculateAverageMetrics(history);
  
  // Response time insights
  if (latest.metrics.api_response_time_avg > averages.api_response_time_avg * 1.5) {
    insights.push({
      type: 'performance',
      severity: 'warning',
      message: 'API response times are above average',
      recommendation: 'Consider optimizing database queries or implementing caching'
    });
  }
  
  // Error rate insights
  if (latest.metrics.error_rate_percent > 5) {
    insights.push({
      type: 'reliability',
      severity: 'critical',
      message: 'High error rate detected',
      recommendation: 'Investigate error logs and improve error handling'
    });
  }
  
  // Memory usage insights
  if (latest.metrics.memory_usage_percent > 80) {
    insights.push({
      type: 'resource',
      severity: 'warning',
      message: 'High memory usage detected',
      recommendation: 'Monitor for memory leaks and consider optimization'
    });
  }
  
  return insights;
}

/**
 * Find best performance period
 */
function findBestPerformance(history) {
  let best = null;
  let bestScore = -1;
  
  history.forEach(entry => {
    const score = calculatePerformanceScore(entry.metrics);
    if (score > bestScore) {
      bestScore = score;
      best = {
        timestamp: entry.timestamp,
        score: score,
        metrics: entry.metrics
      };
    }
  });
  
  return best;
}

/**
 * Find worst performance period
 */
function findWorstPerformance(history) {
  let worst = null;
  let worstScore = 101;
  
  history.forEach(entry => {
    const score = calculatePerformanceScore(entry.metrics);
    if (score < worstScore) {
      worstScore = score;
      worst = {
        timestamp: entry.timestamp,
        score: score,
        metrics: entry.metrics
      };
    }
  });
  
  return worst;
}

/**
 * Calculate performance score
 */
function calculatePerformanceScore(metrics) {
  const responseTimeScore = Math.max(0, 100 - (metrics.api_response_time_avg / 10));
  const errorRateScore = Math.max(0, 100 - (metrics.error_rate_percent * 10));
  const resourceScore = Math.max(0, 100 - ((metrics.memory_usage_percent + metrics.cpu_usage_percent) / 2));
  
  return Math.round((responseTimeScore * 0.4) + (errorRateScore * 0.4) + (resourceScore * 0.2));
}

/**
 * Calculate performance stability
 */
function calculateStability(history) {
  if (history.length < 2) return { score: 100, variance: 0 };
  
  const scores = history.map(entry => calculatePerformanceScore(entry.metrics));
  const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  const variance = scores.reduce((sum, score) => sum + Math.pow(score - mean, 2), 0) / scores.length;
  const stabilityScore = Math.max(0, 100 - Math.sqrt(variance));
  
  return {
    score: Math.round(stabilityScore),
    variance: Math.round(variance),
    mean: Math.round(mean)
  };
}

/**
 * Generate export data
 */
function generateExportData(history, period, format) {
  if (format === 'csv') {
    if (history.length === 0) return 'timestamp,no_data_available\n';
    
    const headers = ['timestamp', ...Object.keys(history[0].metrics)].join(',');
    const rows = history.map(entry => {
      const values = [entry.timestamp, ...Object.values(entry.metrics)].join(',');
      return values;
    });
    
    return [headers, ...rows].join('\n');
  } else {
    return {
      period,
      exportedAt: new Date().toISOString(),
      data: history,
      summary: {
        totalRecords: history.length,
        timeRange: history.length > 0 ? {
          start: history[0].timestamp,
          end: history[history.length - 1].timestamp
        } : null
      }
    };
  }
}

export default router;
