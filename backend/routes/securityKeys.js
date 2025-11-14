import express from 'express';

import keyProvisioningService from '../services/keyProvisioningService.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import authMiddleware from '../middleware/auth.js';
import { validateRole } from '../middleware/authorization.js';

const router = express.Router();
const logger = new ManufacturingLogger('SecurityKeysRoutes');

// Require admin role for provisioning and management endpoints
const requireAdmin = [
  authMiddleware.authenticateJWT,
  validateRole(['SYSTEM_ADMINISTRATOR', 'SYSTEM_ADMIN'])
];

/**
 * POST /api/v1/security/keys
 * Provision a new wrapped key for a device/station
 */
router.post('/keys', requireAdmin, async (req, res) => {
  try {
    const { deviceId, wrappingMethod, metadata } = req.body || {};

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_DEVICE_ID',
        message: 'deviceId is required'
      });
    }

    const result = await keyProvisioningService.provisionKey({
      deviceId,
      wrappingMethod,
      metadata,
      initiatedBy: req.user?.id
    });

    res.status(201).json({
      success: true,
      key: result
    });
  } catch (error) {
    logger.error('Key provisioning failed', {
      error: error.message,
      stack: error.stack
    });

    res.status(500).json({
      success: false,
      error: 'KEY_PROVISIONING_FAILED',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/security/keys/rotate
 * Rotate keys for a given device
 */
router.post('/keys/rotate', requireAdmin, async (req, res) => {
  try {
    const { deviceId, wrappingMethod, metadata } = req.body || {};

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_DEVICE_ID',
        message: 'deviceId is required'
      });
    }

    const result = await keyProvisioningService.rotateKey({
      deviceId,
      wrappingMethod,
      metadata,
      initiatedBy: req.user?.id
    });

    res.json({
      success: true,
      key: result
    });
  } catch (error) {
    logger.error('Key rotation failed', {
      error: error.message
    });

    res.status(500).json({
      success: false,
      error: 'KEY_ROTATION_FAILED',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/security/keys/:deviceId
 * Fetch the active wrapped key for a device (station bootstrap)
 */
router.get('/keys/:deviceId', authMiddleware.authenticateJWT, async (req, res) => {
  try {
    const { deviceId } = req.params;

    if (!deviceId) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_DEVICE_ID',
        message: 'deviceId is required'
      });
    }

    const key = await keyProvisioningService.getActiveKeyForDevice(deviceId);

    if (!key) {
      return res.status(404).json({
        success: false,
        error: 'KEY_NOT_FOUND',
        message: 'No active key found for device'
      });
    }

    res.json({
      success: true,
      key
    });
  } catch (error) {
    logger.error('Failed to fetch active key', {
      error: error.message
    });

    res.status(500).json({
      success: false,
      error: 'KEY_FETCH_FAILED',
      message: error.message
    });
  }
});

/**
 * DELETE /api/v1/security/keys/:keyId
 * Revoke an existing key
 */
router.delete('/keys/:keyId', requireAdmin, async (req, res) => {
  try {
    const { keyId } = req.params;
    const { reason } = req.body || {};

    if (!keyId) {
      return res.status(400).json({
        success: false,
        error: 'MISSING_KEY_ID',
        message: 'keyId is required'
      });
    }

    await keyProvisioningService.revokeKey({
      keyId,
      reason,
      initiatedBy: req.user?.id
    });

    res.json({
      success: true,
      message: 'Key revoked successfully'
    });
  } catch (error) {
    logger.error('Failed to revoke key', {
      error: error.message
    });

    res.status(500).json({
      success: false,
      error: 'KEY_REVOCATION_FAILED',
      message: error.message
    });
  }
});

export default router;

