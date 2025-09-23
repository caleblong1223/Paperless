/**
 * Rework Flow API Routes
 * API endpoints for rework flow management
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import reworkFlowService from '../services/reworkFlowService.js';

const router = express.Router();

/**
 * @route   POST /api/v1/rework-flow/create
 * @desc    Create rework entry for failed panel
 * @access  Private (Inspector role)
 * @body    { panelId, failureStationId, line, failureReasons, operatorId, metadata }
 */
router.post('/create', asyncHandler(async (req, res) => {
  const { panelId, failureStationId, line, failureReasons, operatorId, metadata = {} } = req.body;

  // Validation
  if (!panelId || !failureStationId || !line || !failureReasons || !operatorId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
      code: 'MISSING_FIELDS',
      required: ['panelId', 'failureStationId', 'line', 'failureReasons', 'operatorId']
    });
  }

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  if (!Array.isArray(failureReasons) || failureReasons.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Failure reasons must be a non-empty array',
      code: 'INVALID_FAILURE_REASONS'
    });
  }

  try {
    const reworkEntry = reworkFlowService.createReworkEntry(
      panelId,
      failureStationId,
      line,
      failureReasons,
      operatorId,
      metadata
    );

    return res.status(201).json({
      success: true,
      data: reworkEntry
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to create rework entry',
      code: 'CREATE_REWORK_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/rework-flow/queue/:stationId
 * @desc    Get rework queue for station
 * @access  Private (Inspector role)
 * @param   stationId - Station identifier
 */
router.get('/queue/:stationId', asyncHandler(async (req, res) => {
  const stationId = req.params.stationId.toUpperCase();

  try {
    const queue = reworkFlowService.getReworkQueue(stationId);

    return res.status(200).json({
      success: true,
      data: queue
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get rework queue',
      code: 'GET_QUEUE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/rework-flow/queues
 * @desc    Get all rework queues
 * @access  Private (Admin role)
 */
router.get('/queues', asyncHandler(async (req, res) => {
  try {
    const queues = reworkFlowService.getAllReworkQueues();

    return res.status(200).json({
      success: true,
      data: queues
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get all rework queues',
      code: 'GET_ALL_QUEUES_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/rework-flow/:reworkId/assign
 * @desc    Assign rework to operator
 * @access  Private (Inspector role)
 * @param   reworkId - Rework identifier
 * @body    { operatorId }
 */
router.post('/:reworkId/assign', asyncHandler(async (req, res) => {
  const reworkId = req.params.reworkId;
  const { operatorId } = req.body;

  if (!operatorId) {
    return res.status(400).json({
      success: false,
      error: 'Operator ID is required',
      code: 'MISSING_OPERATOR_ID'
    });
  }

  try {
    const reworkEntry = reworkFlowService.assignRework(reworkId, operatorId);

    return res.status(200).json({
      success: true,
      data: reworkEntry
    });
  } catch (err) {
    if (err.code === 'REWORK_NOT_FOUND') {
      return res.status(404).json({
        success: false,
        error: 'Rework entry not found',
        code: 'REWORK_NOT_FOUND'
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Failed to assign rework',
      code: 'ASSIGN_REWORK_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/rework-flow/:reworkId/complete
 * @desc    Complete rework
 * @access  Private (Inspector role)
 * @param   reworkId - Rework identifier
 * @body    { success, operatorId, completionData }
 */
router.post('/:reworkId/complete', asyncHandler(async (req, res) => {
  const reworkId = req.params.reworkId;
  const { success, operatorId, completionData = {} } = req.body;

  if (typeof success !== 'boolean') {
    return res.status(400).json({
      success: false,
      error: 'Success flag is required and must be boolean',
      code: 'INVALID_SUCCESS_FLAG'
    });
  }

  if (!operatorId) {
    return res.status(400).json({
      success: false,
      error: 'Operator ID is required',
      code: 'MISSING_OPERATOR_ID'
    });
  }

  try {
    const reworkEntry = reworkFlowService.completeRework(reworkId, success, operatorId, completionData);

    return res.status(200).json({
      success: true,
      data: reworkEntry
    });
  } catch (err) {
    if (err.code === 'REWORK_NOT_FOUND') {
      return res.status(404).json({
        success: false,
        error: 'Rework entry not found',
        code: 'REWORK_NOT_FOUND'
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Failed to complete rework',
      code: 'COMPLETE_REWORK_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/rework-flow/:reworkId/cancel
 * @desc    Cancel rework
 * @access  Private (Inspector role)
 * @param   reworkId - Rework identifier
 * @body    { reason }
 */
router.post('/:reworkId/cancel', asyncHandler(async (req, res) => {
  const reworkId = req.params.reworkId;
  const { reason } = req.body;

  if (!reason) {
    return res.status(400).json({
      success: false,
      error: 'Cancellation reason is required',
      code: 'MISSING_CANCELLATION_REASON'
    });
  }

  try {
    const reworkEntry = reworkFlowService.cancelRework(reworkId, reason);

    return res.status(200).json({
      success: true,
      data: reworkEntry
    });
  } catch (err) {
    if (err.code === 'REWORK_NOT_FOUND') {
      return res.status(404).json({
        success: false,
        error: 'Rework entry not found',
        code: 'REWORK_NOT_FOUND'
      });
    }

    return res.status(500).json({
      success: false,
      error: 'Failed to cancel rework',
      code: 'CANCEL_REWORK_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/rework-flow/history/:panelId
 * @desc    Get rework history for panel
 * @access  Private (Inspector role)
 * @param   panelId - Panel identifier
 */
router.get('/history/:panelId', asyncHandler(async (req, res) => {
  const panelId = req.params.panelId;

  try {
    const history = reworkFlowService.getReworkHistory(panelId);

    return res.status(200).json({
      success: true,
      data: history
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get rework history',
      code: 'GET_HISTORY_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/rework-flow/failure-reasons/:panelId
 * @desc    Get failure reasons for panel
 * @access  Private (Inspector role)
 * @param   panelId - Panel identifier
 */
router.get('/failure-reasons/:panelId', asyncHandler(async (req, res) => {
  const panelId = req.params.panelId;

  try {
    const failureReasons = reworkFlowService.getFailureReasons(panelId);

    if (!failureReasons) {
      return res.status(404).json({
        success: false,
        error: 'Failure reasons not found',
        code: 'FAILURE_REASONS_NOT_FOUND'
      });
    }

    return res.status(200).json({
      success: true,
      data: failureReasons
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get failure reasons',
      code: 'GET_FAILURE_REASONS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/rework-flow/statistics
 * @desc    Get rework statistics
 * @access  Private (Admin role)
 */
router.get('/statistics', asyncHandler(async (req, res) => {
  try {
    const statistics = reworkFlowService.getReworkStatistics();

    return res.status(200).json({
      success: true,
      data: statistics
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get rework statistics',
      code: 'GET_STATISTICS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/rework-flow/status
 * @desc    Get service status
 * @access  Private (Admin role)
 */
router.get('/status', asyncHandler(async (req, res) => {
  try {
    const status = reworkFlowService.getStatus();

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
