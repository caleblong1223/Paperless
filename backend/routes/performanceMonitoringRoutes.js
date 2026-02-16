/**
 * Performance Monitoring Routes
 * API routes for performance monitoring and optimization
 */

import express from 'express';
import performanceMonitoringController from '../controllers/performanceMonitoringController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireRole } from '../middleware/roleAuth.js';
import { createValidationMiddleware } from '../middleware/validation.js';
import { body, query, param } from 'express-validator';

const router = express.Router();

// Apply authentication to all routes
router.use(authenticateToken);

// Validation schemas
const updateMetricsValidation = [
  body('metricName').notEmpty().withMessage('Metric name is required'),
  body('value').isNumeric().withMessage('Value must be a number'),
  body('additionalData').optional().isObject().withMessage('Additional data must be an object')
];

const acknowledgeAlertValidation = [
  body('userId').isUUID().withMessage('User ID must be a valid UUID'),
  body('notes').optional().isString().withMessage('Notes must be a string')
];

const resolveAlertValidation = [
  body('userId').isUUID().withMessage('User ID must be a valid UUID'),
  body('notes').optional().isString().withMessage('Notes must be a string')
];

const updateRecommendationValidation = [
  body('status').isIn(['pending', 'in_progress', 'completed', 'dismissed']).withMessage('Invalid status'),
  body('implementationNotes').optional().isString().withMessage('Implementation notes must be a string'),
  body('userId').optional().isUUID().withMessage('User ID must be a valid UUID')
];

const queryValidation = [
  query('timeRange').optional().isIn(['1h', '24h', '7d', '30d']).withMessage('Invalid time range'),
  query('status').optional().isIn(['active', 'acknowledged', 'resolved']).withMessage('Invalid status'),
  query('severity').optional().isIn(['info', 'warning', 'critical']).withMessage('Invalid severity'),
  query('priority').optional().isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid priority'),
  query('limit').optional().isInt({ min: 1, max: 1000 }).withMessage('Limit must be between 1 and 1000')
];

const paramValidation = [
  param('alertId').notEmpty().withMessage('Alert ID is required'),
  param('recommendationId').isUUID().withMessage('Recommendation ID must be a valid UUID')
];

// Dashboard and overview endpoints
router.get('/dashboard', 
  createValidationMiddleware(queryValidation),
  performanceMonitoringController.getDashboard
);

router.get('/health-score',
  performanceMonitoringController.getHealthScore
);

// Metrics endpoints
router.get('/metrics',
  createValidationMiddleware(queryValidation),
  performanceMonitoringController.getMetrics
);

// Get specific metric by name
router.get('/metrics/:metricName',
  createValidationMiddleware([
    param('metricName').notEmpty().withMessage('Metric name is required'),
    query('timeRange').optional().isIn(['1h', '24h', '7d', '30d']).withMessage('Invalid time range')
  ]),
  performanceMonitoringController.getMetrics
);

router.post('/metrics',
  createValidationMiddleware(updateMetricsValidation),
  requireRole(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  performanceMonitoringController.updateMetrics
);

// Alerts endpoints
router.get('/alerts',
  createValidationMiddleware(queryValidation),
  performanceMonitoringController.getAlerts
);

router.post('/alerts/:alertId/acknowledge',
  createValidationMiddleware([...paramValidation, ...acknowledgeAlertValidation]),
  requireRole(['PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  performanceMonitoringController.acknowledgeAlert
);

router.post('/alerts/:alertId/resolve',
  createValidationMiddleware([...paramValidation, ...resolveAlertValidation]),
  requireRole(['PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']),
  performanceMonitoringController.resolveAlert
);

// Trends and analytics endpoints
router.get('/trends',
  createValidationMiddleware(queryValidation),
  performanceMonitoringController.getTrends
);

// Equipment utilization endpoints
router.get('/equipment-utilization',
  createValidationMiddleware(queryValidation),
  performanceMonitoringController.getEquipmentUtilization
);

// Recommendations endpoints
router.get('/recommendations',
  createValidationMiddleware(queryValidation),
  performanceMonitoringController.getRecommendations
);

router.put('/recommendations/:recommendationId',
  createValidationMiddleware([...paramValidation, ...updateRecommendationValidation]),
  requireRole(['QC_MANAGER', 'SYSTEM_ADMIN']),
  performanceMonitoringController.updateRecommendation
);

// Maintenance endpoints
router.post('/cleanup',
  requireRole(['SYSTEM_ADMIN']),
  performanceMonitoringController.triggerCleanup
);

export default router;
