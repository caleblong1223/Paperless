/**
 * Scheduled Exports API Routes
 * Handles scheduled export configuration and management
 * Task 18.2 - Automated Export Scheduling API
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import scheduledExportService from '../services/scheduledExportService.js';

const router = express.Router();

/**
 * @route   GET /api/v1/scheduled-exports/status
 * @desc    Get status of all scheduled exports
 * @access  Private (Admin role)
 */
router.get('/status', asyncHandler(async (req, res) => {
  try {
    const status = scheduledExportService.getStatus();
    
    return res.status(200).json({
      success: true,
      data: status
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get schedule status',
      code: 'SCHEDULE_STATUS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/scheduled-exports/history
 * @desc    Get export history
 * @access  Private (Admin role)
 * @query   { limit?: number }
 */
router.get('/history', asyncHandler(async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const history = scheduledExportService.getHistory(limit);
    
    return res.status(200).json({
      success: true,
      data: {
        history,
        count: history.length
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get export history',
      code: 'EXPORT_HISTORY_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/scheduled-exports/config/:type
 * @desc    Get configuration for a specific schedule type
 * @access  Private (Admin role)
 * @param   type - Schedule type (daily, weekly, monthly)
 */
router.get('/config/:type', asyncHandler(async (req, res) => {
  const { type } = req.params;
  
  if (!['daily', 'weekly', 'monthly'].includes(type)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid schedule type. Must be daily, weekly, or monthly',
      code: 'INVALID_SCHEDULE_TYPE'
    });
  }
  
  try {
    const config = scheduledExportService.getScheduleConfig(type);
    
    return res.status(200).json({
      success: true,
      data: config
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get schedule configuration',
      code: 'SCHEDULE_CONFIG_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/scheduled-exports/configure
 * @desc    Update schedule configuration
 * @access  Private (Admin role)
 * @body    { type: string, config: object }
 */
router.post('/configure', asyncHandler(async (req, res) => {
  const { type, config } = req.body;
  
  if (!type || !config) {
    return res.status(400).json({
      success: false,
      error: 'type and config are required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }
  
  if (!['daily', 'weekly', 'monthly'].includes(type)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid schedule type. Must be daily, weekly, or monthly',
      code: 'INVALID_SCHEDULE_TYPE'
    });
  }
  
  try {
    // Validate cron time if provided
    if (config.cronTime && !scheduledExportService.validateCronTime(config.cronTime)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid cron time format',
        code: 'INVALID_CRON_TIME'
      });
    }
    
    const result = scheduledExportService.updateSchedule(type, config);
    
    return res.status(200).json({
      success: true,
      data: {
        message: `${type} schedule updated successfully`,
        schedule: result.schedule
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to update schedule configuration',
      code: 'SCHEDULE_UPDATE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/scheduled-exports/test-run
 * @desc    Test run a schedule immediately
 * @access  Private (Admin role)
 * @body    { type: string }
 */
router.post('/test-run', asyncHandler(async (req, res) => {
  const { type } = req.body;
  
  if (!type) {
    return res.status(400).json({
      success: false,
      error: 'type is required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }
  
  if (!['daily', 'weekly', 'monthly'].includes(type)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid schedule type. Must be daily, weekly, or monthly',
      code: 'INVALID_SCHEDULE_TYPE'
    });
  }
  
  try {
    const result = await scheduledExportService.testRun(type);
    
    return res.status(200).json({
      success: true,
      data: {
        message: `${type} schedule test run completed successfully`,
        fileCount: result.results.length,
        results: result.results.map(r => ({
          filename: r.filename,
          format: r.format,
          recordCount: r.recordCount || 0
        }))
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Schedule test run failed',
      code: 'SCHEDULE_TEST_RUN_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/scheduled-exports/recipients
 * @desc    Update email recipients for a schedule type
 * @access  Private (Admin role)
 * @body    { type: string, recipients: string[] }
 */
router.post('/recipients', asyncHandler(async (req, res) => {
  const { type, recipients } = req.body;
  
  if (!type || !recipients) {
    return res.status(400).json({
      success: false,
      error: 'type and recipients are required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }
  
  if (!['daily', 'weekly', 'monthly'].includes(type)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid schedule type',
      code: 'INVALID_SCHEDULE_TYPE'
    });
  }
  
  if (!Array.isArray(recipients)) {
    return res.status(400).json({
      success: false,
      error: 'recipients must be an array',
      code: 'INVALID_RECIPIENTS_FORMAT'
    });
  }
  
  try {
    const result = scheduledExportService.updateRecipients(type, recipients);
    
    return res.status(200).json({
      success: true,
      data: {
        message: `Recipients updated for ${type} schedule`,
        recipients: result.recipients
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to update recipients',
      code: 'UPDATE_RECIPIENTS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/scheduled-exports/stop
 * @desc    Stop a specific schedule
 * @access  Private (Admin role)
 * @body    { type: string }
 */
router.post('/stop', asyncHandler(async (req, res) => {
  const { type } = req.body;
  
  if (!type) {
    return res.status(400).json({
      success: false,
      error: 'type is required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }
  
  try {
    const result = scheduledExportService.stopSchedule(type);
    
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to stop schedule',
      code: 'STOP_SCHEDULE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/scheduled-exports/stop-all
 * @desc    Stop all schedules
 * @access  Private (Admin role)
 */
router.post('/stop-all', asyncHandler(async (req, res) => {
  try {
    const result = scheduledExportService.stopAll();
    
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to stop all schedules',
      code: 'STOP_ALL_SCHEDULES_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

export default router;

