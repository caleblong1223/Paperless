/**
 * Station 4 Analytics Service
 * Handles analytics data processing and report generation
 */

import databaseManager from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';
import { ManufacturingError } from '../utils/errorHandling.js';
import pdfService from './pdfService.js';
import emailService from './emailService.js';

class Station4AnalyticsService {
  /**
   * Get comprehensive analytics data for Station 4
   */
  async getAnalyticsData(stationId, timeRange = 'week') {
    try {
      manufacturingLogger.info('Getting analytics data', { stationId, timeRange });

      const [productionMetrics, qualityTrends, defectAnalysis, performanceAnalytics] = await Promise.all([
        this.getProductionMetrics(stationId, timeRange),
        this.getQualityTrends(stationId, timeRange),
        this.getDefectAnalysis(stationId, timeRange),
        this.getPerformanceAnalytics(stationId, timeRange)
      ]);

      const analyticsData = {
        productionMetrics,
        qualityTrends,
        defectAnalysis,
        performanceAnalytics
      };

      manufacturingLogger.info('Analytics data retrieved successfully', { stationId, timeRange });
      return analyticsData;
    } catch (error) {
      manufacturingLogger.error('Error getting analytics data', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Get production metrics
   */
  async getProductionMetrics(stationId, timeRange) {
    try {
      const timeRangeCondition = this.getTimeRangeCondition(timeRange);

      const query = `
        SELECT 
          COUNT(*) as total_panels,
          COUNT(CASE WHEN DATE(completed_at) = CURRENT_DATE THEN 1 END) as completed_today,
          AVG(EXTRACT(EPOCH FROM (completed_at - started_at))/60) as average_cycle_time,
          (COUNT(CASE WHEN status = 'completed' THEN 1 END) * 100.0 / COUNT(*)) as efficiency_rate
        FROM panel_workflow_status 
        WHERE station_id = $1 
        AND started_at >= $2
      `;

      const result = await databaseManager.execute(query, [stationId, timeRangeCondition]);
      
      return {
        totalPanels: parseInt(result.rows[0].total_panels) || 0,
        completedToday: parseInt(result.rows[0].completed_today) || 0,
        averageCycleTime: Math.round(parseFloat(result.rows[0].average_cycle_time) || 0),
        efficiencyRate: Math.round(parseFloat(result.rows[0].efficiency_rate) || 0)
      };
    } catch (error) {
      manufacturingLogger.error('Error getting production metrics', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Get quality trends
   */
  async getQualityTrends(stationId, timeRange) {
    try {
      const timeRangeCondition = this.getTimeRangeCondition(timeRange);

      // Get overall pass rate and defect rate
      const overallQuery = `
        SELECT 
          (COUNT(CASE WHEN quality_inspection_result = 'pass' THEN 1 END) * 100.0 / COUNT(*)) as pass_rate,
          (COUNT(CASE WHEN quality_inspection_result = 'fail' THEN 1 END) * 100.0 / COUNT(*)) as defect_rate
        FROM panel_workflow_status 
        WHERE station_id = $1 
        AND started_at >= $2
        AND quality_inspection_result IS NOT NULL
      `;

      const overallResult = await databaseManager.execute(overallQuery, [stationId, timeRangeCondition]);
      
      // Get weekly trend data
      const weeklyQuery = `
        SELECT 
          DATE_TRUNC('day', completed_at) as date,
          (COUNT(CASE WHEN quality_inspection_result = 'pass' THEN 1 END) * 100.0 / COUNT(*)) as pass_rate,
          (COUNT(CASE WHEN quality_inspection_result = 'fail' THEN 1 END) * 100.0 / COUNT(*)) as defect_rate
        FROM panel_workflow_status 
        WHERE station_id = $1 
        AND completed_at >= $2
        AND quality_inspection_result IS NOT NULL
        GROUP BY DATE_TRUNC('day', completed_at)
        ORDER BY date
        LIMIT 7
      `;

      const weeklyResult = await databaseManager.execute(weeklyQuery, [stationId, timeRangeCondition]);

      const passRate = parseFloat(overallResult.rows[0]?.pass_rate || 0);
      const defectRate = parseFloat(overallResult.rows[0]?.defect_rate || 0);
      
      // Calculate trend (simplified)
      const trend = this.calculateTrend(weeklyResult.rows);

      return {
        passRate: Math.round(passRate),
        defectRate: Math.round(defectRate),
        trend,
        weeklyData: weeklyResult.rows.map(row => ({
          date: row.date.toISOString(),
          passRate: Math.round(parseFloat(row.pass_rate || 0)),
          defectRate: Math.round(parseFloat(row.defect_rate || 0))
        }))
      };
    } catch (error) {
      manufacturingLogger.error('Error getting quality trends', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Get defect analysis
   */
  async getDefectAnalysis(stationId, timeRange) {
    try {
      const timeRangeCondition = this.getTimeRangeCondition(timeRange);

      const query = `
        SELECT 
          defect_type,
          COUNT(*) as count
        FROM panel_defects 
        WHERE station_id = $1 
        AND created_at >= $2
        GROUP BY defect_type
        ORDER BY count DESC
      `;

      const result = await databaseManager.execute(query, [stationId, timeRangeCondition]);
      
      const totalDefects = result.rows.reduce((sum, row) => sum + parseInt(row.count), 0);
      
      const defectTypes = result.rows.map(row => ({
        type: row.defect_type,
        count: parseInt(row.count),
        percentage: Math.round((parseInt(row.count) / totalDefects) * 100)
      }));

      return {
        totalDefects,
        defectTypes
      };
    } catch (error) {
      manufacturingLogger.error('Error getting defect analysis', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Get performance analytics
   */
  async getPerformanceAnalytics(stationId, timeRange) {
    try {
      const timeRangeCondition = this.getTimeRangeCondition(timeRange);

      const query = `
        SELECT 
          AVG(wattage) as average_wattage,
          AVG(vmp) as average_vmp,
          AVG(imp) as average_imp,
          COUNT(*) as total_panels
        FROM performance_data 
        WHERE station_id = $1 
        AND created_at >= $2
        AND wattage IS NOT NULL
      `;

      const result = await databaseManager.execute(query, [stationId, timeRangeCondition]);
      
      // Get efficiency distribution
      const distributionQuery = `
        SELECT 
          CASE 
            WHEN (wattage / panel_spec_wattage) > 0.20 THEN '>20%'
            WHEN (wattage / panel_spec_wattage) BETWEEN 0.18 AND 0.20 THEN '18-20%'
            WHEN (wattage / panel_spec_wattage) BETWEEN 0.16 AND 0.18 THEN '16-18%'
            ELSE '<16%'
          END as efficiency_range,
          COUNT(*) as count
        FROM performance_data p
        JOIN panels pan ON p.panel_id = pan.id
        WHERE p.station_id = $1 
        AND p.created_at >= $2
        AND p.wattage IS NOT NULL
        AND pan.spec_wattage IS NOT NULL
        GROUP BY efficiency_range
        ORDER BY efficiency_range DESC
      `;

      const distributionResult = await databaseManager.execute(distributionQuery, [stationId, timeRangeCondition]);

      return {
        averageWattage: Math.round(parseFloat(result.rows[0]?.average_wattage || 0)),
        averageVmp: Math.round(parseFloat(result.rows[0]?.average_vmp || 0) * 100) / 100,
        averageImp: Math.round(parseFloat(result.rows[0]?.average_imp || 0) * 100) / 100,
        efficiencyDistribution: distributionResult.rows.map(row => ({
          range: row.efficiency_range,
          count: parseInt(row.count)
        }))
      };
    } catch (error) {
      manufacturingLogger.error('Error getting performance analytics', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Get statistical process control data
   */
  async getSPCData(stationId, metric, timeRange) {
    try {
      const timeRangeCondition = this.getTimeRangeCondition(timeRange);

      let query;
      switch (metric) {
        case 'wattage':
          query = `
            SELECT 
              created_at,
              wattage as value
            FROM performance_data 
            WHERE station_id = $1 
            AND created_at >= $2
            AND wattage IS NOT NULL
            ORDER BY created_at
          `;
          break;
        case 'quality':
          query = `
            SELECT 
              completed_at as created_at,
              CASE WHEN quality_inspection_result = 'pass' THEN 1 ELSE 0 END as value
            FROM panel_workflow_status 
            WHERE station_id = $1 
            AND completed_at >= $2
            AND quality_inspection_result IS NOT NULL
            ORDER BY completed_at
          `;
          break;
        default:
          throw new ManufacturingError(`Unsupported SPC metric: ${metric}`, 'VALIDATION_ERROR');
      }

      const result = await databaseManager.execute(query, [stationId, timeRangeCondition]);
      
      // Calculate control limits (simplified)
      const values = result.rows.map(row => parseFloat(row.value));
      const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
      const stdDev = Math.sqrt(values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length);
      
      return {
        data: result.rows.map(row => ({
          timestamp: row.created_at.toISOString(),
          value: parseFloat(row.value)
        })),
        controlLimits: {
          upperControlLimit: mean + (3 * stdDev),
          lowerControlLimit: mean - (3 * stdDev),
          upperWarningLimit: mean + (2 * stdDev),
          lowerWarningLimit: mean - (2 * stdDev),
          centerLine: mean
        },
        statistics: {
          mean,
          stdDev,
          min: Math.min(...values),
          max: Math.max(...values)
        }
      };
    } catch (error) {
      manufacturingLogger.error('Error getting SPC data', { error: error.message, stationId, metric, timeRange });
      throw error;
    }
  }

  /**
   * Get predictive analytics data
   */
  async getPredictiveAnalytics(stationId, timeRange) {
    try {
      const timeRangeCondition = this.getTimeRangeCondition(timeRange);

      // Get historical data for trend analysis
      const query = `
        SELECT 
          DATE_TRUNC('day', created_at) as date,
          COUNT(*) as daily_count,
          AVG(CASE WHEN quality_inspection_result = 'pass' THEN 1 ELSE 0 END) as daily_pass_rate,
          AVG(wattage) as daily_avg_wattage
        FROM panel_workflow_status pws
        LEFT JOIN performance_data pd ON pws.panel_id = pd.panel_id
        WHERE pws.station_id = $1 
        AND pws.created_at >= $2
        GROUP BY DATE_TRUNC('day', created_at)
        ORDER BY date
      `;

      const result = await databaseManager.execute(query, [stationId, timeRangeCondition]);

      // Simple trend prediction (in a real implementation, this would use ML models)
      const historicalData = result.rows.map(row => ({
        date: row.date.toISOString(),
        dailyCount: parseInt(row.daily_count),
        dailyPassRate: parseFloat(row.daily_pass_rate || 0),
        dailyAvgWattage: parseFloat(row.daily_avg_wattage || 0)
      }));

      const predictions = this.generatePredictions(historicalData);

      return {
        historicalData,
        predictions,
        confidence: 0.85 // Mock confidence level
      };
    } catch (error) {
      manufacturingLogger.error('Error getting predictive analytics', { error: error.message, stationId, timeRange });
      throw error;
    }
  }

  /**
   * Export data as PDF report
   */
  async exportData(reportType, timeRange, format = 'pdf') {
    try {
      manufacturingLogger.info('Exporting data', { reportType, timeRange, format });

      const analyticsData = await this.getAnalyticsData('station4', timeRange);
      
      const reportData = {
        reportType,
        timeRange,
        generatedAt: new Date().toISOString(),
        stationId: 'station4',
        data: analyticsData
      };

      if (format === 'pdf') {
        return await pdfService.generateAnalyticsReport(reportData);
      } else {
        throw new ManufacturingError(`Unsupported export format: ${format}`, 'VALIDATION_ERROR');
      }
    } catch (error) {
      manufacturingLogger.error('Error exporting data', { error: error.message, reportType, timeRange });
      throw error;
    }
  }

  /**
   * Generate automated reports
   */
  async generateAutomatedReports(reportTypes, schedule, emailRecipients) {
    try {
      manufacturingLogger.info('Generating automated reports', { reportTypes, schedule });

      // This would typically integrate with a job scheduler like Bull or Agenda
      const reportJobs = reportTypes.map(reportType => ({
        id: `automated-report-${reportType}-${Date.now()}`,
        type: reportType,
        schedule,
        emailRecipients,
        status: 'scheduled',
        createdAt: new Date().toISOString()
      }));

      // Store report jobs in database
      for (const job of reportJobs) {
        await databaseManager.execute(
          'INSERT INTO automated_reports (id, type, schedule, email_recipients, status, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
          [job.id, job.type, job.schedule, JSON.stringify(job.emailRecipients), job.status, job.createdAt]
        );
      }

      manufacturingLogger.info('Automated reports scheduled successfully', { reportTypes, schedule });
      return { scheduledJobs: reportJobs };
    } catch (error) {
      manufacturingLogger.error('Error generating automated reports', { error: error.message, reportTypes, schedule });
      throw error;
    }
  }

  /**
   * Helper method to get time range condition
   */
  getTimeRangeCondition(timeRange) {
    const now = new Date();
    switch (timeRange) {
      case 'today':
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
      case 'week':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      case 'month':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      case 'quarter':
        return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    }
  }

  /**
   * Calculate trend from weekly data
   */
  calculateTrend(weeklyData) {
    if (weeklyData.length < 2) return 'stable';
    
    const recent = weeklyData.slice(-3);
    const older = weeklyData.slice(0, -3);
    
    if (recent.length === 0 || older.length === 0) return 'stable';
    
    const recentAvg = recent.reduce((sum, row) => sum + parseFloat(row.pass_rate || 0), 0) / recent.length;
    const olderAvg = older.reduce((sum, row) => sum + parseFloat(row.pass_rate || 0), 0) / older.length;
    
    const diff = recentAvg - olderAvg;
    if (diff > 2) return 'up';
    if (diff < -2) return 'down';
    return 'stable';
  }

  /**
   * Generate simple predictions
   */
  generatePredictions(historicalData) {
    if (historicalData.length < 3) {
      return {
        nextDay: { dailyCount: 0, dailyPassRate: 0, dailyAvgWattage: 0 },
        nextWeek: { dailyCount: 0, dailyPassRate: 0, dailyAvgWattage: 0 }
      };
    }

    const recent = historicalData.slice(-7);
    const avgCount = recent.reduce((sum, day) => sum + day.dailyCount, 0) / recent.length;
    const avgPassRate = recent.reduce((sum, day) => sum + day.dailyPassRate, 0) / recent.length;
    const avgWattage = recent.reduce((sum, day) => sum + day.dailyAvgWattage, 0) / recent.length;

    return {
      nextDay: {
        dailyCount: Math.round(avgCount),
        dailyPassRate: Math.round(avgPassRate * 100) / 100,
        dailyAvgWattage: Math.round(avgWattage)
      },
      nextWeek: {
        dailyCount: Math.round(avgCount * 7),
        dailyPassRate: Math.round(avgPassRate * 100) / 100,
        dailyAvgWattage: Math.round(avgWattage)
      }
    };
  }
}

export default new Station4AnalyticsService();
