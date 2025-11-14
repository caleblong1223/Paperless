/**
 * Performance Monitoring Tests
 * Comprehensive tests for performance monitoring system
 */

import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import request from 'supertest';
import { createTestApp } from './utils/mockServer.js';
import databaseManager from '../config/database.js';
import performanceMonitoringService from '../services/performanceMonitoringService.js';
import station4Service from '../services/station4Service.js';

const app = createTestApp();

describe('Performance Monitoring System', () => {
  let authToken;
  let testUserId;

  beforeAll(async () => {
    // Stub database manager methods used in tests
    jest.spyOn(databaseManager, 'connect').mockResolvedValue();
    jest.spyOn(databaseManager, 'close').mockResolvedValue();
    jest.spyOn(databaseManager, 'execute').mockResolvedValue({ rows: [], rowCount: 0 });
    jest.spyOn(performanceMonitoringService, 'updateMetrics').mockResolvedValue();
    jest.spyOn(station4Service, 'getPerformanceOverview').mockResolvedValue({
      responseTime: { current: 450 },
      throughput: { current: 120 },
      alerts: []
    });
  });

  afterAll(async () => {
    jest.restoreAllMocks();
  });

  beforeEach(async () => {
    // Create test user and get auth token
    testUserId = 'test-user-id';
    authToken = 'test-token';

    // Clean up test data
    await databaseManager.execute('DELETE FROM performance_metrics WHERE metric_name LIKE $1', ['test_%']);
    await databaseManager.execute('DELETE FROM performance_alerts WHERE name LIKE $1', ['test_%']);
    await databaseManager.execute('DELETE FROM performance_recommendations WHERE title LIKE $1', ['test_%']);
  });

  afterEach(async () => {
    // Clean up test data
    await databaseManager.execute('DELETE FROM performance_metrics WHERE metric_name LIKE $1', ['test_%']);
    await databaseManager.execute('DELETE FROM performance_alerts WHERE name LIKE $1', ['test_%']);
    await databaseManager.execute('DELETE FROM performance_recommendations WHERE title LIKE $1', ['test_%']);
  });

  describe('Performance Metrics', () => {
    it('should update performance metrics', async () => {
      const response = await request(app)
        .post('/api/v1/performance-monitoring/metrics')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          metricName: 'test_response_time',
          value: 150,
          additionalData: { operation: 'test_operation' }
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.metricName).toBe('test_response_time');
      expect(response.body.data.value).toBe(150);
    });

    it('should get performance metrics', async () => {
      // First, create some test metrics
      await performanceMonitoringService.updateMetrics('test_response_time', 150, { operation: 'test' });
      await performanceMonitoringService.updateMetrics('test_throughput', 100, { operation: 'test' });

      const response = await request(app)
        .get('/api/v1/performance-monitoring/metrics')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ timeRange: '1h' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should get metrics by name', async () => {
      await performanceMonitoringService.updateMetrics('test_response_time', 200, { operation: 'test' });

      const response = await request(app)
        .get('/api/v1/performance-monitoring/metrics')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ metricName: 'test_response_time', timeRange: '1h' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
      expect(response.body.data[0].metricName).toBe('test_response_time');
    });

    it('should validate metric data', async () => {
      const response = await request(app)
        .post('/api/v1/performance-monitoring/metrics')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          metricName: '', // Invalid empty name
          value: 'invalid' // Invalid non-numeric value
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Performance Alerts', () => {
    it('should get active alerts', async () => {
      // Create a test alert
      await databaseManager.execute(`
        INSERT INTO performance_alerts (id, name, severity, message, metric_data, timestamp, action, status)
        VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
      `, [
        'test_alert_1',
        'test_high_response_time',
        'warning',
        'Response time is above threshold',
        JSON.stringify({ current: 600, threshold: 500 }),
        'investigate_performance',
        'active'
      ]);

      const response = await request(app)
        .get('/api/v1/performance-monitoring/alerts')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ status: 'active' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should acknowledge alert', async () => {
      // Create a test alert
      await databaseManager.execute(`
        INSERT INTO performance_alerts (id, name, severity, message, metric_data, timestamp, action, status)
        VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
      `, [
        'test_alert_2',
        'test_critical_error',
        'critical',
        'Error rate is critical',
        JSON.stringify({ current: 0.1, threshold: 0.05 }),
        'investigate_errors',
        'active'
      ]);

      const response = await request(app)
        .put('/api/v1/performance-monitoring/alerts/test_alert_2/acknowledge')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          userId: testUserId,
          notes: 'Acknowledged for testing'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.alertId).toBe('test_alert_2');
    });

    it('should resolve alert', async () => {
      // Create a test alert
      await databaseManager.execute(`
        INSERT INTO performance_alerts (id, name, severity, message, metric_data, timestamp, action, status)
        VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
      `, [
        'test_alert_3',
        'test_warning_throughput',
        'warning',
        'Throughput is below target',
        JSON.stringify({ current: 50, threshold: 100 }),
        'optimize_throughput',
        'acknowledged'
      ]);

      const response = await request(app)
        .put('/api/v1/performance-monitoring/alerts/test_alert_3/resolve')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          userId: testUserId,
          notes: 'Resolved by optimizing queries'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.alertId).toBe('test_alert_3');
    });

    it('should filter alerts by severity', async () => {
      // Create test alerts with different severities
      await databaseManager.execute(`
        INSERT INTO performance_alerts (id, name, severity, message, metric_data, timestamp, action, status)
        VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
      `, [
        'test_alert_critical',
        'test_critical_alert',
        'critical',
        'Critical issue detected',
        JSON.stringify({}),
        'investigate',
        'active'
      ]);

      await databaseManager.execute(`
        INSERT INTO performance_alerts (id, name, severity, message, metric_data, timestamp, action, status)
        VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)
      `, [
        'test_alert_warning',
        'test_warning_alert',
        'warning',
        'Warning condition',
        JSON.stringify({}),
        'monitor',
        'active'
      ]);

      const response = await request(app)
        .get('/api/v1/performance-monitoring/alerts')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ status: 'active', severity: 'critical' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].severity).toBe('critical');
    });
  });

  describe('Performance Trends', () => {
    it('should get performance trends', async () => {
      // Create some test trend data
      await performanceMonitoringService.updateMetrics('test_trend_metric', 100, { operation: 'test' });
      await performanceMonitoringService.updateMetrics('test_trend_metric', 120, { operation: 'test' });
      await performanceMonitoringService.updateMetrics('test_trend_metric', 110, { operation: 'test' });

      const response = await request(app)
        .get('/api/v1/performance-monitoring/trends')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ timeRange: '1h', metricName: 'test_trend_metric' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should get trends for all metrics', async () => {
      const response = await request(app)
        .get('/api/v1/performance-monitoring/trends')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ timeRange: '24h' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('Optimization Recommendations', () => {
    it('should get optimization recommendations', async () => {
      // Create a test recommendation
      await databaseManager.execute(`
        INSERT INTO performance_recommendations (id, recommendation_id, title, description, priority, estimated_impact, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `, [
        'test_rec_1',
        'test_optimization_1',
        'Test Performance Optimization',
        'Test description for optimization',
        'high',
        '30% improvement expected',
        'pending'
      ]);

      const response = await request(app)
        .get('/api/v1/performance-monitoring/recommendations')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ status: 'pending' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should update recommendation status', async () => {
      // Create a test recommendation
      await databaseManager.execute(`
        INSERT INTO performance_recommendations (id, recommendation_id, title, description, priority, estimated_impact, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `, [
        'test_rec_2',
        'test_optimization_2',
        'Test Recommendation Update',
        'Test description',
        'medium',
        '20% improvement expected',
        'pending'
      ]);

      const response = await request(app)
        .put('/api/v1/performance-monitoring/recommendations/test_optimization_2')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          status: 'in_progress',
          implementationNotes: 'Started implementation',
          userId: testUserId
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('in_progress');
    });

    it('should filter recommendations by priority', async () => {
      // Create test recommendations with different priorities
      await databaseManager.execute(`
        INSERT INTO performance_recommendations (id, recommendation_id, title, description, priority, estimated_impact, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `, [
        'test_rec_high',
        'test_high_priority',
        'High Priority Recommendation',
        'High priority test',
        'high',
        '50% improvement',
        'pending'
      ]);

      await databaseManager.execute(`
        INSERT INTO performance_recommendations (id, recommendation_id, title, description, priority, estimated_impact, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `, [
        'test_rec_low',
        'test_low_priority',
        'Low Priority Recommendation',
        'Low priority test',
        'low',
        '10% improvement',
        'pending'
      ]);

      const response = await request(app)
        .get('/api/v1/performance-monitoring/recommendations')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ status: 'pending', priority: 'high' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].priority).toBe('high');
    });
  });

  describe('Equipment Utilization', () => {
    it('should get equipment utilization data', async () => {
      // Create test equipment utilization data
      await databaseManager.execute(`
        INSERT INTO equipment_utilization (equipment_name, utilization_percentage, active_time_seconds, total_time_seconds, station_id, timestamp)
        VALUES ($1, $2, $3, $4, $5, NOW())
      `, [
        'test_equipment_1',
        85.5,
        300,
        360,
        4
      ]);

      const response = await request(app)
        .get('/api/v1/performance-monitoring/equipment-utilization')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ stationId: 4, timeRange: '24h' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should get equipment utilization for all stations', async () => {
      const response = await request(app)
        .get('/api/v1/performance-monitoring/equipment-utilization')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ timeRange: '24h' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('Health Score', () => {
    it('should get system health score', async () => {
      const response = await request(app)
        .get('/api/v1/performance-monitoring/health-score')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(typeof response.body.data.healthScore).toBe('number');
      expect(response.body.data.healthScore).toBeGreaterThanOrEqual(0);
      expect(response.body.data.healthScore).toBeLessThanOrEqual(100);
    });
  });

  describe('Performance Dashboard', () => {
    it('should get performance dashboard data', async () => {
      const response = await request(app)
        .get('/api/v1/performance-monitoring/dashboard')
        .set('Authorization', `Bearer ${authToken}`)
        .query({ timeRange: '24h' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('overview');
      expect(response.body.data).toHaveProperty('metrics');
      expect(response.body.data).toHaveProperty('alerts');
      expect(response.body.data).toHaveProperty('trends');
      expect(response.body.data).toHaveProperty('recommendations');
    });
  });

  describe('Data Cleanup', () => {
    it('should trigger performance data cleanup', async () => {
      const response = await request(app)
        .post('/api/v1/performance-monitoring/cleanup')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('cleanup completed');
    });
  });

  describe('Station 4 Integration', () => {
    it('should track performance metrics for Station 4 operations', async () => {
      const startTime = Date.now();
      const endTime = startTime + 1000; // 1 second operation

      await station4Service.trackPerformanceMetrics(
        'test_operation',
        startTime,
        endTime,
        true,
        { panelId: 'test_panel_123' }
      );

      // Verify metrics were recorded
      const metrics = await performanceMonitoringService.getAllMetrics('1h');
      const testMetrics = metrics.filter(m => m.metricName === 'response_time');
      expect(testMetrics.length).toBeGreaterThan(0);
    });

    it('should generate performance recommendations', async () => {
      const recommendations = await station4Service.generatePerformanceRecommendations();
      expect(Array.isArray(recommendations)).toBe(true);
    });

    it('should get Station 4 performance summary', async () => {
      const summary = await station4Service.getPerformanceSummary('24h');
      expect(summary).toHaveProperty('healthScore');
      expect(summary).toHaveProperty('metrics');
      expect(summary).toHaveProperty('trends');
      expect(summary).toHaveProperty('alerts');
      expect(summary).toHaveProperty('recommendations');
      expect(summary).toHaveProperty('summary');
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid metric names', async () => {
      const response = await request(app)
        .post('/api/v1/performance-monitoring/metrics')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          metricName: 'invalid_metric_name',
          value: 100
        });

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });

    it('should handle missing authentication', async () => {
      const response = await request(app)
        .get('/api/v1/performance-monitoring/dashboard');

      expect(response.status).toBe(401);
    });

    it('should handle insufficient permissions', async () => {
      // Create a user with limited permissions
      const limitedUserResponse = await request(app)
        .post('/api/v1/auth/register')
        .send({
          username: 'limiteduser',
          email: 'limited@example.com',
          password: 'testpassword123',
          role: 'STATION_INSPECTOR'
        });

      const limitedToken = limitedUserResponse.body.data.token;

      const response = await request(app)
        .post('/api/v1/performance-monitoring/cleanup')
        .set('Authorization', `Bearer ${limitedToken}`);

      expect(response.status).toBe(403);
    });
  });

  describe('Performance Monitoring Service', () => {
    it('should initialize metrics correctly', () => {
      const service = performanceMonitoringService;
      expect(service.metrics).toBeDefined();
      expect(service.alerts).toBeDefined();
    });

    it('should update metrics with proper calculations', async () => {
      await performanceMonitoringService.updateMetrics('test_calculation', 100);
      await performanceMonitoringService.updateMetrics('test_calculation', 200);
      await performanceMonitoringService.updateMetrics('test_calculation', 150);

      const metrics = await performanceMonitoringService.getMetricByName('test_calculation', '1h');
      expect(metrics.length).toBeGreaterThan(0);
      
      const latestMetric = metrics[0];
      expect(latestMetric.currentValue).toBe(150);
      expect(latestMetric.averageValue).toBe(150); // (100 + 200 + 150) / 3
      expect(latestMetric.maxValue).toBe(200);
      expect(latestMetric.minValue).toBe(100);
      expect(latestMetric.count).toBe(3);
    });

    it('should trigger alerts when thresholds are exceeded', async () => {
      // Update response time to exceed threshold
      await performanceMonitoringService.updateMetrics('response_time', 600); // Above 500ms threshold

      // Check if alert was created
      const alerts = await performanceMonitoringService.getAlerts({ status: 'active' });
      const responseTimeAlerts = alerts.filter(a => a.name.includes('response_time'));
      expect(responseTimeAlerts.length).toBeGreaterThan(0);
    });

    it('should get system health score', async () => {
      const healthScore = await performanceMonitoringService.getHealthScore();
      expect(typeof healthScore).toBe('number');
      expect(healthScore).toBeGreaterThanOrEqual(0);
      expect(healthScore).toBeLessThanOrEqual(100);
    });

    it('should cleanup old data', async () => {
      await performanceMonitoringService.cleanupOldData();
      // This should not throw an error
      expect(true).toBe(true);
    });
  });
});
