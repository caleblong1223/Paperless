/**
 * Station 4 Analytics Controller
 * Handles analytics and reporting endpoints
 */

import { manufacturingLogger } from '../../middleware/logger.js';
import { successResponse, errorResponse } from '../../utils/responseUtils.js';
import station4AnalyticsService from '../../services/station4AnalyticsService.js';

/**
 * @desc Get comprehensive analytics data for Station 4
 * @route GET /api/v1/station4/analytics
 * @access Private (Station 4)
 */
export const getAnalyticsData = async (req, res) => {
  try {
    const { stationId, timeRange = 'week' } = req.query;
    
    manufacturingLogger.info('Getting analytics data', { stationId, timeRange });

    const analyticsData = await station4AnalyticsService.getAnalyticsData(stationId, timeRange);

    return res.status(200).json(successResponse(analyticsData, 'Analytics data retrieved successfully'));
  } catch (error) {
    manufacturingLogger.error('Error getting analytics data', { 
      error: error.message, 
      stationId: req.query.stationId 
    });
    return res.status(500).json(errorResponse(error.message, 500));
  }
};

/**
 * @desc Get quality metrics for Station 4
 * @route GET /api/v1/station4/quality-metrics
 * @access Private (Station 4)
 */
export const getQualityMetrics = async (req, res) => {
  try {
    const { stationId, timeRange = 'week' } = req.query;
    
    manufacturingLogger.info('Getting quality metrics', { stationId, timeRange });

    const qualityMetrics = await station4AnalyticsService.getQualityMetrics(stationId, timeRange);

    return res.status(200).json(successResponse(qualityMetrics, 'Quality metrics retrieved successfully'));
  } catch (error) {
    manufacturingLogger.error('Error getting quality metrics', { 
      error: error.message, 
      stationId: req.query.stationId 
    });
    return res.status(500).json(errorResponse(error.message, 500));
  }
};

/**
 * @desc Get performance analytics for Station 4
 * @route GET /api/v1/station4/performance-analytics
 * @access Private (Station 4)
 */
export const getPerformanceAnalytics = async (req, res) => {
  try {
    const { stationId, timeRange = 'week' } = req.query;
    
    manufacturingLogger.info('Getting performance analytics', { stationId, timeRange });

    const performanceAnalytics = await station4AnalyticsService.getPerformanceAnalytics(stationId, timeRange);

    return res.status(200).json(successResponse(performanceAnalytics, 'Performance analytics retrieved successfully'));
  } catch (error) {
    manufacturingLogger.error('Error getting performance analytics', { 
      error: error.message, 
      stationId: req.query.stationId 
    });
    return res.status(500).json(errorResponse(error.message, 500));
  }
};

/**
 * @desc Get statistical process control data
 * @route GET /api/v1/station4/spc-data
 * @access Private (Station 4)
 */
export const getSPCData = async (req, res) => {
  try {
    const { stationId, metric, timeRange = 'week' } = req.query;
    
    manufacturingLogger.info('Getting SPC data', { stationId, metric, timeRange });

    const spcData = await station4AnalyticsService.getSPCData(stationId, metric, timeRange);

    return res.status(200).json(successResponse(spcData, 'SPC data retrieved successfully'));
  } catch (error) {
    manufacturingLogger.error('Error getting SPC data', { 
      error: error.message, 
      stationId: req.query.stationId,
      metric: req.query.metric
    });
    return res.status(500).json(errorResponse(error.message, 500));
  }
};

/**
 * @desc Get predictive analytics data
 * @route GET /api/v1/station4/predictive-analytics
 * @access Private (Station 4)
 */
export const getPredictiveAnalytics = async (req, res) => {
  try {
    const { stationId, timeRange = 'week' } = req.query;
    
    manufacturingLogger.info('Getting predictive analytics', { stationId, timeRange });

    const predictiveAnalytics = await station4AnalyticsService.getPredictiveAnalytics(stationId, timeRange);

    return res.status(200).json(successResponse(predictiveAnalytics, 'Predictive analytics retrieved successfully'));
  } catch (error) {
    manufacturingLogger.error('Error getting predictive analytics', { 
      error: error.message, 
      stationId: req.query.stationId 
    });
    return res.status(500).json(errorResponse(error.message, 500));
  }
};

/**
 * @desc Generate and export report
 * @route POST /api/v1/station4/export-data
 * @access Private (Station 4)
 */
export const exportData = async (req, res) => {
  try {
    const { reportType, timeRange, format = 'pdf' } = req.body;
    
    manufacturingLogger.info('Exporting data', { reportType, timeRange, format });

    const reportData = await station4AnalyticsService.exportData(reportType, timeRange, format);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="station4-${reportType}-report-${new Date().toISOString().split('T')[0]}.pdf"`);
    
    return res.status(200).send(reportData);
  } catch (error) {
    manufacturingLogger.error('Error exporting data', { 
      error: error.message, 
      reportType: req.body.reportType 
    });
    return res.status(500).json(errorResponse(error.message, 500));
  }
};

/**
 * @desc Generate automated reports
 * @route POST /api/v1/station4/generate-reports
 * @access Private (Station 4)
 */
export const generateReports = async (req, res) => {
  try {
    const { reportTypes, schedule, emailRecipients } = req.body;
    
    manufacturingLogger.info('Generating automated reports', { reportTypes, schedule });

    const reportGeneration = await station4AnalyticsService.generateAutomatedReports(reportTypes, schedule, emailRecipients);

    return res.status(200).json(successResponse(reportGeneration, 'Automated reports scheduled successfully'));
  } catch (error) {
    manufacturingLogger.error('Error generating automated reports', { 
      error: error.message, 
      reportTypes: req.body.reportTypes 
    });
    return res.status(500).json(errorResponse(error.message, 500));
  }
};

export default {
  getAnalyticsData,
  getQualityMetrics,
  getPerformanceAnalytics,
  getSPCData,
  getPredictiveAnalytics,
  exportData,
  generateReports
};
