// Error Reporting Routes
// Handles user-facing error reports from frontend

import express from 'express';
import userErrorMonitoringService from '../services/userErrorMonitoringService.js';
import { manufacturingLogger } from '../middleware/logger.js';

console.log('🔧 Creating user error routes...');
const router = express.Router();
console.log('✅ User error router created');

// Debug middleware for user error routes
router.use((req, res, next) => {
  console.log(`🔍 User Error Route Hit: ${req.method} ${req.path}`);
  next();
});

/**
 * POST /api/v1/user-errors/report
 * Report a user-facing error from the frontend
 */
router.post('/report', async (req, res) => {
  try {
    const errorData = req.body;

    // Validate required fields
    if (!errorData.message) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Error message is required',
          code: 'MISSING_MESSAGE'
        }
      });
    }

    // Add request context
    errorData.userAgent = req.headers['user-agent'];
    errorData.ip = req.ip || req.connection.remoteAddress;
    errorData.url = req.headers.referer || errorData.url;

    // Extract user ID from JWT if available
    if (req.user && req.user.id) {
      errorData.userId = req.user.id;
    }

    // Process the error
    await userErrorMonitoringService.processUserError(errorData);

    // Return success response
    res.status(200).json({
      success: true,
      message: 'Error report received and processed',
      errorId: errorData.id
    });

  } catch (error) {
    manufacturingLogger.error('Failed to process error report', {
      error: error.message,
      body: req.body,
      category: 'error_reporting'
    });

    // Don't expose internal errors to frontend
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to process error report',
        code: 'PROCESSING_ERROR'
      }
    });
  }
});

/**
 * GET /api/v1/errors/stats
 * Get error statistics for monitoring (admin only)
 */
router.get('/stats', async (req, res) => {
  try {
    // TODO: Add authentication check for admin users

    const stats = userErrorMonitoringService.getErrorStatistics();

    res.status(200).json({
      success: true,
      data: stats
    });

  } catch (error) {
    manufacturingLogger.error('Failed to get error statistics', {
      error: error.message,
      category: 'error_reporting'
    });

    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to retrieve error statistics',
        code: 'STATS_ERROR'
      }
    });
  }
});

export default router;