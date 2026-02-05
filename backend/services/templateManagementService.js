/**
 * Template Management Service
 * Handles CRUD operations for label templates, versions, and variables
 */

import { manufacturingLogger } from '../middleware/logger.js';
import dbManager from '../config/database.js';
import { v4 as uuidv4 } from 'uuid';

const logger = manufacturingLogger;

export class TemplateManagementService {
  constructor() {
    this.logger = logger;
  }

  /**
   * Get all template categories
   */
  async getCategories() {
    try {
      const result = await dbManager.query(`
        SELECT id, name, description, created_at, updated_at
        FROM label_template_categories
        ORDER BY name
      `);
      
      this.logger.debug('Retrieved template categories', {
        count: result.rows.length,
        category: 'template_management'
      });
      
      return {
        success: true,
        data: result.rows
      };
    } catch (error) {
      this.logger.error('Failed to get template categories', {
        error: error.message,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Create a new template category
   */
  async createCategory(categoryData) {
    try {
      const { name, description } = categoryData;
      
      const result = await dbManager.query(`
        INSERT INTO label_template_categories (name, description)
        VALUES ($1, $2)
        RETURNING id, name, description, created_at, updated_at
      `, [name, description]);
      
      this.logger.info('Created template category', {
        categoryId: result.rows[0].id,
        name: name,
        category: 'template_management'
      });
      
      return {
        success: true,
        data: result.rows[0]
      };
    } catch (error) {
      this.logger.error('Failed to create template category', {
        error: error.message,
        categoryData,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Get all templates with optional filtering
   */
  async getTemplates(filters = {}) {
    try {
      let query = `
        SELECT 
          t.id, t.name, t.description, t.template_type, t.label_type,
          t.panel_type, t.width_mm, t.height_mm, t.is_active, t.is_default,
          t.created_at, t.updated_at,
          c.name as category_name,
          COALESCE(u.username, 'System') as created_by_username
        FROM label_templates t
        LEFT JOIN label_template_categories c ON t.category_id = c.id
        LEFT JOIN users u ON t.created_by = u.id
        WHERE 1=1
      `;
      
      const params = [];
      let paramCount = 0;
      
      if (filters.category_id) {
        paramCount++;
        query += ` AND t.category_id = $${paramCount}`;
        params.push(filters.category_id);
      }
      
      if (filters.template_type) {
        paramCount++;
        query += ` AND t.template_type = $${paramCount}`;
        params.push(filters.template_type);
      }
      
      if (filters.label_type) {
        paramCount++;
        query += ` AND t.label_type = $${paramCount}`;
        params.push(filters.label_type);
      }
      
      if (filters.is_active !== undefined) {
        paramCount++;
        query += ` AND t.is_active = $${paramCount}`;
        params.push(filters.is_active);
      }
      
      if (filters.panel_type) {
        paramCount++;
        query += ` AND (t.panel_type = $${paramCount} OR t.panel_type IS NULL)`;
        params.push(filters.panel_type);
      }
      
      query += ` ORDER BY t.name`;
      
      // Check if database is available
      if (!dbManager || !dbManager.isConnected) {
        this.logger.warn('Database not connected, returning empty template list', {
          category: 'template_management'
        });
        return {
          success: true,
          data: []
        };
      }
      
      const result = await dbManager.query(query, params);
      
      this.logger.debug('Retrieved templates', {
        count: result.rows.length,
        filters,
        category: 'template_management'
      });
      
      return {
        success: true,
        data: result.rows || []
      };
    } catch (error) {
      this.logger.error('Failed to get templates', {
        error: error.message,
        errorCode: error.code,
        stack: error.stack,
        filters,
        category: 'template_management'
      });
      
      // If database is not connected, return empty array instead of throwing
      if (error.code === 'DB_NOT_CONNECTED') {
        this.logger.warn('Database not connected, returning empty template list');
        return {
          success: true,
          data: []
        };
      }
      
      throw error;
    }
  }

  /**
   * Get template by ID with version and variables
   */
  async getTemplateById(templateId) {
    try {
      // Get template details
      const templateResult = await dbManager.query(`
        SELECT 
          t.id, t.name, t.description, t.template_type, t.label_type,
          t.panel_type, t.width_mm, t.height_mm, t.is_active, t.is_default,
          t.created_at, t.updated_at,
          c.name as category_name,
          COALESCE(u.username, 'System') as created_by_username
        FROM label_templates t
        LEFT JOIN label_template_categories c ON t.category_id = c.id
        LEFT JOIN users u ON t.created_by = u.id
        WHERE t.id = $1
      `, [templateId]);
      
      if (templateResult.rows.length === 0) {
        return {
          success: false,
          error: 'Template not found'
        };
      }
      
      const template = templateResult.rows[0];
      
      // Get current version
      const versionResult = await dbManager.query(`
        SELECT id, version_number, zpl_content, pdf_content, html_content, 
               custom_content, variables, preview_image, is_current, created_at
        FROM label_template_versions
        WHERE template_id = $1 AND is_current = true
        ORDER BY created_at DESC
        LIMIT 1
      `, [templateId]);
      
      // Get template variables
      const variablesResult = await dbManager.query(`
        SELECT id, variable_name, variable_type, default_value, 
               is_required, validation_rules, display_order
        FROM label_template_variables
        WHERE template_id = $1
        ORDER BY display_order, variable_name
      `, [templateId]);
      
      // Get all versions
      const versionsResult = await dbManager.query(`
        SELECT id, version_number, is_current, created_at
        FROM label_template_versions
        WHERE template_id = $1
        ORDER BY created_at DESC
      `, [templateId]);
      
      template.current_version = versionResult.rows[0] || null;
      template.variables = variablesResult.rows;
      template.versions = versionsResult.rows;
      
      this.logger.debug('Retrieved template details', {
        templateId,
        hasVersion: !!template.current_version,
        variableCount: template.variables.length,
        versionCount: template.versions.length,
        category: 'template_management'
      });
      
      return {
        success: true,
        data: template
      };
    } catch (error) {
      this.logger.error('Failed to get template by ID', {
        error: error.message,
        templateId,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Create a new template
   */
  async createTemplate(templateData, userId) {
    try {
      const {
        name, description, category_id, template_type, label_type,
        panel_type, width_mm, height_mm, is_default = false,
        zpl_content, pdf_content, html_content, custom_content,
        variables = [],
        initial_version
      } = templateData;

      // Handle both old format (top-level content) and new format (initial_version.content)
      const finalZplContent = zpl_content || initial_version?.zpl_content;
      const finalPdfContent = pdf_content || initial_version?.pdf_content;
      const finalHtmlContent = html_content || initial_version?.html_content;
      const finalCustomContent = custom_content || initial_version?.custom_content;
      const finalVariables = variables.length > 0 ? variables : (initial_version?.variables ? Object.entries(initial_version.variables).map(([key, value]) => ({
        variable_name: key,
        variable_type: this.inferVariableType(key),
        default_value: value || '',
        is_required: false,
        display_order: 0
      })) : []);

      // Extract dimensions from ZPL content if not provided
      let finalWidthMm = width_mm;
      let finalHeightMm = height_mm;

      if (finalZplContent && (!finalWidthMm || !finalHeightMm)) {
        const pwMatch = finalZplContent.match(/\^PW(\d+)/);
        const llMatch = finalZplContent.match(/\^LL(\d+)/);

        if (pwMatch && llMatch) {
          // Convert dots to millimeters (203 DPI = 8 dots per mm)
          const widthDots = parseInt(pwMatch[1], 10);
          const heightDots = parseInt(llMatch[1], 10);
          finalWidthMm = Math.round((widthDots / 203) * 25.4); // Convert to mm
          finalHeightMm = Math.round((heightDots / 203) * 25.4);
        } else {
          // Default dimensions if not found in ZPL
          finalWidthMm = finalWidthMm || 50.8; // 2 inches
          finalHeightMm = finalHeightMm || 25.4; // 1 inch
        }
      }
      
      // Start transaction
      await dbManager.query('BEGIN');
      
      try {
        // Create template
        const templateResult = await dbManager.query(`
          INSERT INTO label_templates (
            name, description, category_id, template_type, label_type,
            panel_type, width_mm, height_mm, is_default, created_by
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          RETURNING id, name, description, template_type, label_type,
                    panel_type, width_mm, height_mm, is_active, is_default,
                    created_at, updated_at
        `, [name, description, category_id, template_type, label_type,
            panel_type || null, finalWidthMm, finalHeightMm, is_default, userId]);
        
        const template = templateResult.rows[0];
        
        // Create initial version
        const versionResult = await dbManager.query(`
          INSERT INTO label_template_versions (
            template_id, version_number, zpl_content, pdf_content,
            html_content, custom_content, is_current, created_by
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING id, version_number, is_current, created_at
        `, [template.id, initial_version?.version_number || '1.0', finalZplContent, finalPdfContent, finalHtmlContent, finalCustomContent, true, userId]);
        
        // Create variables
        if (finalVariables.length > 0) {
          for (const variable of finalVariables) {
            await dbManager.query(`
              INSERT INTO label_template_variables (
                template_id, variable_name, variable_type, default_value,
                is_required, validation_rules, display_order
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7)
            `, [
              template.id, variable.variable_name, variable.variable_type,
              variable.default_value, variable.is_required || false,
              JSON.stringify(variable.validation_rules || {}), variable.display_order || 0
            ]);
          }
        }
        
        await dbManager.query('COMMIT');
        
        this.logger.info('Created new template', {
          templateId: template.id,
          name: template.name,
          templateType: template.template_type,
          labelType: template.label_type,
          variableCount: variables.length,
          userId,
          category: 'template_management'
        });
        
        return {
          success: true,
          data: {
            ...template,
            current_version: versionResult.rows[0],
            variables: finalVariables
          }
        };
        
      } catch (error) {
        await dbManager.query('ROLLBACK');
        throw error;
      }
      
    } catch (error) {
      this.logger.error('Failed to create template', {
        error: error.message,
        templateData,
        userId,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Update template
   */
  async updateTemplate(templateId, updateData, userId) {
    try {
      const {
        name, description, category_id, template_type, label_type,
        panel_type, width_mm, height_mm, is_active, is_default
      } = updateData;
      
      const result = await dbManager.query(`
        UPDATE label_templates
        SET name = COALESCE($1, name),
            description = COALESCE($2, description),
            category_id = COALESCE($3, category_id),
            template_type = COALESCE($4, template_type),
            label_type = COALESCE($5, label_type),
            panel_type = CASE WHEN $6::text IS NULL THEN panel_type ELSE $6::panel_type_enum END,
            width_mm = COALESCE($7, width_mm),
            height_mm = COALESCE($8, height_mm),
            is_active = COALESCE($9, is_active),
            is_default = COALESCE($10, is_default),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $11
        RETURNING id, name, description, template_type, label_type,
                  panel_type, width_mm, height_mm, is_active, is_default,
                  created_at, updated_at
      `, [name, description, category_id, template_type, label_type,
          panel_type, width_mm, height_mm, is_active, is_default, templateId]);
      
      if (result.rows.length === 0) {
        return {
          success: false,
          error: 'Template not found'
        };
      }
      
      this.logger.info('Updated template', {
        templateId,
        updateData,
        userId,
        category: 'template_management'
      });
      
      return {
        success: true,
        data: result.rows[0]
      };
    } catch (error) {
      this.logger.error('Failed to update template', {
        error: error.message,
        templateId,
        updateData,
        userId,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Create new template version
   */
  async createTemplateVersion(templateId, versionData, userId) {
    try {
      const {
        version_number, zpl_content, pdf_content, html_content,
        custom_content, variables = {}
      } = versionData;
      
      // Start transaction
      await dbManager.query('BEGIN');
      
      try {
        // Mark current version as not current
        await dbManager.query(`
          UPDATE label_template_versions
          SET is_current = false
          WHERE template_id = $1 AND is_current = true
        `, [templateId]);
        
        // Create new version
        const result = await dbManager.query(`
          INSERT INTO label_template_versions (
            template_id, version_number, zpl_content, pdf_content,
            html_content, custom_content, variables, is_current, created_by
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING id, version_number, is_current, created_at
        `, [templateId, version_number, zpl_content, pdf_content,
            html_content, custom_content, JSON.stringify(variables), true, userId]);
        
        await dbManager.query('COMMIT');
        
        this.logger.info('Created template version', {
          templateId,
          versionId: result.rows[0].id,
          versionNumber: version_number,
          userId,
          category: 'template_management'
        });
        
        return {
          success: true,
          data: result.rows[0]
        };
        
      } catch (error) {
        await dbManager.query('ROLLBACK');
        throw error;
      }
      
    } catch (error) {
      this.logger.error('Failed to create template version', {
        error: error.message,
        templateId,
        versionData,
        userId,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Delete template
   * Deletes template and all related records (label_rules, etc.)
   */
  async deleteTemplate(templateId) {
    try {
      // Start a transaction to ensure atomicity
      await dbManager.query('BEGIN');

      try {
        // Check if template is currently referenced by any active MOs
        const moUsageResult = await dbManager.query(`
          SELECT COUNT(*) as usage_count,
                 array_agg(DISTINCT order_number) as mo_order_numbers
          FROM manufacturing_orders
          WHERE (default_template_id = $1 OR label_template_id = $1)
            AND status NOT IN ('COMPLETED', 'CANCELLED')
        `, [templateId]);

        const activeUsageCount = parseInt(moUsageResult.rows[0].usage_count);
        const activeMOs = moUsageResult.rows[0].mo_order_numbers || [];

        if (activeUsageCount > 0) {
          await dbManager.query('ROLLBACK');
          return {
            success: false,
            error: `Cannot delete template: currently used by ${activeUsageCount} active manufacturing order(s): ${activeMOs.slice(0, 3).join(', ')}${activeMOs.length > 3 ? '...' : ''}`,
            usageCount: activeUsageCount,
            activeMOs: activeMOs
          };
        }

        // Check for historical usage (completed/cancelled MOs) for warning
        const historicalUsageResult = await dbManager.query(`
          SELECT COUNT(*) as usage_count
          FROM manufacturing_orders
          WHERE (default_template_id = $1 OR label_template_id = $1)
            AND status IN ('COMPLETED', 'CANCELLED')
        `, [templateId]);

        const historicalUsageCount = parseInt(historicalUsageResult.rows[0].usage_count);

        // First, delete all label_rules that reference this template
        const deletedRulesResult = await dbManager.query(`
          DELETE FROM label_rules
          WHERE template_id = $1
          RETURNING id
        `, [templateId]);

        if (deletedRulesResult.rows.length > 0) {
          this.logger.info('Deleted label rules referencing template', {
            templateId,
            deletedRulesCount: deletedRulesResult.rows.length,
            category: 'template_management'
          });
        }
        
        // Delete template (cascade will handle versions and variables)
        // Log before deletion to help debug issues
        const checkQuery = await dbManager.query(`
          SELECT id, name FROM label_templates WHERE id = $1
        `, [templateId]);
        
        if (checkQuery.rows.length === 0) {
          await dbManager.query('ROLLBACK');
          return {
            success: false,
            error: 'Template not found'
          };
        }
        
        const templateToDelete = checkQuery.rows[0];
        this.logger.info('About to delete template', {
          templateId,
          templateName: templateToDelete.name,
          category: 'template_management'
        });
        
        const result = await dbManager.query(`
          DELETE FROM label_templates
          WHERE id = $1
          RETURNING id, name
        `, [templateId]);
        
        if (result.rows.length === 0) {
          await dbManager.query('ROLLBACK');
          return {
            success: false,
            error: 'Template not found'
          };
        }
        
        // Commit the transaction
        await dbManager.query('COMMIT');
        
        this.logger.info('Deleted template', {
          templateId,
          templateName: result.rows[0].name,
          deletedRulesCount: deletedRulesResult.rows.length,
          historicalUsageCount,
          category: 'template_management'
        });

        return {
          success: true,
          data: result.rows[0],
          deletedRulesCount: deletedRulesResult.rows.length,
          historicalUsageCount,
          message: historicalUsageCount > 0 ?
            `Template deleted successfully. Note: This template was previously used by ${historicalUsageCount} completed/cancelled manufacturing order(s).` :
            'Template deleted successfully.'
        };
      } catch (error) {
        // Rollback on any error
        await dbManager.query('ROLLBACK');
        throw error;
      }
    } catch (error) {
      this.logger.error('Failed to delete template', {
        error: error.message,
        templateId,
        category: 'template_management'
      });
      
      // Handle foreign key constraint violations
      if (error.code === '23503') {
        return {
          success: false,
          error: 'Cannot delete template due to database constraint. Please contact system administrator.'
        };
      }
      
      throw error;
    }
  }

  /**
   * Get template variables
   */
  async getTemplateVariables(templateId) {
    try {
      const result = await dbManager.query(`
        SELECT id, variable_name, variable_type, default_value,
               is_required, validation_rules, display_order
        FROM label_template_variables
        WHERE template_id = $1
        ORDER BY display_order, variable_name
      `, [templateId]);
      
      return {
        success: true,
        data: result.rows
      };
    } catch (error) {
      this.logger.error('Failed to get template variables', {
        error: error.message,
        templateId,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Update template variables
   */
  async updateTemplateVariables(templateId, variables, userId) {
    try {
      // Start transaction
      await dbManager.query('BEGIN');
      
      try {
        // Delete existing variables
        await dbManager.query(`
          DELETE FROM label_template_variables
          WHERE template_id = $1
        `, [templateId]);
        
        // Insert new variables
        for (const variable of variables) {
          await dbManager.query(`
            INSERT INTO label_template_variables (
              template_id, variable_name, variable_type, default_value,
              is_required, validation_rules, display_order
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [
            templateId, variable.variable_name, variable.variable_type,
            variable.default_value, variable.is_required || false,
            JSON.stringify(variable.validation_rules || {}), variable.display_order || 0
          ]);
        }
        
        await dbManager.query('COMMIT');
        
        this.logger.info('Updated template variables', {
          templateId,
          variableCount: variables.length,
          userId,
          category: 'template_management'
        });
        
        return {
          success: true,
          data: variables
        };
        
      } catch (error) {
        await dbManager.query('ROLLBACK');
        throw error;
      }
      
    } catch (error) {
      this.logger.error('Failed to update template variables', {
        error: error.message,
        templateId,
        variables,
        userId,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Validate template content
   */
  async validateTemplate(templateType, content) {
    try {
      const validation = {
        isValid: true,
        errors: [],
        warnings: []
      };
      
      if (!content || content.trim().length === 0) {
        validation.isValid = false;
        validation.errors.push('Template content cannot be empty');
        return validation;
      }
      
      switch (templateType) {
        case 'ZPL':
          // Basic ZPL validation
          if (!content.includes('^XA') || !content.includes('^XZ')) {
            validation.isValid = false;
            validation.errors.push('ZPL template must start with ^XA and end with ^XZ');
          }
          
          // Check for common ZPL commands
          const zplCommands = ['^FO', '^A0', '^FD', '^FS', '^BQ', '^BY'];
          const missingCommands = zplCommands.filter(cmd => !content.includes(cmd));
          if (missingCommands.length > 0) {
            validation.warnings.push(`Consider adding ZPL commands: ${missingCommands.join(', ')}`);
          }
          break;
          
        case 'PDF':
          // PDF validation would require PDF parsing library
          validation.warnings.push('PDF template validation not implemented');
          break;
          
        case 'HTML':
          // Basic HTML validation
          if (!content.includes('<html') && !content.includes('<div')) {
            validation.warnings.push('HTML template should contain proper HTML structure');
          }
          break;
          
        default:
          validation.warnings.push(`Template type ${templateType} validation not implemented`);
      }
      
      this.logger.debug('Template validation completed', {
        templateType,
        isValid: validation.isValid,
        errorCount: validation.errors.length,
        warningCount: validation.warnings.length,
        category: 'template_management'
      });
      
      return validation;
    } catch (error) {
      this.logger.error('Template validation failed', {
        error: error.message,
        templateType,
        category: 'template_management'
      });
      throw error;
    }
  }

  /**
   * Extract variables from ZPL content
   * Supports both {variable} and {{variable}} syntax
   */
  extractVariablesFromZPL(zplContent) {
    if (!zplContent || typeof zplContent !== 'string') {
      return [];
    }

    const variables = new Set();
    
    // Match {variable} or {{variable}} patterns
    const patterns = [
      /\{\{(\w+)\}\}/g,  // {{variable}}
      /\{(\w+)\}/g       // {variable}
    ];
    
    patterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(zplContent)) !== null) {
        variables.add(match[1]);
      }
    });
    
    return Array.from(variables).map(varName => ({
      variable_name: varName,
      variable_type: this.inferVariableType(varName),
      is_required: false,
      display_order: 0
    }));
  }

  /**
   * Infer variable type from variable name
   */
  inferVariableType(variableName) {
    const name = variableName.toLowerCase();
    
    if (name.includes('barcode') || name.includes('serial') || name.includes('id')) {
      return 'BARCODE';
    }
    if (name.includes('qr') || name.includes('qrcode')) {
      return 'QR_CODE';
    }
    if (name.includes('date') || name.includes('time')) {
      return 'DATE';
    }
    if (name.includes('count') || name.includes('quantity') || name.includes('number')) {
      return 'NUMBER';
    }
    
    return 'TEXT';
  }

  /**
   * Get available system data fields for mapping
   */
  getSystemDataFields(labelType) {
    const commonFields = {
      panel_barcode: 'Panel Barcode',
      panel_serial: 'Panel Serial Number',
      panel_type: 'Panel Type',
      mo_number: 'Manufacturing Order Number',
      manufacturing_date: 'Manufacturing Date',
      line_number: 'Production Line Number'
    };
    
    if (labelType === 'PALLET_SHEET' || labelType === 'pallet') {
      return {
        ...commonFields,
        pallet_number: 'Pallet Number',
        pallet_id: 'Pallet ID',
        panel_count: 'Panel Count',
        customer_name: 'Customer Name',
        customer_po: 'Customer PO Number'
      };
    }
    
    return commonFields;
  }
}

export const templateManagementService = new TemplateManagementService();
