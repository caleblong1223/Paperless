import express from 'express';

import auditRetentionService from '../services/auditRetentionService.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import authMiddleware from '../middleware/auth.js';
import { validateRole } from '../middleware/authorization.js';

const router = express.Router();
const logger = new ManufacturingLogger('SecurityRetentionRoutes');

const requireAdmin = [
  authMiddleware.authenticateJWT,
  validateRole(['SYSTEM_ADMINISTRATOR', 'SYSTEM_ADMIN'])
];

/**
 * POST /api/v1/security/retention/run
 * Trigger retention archival for audit/security tables
 */
router.post('/retention/run', requireAdmin, async (req, res) => {
  try {
    const { tables, cutoffDate } = req.body || {};

    const result = await auditRetentionService.runRetention({
      tables,
      cutoffDate: cutoffDate ? new Date(cutoffDate) : undefined
    });

    res.json({
      success: true,
      retention: result
    });
  } catch (error) {
    logger.error('Retention run failed', {
      error: error.message
    });

    res.status(500).json({
      success: false,
      error: 'RETENTION_RUN_FAILED',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/security/retention/history
 * Retrieve archive history
 */
router.get('/retention/history', requireAdmin, async (req, res) => {
  try {
    const { limit } = req.query;
    const history = await auditRetentionService.getArchiveHistory(
      limit ? parseInt(limit, 10) : 20
    );

    res.json({
      success: true,
      history
    });
  } catch (error) {
    logger.error('Failed to load retention history', {
      error: error.message
    });

    res.status(500).json({
      success: false,
      error: 'RETENTION_HISTORY_FAILED',
      message: error.message
    });
  }
});

export default router;

