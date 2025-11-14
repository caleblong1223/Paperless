/**
 * Label Printing Controller
 * API endpoints for label printing management
 */

import { manufacturingLogger } from '../../middleware/logger.js';
import { printerService } from '../../services/printerService.js';
import { zplGeneratorService } from '../../services/zplGeneratorService.js';
import { templateManagementService } from '../../services/templateManagementService.js';
import { printerManagementService } from '../../services/printerManagementService.js';
import { PrinterServiceError, ZPLGeneratorError } from '../../utils/printerErrors.js';

/**
 * Label Printing Controller
 * Handles all label printing API endpoints
 */
class LabelPrintingController {
  constructor() {
    this.logger = manufacturingLogger;
  }

  formatJobForResponse(job) {
    if (!job) {
      return null;
    }

    return {
      id: job.id,
      type: job.type,
      printerId: job.printerId,
      priority: job.priority,
      status: job.status,
      data: job.data || {},
      template: job.template || null,
      templateVersionId: job.templateVersionId || null,
      metadata: job.metadata || {},
      createdAt: job.createdAt || null,
      startedAt: job.startedAt || null,
      completedAt: job.completedAt || null,
      error: job.error || null,
      submittedBy: job.submittedBy || null,
      retryCount: job.retryCount || 0,
      events: job.events || []
    };
  }

  /**
   * Get all printers
   * GET /api/v1/label-printing/printers
   */
  async getPrinters(req, res) {
    try {
      this.logger.info('Getting all printers', { userId: req.user?.id });
      
      const printers = printerService.getAllPrinters();
      
      res.json({
        success: true,
        data: printers,
        count: printers.length
      });
      
    } catch (error) {
      this.logger.error('Failed to get printers', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_PRINTERS_FAILED',
          message: 'Failed to retrieve printers',
          details: error.message
        }
      });
    }
  }

  /**
   * Get printer by ID
   * GET /api/v1/label-printing/printers/:id
   */
  async getPrinter(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Getting printer', { printerId: id, userId: req.user?.id });
      
      const printer = printerService.getPrinter(id);
      
      res.json({
        success: true,
        data: printer
      });
      
    } catch (error) {
      this.logger.error('Failed to get printer', { error: error.message, printerId: req.params.id, userId: req.user?.id });
      
      if (error instanceof PrinterServiceError && error.code === 'PRINTER_NOT_FOUND') {
        res.status(404).json({
          success: false,
          error: {
            code: 'PRINTER_NOT_FOUND',
            message: 'Printer not found',
            details: error.message
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'GET_PRINTER_FAILED',
            message: 'Failed to retrieve printer',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Register new printer
   * POST /api/v1/label-printing/printers
   */
  async registerPrinter(req, res) {
    try {
      const printerConfig = req.body;
      
      this.logger.info('Registering new printer', { printerConfig, userId: req.user?.id });
      
      const printer = printerService.registerPrinter(printerConfig);
      
      res.status(201).json({
        success: true,
        data: printer,
        message: 'Printer registered successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to register printer', { error: error.message, printerConfig: req.body, userId: req.user?.id });
      
      if (error instanceof PrinterServiceError) {
        res.status(400).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            details: error.details
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'REGISTER_PRINTER_FAILED',
            message: 'Failed to register printer',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Update printer status
   * PUT /api/v1/label-printing/printers/:id/status
   */
  async updatePrinterStatus(req, res) {
    try {
      const { id } = req.params;
      const { status, error } = req.body;
      
      this.logger.info('Updating printer status', { printerId: id, status, userId: req.user?.id });
      
      const printer = await printerService.updatePrinterStatus(id, status, error);
      
      res.json({
        success: true,
        data: printer,
        message: 'Printer status updated successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to update printer status', { error: error.message, printerId: req.params.id, userId: req.user?.id });
      
      if (error instanceof PrinterServiceError && error.code === 'PRINTER_NOT_FOUND') {
        res.status(404).json({
          success: false,
          error: {
            code: 'PRINTER_NOT_FOUND',
            message: 'Printer not found',
            details: error.message
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'UPDATE_PRINTER_STATUS_FAILED',
            message: 'Failed to update printer status',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Check printer connectivity
   * POST /api/v1/label-printing/printers/:id/check
   */
  async checkPrinterConnectivity(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Checking printer connectivity', { printerId: id, userId: req.user?.id });
      
      const isOnline = await printerService.checkPrinterConnectivity(id);
      const printer = printerService.getPrinter(id);
      
      res.json({
        success: true,
        data: {
          printerId: id,
          isOnline,
          status: printer.status,
          lastSeen: printer.lastSeen
        },
        message: isOnline ? 'Printer is online' : 'Printer is offline'
      });
      
    } catch (error) {
      this.logger.error('Failed to check printer connectivity', { error: error.message, printerId: req.params.id, userId: req.user?.id });
      
      if (error instanceof PrinterServiceError && error.code === 'PRINTER_NOT_FOUND') {
        res.status(404).json({
          success: false,
          error: {
            code: 'PRINTER_NOT_FOUND',
            message: 'Printer not found',
            details: error.message
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'CHECK_CONNECTIVITY_FAILED',
            message: 'Failed to check printer connectivity',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Get print queue status
   * GET /api/v1/label-printing/queue
   */
  async getPrintQueue(req, res) {
    try {
      this.logger.info('Getting print queue status', { userId: req.user?.id });
      
      const queueStatus = await printerService.getPrintQueueStatus();
      
      res.json({
        success: true,
        data: queueStatus
      });
      
    } catch (error) {
      this.logger.error('Failed to get print queue', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_QUEUE_FAILED',
          message: 'Failed to retrieve print queue',
          details: error.message
        }
      });
    }
  }

  async listPrintJobs(req, res) {
    try {
      const { status, printerId, type, limit, offset, order, startDate, endDate } = req.query;

      this.logger.info('Listing print jobs', {
        userId: req.user?.id,
        filters: { status, printerId, type, limit, offset, order, startDate, endDate }
      });

      const result = await printerService.getPrintJobs({
        status,
        printerId,
        type,
        limit,
        offset,
        order,
        startDate,
        endDate
      });

      res.json({
        success: true,
        data: result.jobs.map((job) => this.formatJobForResponse(job)),
        pagination: result.pagination
      });
    } catch (error) {
      this.logger.error('Failed to list print jobs', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_JOBS_FAILED',
          message: 'Failed to retrieve print jobs',
          details: error.message
        }
      });
    }
  }

  /**
   * Add print job
   * POST /api/v1/label-printing/jobs
   */
  async addPrintJob(req, res) {
    try {
      const jobData = {
        ...req.body,
        submittedBy: req.user?.id || null
      };
      
      this.logger.info('Adding print job', { jobType: jobData.type, userId: req.user?.id });
      
      const job = await printerService.addPrintJob(jobData);
      const persistedJob = await printerService.getPrintJob(job.id);
      
      res.status(201).json({
        success: true,
        data: this.formatJobForResponse(persistedJob || job),
        message: 'Print job added successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to add print job', { error: error.message, jobData: req.body, userId: req.user?.id });
      
      if (error instanceof PrinterServiceError) {
        const statusCode = error.code === 'QUEUE_FULL' ? 429 : 400;
        res.status(statusCode).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            details: error.details
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'ADD_JOB_FAILED',
            message: 'Failed to add print job',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Get print job by ID
   * GET /api/v1/label-printing/jobs/:id
   */
  async getPrintJob(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Getting print job', { jobId: id, userId: req.user?.id });
      
      const job = await printerService.getPrintJob(id);
      
      if (!job) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'JOB_NOT_FOUND',
            message: 'Print job not found',
            details: `Job ID: ${id}`
          }
        });
      }
      
      res.json({
        success: true,
        data: this.formatJobForResponse(job)
      });
      
    } catch (error) {
      this.logger.error('Failed to get print job', { error: error.message, jobId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_JOB_FAILED',
          message: 'Failed to retrieve print job',
          details: error.message
        }
      });
    }
  }

  /**
   * Cancel print job
   * DELETE /api/v1/label-printing/jobs/:id
   */
  async cancelPrintJob(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Cancelling print job', { jobId: id, userId: req.user?.id });
      
      const job = await printerService.cancelPrintJob(id);
      
      res.json({
        success: true,
        data: this.formatJobForResponse(job),
        message: 'Print job cancelled successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to cancel print job', { error: error.message, jobId: req.params.id, userId: req.user?.id });
      
      if (error instanceof PrinterServiceError) {
        const statusCode = error.code === 'JOB_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            details: error.details
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'CANCEL_JOB_FAILED',
            message: 'Failed to cancel print job',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Get printer statistics
   * GET /api/v1/label-printing/statistics
   */
  async getPrinterStatistics(req, res) {
    try {
      this.logger.info('Getting printer statistics', { userId: req.user?.id });
      
      const statistics = await printerService.getPrinterStatistics();
      
      res.json({
        success: true,
        data: statistics
      });
      
    } catch (error) {
      this.logger.error('Failed to get printer statistics', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_STATISTICS_FAILED',
          message: 'Failed to retrieve printer statistics',
          details: error.message
        }
      });
    }
  }

  /**
   * Get available templates
   * GET /api/v1/label-printing/templates
   */
  async getTemplates(req, res) {
    try {
      const { category_id, template_type, label_type, is_active } = req.query;
      
      this.logger.info('Getting available templates', { 
        userId: req.user?.id,
        filters: { category_id, template_type, label_type, is_active }
      });
      
      const filters = {};
      if (category_id) filters.category_id = parseInt(category_id);
      if (template_type) filters.template_type = template_type;
      if (label_type) filters.label_type = label_type;
      if (is_active !== undefined) filters.is_active = is_active === 'true';
      
      const result = await templateManagementService.getTemplates(filters);
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get templates', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_TEMPLATES_FAILED',
          message: 'Failed to retrieve templates',
          details: error.message
        }
      });
    }
  }

  /**
   * Create custom template
   * POST /api/v1/label-printing/templates
   */
  async createTemplate(req, res) {
    try {
      const templateData = req.body;
      
      this.logger.info('Creating custom template', { templateName: templateData.name, userId: req.user?.id });
      
      // Validate template content
      const validation = await templateManagementService.validateTemplate(
        templateData.template_type, 
        templateData.zpl_content || templateData.html_content || templateData.custom_content
      );
      
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'TEMPLATE_VALIDATION_FAILED',
            message: 'Template validation failed',
            details: validation.errors
          }
        });
      }
      
      const result = await templateManagementService.createTemplate(templateData, req.user.id);
      
      if (!result.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'CREATE_TEMPLATE_FAILED',
            message: result.error
          }
        });
      }
      
      res.status(201).json({
        success: true,
        data: result.data,
        message: 'Template created successfully',
        warnings: validation.warnings
      });
      
    } catch (error) {
      this.logger.error('Failed to create template', { error: error.message, templateData: req.body, userId: req.user?.id });
      
      if (error instanceof ZPLGeneratorError) {
        res.status(400).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            details: error.details
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'CREATE_TEMPLATE_FAILED',
            message: 'Failed to create template',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Update template
   * PUT /api/v1/label-printing/templates/:id
   */
  async updateTemplate(req, res) {
    try {
      const { id } = req.params;
      const templateData = req.body;
      
      this.logger.info('Updating template', { templateId: id, userId: req.user?.id });
      
      const template = zplGeneratorService.updateTemplate(id, templateData);
      
      res.json({
        success: true,
        data: template,
        message: 'Template updated successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to update template', { error: error.message, templateId: req.params.id, userId: req.user?.id });
      
      if (error instanceof ZPLGeneratorError) {
        const statusCode = error.code === 'TEMPLATE_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            details: error.details
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'UPDATE_TEMPLATE_FAILED',
            message: 'Failed to update template',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Delete template
   * DELETE /api/v1/label-printing/templates/:id
   */
  async deleteTemplate(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Deleting template', { templateId: id, userId: req.user?.id });
      
      await zplGeneratorService.deleteTemplate(id);
      
      res.json({
        success: true,
        message: 'Template deleted successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to delete template', { error: error.message, templateId: req.params.id, userId: req.user?.id });
      
      if (error instanceof ZPLGeneratorError) {
        const statusCode = error.code === 'TEMPLATE_NOT_FOUND' ? 404 : 400;
        res.status(statusCode).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            details: error.details
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'DELETE_TEMPLATE_FAILED',
            message: 'Failed to delete template',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Generate ZPL preview
   * POST /api/v1/label-printing/preview
   */
  async generateZPLPreview(req, res) {
    try {
      const { type, data, template } = req.body;
      
      this.logger.info('Generating ZPL preview', { type, template, userId: req.user?.id });
      
      let zpl;
      if (type === 'panel') {
        zpl = zplGeneratorService.generatePanelLabel(data, template);
      } else if (type === 'pallet') {
        zpl = zplGeneratorService.generatePalletSheet(data, template);
      } else if (type === 'custom') {
        zpl = zplGeneratorService.generateCustomLabel(data, template);
      } else {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_TYPE',
            message: 'Invalid label type',
            details: `Type must be 'panel', 'pallet', or 'custom'`
          }
        });
      }
      
      const preview = zplGeneratorService.getZPLPreview(zpl);
      
      res.json({
        success: true,
        data: {
          zpl,
          preview,
          type,
          template
        }
      });
      
    } catch (error) {
      this.logger.error('Failed to generate ZPL preview', { error: error.message, requestBody: req.body, userId: req.user?.id });
      
      if (error instanceof ZPLGeneratorError) {
        res.status(400).json({
          success: false,
          error: {
            code: error.code,
            message: error.message,
            details: error.details
          }
        });
      } else {
        res.status(500).json({
          success: false,
          error: {
            code: 'GENERATE_PREVIEW_FAILED',
            message: 'Failed to generate ZPL preview',
            details: error.message
          }
        });
      }
    }
  }

  /**
   * Get template categories
   * GET /api/v1/label-printing/categories
   */
  async getCategories(req, res) {
    try {
      this.logger.info('Getting template categories', { userId: req.user?.id });
      
      const result = await templateManagementService.getCategories();
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get categories', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_CATEGORIES_FAILED',
          message: 'Failed to retrieve categories',
          details: error.message
        }
      });
    }
  }

  /**
   * Create template category
   * POST /api/v1/label-printing/categories
   */
  async createCategory(req, res) {
    try {
      const { name, description } = req.body;
      
      this.logger.info('Creating template category', { name, userId: req.user?.id });
      
      const result = await templateManagementService.createCategory({ name, description });
      
      res.status(201).json({
        success: true,
        data: result.data,
        message: 'Category created successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to create category', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'CREATE_CATEGORY_FAILED',
          message: 'Failed to create category',
          details: error.message
        }
      });
    }
  }

  /**
   * Get template by ID with full details
   * GET /api/v1/label-printing/templates/:id
   */
  async getTemplateById(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Getting template by ID', { templateId: id, userId: req.user?.id });
      
      const result = await templateManagementService.getTemplateById(id);
      
      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'TEMPLATE_NOT_FOUND',
            message: result.error
          }
        });
      }
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get template by ID', { error: error.message, templateId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_TEMPLATE_FAILED',
          message: 'Failed to retrieve template',
          details: error.message
        }
      });
    }
  }

  /**
   * Update template
   * PUT /api/v1/label-printing/templates/:id
   */
  async updateTemplate(req, res) {
    try {
      const { id } = req.params;
      const updateData = req.body;
      
      this.logger.info('Updating template', { templateId: id, userId: req.user?.id });
      
      const result = await templateManagementService.updateTemplate(id, updateData, req.user.id);
      
      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'TEMPLATE_NOT_FOUND',
            message: result.error
          }
        });
      }
      
      res.json({
        success: true,
        data: result.data,
        message: 'Template updated successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to update template', { error: error.message, templateId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'UPDATE_TEMPLATE_FAILED',
          message: 'Failed to update template',
          details: error.message
        }
      });
    }
  }

  /**
   * Create template version
   * POST /api/v1/label-printing/templates/:id/versions
   */
  async createTemplateVersion(req, res) {
    try {
      const { id } = req.params;
      const versionData = req.body;
      
      this.logger.info('Creating template version', { templateId: id, userId: req.user?.id });
      
      const result = await templateManagementService.createTemplateVersion(id, versionData, req.user.id);
      
      if (!result.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'CREATE_VERSION_FAILED',
            message: result.error
          }
        });
      }
      
      res.status(201).json({
        success: true,
        data: result.data,
        message: 'Template version created successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to create template version', { error: error.message, templateId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'CREATE_VERSION_FAILED',
          message: 'Failed to create template version',
          details: error.message
        }
      });
    }
  }

  /**
   * Get template variables
   * GET /api/v1/label-printing/templates/:id/variables
   */
  async getTemplateVariables(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Getting template variables', { templateId: id, userId: req.user?.id });
      
      const result = await templateManagementService.getTemplateVariables(id);
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get template variables', { error: error.message, templateId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_VARIABLES_FAILED',
          message: 'Failed to retrieve template variables',
          details: error.message
        }
      });
    }
  }

  /**
   * Update template variables
   * PUT /api/v1/label-printing/templates/:id/variables
   */
  async updateTemplateVariables(req, res) {
    try {
      const { id } = req.params;
      const { variables } = req.body;
      
      this.logger.info('Updating template variables', { templateId: id, variableCount: variables?.length, userId: req.user?.id });
      
      const result = await templateManagementService.updateTemplateVariables(id, variables, req.user.id);
      
      res.json({
        success: true,
        data: result.data,
        message: 'Template variables updated successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to update template variables', { error: error.message, templateId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'UPDATE_VARIABLES_FAILED',
          message: 'Failed to update template variables',
          details: error.message
        }
      });
    }
  }

  /**
   * Validate template content
   * POST /api/v1/label-printing/validate-template
   */
  async validateTemplate(req, res) {
    try {
      const { template_type, content } = req.body;
      
      this.logger.info('Validating template content', { templateType: template_type, userId: req.user?.id });
      
      const validation = await templateManagementService.validateTemplate(template_type, content);
      
      res.json({
        success: true,
        data: validation
      });
      
    } catch (error) {
      this.logger.error('Failed to validate template', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Failed to validate template',
          details: error.message
        }
      });
    }
  }

  /**
   * Get printer types
   * GET /api/v1/label-printing/printer-types
   */
  async getPrinterTypes(req, res) {
    try {
      this.logger.info('Getting printer types', { userId: req.user?.id });
      
      const result = await printerManagementService.getPrinterTypes();
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get printer types', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_PRINTER_TYPES_FAILED',
          message: 'Failed to retrieve printer types',
          details: error.message
        }
      });
    }
  }

  /**
   * Get printer configurations with enhanced filtering
   * GET /api/v1/label-printing/printer-configurations
   */
  async getPrinterConfigurations(req, res) {
    try {
      const { printer_type_id, is_active, status, location, department } = req.query;
      
      this.logger.info('Getting printer configurations', { 
        userId: req.user?.id,
        filters: { printer_type_id, is_active, status, location, department }
      });
      
      const filters = {};
      if (printer_type_id) filters.printer_type_id = parseInt(printer_type_id);
      if (is_active !== undefined) filters.is_active = is_active === 'true';
      if (status) filters.status = status;
      if (location) filters.location = location;
      if (department) filters.department = department;
      
      const result = await printerManagementService.getPrinterConfigurations(filters);
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get printer configurations', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_PRINTER_CONFIGS_FAILED',
          message: 'Failed to retrieve printer configurations',
          details: error.message
        }
      });
    }
  }

  /**
   * Get printer configuration by ID with full details
   * GET /api/v1/label-printing/printer-configurations/:id
   */
  async getPrinterConfigurationById(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Getting printer configuration by ID', { configId: id, userId: req.user?.id });
      
      const result = await printerManagementService.getPrinterConfigurationById(id);
      
      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'PRINTER_CONFIG_NOT_FOUND',
            message: result.error
          }
        });
      }
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get printer configuration by ID', { error: error.message, configId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_PRINTER_CONFIG_FAILED',
          message: 'Failed to retrieve printer configuration',
          details: error.message
        }
      });
    }
  }

  /**
   * Create printer configuration
   * POST /api/v1/label-printing/printer-configurations
   */
  async createPrinterConfiguration(req, res) {
    try {
      const configData = req.body;
      
      this.logger.info('Creating printer configuration', { configName: configData.name, userId: req.user?.id });
      
      const result = await printerManagementService.createPrinterConfiguration(configData, req.user.id);
      
      if (!result.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'CREATE_PRINTER_CONFIG_FAILED',
            message: result.error
          }
        });
      }
      
      res.status(201).json({
        success: true,
        data: result.data,
        message: 'Printer configuration created successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to create printer configuration', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'CREATE_PRINTER_CONFIG_FAILED',
          message: 'Failed to create printer configuration',
          details: error.message
        }
      });
    }
  }

  /**
   * Update printer configuration
   * PUT /api/v1/label-printing/printer-configurations/:id
   */
  async updatePrinterConfiguration(req, res) {
    try {
      const { id } = req.params;
      const updateData = req.body;
      
      this.logger.info('Updating printer configuration', { configId: id, userId: req.user?.id });
      
      const result = await printerManagementService.updatePrinterConfiguration(id, updateData, req.user.id);
      
      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'PRINTER_CONFIG_NOT_FOUND',
            message: result.error
          }
        });
      }
      
      res.json({
        success: true,
        data: result.data,
        message: 'Printer configuration updated successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to update printer configuration', { error: error.message, configId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'UPDATE_PRINTER_CONFIG_FAILED',
          message: 'Failed to update printer configuration',
          details: error.message
        }
      });
    }
  }

  /**
   * Update printer status
   * PUT /api/v1/label-printing/printer-configurations/:id/status
   */
  async updatePrinterStatus(req, res) {
    try {
      const { id } = req.params;
      const statusData = req.body;
      
      this.logger.info('Updating printer status', { configId: id, status: statusData.status, userId: req.user?.id });
      
      const result = await printerManagementService.updatePrinterStatus(id, statusData);
      
      res.json({
        success: true,
        data: result.data,
        message: 'Printer status updated successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to update printer status', { error: error.message, configId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'UPDATE_PRINTER_STATUS_FAILED',
          message: 'Failed to update printer status',
          details: error.message
        }
      });
    }
  }

  /**
   * Test printer connectivity
   * POST /api/v1/label-printing/printer-configurations/:id/test
   */
  async testPrinterConnectivity(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Testing printer connectivity', { configId: id, userId: req.user?.id });
      
      const result = await printerManagementService.testPrinterConnectivity(id);
      
      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'PRINTER_CONFIG_NOT_FOUND',
            message: result.error
          }
        });
      }
      
      res.json({
        success: true,
        data: result.data,
        message: 'Printer connectivity test completed'
      });
      
    } catch (error) {
      this.logger.error('Failed to test printer connectivity', { error: error.message, configId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'TEST_PRINTER_CONNECTIVITY_FAILED',
          message: 'Failed to test printer connectivity',
          details: error.message
        }
      });
    }
  }

  /**
   * Get printer usage statistics
   * GET /api/v1/label-printing/printer-configurations/:id/usage-stats
   */
  async getPrinterUsageStats(req, res) {
    try {
      const { id } = req.params;
      const { start_date, end_date } = req.query;
      
      this.logger.info('Getting printer usage stats', { configId: id, userId: req.user?.id });
      
      const dateRange = {};
      if (start_date) dateRange.start_date = start_date;
      if (end_date) dateRange.end_date = end_date;
      
      const result = await printerManagementService.getPrinterUsageStats(id, dateRange);
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get printer usage stats', { error: error.message, configId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_PRINTER_USAGE_STATS_FAILED',
          message: 'Failed to retrieve printer usage statistics',
          details: error.message
        }
      });
    }
  }

  /**
   * Create printer alert
   * POST /api/v1/label-printing/printer-configurations/:id/alerts
   */
  async createPrinterAlert(req, res) {
    try {
      const { id } = req.params;
      const { alert_type, severity, title, message } = req.body;
      
      this.logger.info('Creating printer alert', { configId: id, alertType: alert_type, severity, userId: req.user?.id });
      
      const result = await printerManagementService.createPrinterAlert(id, {
        alert_type, severity, title, message
      });
      
      res.status(201).json({
        success: true,
        data: result.data,
        message: 'Printer alert created successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to create printer alert', { error: error.message, configId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'CREATE_PRINTER_ALERT_FAILED',
          message: 'Failed to create printer alert',
          details: error.message
        }
      });
    }
  }

  /**
   * Resolve printer alert
   * PUT /api/v1/label-printing/alerts/:id/resolve
   */
  async resolvePrinterAlert(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Resolving printer alert', { alertId: id, userId: req.user?.id });
      
      const result = await printerManagementService.resolvePrinterAlert(id, req.user.id);
      
      if (!result.success) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'ALERT_NOT_FOUND',
            message: result.error
          }
        });
      }
      
      res.json({
        success: true,
        data: result.data,
        message: 'Printer alert resolved successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to resolve printer alert', { error: error.message, alertId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'RESOLVE_PRINTER_ALERT_FAILED',
          message: 'Failed to resolve printer alert',
          details: error.message
        }
      });
    }
  }
}

// Export singleton instance
export default new LabelPrintingController();
