/**
 * Station Performance Monitoring Service
 * Tracks inspection duration, throughput, error rates, and operator performance
 */

import { EventEmitter } from 'events';
import { WorkflowError } from '../middleware/errorHandler.js';

// Performance metric types
export const METRIC_TYPES = {
  INSPECTION_DURATION: 'INSPECTION_DURATION',
  THROUGHPUT: 'THROUGHPUT',
  ERROR_RATE: 'ERROR_RATE',
  OPERATOR_PERFORMANCE: 'OPERATOR_PERFORMANCE',
  QUALITY_SCORE: 'QUALITY_SCORE',
  EFFICIENCY: 'EFFICIENCY'
};

// Time periods for metrics
export const TIME_PERIODS = {
  REAL_TIME: 'REAL_TIME',
  HOURLY: 'HOURLY',
  DAILY: 'DAILY',
  WEEKLY: 'WEEKLY',
  MONTHLY: 'MONTHLY'
};

// Performance thresholds
export const PERFORMANCE_THRESHOLDS = {
  EXCELLENT: 90,
  GOOD: 75,
  AVERAGE: 60,
  POOR: 45,
  CRITICAL: 30
};

/**
 * Station Performance Service Class
 */
export class StationPerformanceService extends EventEmitter {
  constructor() {
    super();
    this.metrics = new Map(); // stationId -> metrics
    this.operatorMetrics = new Map(); // operatorId -> metrics
    this.historicalData = new Map(); // timePeriod -> data
    this.realTimeMetrics = new Map(); // stationId -> real-time data
    this.initialized = false;
  }

  /**
   * Initialize the performance monitoring service
   */
  async initialize() {
    this.initialized = true;
    this.startRealTimeMonitoring();
    this.emit('initialized', { timestamp: new Date() });
  }

  /**
   * Record inspection start
   * @param {string} stationId - Station identifier
   * @param {string} panelId - Panel identifier
   * @param {string} operatorId - Operator identifier
   * @param {Object} metadata - Additional metadata
   */
  recordInspectionStart(stationId, panelId, operatorId, metadata = {}) {
    if (!this.initialized) {
      throw new WorkflowError('StationPerformanceService not initialized', panelId, 'RECORD_START', 'NOT_INITIALIZED');
    }

    const inspectionId = this.generateInspectionId();
    const startTime = new Date();

    const inspection = {
      inspectionId,
      stationId,
      panelId,
      operatorId,
      startTime: startTime.toISOString(),
      endTime: null,
      duration: null,
      status: 'IN_PROGRESS',
      metadata,
      createdAt: startTime.toISOString()
    };

    // Store inspection data
    this.storeInspectionData(stationId, inspection);
    
    // Update real-time metrics
    this.updateRealTimeMetrics(stationId, 'INSPECTION_STARTED', inspection);

    this.emit('inspectionStarted', inspection);
    return inspectionId;
  }

  /**
   * Record inspection completion
   * @param {string} inspectionId - Inspection identifier
   * @param {boolean} success - Whether inspection was successful
   * @param {Object} results - Inspection results
   */
  recordInspectionComplete(inspectionId, success, results = {}) {
    if (!this.initialized) {
      throw new WorkflowError('StationPerformanceService not initialized', inspectionId, 'RECORD_COMPLETE', 'NOT_INITIALIZED');
    }

    const inspection = this.findInspection(inspectionId);
    if (!inspection) {
      throw new WorkflowError('Inspection not found', inspectionId, 'RECORD_COMPLETE', 'INSPECTION_NOT_FOUND');
    }

    const endTime = new Date();
    const duration = Math.round((endTime - new Date(inspection.startTime)) / 1000); // seconds

    inspection.endTime = endTime.toISOString();
    inspection.duration = duration;
    inspection.status = success ? 'COMPLETED' : 'FAILED';
    inspection.results = results;

    // Update metrics
    this.updateStationMetrics(inspection.stationId, inspection);
    this.updateOperatorMetrics(inspection.operatorId, inspection);
    this.updateRealTimeMetrics(inspection.stationId, 'INSPECTION_COMPLETED', inspection);

    this.emit('inspectionCompleted', inspection);
    return inspection;
  }

  /**
   * Record error occurrence
   * @param {string} stationId - Station identifier
   * @param {string} errorType - Type of error
   * @param {string} operatorId - Operator identifier
   * @param {Object} errorData - Error details
   */
  recordError(stationId, errorType, operatorId, errorData = {}) {
    if (!this.initialized) {
      throw new WorkflowError('StationPerformanceService not initialized', null, 'RECORD_ERROR', 'NOT_INITIALIZED');
    }

    const error = {
      errorId: this.generateErrorId(),
      stationId,
      errorType,
      operatorId,
      timestamp: new Date().toISOString(),
      errorData,
      severity: this.calculateErrorSeverity(errorType, errorData)
    };

    // Store error data
    this.storeErrorData(stationId, error);
    
    // Update real-time metrics
    this.updateRealTimeMetrics(stationId, 'ERROR_RECORDED', error);

    this.emit('errorRecorded', error);
    return error;
  }

  /**
   * Get station performance metrics
   * @param {string} stationId - Station identifier
   * @param {string} timePeriod - Time period for metrics
   * @returns {Object} Performance metrics
   */
  getStationMetrics(stationId, timePeriod = TIME_PERIODS.REAL_TIME) {
    if (!this.initialized) {
      throw new WorkflowError('StationPerformanceService not initialized', null, 'GET_METRICS', 'NOT_INITIALIZED');
    }

    const stationData = this.metrics.get(stationId) || {};
    const realTimeData = this.realTimeMetrics.get(stationId) || {};

    return {
      stationId,
      timePeriod,
      timestamp: new Date().toISOString(),
      inspectionDuration: this.calculateInspectionDuration(stationData, timePeriod),
      throughput: this.calculateThroughput(stationData, timePeriod),
      errorRate: this.calculateErrorRate(stationData, timePeriod),
      qualityScore: this.calculateQualityScore(stationData, timePeriod),
      efficiency: this.calculateEfficiency(stationData, timePeriod),
      realTime: {
        activeInspections: realTimeData.activeInspections || 0,
        currentThroughput: realTimeData.currentThroughput || 0,
        recentErrors: realTimeData.recentErrors || 0
      },
      trends: this.calculateTrends(stationData, timePeriod),
      performance: this.calculatePerformanceLevel(stationData, timePeriod)
    };
  }

  /**
   * Get operator performance metrics
   * @param {string} operatorId - Operator identifier
   * @param {string} timePeriod - Time period for metrics
   * @returns {Object} Operator performance metrics
   */
  getOperatorMetrics(operatorId, timePeriod = TIME_PERIODS.REAL_TIME) {
    if (!this.initialized) {
      throw new WorkflowError('StationPerformanceService not initialized', null, 'GET_OPERATOR_METRICS', 'NOT_INITIALIZED');
    }

    const operatorData = this.operatorMetrics.get(operatorId) || {};

    return {
      operatorId,
      timePeriod,
      timestamp: new Date().toISOString(),
      totalInspections: this.getTotalInspections(operatorData, timePeriod),
      averageDuration: this.calculateAverageDuration(operatorData, timePeriod),
      successRate: this.calculateSuccessRate(operatorData, timePeriod),
      errorRate: this.calculateOperatorErrorRate(operatorData, timePeriod),
      qualityScore: this.calculateOperatorQualityScore(operatorData, timePeriod),
      efficiency: this.calculateOperatorEfficiency(operatorData, timePeriod),
      performance: this.calculateOperatorPerformanceLevel(operatorData, timePeriod),
      trends: this.calculateOperatorTrends(operatorData, timePeriod)
    };
  }

  /**
   * Get all stations performance summary
   * @param {string} timePeriod - Time period for metrics
   * @returns {Object} All stations performance summary
   */
  getAllStationsMetrics(timePeriod = TIME_PERIODS.REAL_TIME) {
    if (!this.initialized) {
      throw new WorkflowError('StationPerformanceService not initialized', null, 'GET_ALL_METRICS', 'NOT_INITIALIZED');
    }

    const summary = {
      timePeriod,
      timestamp: new Date().toISOString(),
      totalStations: this.metrics.size,
      overallThroughput: 0,
      overallErrorRate: 0,
      overallQualityScore: 0,
      overallEfficiency: 0,
      stations: [],
      topPerformers: [],
      bottomPerformers: [],
      alerts: []
    };

    // Calculate metrics for each station
    for (const [stationId, stationData] of this.metrics.entries()) {
      const stationMetrics = this.getStationMetrics(stationId, timePeriod);
      summary.stations.push(stationMetrics);
      
      summary.overallThroughput += stationMetrics.throughput.current;
      summary.overallErrorRate += stationMetrics.errorRate.current;
      summary.overallQualityScore += stationMetrics.qualityScore.current;
      summary.overallEfficiency += stationMetrics.efficiency.current;
    }

    // Calculate averages
    if (summary.stations.length > 0) {
      summary.overallThroughput /= summary.stations.length;
      summary.overallErrorRate /= summary.stations.length;
      summary.overallQualityScore /= summary.stations.length;
      summary.overallEfficiency /= summary.stations.length;
    }

    // Identify top and bottom performers
    summary.topPerformers = summary.stations
      .sort((a, b) => b.qualityScore.current - a.qualityScore.current)
      .slice(0, 3);
    
    summary.bottomPerformers = summary.stations
      .sort((a, b) => a.qualityScore.current - b.qualityScore.current)
      .slice(0, 3);

    // Generate alerts
    summary.alerts = this.generateAlerts(summary.stations);

    return summary;
  }

  /**
   * Get historical performance data
   * @param {string} stationId - Station identifier (optional)
   * @param {string} timePeriod - Time period for data
   * @param {number} limit - Number of data points to return
   * @returns {Object} Historical performance data
   */
  getHistoricalData(stationId = null, timePeriod = TIME_PERIODS.DAILY, limit = 30) {
    if (!this.initialized) {
      throw new WorkflowError('StationPerformanceService not initialized', null, 'GET_HISTORICAL', 'NOT_INITIALIZED');
    }

    const historicalData = this.historicalData.get(timePeriod) || [];
    
    if (stationId) {
      return historicalData
        .filter(data => data.stationId === stationId)
        .slice(-limit);
    }

    return historicalData.slice(-limit);
  }

  /**
   * Start real-time monitoring
   */
  startRealTimeMonitoring() {
    // Update real-time metrics every 30 seconds
    setInterval(() => {
      this.updateAllRealTimeMetrics();
    }, 30000);

    // Store historical data every hour
    setInterval(() => {
      this.storeHistoricalData();
    }, 3600000);
  }

  /**
   * Update real-time metrics for all stations
   */
  updateAllRealTimeMetrics() {
    for (const [stationId, stationData] of this.metrics.entries()) {
      this.updateRealTimeMetrics(stationId, 'PERIODIC_UPDATE', stationData);
    }
  }

  /**
   * Store historical data
   */
  storeHistoricalData() {
    const timestamp = new Date();
    const hourlyData = {
      timestamp: timestamp.toISOString(),
      period: TIME_PERIODS.HOURLY,
      stations: []
    };

    for (const [stationId, stationData] of this.metrics.entries()) {
      const metrics = this.getStationMetrics(stationId, TIME_PERIODS.HOURLY);
      hourlyData.stations.push(metrics);
    }

    // Store in historical data
    if (!this.historicalData.has(TIME_PERIODS.HOURLY)) {
      this.historicalData.set(TIME_PERIODS.HOURLY, []);
    }
    
    this.historicalData.get(TIME_PERIODS.HOURLY).push(hourlyData);
    
    // Keep only last 24 hours of hourly data
    const hourlyDataArray = this.historicalData.get(TIME_PERIODS.HOURLY);
    if (hourlyDataArray.length > 24) {
      hourlyDataArray.splice(0, hourlyDataArray.length - 24);
    }

    this.emit('historicalDataStored', hourlyData);
  }

  /**
   * Calculate inspection duration metrics
   * @param {Object} stationData - Station data
   * @param {string} timePeriod - Time period
   * @returns {Object} Duration metrics
   */
  calculateInspectionDuration(stationData, timePeriod) {
    const inspections = this.getInspectionsForPeriod(stationData, timePeriod);
    
    if (inspections.length === 0) {
      return { current: 0, average: 0, min: 0, max: 0, trend: 0 };
    }

    const durations = inspections.map(i => i.duration).filter(d => d !== null);
    
    if (durations.length === 0) {
      return { current: 0, average: 0, min: 0, max: 0, trend: 0 };
    }

    const current = durations[durations.length - 1] || 0;
    const average = durations.reduce((sum, d) => sum + d, 0) / durations.length;
    const min = Math.min(...durations);
    const max = Math.max(...durations);
    const trend = this.calculateTrend(durations);

    return { current, average, min, max, trend };
  }

  /**
   * Calculate throughput metrics
   * @param {Object} stationData - Station data
   * @param {string} timePeriod - Time period
   * @returns {Object} Throughput metrics
   */
  calculateThroughput(stationData, timePeriod) {
    const inspections = this.getInspectionsForPeriod(stationData, timePeriod);
    const completedInspections = inspections.filter(i => i.status === 'COMPLETED');
    
    const periodMinutes = this.getPeriodMinutes(timePeriod);
    const current = completedInspections.length / (periodMinutes / 60); // per hour
    
    const trend = this.calculateThroughputTrend(completedInspections, timePeriod);

    return { current, trend, completed: completedInspections.length };
  }

  /**
   * Calculate error rate metrics
   * @param {Object} stationData - Station data
   * @param {string} timePeriod - Time period
   * @returns {Object} Error rate metrics
   */
  calculateErrorRate(stationData, timePeriod) {
    const inspections = this.getInspectionsForPeriod(stationData, timePeriod);
    const errors = stationData.errors || [];
    const errorInspections = errors.filter(e => this.isErrorInPeriod(e, timePeriod));
    
    const totalInspections = inspections.length;
    const current = totalInspections > 0 ? (errorInspections.length / totalInspections) * 100 : 0;
    
    const trend = this.calculateErrorRateTrend(errorInspections, timePeriod);

    return { current, trend, total: errorInspections.length };
  }

  /**
   * Calculate quality score metrics
   * @param {Object} stationData - Station data
   * @param {string} timePeriod - Time period
   * @returns {Object} Quality score metrics
   */
  calculateQualityScore(stationData, timePeriod) {
    const inspections = this.getInspectionsForPeriod(stationData, timePeriod);
    const completedInspections = inspections.filter(i => i.status === 'COMPLETED');
    
    if (completedInspections.length === 0) {
      return { current: 0, average: 0, trend: 0 };
    }

    const scores = completedInspections.map(i => i.results?.qualityScore || 0);
    const current = scores[scores.length - 1] || 0;
    const average = scores.reduce((sum, s) => sum + s, 0) / scores.length;
    const trend = this.calculateTrend(scores);

    return { current, average, trend };
  }

  /**
   * Calculate efficiency metrics
   * @param {Object} stationData - Station data
   * @param {string} timePeriod - Time period
   * @returns {Object} Efficiency metrics
   */
  calculateEfficiency(stationData, timePeriod) {
    const inspections = this.getInspectionsForPeriod(stationData, timePeriod);
    const completedInspections = inspections.filter(i => i.status === 'COMPLETED');
    
    if (completedInspections.length === 0) {
      return { current: 0, average: 0, trend: 0 };
    }

    // Efficiency = (successful inspections / total time) * 100
    const totalTime = completedInspections.reduce((sum, i) => sum + (i.duration || 0), 0);
    const successfulInspections = completedInspections.filter(i => i.results?.success !== false);
    
    const current = totalTime > 0 ? (successfulInspections.length / (totalTime / 3600)) * 100 : 0;
    const average = current; // Simplified for now
    const trend = this.calculateEfficiencyTrend(completedInspections, timePeriod);

    return { current, average, trend };
  }

  /**
   * Calculate performance level based on metrics
   * @param {Object} stationData - Station data
   * @param {string} timePeriod - Time period
   * @returns {string} Performance level
   */
  calculatePerformanceLevel(stationData, timePeriod) {
    const qualityScore = this.calculateQualityScore(stationData, timePeriod);
    const errorRate = this.calculateErrorRate(stationData, timePeriod);
    const efficiency = this.calculateEfficiency(stationData, timePeriod);
    
    const overallScore = (qualityScore.average + (100 - errorRate.current) + efficiency.average) / 3;
    
    if (overallScore >= PERFORMANCE_THRESHOLDS.EXCELLENT) return 'EXCELLENT';
    if (overallScore >= PERFORMANCE_THRESHOLDS.GOOD) return 'GOOD';
    if (overallScore >= PERFORMANCE_THRESHOLDS.AVERAGE) return 'AVERAGE';
    if (overallScore >= PERFORMANCE_THRESHOLDS.POOR) return 'POOR';
    return 'CRITICAL';
  }

  /**
   * Generate performance alerts
   * @param {Array} stations - Station metrics
   * @returns {Array} Performance alerts
   */
  generateAlerts(stations) {
    const alerts = [];
    
    for (const station of stations) {
      if (station.errorRate.current > 20) {
        alerts.push({
          type: 'HIGH_ERROR_RATE',
          stationId: station.stationId,
          message: `High error rate: ${station.errorRate.current.toFixed(1)}%`,
          severity: 'HIGH',
          timestamp: new Date().toISOString()
        });
      }
      
      if (station.qualityScore.current < 70) {
        alerts.push({
          type: 'LOW_QUALITY_SCORE',
          stationId: station.stationId,
          message: `Low quality score: ${station.qualityScore.current.toFixed(1)}`,
          severity: 'MEDIUM',
          timestamp: new Date().toISOString()
        });
      }
      
      if (station.throughput.current < 5) {
        alerts.push({
          type: 'LOW_THROUGHPUT',
          stationId: station.stationId,
          message: `Low throughput: ${station.throughput.current.toFixed(1)} panels/hour`,
          severity: 'MEDIUM',
          timestamp: new Date().toISOString()
        });
      }
    }
    
    return alerts;
  }

  /**
   * Get service status
   * @returns {Object} Service status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      totalStations: this.metrics.size,
      totalOperators: this.operatorMetrics.size,
      historicalDataPoints: Array.from(this.historicalData.values()).reduce((sum, data) => sum + data.length, 0),
      timestamp: new Date()
    };
  }

  // Helper methods
  generateInspectionId() {
    return `INSP_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  generateErrorId() {
    return `ERR_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  storeInspectionData(stationId, inspection) {
    if (!this.metrics.has(stationId)) {
      this.metrics.set(stationId, { inspections: [], errors: [] });
    }
    
    const stationData = this.metrics.get(stationId);
    stationData.inspections.push(inspection);
  }

  storeErrorData(stationId, error) {
    if (!this.metrics.has(stationId)) {
      this.metrics.set(stationId, { inspections: [], errors: [] });
    }
    
    const stationData = this.metrics.get(stationId);
    stationData.errors.push(error);
  }

  findInspection(inspectionId) {
    for (const stationData of this.metrics.values()) {
      const inspection = stationData.inspections.find(i => i.inspectionId === inspectionId);
      if (inspection) return inspection;
    }
    return null;
  }

  updateStationMetrics(stationId, inspection) {
    // Implementation for updating station metrics
  }

  updateOperatorMetrics(operatorId, inspection) {
    if (!this.operatorMetrics.has(operatorId)) {
      this.operatorMetrics.set(operatorId, { inspections: [], errors: [] });
    }
    
    const operatorData = this.operatorMetrics.get(operatorId);
    operatorData.inspections.push(inspection);
  }

  updateRealTimeMetrics(stationId, eventType, data) {
    if (!this.realTimeMetrics.has(stationId)) {
      this.realTimeMetrics.set(stationId, {});
    }
    
    const realTimeData = this.realTimeMetrics.get(stationId);
    
    switch (eventType) {
      case 'INSPECTION_STARTED':
        realTimeData.activeInspections = (realTimeData.activeInspections || 0) + 1;
        break;
      case 'INSPECTION_COMPLETED':
        realTimeData.activeInspections = Math.max((realTimeData.activeInspections || 1) - 1, 0);
        break;
      case 'ERROR_RECORDED':
        realTimeData.recentErrors = (realTimeData.recentErrors || 0) + 1;
        break;
    }
  }

  getInspectionsForPeriod(stationData, timePeriod) {
    const inspections = stationData.inspections || [];
    const cutoffTime = this.getCutoffTime(timePeriod);
    
    return inspections.filter(i => new Date(i.createdAt) >= cutoffTime);
  }

  getCutoffTime(timePeriod) {
    const now = new Date();
    
    switch (timePeriod) {
      case TIME_PERIODS.REAL_TIME:
        return new Date(now - 5 * 60 * 1000); // 5 minutes
      case TIME_PERIODS.HOURLY:
        return new Date(now - 60 * 60 * 1000); // 1 hour
      case TIME_PERIODS.DAILY:
        return new Date(now - 24 * 60 * 60 * 1000); // 24 hours
      case TIME_PERIODS.WEEKLY:
        return new Date(now - 7 * 24 * 60 * 60 * 1000); // 7 days
      case TIME_PERIODS.MONTHLY:
        return new Date(now - 30 * 24 * 60 * 60 * 1000); // 30 days
      default:
        return new Date(now - 24 * 60 * 60 * 1000); // Default to 24 hours
    }
  }

  getPeriodMinutes(timePeriod) {
    switch (timePeriod) {
      case TIME_PERIODS.REAL_TIME:
        return 5; // 5 minutes
      case TIME_PERIODS.HOURLY:
        return 60; // 1 hour
      case TIME_PERIODS.DAILY:
        return 1440; // 24 hours
      case TIME_PERIODS.WEEKLY:
        return 10080; // 7 days
      case TIME_PERIODS.MONTHLY:
        return 43200; // 30 days
      default:
        return 1440; // Default to 24 hours
    }
  }

  calculateTrend(values) {
    if (values.length < 2) return 0;
    
    const firstHalf = values.slice(0, Math.floor(values.length / 2));
    const secondHalf = values.slice(Math.floor(values.length / 2));
    
    const firstAvg = firstHalf.reduce((sum, v) => sum + v, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, v) => sum + v, 0) / secondHalf.length;
    
    return ((secondAvg - firstAvg) / firstAvg) * 100;
  }

  calculateErrorSeverity(errorType, errorData) {
    // Simple severity calculation based on error type
    const severityMap = {
      'CRITICAL': 5,
      'HIGH': 4,
      'MEDIUM': 3,
      'LOW': 2,
      'INFO': 1
    };
    
    return severityMap[errorType] || 3;
  }

  // Additional helper methods for specific calculations
  calculateThroughputTrend(completedInspections, timePeriod) {
    // Implementation for throughput trend calculation
    return 0;
  }

  calculateErrorRateTrend(errorInspections, timePeriod) {
    // Implementation for error rate trend calculation
    return 0;
  }

  calculateEfficiencyTrend(completedInspections, timePeriod) {
    // Implementation for efficiency trend calculation
    return 0;
  }

  calculateTrends(stationData, timePeriod) {
    // Implementation for trend calculations
    return {
      inspectionDuration: 0,
      throughput: 0,
      errorRate: 0,
      qualityScore: 0,
      efficiency: 0
    };
  }

  getTotalInspections(operatorData, timePeriod) {
    const inspections = operatorData.inspections || [];
    const cutoffTime = this.getCutoffTime(timePeriod);
    return inspections.filter(i => new Date(i.createdAt) >= cutoffTime).length;
  }

  calculateAverageDuration(operatorData, timePeriod) {
    const inspections = operatorData.inspections || [];
    const cutoffTime = this.getCutoffTime(timePeriod);
    const periodInspections = inspections.filter(i => new Date(i.createdAt) >= cutoffTime);
    
    if (periodInspections.length === 0) return 0;
    
    const durations = periodInspections.map(i => i.duration).filter(d => d !== null);
    return durations.length > 0 ? durations.reduce((sum, d) => sum + d, 0) / durations.length : 0;
  }

  calculateSuccessRate(operatorData, timePeriod) {
    const inspections = operatorData.inspections || [];
    const cutoffTime = this.getCutoffTime(timePeriod);
    const periodInspections = inspections.filter(i => new Date(i.createdAt) >= cutoffTime);
    
    if (periodInspections.length === 0) return 0;
    
    const successful = periodInspections.filter(i => i.status === 'COMPLETED' && i.results?.success !== false).length;
    return (successful / periodInspections.length) * 100;
  }

  calculateOperatorErrorRate(operatorData, timePeriod) {
    const errors = operatorData.errors || [];
    const cutoffTime = this.getCutoffTime(timePeriod);
    const periodErrors = errors.filter(e => new Date(e.timestamp) >= cutoffTime);
    
    const inspections = operatorData.inspections || [];
    const periodInspections = inspections.filter(i => new Date(i.createdAt) >= cutoffTime);
    
    if (periodInspections.length === 0) return 0;
    
    return (periodErrors.length / periodInspections.length) * 100;
  }

  calculateOperatorQualityScore(operatorData, timePeriod) {
    const inspections = operatorData.inspections || [];
    const cutoffTime = this.getCutoffTime(timePeriod);
    const periodInspections = inspections.filter(i => new Date(i.createdAt) >= cutoffTime);
    
    if (periodInspections.length === 0) return 0;
    
    const scores = periodInspections.map(i => i.results?.qualityScore || 0);
    return scores.length > 0 ? scores.reduce((sum, s) => sum + s, 0) / scores.length : 0;
  }

  calculateOperatorEfficiency(operatorData, timePeriod) {
    const inspections = operatorData.inspections || [];
    const cutoffTime = this.getCutoffTime(timePeriod);
    const periodInspections = inspections.filter(i => new Date(i.createdAt) >= cutoffTime);
    
    if (periodInspections.length === 0) return 0;
    
    const totalTime = periodInspections.reduce((sum, i) => sum + (i.duration || 0), 0);
    const successfulInspections = periodInspections.filter(i => i.status === 'COMPLETED' && i.results?.success !== false);
    
    return totalTime > 0 ? (successfulInspections.length / (totalTime / 3600)) * 100 : 0;
  }

  calculateOperatorPerformanceLevel(operatorData, timePeriod) {
    const qualityScore = this.calculateOperatorQualityScore(operatorData, timePeriod);
    const errorRate = this.calculateOperatorErrorRate(operatorData, timePeriod);
    const efficiency = this.calculateOperatorEfficiency(operatorData, timePeriod);
    
    const overallScore = (qualityScore + (100 - errorRate) + efficiency) / 3;
    
    if (overallScore >= PERFORMANCE_THRESHOLDS.EXCELLENT) return 'EXCELLENT';
    if (overallScore >= PERFORMANCE_THRESHOLDS.GOOD) return 'GOOD';
    if (overallScore >= PERFORMANCE_THRESHOLDS.AVERAGE) return 'AVERAGE';
    if (overallScore >= PERFORMANCE_THRESHOLDS.POOR) return 'POOR';
    return 'CRITICAL';
  }

  calculateOperatorTrends(operatorData, timePeriod) {
    // Implementation for operator trend calculations
    return {
      inspectionDuration: 0,
      successRate: 0,
      errorRate: 0,
      qualityScore: 0,
      efficiency: 0
    };
  }

  isErrorInPeriod(error, timePeriod) {
    const cutoffTime = this.getCutoffTime(timePeriod);
    return new Date(error.timestamp) >= cutoffTime;
  }
}

// Create and export singleton instance
const stationPerformanceService = new StationPerformanceService();
export default stationPerformanceService;
