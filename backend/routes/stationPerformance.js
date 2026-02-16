/**
 * Station Performance API Routes
 * API endpoints for station performance monitoring
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import stationPerformanceService from '../services/stationPerformanceService.js';

const router = express.Router();

/**
 * @route   POST /api/v1/station-performance/inspection/start
 * @desc    Record inspection start
 * @access  Private (Inspector role)
 * @body    { stationId, panelId, operatorId, metadata }
 */
router.post('/inspection/start', asyncHandler(async (req, res) => {
  const { stationId, panelId, operatorId, metadata = {} } = req.body;

  // Validation
  if (!stationId || !panelId || !operatorId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
      code: 'MISSING_FIELDS',
      required: ['stationId', 'panelId', 'operatorId']
    });
  }

  try {
    const inspectionId = stationPerformanceService.recordInspectionStart(
      stationId,
      panelId,
      operatorId,
      metadata
    );

    return res.status(201).json({
      success: true,
      data: { inspectionId }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to record inspection start',
      code: 'RECORD_INSPECTION_START_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/station-performance/inspection/complete
 * @desc    Record inspection completion
 * @access  Private (Inspector role)
 * @body    { inspectionId, success, results }
 */
router.post('/inspection/complete', asyncHandler(async (req, res) => {
  const { inspectionId, success, results = {} } = req.body;

  // Validation
  if (!inspectionId || typeof success !== 'boolean') {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
      code: 'MISSING_FIELDS',
      required: ['inspectionId', 'success']
    });
  }

  try {
    const inspection = stationPerformanceService.recordInspectionComplete(
      inspectionId,
      success,
      results
    );

    return res.status(200).json({
      success: true,
      data: inspection
    });
  } catch (err) {
    if (err.code === 'INSPECTION_NOT_FOUND') {
      return res.status(404).json({
        success: false,
        error: 'Inspection not found',
        code: 'INSPECTION_NOT_FOUND'
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Failed to record inspection completion',
      code: 'RECORD_INSPECTION_COMPLETE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/station-performance/error
 * @desc    Record error occurrence
 * @access  Private (Inspector role)
 * @body    { stationId, errorType, operatorId, errorData }
 */
router.post('/error', asyncHandler(async (req, res) => {
  const { stationId, errorType, operatorId, errorData = {} } = req.body;

  // Validation
  if (!stationId || !errorType || !operatorId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
      code: 'MISSING_FIELDS',
      required: ['stationId', 'errorType', 'operatorId']
    });
  }

  try {
    stationPerformanceService.recordError(stationId, errorType, operatorId, errorData);

    return res.status(201).json({
      success: true,
      message: 'Error recorded successfully'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to record error',
      code: 'RECORD_ERROR_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/station-performance/metrics/:stationId
 * @desc    Get station performance metrics
 * @access  Private (Inspector role)
 * @param   stationId - Station identifier
 * @query   timePeriod - Time period for metrics (REAL_TIME, HOURLY, DAILY, WEEKLY, MONTHLY)
 */
router.get('/metrics/:stationId', asyncHandler(async (req, res) => {
  const stationId = req.params.stationId.toUpperCase();
  const timePeriod = req.query.timePeriod || 'REAL_TIME';

  if (!['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY'].includes(timePeriod)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid time period',
      code: 'INVALID_TIME_PERIOD',
      validValues: ['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY']
    });
  }

  try {
    const metrics = stationPerformanceService.getStationMetrics(stationId, timePeriod);

    return res.status(200).json({
      success: true,
      data: metrics
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get station metrics',
      code: 'GET_STATION_METRICS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/station-performance/metrics
 * @desc    Get all stations performance summary
 * @access  Private (Admin role)
 * @query   timePeriod - Time period for metrics
 */
router.get('/metrics', asyncHandler(async (req, res) => {
  const timePeriod = req.query.timePeriod || 'REAL_TIME';

  if (!['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY'].includes(timePeriod)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid time period',
      code: 'INVALID_TIME_PERIOD',
      validValues: ['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY']
    });
  }

  try {
    const metrics = stationPerformanceService.getAllStationsMetrics(timePeriod);

    return res.status(200).json({
      success: true,
      data: metrics
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get all stations metrics',
      code: 'GET_ALL_STATIONS_METRICS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/station-performance/operator/:operatorId
 * @desc    Get operator performance metrics
 * @access  Private (Inspector role)
 * @param   operatorId - Operator identifier
 * @query   timePeriod - Time period for metrics
 */
router.get('/operator/:operatorId', asyncHandler(async (req, res) => {
  const operatorId = req.params.operatorId;
  const timePeriod = req.query.timePeriod || 'REAL_TIME';

  if (!['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY'].includes(timePeriod)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid time period',
      code: 'INVALID_TIME_PERIOD',
      validValues: ['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY']
    });
  }

  try {
    const metrics = stationPerformanceService.getOperatorMetrics(operatorId, timePeriod);

    return res.status(200).json({
      success: true,
      data: metrics
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get operator metrics',
      code: 'GET_OPERATOR_METRICS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/station-performance/historical/:stationId
 * @desc    Get historical performance data for station
 * @access  Private (Inspector role)
 * @param   stationId - Station identifier
 * @query   timePeriod - Time period for data
 * @query   limit - Number of data points to return
 */
router.get('/historical/:stationId', asyncHandler(async (req, res) => {
  const stationId = req.params.stationId.toUpperCase();
  const timePeriod = req.query.timePeriod || 'DAILY';
  const limit = parseInt(req.query.limit) || 30;

  if (!['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY'].includes(timePeriod)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid time period',
      code: 'INVALID_TIME_PERIOD',
      validValues: ['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY']
    });
  }

  try {
    const historicalData = stationPerformanceService.getHistoricalData(stationId, timePeriod, limit);

    return res.status(200).json({
      success: true,
      data: historicalData
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get historical data',
      code: 'GET_HISTORICAL_DATA_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/station-performance/historical
 * @desc    Get historical performance data for all stations
 * @access  Private (Admin role)
 * @query   timePeriod - Time period for data
 * @query   limit - Number of data points to return
 */
router.get('/historical', asyncHandler(async (req, res) => {
  const timePeriod = req.query.timePeriod || 'DAILY';
  const limit = parseInt(req.query.limit) || 30;

  if (!['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY'].includes(timePeriod)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid time period',
      code: 'INVALID_TIME_PERIOD',
      validValues: ['REAL_TIME', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY']
    });
  }

  try {
    const historicalData = stationPerformanceService.getHistoricalData(null, timePeriod, limit);

    return res.status(200).json({
      success: true,
      data: historicalData
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get historical data',
      code: 'GET_HISTORICAL_DATA_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/station-performance/operators/:stationId
 * @desc    Get station operators
 * @access  Private (Inspector role)
 * @param   stationId - Station identifier
 */
router.get('/operators/:stationId', asyncHandler(async (req, res) => {
  const stationId = req.params.stationId.toUpperCase();

  try {
    // This would typically come from a database query
    // For now, return a mock list of operators
    const operators = ['OP_001', 'OP_002', 'OP_003'];

    return res.status(200).json({
      success: true,
      data: operators
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get station operators',
      code: 'GET_STATION_OPERATORS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/station-performance/alerts
 * @desc    Get performance alerts
 * @access  Private (Admin role)
 */
router.get('/alerts', asyncHandler(async (req, res) => {
  try {
    const allMetrics = stationPerformanceService.getAllStationsMetrics('REAL_TIME');
    const alerts = allMetrics.alerts || [];

    return res.status(200).json({
      success: true,
      data: alerts
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get performance alerts',
      code: 'GET_PERFORMANCE_ALERTS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/station-performance/status
 * @desc    Get service status
 * @access  Private (Admin role)
 */
router.get('/status', asyncHandler(async (req, res) => {
  try {
    const status = stationPerformanceService.getStatus();

    return res.status(200).json({
      success: true,
      data: status
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get service status',
      code: 'STATUS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

export default router;
