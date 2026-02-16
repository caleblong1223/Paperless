/**
 * Label Rules Routes
 * API endpoints for managing label assignment rules
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import labelRulesController from '../controllers/label-rules/index.js';

const router = express.Router();

/**
 * @route   GET /api/v1/label-rules
 * @desc    Get all label rules
 * @access  Private (requires authentication)
 * @query   {string} labelType - Filter by label type
 * @query   {boolean} enabled - Filter by enabled status
 * @query   {string} matchType - Filter by match type
 */
router.get('/', asyncHandler(labelRulesController.getAllRules));

/**
 * @route   GET /api/v1/label-rules/:id
 * @desc    Get single label rule by ID
 * @access  Private (requires authentication)
 * @param   {number} id - Rule ID
 */
router.get('/:id', asyncHandler(labelRulesController.getRuleById));

/**
 * @route   POST /api/v1/label-rules
 * @desc    Create new label rule
 * @access  Private (requires authentication)
 * @body    {Object} ruleData - Rule configuration
 */
router.post('/', asyncHandler(labelRulesController.createRule));

/**
 * @route   PUT /api/v1/label-rules/:id
 * @desc    Update label rule
 * @access  Private (requires authentication)
 * @param   {number} id - Rule ID
 * @body    {Object} updates - Fields to update
 */
router.put('/:id', asyncHandler(labelRulesController.updateRule));

/**
 * @route   DELETE /api/v1/label-rules/:id
 * @desc    Delete label rule
 * @access  Private (requires authentication)
 * @param   {number} id - Rule ID
 */
router.delete('/:id', asyncHandler(labelRulesController.deleteRule));

/**
 * @route   POST /api/v1/label-rules/resolve
 * @desc    Resolve label configuration for given context
 * @access  Private (requires authentication)
 * @body    {string} labelType - Type of label
 * @body    {Object} context - Context with moNumber, customer, sku
 */
router.post('/resolve', asyncHandler(labelRulesController.resolveLabelConfig));

/**
 * @route   GET /api/v1/label-rules/mo/:moNumber
 * @desc    Get MO details for label resolution
 * @access  Private (requires authentication)
 * @param   {string} moNumber - Manufacturing Order number
 */
router.get('/mo/:moNumber', asyncHandler(labelRulesController.getMOForLabelResolution));

export default router;


