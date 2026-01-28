/**
 * Label Rules Controller
 * API endpoints for managing label assignment rules
 */

import { labelRulesService, LabelRulesError } from '../../services/labelRulesService.js';
import { ManufacturingLogger } from '../../middleware/logger.js';

const logger = new ManufacturingLogger('LabelRulesController');

/**
 * Label Rules Controller
 * Handles all label rules management API endpoints
 */
class LabelRulesController {
  constructor() {
    this.logger = logger;
  }

  /**
   * Get all label rules
   * GET /api/v1/label-rules
   */
  async getAllRules(req, res) {
    try {
      const filters = {
        labelType: req.query.labelType,
        enabled: req.query.enabled !== undefined ? req.query.enabled === 'true' : undefined,
        matchType: req.query.matchType
      };

      const rules = await labelRulesService.getAllRules(filters);

      res.json({
        success: true,
        data: rules,
        count: rules.length,
        filters: Object.keys(filters).filter(key => filters[key] !== undefined)
      });

    } catch (error) {
      this.logger.error('Failed to get label rules', {
        error: error.message,
        filters: req.query
      });

      if (error instanceof LabelRulesError) {
        return res.status(400).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Get single label rule by ID
   * GET /api/v1/label-rules/:id
   */
  async getRuleById(req, res) {
    try {
      const { id } = req.params;

      if (!id || isNaN(parseInt(id))) {
        return res.status(400).json({
          success: false,
          error: 'Valid rule ID is required'
        });
      }

      const rule = await labelRulesService.getRuleById(parseInt(id));

      res.json({
        success: true,
        data: rule
      });

    } catch (error) {
      this.logger.error('Failed to get label rule', {
        error: error.message,
        ruleId: req.params.id
      });

      if (error instanceof LabelRulesError) {
        const statusCode = error.code === 'RULE_NOT_FOUND' ? 404 : 400;
        return res.status(statusCode).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Create new label rule
   * POST /api/v1/label-rules
   */
  async createRule(req, res) {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      const ruleData = req.body;

      const createdRule = await labelRulesService.createRule(ruleData, userId);

      this.logger.info('Label rule created via API', {
        ruleId: createdRule.id,
        userId,
        labelType: ruleData.labelType
      });

      res.status(201).json({
        success: true,
        data: createdRule,
        message: 'Label rule created successfully'
      });

    } catch (error) {
      this.logger.error('Failed to create label rule', {
        error: error.message,
        userId: req.user?.id,
        ruleData: req.body
      });

      if (error instanceof LabelRulesError) {
        return res.status(400).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Update label rule
   * PUT /api/v1/label-rules/:id
   */
  async updateRule(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      const updates = req.body;

      if (!id || isNaN(parseInt(id))) {
        return res.status(400).json({
          success: false,
          error: 'Valid rule ID is required'
        });
      }

      if (!userId) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      const updatedRule = await labelRulesService.updateRule(parseInt(id), updates, userId);

      this.logger.info('Label rule updated via API', {
        ruleId: id,
        userId,
        updatedFields: Object.keys(updates)
      });

      res.json({
        success: true,
        data: updatedRule,
        message: 'Label rule updated successfully'
      });

    } catch (error) {
      this.logger.error('Failed to update label rule', {
        error: error.message,
        ruleId: req.params.id,
        userId: req.user?.id,
        updates: req.body
      });

      if (error instanceof LabelRulesError) {
        return res.status(400).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Delete label rule
   * DELETE /api/v1/label-rules/:id
   */
  async deleteRule(req, res) {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      if (!id || isNaN(parseInt(id))) {
        return res.status(400).json({
          success: false,
          error: 'Valid rule ID is required'
        });
      }

      if (!userId) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required'
        });
      }

      await labelRulesService.deleteRule(parseInt(id));

      this.logger.info('Label rule deleted via API', {
        ruleId: id,
        userId
      });

      res.json({
        success: true,
        message: 'Label rule deleted successfully'
      });

    } catch (error) {
      this.logger.error('Failed to delete label rule', {
        error: error.message,
        ruleId: req.params.id,
        userId: req.user?.id
      });

      if (error instanceof LabelRulesError) {
        const statusCode = error.code === 'RULE_NOT_FOUND' ? 404 : 400;
        return res.status(statusCode).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Resolve label configuration for given context
   * POST /api/v1/label-rules/resolve
   */
  async resolveLabelConfig(req, res) {
    try {
      const { labelType, context = {} } = req.body;

      if (!labelType) {
        return res.status(400).json({
          success: false,
          error: 'labelType is required'
        });
      }

      const config = await labelRulesService.resolveLabelConfig(labelType, context);

      res.json({
        success: true,
        data: config
      });

    } catch (error) {
      this.logger.error('Failed to resolve label config', {
        error: error.message,
        labelType: req.body.labelType,
        context: req.body.context
      });

      if (error instanceof LabelRulesError) {
        const statusCode = error.code === 'NO_RULE_FOUND' ? 404 : 400;
        return res.status(statusCode).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }

  /**
   * Get MO details for label resolution
   * GET /api/v1/label-rules/mo/:moNumber
   */
  async getMOForLabelResolution(req, res) {
    try {
      const { moNumber } = req.params;

      if (!moNumber) {
        return res.status(400).json({
          success: false,
          error: 'MO number is required'
        });
      }

      const moDetails = await labelRulesService.getMODetails(moNumber);

      if (!moDetails) {
        return res.status(404).json({
          success: false,
          error: 'Manufacturing order not found'
        });
      }

      res.json({
        success: true,
        data: moDetails
      });

    } catch (error) {
      this.logger.error('Failed to get MO details', {
        error: error.message,
        moNumber: req.params.moNumber
      });

      if (error instanceof LabelRulesError) {
        const statusCode = error.code === 'MO_NOT_FOUND' ? 404 : 400;
        return res.status(statusCode).json({
          success: false,
          error: error.message,
          code: error.code,
          details: error.details
        });
      }

      res.status(500).json({
        success: false,
        error: 'Internal server error',
        details: error.message
      });
    }
  }
}

const labelRulesController = new LabelRulesController();

export default labelRulesController;


