/**
 * Label Rules Service
 * Manages automatic label assignment rules based on MO, customer, SKU
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('LabelRulesService');

/**
 * Label Rules Error
 */
export class LabelRulesError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'LabelRulesError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Label Rules Service
 * Manages label assignment rules and resolution
 */
export class LabelRulesService {
  constructor() {
    this.logger = logger;
    this.db = databaseManager;
  }

  isDatabaseAvailable() {
    return !!this.db && this.db.isConnected;
  }

  /**
   * Resolve label configuration based on MO, customer, or SKU
   * Returns the best matching rule with template, printer, and copies
   *
   * Priority order:
   * 1. exact_mo match
   * 2. customer match
   * 3. sku match
   * 4. default rule
   *
   * @param {string} labelType - Type of label (PANEL_BARCODE_LABEL, PACKOUT_LONG_STICKER, etc.)
   * @param {Object} context - Context with moNumber, customer, sku
   * @returns {Object} - { templateId, version, printerId, copies, ruleId, matchType }
   */
  async resolveLabelConfig(labelType, context = {}) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new LabelRulesError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const { moNumber, customer, sku } = context;

      this.logger.info('Resolving label config', {
        labelType,
        moNumber,
        customer,
        sku
      });

      // Try to find matching rule in priority order
      // Priority: exact_mo > customer > sku > default
      const result = await this.db.query(`
        SELECT
          id,
          label_type,
          match_type,
          match_value,
          template_id,
          template_version,
          printer_id,
          copies,
          priority
        FROM label_rules
        WHERE enabled = true
          AND label_type = $1
          AND (
            (match_type = 'exact_mo' AND match_value = $2) OR
            (match_type = 'customer' AND match_value = $3) OR
            (match_type = 'sku' AND match_value = $4) OR
            (match_type = 'default' AND match_value IS NULL)
          )
        ORDER BY
          CASE match_type
            WHEN 'exact_mo' THEN 4
            WHEN 'customer' THEN 3
            WHEN 'sku' THEN 2
            WHEN 'default' THEN 1
            ELSE 0
          END DESC,
          priority DESC,
          id ASC
        LIMIT 1
      `, [labelType, moNumber || null, customer || null, sku || null]);

      if (result.rows.length === 0) {
        throw new LabelRulesError(
          `No label rule found for label type: ${labelType}`,
          'NO_RULE_FOUND',
          { labelType, moNumber, customer, sku }
        );
      }

      const rule = result.rows[0];

      // Get template version if not specified
      let templateVersion = rule.template_version;
      if (!templateVersion) {
        const versionResult = await this.db.query(`
          SELECT version_number
          FROM label_template_versions
          WHERE template_id = $1
            AND is_current = true
          LIMIT 1
        `, [rule.template_id]);

        templateVersion = versionResult.rows[0]?.version_number || '1.0';
      }

      const config = {
        templateId: rule.template_id,
        version: templateVersion,
        printerId: rule.printer_id,
        copies: rule.copies,
        ruleId: rule.id,
        matchType: rule.match_type,
        matchValue: rule.match_value
      };

      this.logger.info('Label config resolved', {
        labelType,
        ruleId: rule.id,
        matchType: rule.match_type,
        templateId: config.templateId
      });

      return config;

    } catch (error) {
      this.logger.error('Failed to resolve label config', {
        error: error.message,
        labelType,
        context
      });
      throw error instanceof LabelRulesError
        ? error
        : new LabelRulesError('Failed to resolve label config', 'RESOLUTION_FAILED', error.message);
    }
  }

  /**
   * Get all label rules
   * @param {Object} filters - Optional filters (labelType, enabled, matchType)
   * @returns {Array} - Array of label rules
   */
  async getAllRules(filters = {}) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new LabelRulesError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const conditions = ['1=1'];
      const values = [];
      let idx = 1;

      if (filters.labelType) {
        conditions.push(`label_type = $${idx++}`);
        values.push(filters.labelType);
      }

      if (filters.enabled !== undefined) {
        conditions.push(`enabled = $${idx++}`);
        values.push(filters.enabled);
      }

      if (filters.matchType) {
        conditions.push(`match_type = $${idx++}`);
        values.push(filters.matchType);
      }

      const result = await this.db.query(`
        SELECT
          lr.id,
          lr.enabled,
          lr.label_type,
          lr.match_type,
          lr.match_value,
          lr.template_id,
          lt.name AS template_name,
          lr.template_version,
          lr.printer_id,
          lr.copies,
          lr.priority,
          lr.created_at,
          lr.updated_at,
          u.username AS created_by_username
        FROM label_rules lr
        LEFT JOIN label_templates lt ON lr.template_id = lt.id
        LEFT JOIN users u ON lr.created_by = u.id
        WHERE ${conditions.join(' AND ')}
        ORDER BY lr.priority DESC, lr.id ASC
      `, values);

      return result.rows;

    } catch (error) {
      this.logger.error('Failed to get label rules', {
        error: error.message,
        filters
      });
      throw new LabelRulesError('Failed to get label rules', 'GET_RULES_FAILED', error.message);
    }
  }

  /**
   * Get single label rule by ID
   * @param {number} ruleId - Rule ID
   * @returns {Object} - Label rule
   */
  async getRuleById(ruleId) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new LabelRulesError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const result = await this.db.query(`
        SELECT
          lr.id,
          lr.enabled,
          lr.label_type,
          lr.match_type,
          lr.match_value,
          lr.template_id,
          lt.name AS template_name,
          lr.template_version,
          lr.printer_id,
          lr.copies,
          lr.priority,
          lr.created_at,
          lr.updated_at,
          u.username AS created_by_username
        FROM label_rules lr
        LEFT JOIN label_templates lt ON lr.template_id = lt.id
        LEFT JOIN users u ON lr.created_by = u.id
        WHERE lr.id = $1
      `, [ruleId]);

      if (result.rows.length === 0) {
        throw new LabelRulesError('Label rule not found', 'RULE_NOT_FOUND', { ruleId });
      }

      return result.rows[0];

    } catch (error) {
      this.logger.error('Failed to get label rule', {
        error: error.message,
        ruleId
      });
      throw error instanceof LabelRulesError
        ? error
        : new LabelRulesError('Failed to get label rule', 'GET_RULE_FAILED', error.message);
    }
  }

  /**
   * Create new label rule
   * @param {Object} ruleData - Rule data
   * @param {string} userId - User ID creating the rule
   * @returns {Object} - Created rule
   */
  async createRule(ruleData, userId) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new LabelRulesError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const {
        enabled = true,
        labelType,
        matchType,
        matchValue,
        templateId,
        templateVersion,
        printerId,
        copies = 1,
        priority = 0
      } = ruleData;

      // Validate required fields
      if (!labelType || !matchType || !templateId) {
        throw new LabelRulesError(
          'Missing required fields: labelType, matchType, templateId',
          'INVALID_INPUT'
        );
      }

      // Validate match_value requirements
      if (matchType !== 'default' && !matchValue) {
        throw new LabelRulesError(
          `match_value is required for match_type: ${matchType}`,
          'INVALID_INPUT'
        );
      }

      if (matchType === 'default' && matchValue) {
        throw new LabelRulesError(
          'match_value must be NULL for default rules',
          'INVALID_INPUT'
        );
      }

      // Verify template exists
      const templateCheck = await this.db.query(
        'SELECT id FROM label_templates WHERE id = $1',
        [templateId]
      );

      if (templateCheck.rows.length === 0) {
        throw new LabelRulesError(
          `Template not found: ${templateId}`,
          'TEMPLATE_NOT_FOUND'
        );
      }

      const result = await this.db.query(`
        INSERT INTO label_rules (
          enabled, label_type, match_type, match_value,
          template_id, template_version, printer_id, copies, priority, created_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id, enabled, label_type, match_type, match_value,
                  template_id, template_version, printer_id, copies, priority,
                  created_at, updated_at
      `, [
        enabled, labelType, matchType, matchValue || null,
        templateId, templateVersion || null, printerId || null, copies, priority, userId
      ]);

      const createdRule = result.rows[0];

      this.logger.info('Label rule created', {
        ruleId: createdRule.id,
        labelType,
        matchType,
        userId
      });

      return createdRule;

    } catch (error) {
      // Check for unique constraint violation
      if (error.code === '23505') {
        throw new LabelRulesError(
          'A rule with this label type and match combination already exists',
          'DUPLICATE_RULE'
        );
      }

      this.logger.error('Failed to create label rule', {
        error: error.message,
        ruleData
      });
      throw error instanceof LabelRulesError
        ? error
        : new LabelRulesError('Failed to create label rule', 'CREATE_RULE_FAILED', error.message);
    }
  }

  /**
   * Update label rule
   * @param {number} ruleId - Rule ID
   * @param {Object} updates - Fields to update
   * @param {string} userId - User ID making the update
   * @returns {Object} - Updated rule
   */
  async updateRule(ruleId, updates, userId) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new LabelRulesError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      // Check if rule exists
      await this.getRuleById(ruleId);

      const setClauses = [];
      const values = [];
      let idx = 1;

      const allowedFields = [
        'enabled', 'labelType', 'matchType', 'matchValue',
        'templateId', 'templateVersion', 'printerId', 'copies', 'priority'
      ];

      const fieldMap = {
        'enabled': 'enabled',
        'labelType': 'label_type',
        'matchType': 'match_type',
        'matchValue': 'match_value',
        'templateId': 'template_id',
        'templateVersion': 'template_version',
        'printerId': 'printer_id',
        'copies': 'copies',
        'priority': 'priority'
      };

      for (const [key, dbColumn] of Object.entries(fieldMap)) {
        if (updates[key] !== undefined) {
          setClauses.push(`${dbColumn} = $${idx++}`);
          values.push(updates[key]);
        }
      }

      if (setClauses.length === 0) {
        throw new LabelRulesError('No fields to update', 'NO_UPDATES');
      }

      values.push(ruleId);

      const result = await this.db.query(`
        UPDATE label_rules
        SET ${setClauses.join(', ')}
        WHERE id = $${values.length}
        RETURNING id, enabled, label_type, match_type, match_value,
                  template_id, template_version, printer_id, copies, priority,
                  created_at, updated_at
      `, values);

      this.logger.info('Label rule updated', {
        ruleId,
        userId,
        updatedFields: Object.keys(updates)
      });

      return result.rows[0];

    } catch (error) {
      this.logger.error('Failed to update label rule', {
        error: error.message,
        ruleId,
        updates
      });
      throw error instanceof LabelRulesError
        ? error
        : new LabelRulesError('Failed to update label rule', 'UPDATE_RULE_FAILED', error.message);
    }
  }

  /**
   * Get MO details for label resolution
   * @param {string} moNumber - Manufacturing Order number
   * @returns {Object} - MO details with customer and SKU
   */
  async getMODetails(moNumber) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new LabelRulesError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      const result = await this.db.query(`
        SELECT
          mo_number,
          customer_name as customer,
          sku,
          product_type
        FROM manufacturing_orders
        WHERE mo_number = $1
        LIMIT 1
      `, [moNumber]);

      if (result.rows.length === 0) {
        throw new LabelRulesError('MO not found', 'MO_NOT_FOUND', { moNumber });
      }

      return result.rows[0];

    } catch (error) {
      this.logger.error('Failed to get MO details', {
        error: error.message,
        moNumber
      });
      throw error instanceof LabelRulesError
        ? error
        : new LabelRulesError('Failed to get MO details', 'GET_MO_FAILED', error.message);
    }
  }

  /**
   * Delete label rule
   * @param {number} ruleId - Rule ID
   * @returns {boolean} - Success
   */
  async deleteRule(ruleId) {
    try {
      if (!this.isDatabaseAvailable()) {
        throw new LabelRulesError('Database not available', 'DATABASE_UNAVAILABLE');
      }

      // Check if rule exists
      await this.getRuleById(ruleId);

      await this.db.query('DELETE FROM label_rules WHERE id = $1', [ruleId]);

      this.logger.info('Label rule deleted', { ruleId });

      return true;

    } catch (error) {
      this.logger.error('Failed to delete label rule', {
        error: error.message,
        ruleId
      });
      throw error instanceof LabelRulesError
        ? error
        : new LabelRulesError('Failed to delete label rule', 'DELETE_RULE_FAILED', error.message);
    }
  }
}

export const labelRulesService = new LabelRulesService();
