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
          t.width_mm, t.height_mm, t.is_active, t.is_default,
          t.created_at, t.updated_at,
          c.name as category_name,
          u.username as created_by_username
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
      
      query += ` ORDER BY t.name`;
      
      const result = await dbManager.query(query, params);
      
      this.logger.debug('Retrieved templates', {
        count: result.rows.length,
        filters,
        category: 'template_management'
      });
      
      return {
        success: true,
        data: result.rows
      };
    } catch (error) {
      this.logger.error('Failed to get templates', {
        error: error.message,
        filters,
        category: 'template_management'
      });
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
          t.width_mm, t.height_mm, t.is_active, t.is_default,
          t.created_at, t.updated_at,
          c.name as category_name,
          u.username as created_by_username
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
        width_mm, height_mm, is_default = false,
        zpl_content, pdf_content, html_content, custom_content,
        variables = []
      } = templateData;
      
      // Start transaction
      await dbManager.query('BEGIN');
      
      try {
        // Create template
        const templateResult = await dbManager.query(`
          INSERT INTO label_templates (
            name, description, category_id, template_type, label_type,
            width_mm, height_mm, is_default, created_by
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          RETURNING id, name, description, template_type, label_type,
                    width_mm, height_mm, is_active, is_default,
                    created_at, updated_at
        `, [name, description, category_id, template_type, label_type,
            width_mm, height_mm, is_default, userId]);
        
        const template = templateResult.rows[0];
        
        // Create initial version
        const versionResult = await dbManager.query(`
          INSERT INTO label_template_versions (
            template_id, version_number, zpl_content, pdf_content,
            html_content, custom_content, is_current, created_by
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          RETURNING id, version_number, is_current, created_at
        `, [template.id, '1.0', zpl_content, pdf_content, html_content, custom_content, true, userId]);
        
        // Create variables
        if (variables.length > 0) {
          for (const variable of variables) {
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
            variables: variables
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
        width_mm, height_mm, is_active, is_default
      } = updateData;
      
      const result = await dbManager.query(`
        UPDATE label_templates
        SET name = COALESCE($1, name),
            description = COALESCE($2, description),
            category_id = COALESCE($3, category_id),
            template_type = COALESCE($4, template_type),
            label_type = COALESCE($5, label_type),
            width_mm = COALESCE($6, width_mm),
            height_mm = COALESCE($7, height_mm),
            is_active = COALESCE($8, is_active),
            is_default = COALESCE($9, is_default),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $10
        RETURNING id, name, description, template_type, label_type,
                  width_mm, height_mm, is_active, is_default,
                  created_at, updated_at
      `, [name, description, category_id, template_type, label_type,
          width_mm, height_mm, is_active, is_default, templateId]);
      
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
   */
  async deleteTemplate(templateId) {
    try {
      // Check if template is in use
      const usageResult = await dbManager.query(`
        SELECT COUNT(*) as count
        FROM label_print_jobs
        WHERE template_id = $1
      `, [templateId]);
      
      if (parseInt(usageResult.rows[0].count) > 0) {
        return {
          success: false,
          error: 'Cannot delete template that has been used in print jobs'
        };
      }
      
      // Delete template (cascade will handle versions and variables)
      const result = await dbManager.query(`
        DELETE FROM label_templates
        WHERE id = $1
        RETURNING id, name
      `, [templateId]);
      
      if (result.rows.length === 0) {
        return {
          success: false,
          error: 'Template not found'
        };
      }
      
      this.logger.info('Deleted template', {
        templateId,
        templateName: result.rows[0].name,
        category: 'template_management'
      });
      
      return {
        success: true,
        data: result.rows[0]
      };
    } catch (error) {
      this.logger.error('Failed to delete template', {
        error: error.message,
        templateId,
        category: 'template_management'
      });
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
}

export const templateManagementService = new TemplateManagementService();
