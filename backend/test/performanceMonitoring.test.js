import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import databaseManager from '../config/database.js';
import performanceMonitoringService from '../services/performanceMonitoringService.js';

const querySpy = jest.spyOn(databaseManager, 'query');

const resetServiceState = () => {
  performanceMonitoringService.metrics = new Map();
  performanceMonitoringService.alerts = new Map();
  performanceMonitoringService.initializeMetrics();
  performanceMonitoringService.initializeAlerts();
};

describe('PerformanceMonitoringService', () => {
  beforeEach(() => {
    resetServiceState();
    querySpy.mockReset();
    querySpy.mockResolvedValue({ rows: [], rowCount: 0 });
  });

  describe('updateMetrics', () => {
    it('updates metric aggregates and stores results', async () => {
      await performanceMonitoringService.updateMetrics('response_time', 400, { operation: 'test' });

      const metric = performanceMonitoringService.metrics.get('response_time');
      expect(metric.current).toBe(400);
      expect(metric.count).toBe(1);
      expect(metric.average).toBe(400);
      expect(metric.operation).toBe('test');

      expect(querySpy).toHaveBeenCalledTimes(1);
      expect(querySpy.mock.calls[0][0]).toContain('INSERT INTO performance_metrics');
    });

    it('triggers an alert when threshold is exceeded', async () => {
      await performanceMonitoringService.updateMetrics('response_time', 900);

      expect(querySpy).toHaveBeenCalledTimes(2);
      expect(querySpy.mock.calls[0][0]).toContain('performance_alerts');
      expect(querySpy.mock.calls[1][0]).toContain('performance_metrics');
    });

    it('throws when metric name is unknown', async () => {
      await expect(performanceMonitoringService.updateMetrics('unknown_metric', 10))
        .rejects
        .toThrow('Unknown metric');
    });
  });

  describe('getMetricByName', () => {
    it('formats database rows into metric objects', async () => {
      querySpy.mockResolvedValue({
        rows: [{
          metric_name: 'response_time',
          current_value: '150',
          average_value: '120',
          max_value: '200',
          min_value: '100',
          count: 3,
          threshold: '500',
          additional_data: { test: true },
          timestamp: '2024-01-01T00:00:00.000Z'
        }]
      });

      const metrics = await performanceMonitoringService.getMetricByName('response_time', '1h');

      expect(querySpy).toHaveBeenCalled();
      expect(metrics).toEqual([
        {
          metricName: 'response_time',
          currentValue: 150,
          averageValue: 120,
          maxValue: 200,
          minValue: 100,
          count: 3,
          threshold: 500,
          additionalData: { test: true },
          timestamp: '2024-01-01T00:00:00.000Z'
        }
      ]);
    });
  });

  describe('getAllMetrics', () => {
    it('returns latest snapshot per metric', async () => {
      querySpy.mockResolvedValue({
        rows: [
          {
            metric_name: 'response_time',
            current_value: '400',
            average_value: '350',
            max_value: '500',
            min_value: '300',
            count: 5,
            threshold: '500',
            additional_data: {},
            timestamp: '2024-01-01T00:10:00.000Z'
          },
          {
            metric_name: 'throughput',
            current_value: '120',
            average_value: '110',
            max_value: '150',
            min_value: '90',
            count: 4,
            threshold: '100',
            additional_data: {},
            timestamp: '2024-01-01T00:05:00.000Z'
          }
        ]
      });

      const metrics = await performanceMonitoringService.getAllMetrics('1h');

      expect(metrics).toHaveLength(2);
      expect(metrics.map(m => m.metricName)).toEqual(expect.arrayContaining(['response_time', 'throughput']));
    });
  });

  describe('Recommendations', () => {
    it('suggests improvements when metrics exceed thresholds', async () => {
      const responseMetric = performanceMonitoringService.metrics.get('response_time');
      responseMetric.current = 900;

      const utilizationMetric = performanceMonitoringService.metrics.get('equipment_utilization');
      utilizationMetric.high_pot_tester = 0.95;

      const recommendations = await performanceMonitoringService.generateRuntimeRecommendations();

      expect(recommendations.map(r => r.id)).toEqual(
        expect.arrayContaining(['response_time_optimization', 'equipment_scheduling'])
      );
    });
  });

  describe('Health score & cleanup', () => {
    it('returns parsed health score from database', async () => {
      querySpy.mockResolvedValue({ rows: [{ health_score: '87.5' }] });

      const score = await performanceMonitoringService.getHealthScore();

      expect(score).toBeCloseTo(87.5);
    });

    it('returns zero when health score query fails', async () => {
      querySpy.mockRejectedValueOnce(new Error('db error'));

      const score = await performanceMonitoringService.getHealthScore();

      expect(score).toBe(0);
    });

    it('executes cleanup stored procedure', async () => {
      await performanceMonitoringService.cleanupOldData();

      expect(querySpy).toHaveBeenCalledWith('SELECT cleanup_old_performance_data()');
    });
  });
});

