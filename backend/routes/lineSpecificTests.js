/**
 * Line-Specific Tests API Routes
 * API endpoints for line-specific test handling
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import lineSpecificTestService from '../services/lineSpecificTestService.js';

const router = express.Router();

/**
 * @route   GET /api/v1/line-specific-tests/status
 * @desc    Get service status
 * @access  Private (Admin role)
 */
router.get('/status', asyncHandler(async (req, res) => {
  try {
    const status = lineSpecificTestService.getStatus();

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

/**
 * @route   GET /api/v1/line-specific-tests/:line
 * @desc    Get line-specific test configuration
 * @access  Private (Inspector role)
 * @param   line - Line identifier (LINE_1 or LINE_2)
 */
router.get('/:line', asyncHandler(async (req, res) => {
  const line = req.params.line.toUpperCase();

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const config = lineSpecificTestService.getTestConfiguration(line);

    return res.status(200).json({
      success: true,
      data: config
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get line-specific test configuration',
      code: 'GET_CONFIG_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/line-specific-tests/:line/validate
 * @desc    Validate line-specific test results
 * @access  Private (Inspector role)
 * @param   line - Line identifier (LINE_1 or LINE_2)
 * @body    { testResults: object }
 */
router.post('/:line/validate', asyncHandler(async (req, res) => {
  const line = req.params.line.toUpperCase();
  const { testResults = {} } = req.body;

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const validationResult = lineSpecificTestService.validateLineSpecificTests(line, testResults);

    return res.status(200).json({
      success: true,
      data: validationResult
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to validate line-specific tests',
      code: 'VALIDATION_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/line-specific-tests/:line/process-criteria
 * @desc    Process criteria data with N/A handling
 * @access  Private (Inspector role)
 * @param   line - Line identifier (LINE_1 or LINE_2)
 * @body    { criteriaData: object }
 */
router.post('/:line/process-criteria', asyncHandler(async (req, res) => {
  const line = req.params.line.toUpperCase();
  const { criteriaData = {} } = req.body;

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const processedData = lineSpecificTestService.processCriteriaData(line, criteriaData);

    return res.status(200).json({
      success: true,
      data: {
        original: criteriaData,
        processed: processedData,
        line
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to process criteria data',
      code: 'PROCESS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/line-specific-tests/:line/completion
 * @desc    Calculate test completion percentage
 * @access  Private (Inspector role)
 * @param   line - Line identifier (LINE_1 or LINE_2)
 * @body    { testResults: object }
 */
router.post('/:line/completion', asyncHandler(async (req, res) => {
  const line = req.params.line.toUpperCase();
  const { testResults = {} } = req.body;

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const completion = lineSpecificTestService.calculateCompletion(line, testResults);

    return res.status(200).json({
      success: true,
      data: completion
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to calculate completion',
      code: 'CALCULATION_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/line-specific-tests/:line/applicable
 * @desc    Get applicable tests for a line
 * @access  Private (Inspector role)
 * @param   line - Line identifier (LINE_1 or LINE_2)
 */
router.get('/:line/applicable', asyncHandler(async (req, res) => {
  const line = req.params.line.toUpperCase();

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const applicableTests = lineSpecificTestService.getApplicableTests(line);

    return res.status(200).json({
      success: true,
      data: applicableTests
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get applicable tests',
      code: 'GET_APPLICABLE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/line-specific-tests/:line/na
 * @desc    Get N/A tests for a line
 * @access  Private (Inspector role)
 * @param   line - Line identifier (LINE_1 or LINE_2)
 */
router.get('/:line/na', asyncHandler(async (req, res) => {
  const line = req.params.line.toUpperCase();

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const naTests = lineSpecificTestService.getNATests(line);

    return res.status(200).json({
      success: true,
      data: naTests
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get N/A tests',
      code: 'GET_NA_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

export default router;
