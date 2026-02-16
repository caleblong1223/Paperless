/**
 * Station 4 Routes
 * API endpoints for Station 4 - Performance & Final Inspection
 */

import express from 'express';
import { authenticateToken, validateStationAssignment } from '../middleware/auth.js';
import { 
  validatePerformanceData, 
  validateHighPotTest, 
  validateELTest, 
  validateQualityInspection, 
  validateStickerPrint, 
  validateWorkflowCompletion,
  validateDataValidation,
  validateEquipmentCalibration,
  validateDataExport
} from '../middleware/validation.js';
import { manufacturingActivityTracker } from '../middleware/logger.js';
import station4Controller from '../controllers/station4/station4Controller.js';
import analyticsController from '../controllers/station4/analyticsController.js';

const router = express.Router();

// Apply authentication and station authorization to all routes
router.use(authenticateToken);
router.use(validateStationAssignment);
router.use(manufacturingActivityTracker);

/**
 * @route GET /api/v1/station4/panel/:panelId
 * @desc Get panel data for Station 4 processing
 * @access Private (Station 4)
 */
router.get('/panel/:panelId', 
  station4Controller.getPanelData
);

/**
 * @route POST /api/v1/station4/performance-data
 * @desc Save performance data entry
 * @access Private (Station 4)
 */
router.post('/performance-data',
  validatePerformanceData,
  station4Controller.savePerformanceData
);

/**
 * @route POST /api/v1/station4/high-pot-test
 * @desc Perform high pot test
 * @access Private (Station 4)
 */
router.post('/high-pot-test',
  validateHighPotTest,
  station4Controller.performHighPotTest
);

/**
 * @route POST /api/v1/station4/el-test
 * @desc Perform second EL test (Line 2 only)
 * @access Private (Station 4)
 */
router.post('/el-test',
  validateELTest,
  station4Controller.performELTest
);

/**
 * @route POST /api/v1/station4/quality-inspection
 * @desc Save quality inspection results
 * @access Private (Station 4)
 */
router.post('/quality-inspection',
  validateQualityInspection,
  station4Controller.saveQualityInspection
);

/**
 * @route POST /api/v1/station4/print-sticker
 * @desc Print panel sticker
 * @access Private (Station 4)
 */
router.post('/print-sticker',
  validateStickerPrint,
  station4Controller.printSticker
);

/**
 * @route POST /api/v1/station4/complete-workflow
 * @desc Complete Station 4 workflow with validation
 * @access Private (Station 4)
 */
router.post('/complete-workflow',
  validateWorkflowCompletion,
  station4Controller.completeWorkflow
);

/**
 * @route GET /api/v1/station4/validation-rules
 * @desc Get validation rules for Station 4
 * @access Private (Station 4)
 */
router.get('/validation-rules',
  station4Controller.getValidationRules
);

/**
 * @route POST /api/v1/station4/validate-data
 * @desc Validate panel data against Station 4 criteria
 * @access Private (Station 4)
 */
router.post('/validate-data',
  validateDataValidation,
  station4Controller.validateData
);

/**
 * @route GET /api/v1/station4/workflow-status/:panelId
 * @desc Get workflow completion status for panel
 * @access Private (Station 4)
 */
router.get('/workflow-status/:panelId',
  station4Controller.getWorkflowStatus
);

/**
 * @route GET /api/v1/station4/equipment-status
 * @desc Get equipment status for Station 4
 * @access Private (Station 4)
 */
router.get('/equipment-status',
  station4Controller.getEquipmentStatus
);

/**
 * @route POST /api/v1/station4/calibrate-equipment
 * @desc Calibrate Station 4 equipment
 * @access Private (Station 4)
 */
router.post('/calibrate-equipment',
  validateEquipmentCalibration,
  station4Controller.calibrateEquipment
);

/**
 * @route GET /api/v1/station4/quality-metrics
 * @desc Get quality metrics for Station 4
 * @access Private (Station 4)
 */
router.get('/quality-metrics',
  station4Controller.getQualityMetrics
);

/**
 * @route GET /api/v1/station4/performance-analytics
 * @desc Get performance analytics for Station 4
 * @access Private (Station 4)
 */
router.get('/performance-analytics',
  station4Controller.getPerformanceAnalytics
);

/**
 * @route POST /api/v1/station4/export-data
 * @desc Export Station 4 data
 * @access Private (Station 4)
 */
router.post('/export-data',
  validateDataExport,
  station4Controller.exportData
);

/**
 * @route GET /api/v1/station4/reports
 * @desc Generate Station 4 reports
 * @access Private (Station 4)
 */
router.get('/reports',
  station4Controller.generateReports
);

/**
 * Analytics Routes
 */

/**
 * @route GET /api/v1/station4/analytics
 * @desc Get comprehensive analytics data for Station 4
 * @access Private (Station 4)
 */
router.get('/analytics',
  analyticsController.getAnalyticsData
);

/**
 * @route GET /api/v1/station4/quality-metrics
 * @desc Get quality metrics for Station 4
 * @access Private (Station 4)
 */
router.get('/quality-metrics',
  analyticsController.getQualityMetrics
);

/**
 * @route GET /api/v1/station4/performance-analytics
 * @desc Get performance analytics for Station 4
 * @access Private (Station 4)
 */
router.get('/performance-analytics',
  analyticsController.getPerformanceAnalytics
);

/**
 * @route GET /api/v1/station4/spc-data
 * @desc Get statistical process control data
 * @access Private (Station 4)
 */
router.get('/spc-data',
  analyticsController.getSPCData
);

/**
 * @route GET /api/v1/station4/predictive-analytics
 * @desc Get predictive analytics data
 * @access Private (Station 4)
 */
router.get('/predictive-analytics',
  analyticsController.getPredictiveAnalytics
);

/**
 * @route POST /api/v1/station4/export-data
 * @desc Export data as PDF report
 * @access Private (Station 4)
 */
router.post('/export-data',
  validateDataExport,
  analyticsController.exportData
);

/**
 * @route POST /api/v1/station4/generate-reports
 * @desc Generate automated reports
 * @access Private (Station 4)
 */
router.post('/generate-reports',
  analyticsController.generateReports
);

export default router;
