/**
 * Label Printing Controller
 * API endpoints for label printing management
 */

import { manufacturingLogger } from '../../middleware/logger.js';
import { printerService } from '../../services/printerService.js';
import { zplGeneratorService } from '../../services/zplGeneratorService.js';
import { templateManagementService } from '../../services/templateManagementService.js';
import { printerManagementService } from '../../services/printerManagementService.js';
import { labelPrintingService } from '../../services/labelPrintingService.js';
import { panelService } from '../../services/panelService.js';
import { PrinterServiceError, ZPLGeneratorError } from '../../utils/printerErrors.js';
import { LabelPrintingError } from '../../services/labelPrintingService.js';
import { databaseManager } from '../../config/database.js';
import axios from 'axios';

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
  /**
   * TODO: REMOVE AFTER TESTING - Direct print endpoint (Testing Feature)
   * Sends ZPL directly to printer without using print server or job queue
   */
  async directPrint(req, res) {
    try {
      const { printerId, panelId, templateId, copies = 1 } = req.body;

      if (!printerId || !panelId) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'MISSING_REQUIRED_FIELDS',
            message: 'printerId and panelId are required'
          }
        });
      }

      this.logger.warn('[TESTING FEATURE] Direct print requested', {
        printerId,
        panelId,
        templateId,
        copies,
        userId: req.user?.id
      });

      // Normalize barcode to uppercase for case-insensitive lookup
      const normalizedPanelId = panelId ? panelId.toUpperCase().trim() : '';
      
      // Get panel data - first try panels table, then mo_barcodes for draft MOs
      let panel = await panelService.findByBarcode(normalizedPanelId);
      
      this.logger.info('Direct print panel lookup', {
        panelId: normalizedPanelId,
        originalPanelId: panelId,
        foundInPanels: !!panel,
        mo_order_number: panel?.mo_order_number,
        mo_id: panel?.mo_id
      });
      
      // If panel not found, check if it's a barcode from mo_barcodes (for draft MOs)
      if (!panel) {
        this.logger.info('Panel not found in panels table, checking mo_barcodes', { panelId: normalizedPanelId });
        const barcodeResult = await databaseManager.query(
          `SELECT 
            mb.id,
            mb.barcode,
            mb.sequence_number,
            mb.mo_id,
            mo.order_number as mo_order_number,
            mo.status as mo_status,
            mo.panel_type,
            mo.frame_type,
            mo.backsheet_type,
            mo.label_template_id as mo_label_template_id
          FROM mo_barcodes mb
          INNER JOIN manufacturing_orders mo ON mb.mo_id = mo.id
          WHERE UPPER(TRIM(mb.barcode)) = $1 
            AND mb.deleted_at IS NULL
            AND mb.panel_id IS NULL
          LIMIT 1`,
          [normalizedPanelId]
        );
        
        this.logger.info('Barcode lookup in mo_barcodes', {
          panelId,
          found: barcodeResult.rows.length > 0,
          rows: barcodeResult.rows.length
        });
        
        if (barcodeResult.rows.length > 0) {
          const barcodeRow = barcodeResult.rows[0];
          this.logger.info('Creating panel object from barcode data', {
            barcode: barcodeRow.barcode,
            mo_id: barcodeRow.mo_id,
            mo_order_number: barcodeRow.mo_order_number,
            panel_type: barcodeRow.panel_type
          });
          
          // Create a panel-like object from barcode data
          panel = {
            id: barcodeRow.id,
            barcode: barcodeRow.barcode,
            mo_id: barcodeRow.mo_id,
            mo_order_number: barcodeRow.mo_order_number || null,
            mo_status: barcodeRow.mo_status,
            panel_type: barcodeRow.panel_type,
            frame_type: barcodeRow.frame_type,
            backsheet_type: barcodeRow.backsheet_type,
            mo_label_template_id: barcodeRow.mo_label_template_id,
            status: 'GENERATED',
            line_assignment: null, // Will be determined by panel type
            created_at: null,
            serial_number: barcodeRow.barcode
          };
          
          // Determine line assignment based on panel type
          if (barcodeRow.panel_type === '450W') {
            panel.line_assignment = 'LINE_2';
          } else if (['200W', '220W', '220M6', '330W'].includes(barcodeRow.panel_type)) {
            panel.line_assignment = 'LINE_1';
          }
        }
      }
      
      if (!panel) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'PANEL_NOT_FOUND',
            message: `Panel not found: ${panelId}`
          }
        });
      }

      // Get template ID (use provided templateId, panel's MO default template, or MO's label_template_id)
      let finalTemplateId = null;
      if (templateId) {
        finalTemplateId = parseInt(templateId, 10);
      } else if (panel.mo_default_template_id) {
        // Use the default template ID from the panel's MO (already joined in findByBarcode)
        finalTemplateId = parseInt(panel.mo_default_template_id, 10);
      } else if (panel.mo_label_template_id) {
        // Use the label template ID from the MO (for barcodes from mo_barcodes)
        finalTemplateId = parseInt(panel.mo_label_template_id, 10);
      } else if (panel.mo_id) {
        // Fallback: Try to get template from MO directly
        // Ensure mo_id is an integer
        const moIdNum = typeof panel.mo_id === 'number' ? panel.mo_id : parseInt(String(panel.mo_id), 10);
        if (!isNaN(moIdNum) && moIdNum > 0) {
          try {
            const mo = await databaseManager.query(
              'SELECT label_template_id FROM manufacturing_orders WHERE id = $1',
              [moIdNum]
            );
            if (mo.rows[0]?.label_template_id) {
              finalTemplateId = parseInt(mo.rows[0].label_template_id, 10);
            }
          } catch (moError) {
            this.logger.error('Failed to get template from MO', {
              moId: moIdNum,
              error: moError.message
            });
          }
        }
      }

      if (!finalTemplateId || isNaN(finalTemplateId)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'TEMPLATE_NOT_FOUND',
            message: 'No template found. Please provide templateId or ensure panel has an associated MO with a template.'
          }
        });
      }

      // Verify template exists
      const templateResult = await templateManagementService.getTemplateById(finalTemplateId);
      if (!templateResult.success) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'TEMPLATE_NOT_FOUND',
            message: templateResult.error || 'Template not found'
          }
        });
      }

      // Generate ZPL
      // Always ensure we have the correct MO order number
      // Always fetch from database to ensure we have the latest/correct value
      let moNumber = '';
      
      this.logger.info('MO number resolution - START', {
        panelId: normalizedPanelId,
        originalPanelId: panelId,
        panel_mo_order_number: panel.mo_order_number,
        panel_mo_id: panel.mo_id,
        panel_mo_id_type: typeof panel.mo_id,
        has_mo_id: !!panel.mo_id,
        mo_order_number_type: typeof panel.mo_order_number,
        mo_order_number_length: panel.mo_order_number?.length,
        panel_keys: Object.keys(panel).slice(0, 20) // First 20 keys
      });
      
      // Always fetch MO order number from database if we have mo_id
      const moId = panel.mo_id || panel.moId; // Check both possible property names
      
      if (moId) {
        this.logger.info('Fetching MO order number from database', { 
          mo_id: moId,
          mo_id_type: typeof moId,
          panel_mo_id: panel.mo_id,
          panel_moId: panel.moId
        });
        try {
          const moResult = await databaseManager.query(
            'SELECT order_number FROM manufacturing_orders WHERE id = $1',
            [moId]
          );
          
          this.logger.info('MO query result', {
            rowCount: moResult.rows.length,
            firstRow: moResult.rows[0] || null
          });
          
          if (moResult.rows.length > 0 && moResult.rows[0].order_number) {
            moNumber = moResult.rows[0].order_number;
            this.logger.info('✅ Successfully fetched MO order number', { 
              mo_id: moId, 
              order_number: moNumber 
            });
          } else {
            this.logger.warn('⚠️ MO order number not found in database, using fallback', { 
              mo_id: moId,
              queryResult: moResult.rows 
            });
            moNumber = `MO-${moId}`;
          }
        } catch (error) {
          this.logger.error('❌ Failed to fetch MO order number, using fallback', {
            mo_id: moId,
            error: error.message,
            stack: error.stack
          });
          moNumber = `MO-${moId}`;
        }
      } else {
        // Fallback: try to use panel.mo_order_number if available
        const hasValidMoNumber = panel.mo_order_number && typeof panel.mo_order_number === 'string' && panel.mo_order_number.trim().length > 0;
        if (hasValidMoNumber) {
          moNumber = panel.mo_order_number;
          this.logger.info('Using mo_order_number from panel object', { mo_order_number: moNumber });
        } else {
          this.logger.warn('⚠️ No mo_order_number and no mo_id available', { 
            panel_mo_id: panel.mo_id,
            panel_moId: panel.moId,
            panel_mo_order_number: panel.mo_order_number
          });
          moNumber = '';
        }
      }
      
      this.logger.info('MO number resolution - FINAL', {
        final_mo_number: moNumber,
        will_use_in_zpl: moNumber || '(empty)'
      });
      
      const systemData = {
        panel_barcode: panel.barcode || panelId,
        panel_serial: panel.serial_number || '',
        mo_number: moNumber || '',
        manufacturing_date: panel.created_at ? new Date(panel.created_at).toLocaleDateString() : new Date().toLocaleDateString(),
        line_number: panel.line_assignment === 'LINE_1' ? '1' : (panel.line_assignment === 'LINE_2' ? '2' : ''),
      };

      const zpl = await labelPrintingService.generateLabelZPL(finalTemplateId, systemData);

      // Send directly to printer
      const result = await printerService.directPrint(printerId, zpl, copies);

      res.json({
        success: true,
        data: result,
        warning: 'This is a TESTING FEATURE and will be removed after testing is complete.'
      });
    } catch (error) {
      this.logger.error('Direct print failed', { 
        error: error.message, 
        stack: error.stack,
        printerId: req.body?.printerId,
        panelId: req.body?.panelId
      });
      
      // Handle specific error types
      if (error.code === 'PRINTER_NOT_FOUND' || error.code === 'PRINTER_NO_IP') {
        return res.status(404).json({
          success: false,
          error: {
            code: error.code,
            message: error.message || 'Printer not found or not configured',
            details: error.details || null
          }
        });
      }
      
      if (error.code === 'PANEL_NOT_FOUND' || error.code === 'TEMPLATE_NOT_FOUND') {
        return res.status(404).json({
          success: false,
          error: {
            code: error.code,
            message: error.message || 'Resource not found',
            details: error.details || null
          }
        });
      }
      
      // Handle connection/timeout errors with 503 (Service Unavailable)
      if (error.message && (error.message.includes('timeout') || error.message.includes('Connection') || error.message.includes('ECONNREFUSED') || error.message.includes('ENETUNREACH'))) {
        return res.status(503).json({
          success: false,
          error: {
            code: 'PRINTER_UNAVAILABLE',
            message: `Cannot connect to printer: ${error.message}. Please check that the printer is online and the IP address is correct.`,
            details: {
              printerId: req.body?.printerId,
              originalError: error.message,
              suggestion: 'Verify the printer is powered on, connected to the network, and the IP address is correct in the printer configuration.'
            }
          }
        });
      }
      
      res.status(500).json({
        success: false,
        error: {
          code: error.code || 'DIRECT_PRINT_FAILED',
          message: error.message || 'Direct print failed',
          details: error.details || null
        }
      });
    }
  }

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
      if (category_id) {
        const parsedCategoryId = parseInt(category_id, 10);
        if (!isNaN(parsedCategoryId)) {
          filters.category_id = parsedCategoryId;
        } else {
          return res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_CATEGORY_ID',
              message: 'Invalid category_id parameter',
              details: `category_id must be a valid number, got: ${category_id}`
            }
          });
        }
      }
      if (template_type) filters.template_type = template_type;
      if (label_type) filters.label_type = label_type;
      if (is_active !== undefined) filters.is_active = is_active === 'true';
      
      const result = await templateManagementService.getTemplates(filters);
      
      // Ensure result has data property
      if (!result || !result.data) {
        this.logger.warn('Template service returned unexpected format', { result });
        return res.json({
          success: true,
          data: []
        });
      }
      
      res.json({
        success: true,
        data: result.data
      });
      
    } catch (error) {
      this.logger.error('Failed to get templates', { 
        error: error.message, 
        errorCode: error.code,
        errorName: error.name,
        stack: error.stack,
        userId: req.user?.id,
        query: req.query,
        filters: req.query
      });
      
      // Check if this is a validation or constraint error (should return 400)
      if (error.name === 'ValidationError' || error.code?.startsWith('23')) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'GET_TEMPLATES_FAILED',
            message: 'Invalid request parameters',
            details: error.message
          }
        });
      }
      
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
      
      // Validate template content - check both top-level and initial_version content fields
      // This supports both old payloads (top-level content) and new payloads (initial_version.content)
      const content = 
        templateData.zpl_content || 
        templateData.html_content || 
        templateData.custom_content ||
        templateData.initial_version?.zpl_content ||
        templateData.initial_version?.html_content ||
        templateData.initial_version?.custom_content;
      
      const validation = await templateManagementService.validateTemplate(
        templateData.template_type, 
        content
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
      const templateId = parseInt(id);
      
      if (isNaN(templateId)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_TEMPLATE_ID',
            message: 'Invalid template ID',
            details: 'Template ID must be a number'
          }
        });
      }
      
      this.logger.info('Deleting template', { templateId, userId: req.user?.id });
      
      const result = await templateManagementService.deleteTemplate(templateId);

      if (!result.success) {
        let statusCode = 400;
        let errorCode = 'DELETE_TEMPLATE_FAILED';

        // Check if this is an active usage error (should be 409 Conflict)
        if (result.error && result.error.includes('currently used by')) {
          statusCode = 409; // Conflict
          errorCode = 'TEMPLATE_IN_USE';
        } else if (result.error === 'Template not found') {
          statusCode = 404;
          errorCode = 'TEMPLATE_NOT_FOUND';
        }

        return res.status(statusCode).json({
          success: false,
          error: {
            code: errorCode,
            message: result.error,
            details: result.error,
            ...(result.usageCount && { usageCount: result.usageCount }),
            ...(result.activeMOs && { activeMOs: result.activeMOs })
          }
        });
      }

      res.json({
        success: true,
        message: result.message || 'Template deleted successfully',
        data: result.data,
        ...(result.historicalUsageCount && { historicalUsageCount: result.historicalUsageCount })
      });
      
    } catch (error) {
      this.logger.error('Failed to delete template', { error: error.message, templateId: req.params.id, userId: req.user?.id });
      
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

  /**
   * Generate ZPL preview
   * POST /api/v1/label-printing/preview
   */
  async generateZPLPreview(req, res) {
    try {
      const { type, data, template } = req.body;
      
      this.logger.info('Generating ZPL preview', { type, template, userId: req.user?.id });
      
      let zpl;
      
      // Check if template is a template ID (numeric string or number)
      const isTemplateId = template && (
        (typeof template === 'string' && /^\d+$/.test(template)) || 
        (typeof template === 'number' && !isNaN(template))
      );
      
      if (isTemplateId) {
        // Use database template with variable substitution
        const templateId = typeof template === 'string' ? parseInt(template, 10) : template;
        zpl = await labelPrintingService.generateLabelZPL(templateId, data);
      } else {
        // Use hardcoded templates from zplGeneratorService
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
      }
      
      const preview = zplGeneratorService.getZPLPreview(zpl);
      
      // Generate preview image using Labelary API (free ZPL preview service)
      // Labelary API: POST http://api.labelary.com/v1/printers/{dpmm}/labels/{width}x{height}/{index}
      // Note: Labelary has a 15-inch maximum dimension limit
      // Convert 203 DPI to dpmm: 203 DPI = 8 dpmm (203/25.4 ≈ 8)
      const dpmm = 8; // 203 DPI = 8 dots per millimeter
      let labelWidth = 4; // inches (default)
      let labelHeight = 6; // inches (default)
      
      // Try to extract dimensions from ZPL
      const pwMatch = zpl.match(/\^PW(\d+)/);
      const llMatch = zpl.match(/\^LL(\d+)/);
      
      if (pwMatch && llMatch) {
        const widthDots = parseInt(pwMatch[1], 10);
        const heightDots = parseInt(llMatch[1], 10);
        // Convert dots to inches (assuming 203 DPI)
        const calculatedWidth = widthDots / 203;
        const calculatedHeight = heightDots / 203;
        
        // Clamp to Labelary's limits (15 inches max) and minimum 1 inch
        labelWidth = Math.max(1, Math.min(15, Math.ceil(calculatedWidth)));
        labelHeight = Math.max(1, Math.min(15, Math.ceil(calculatedHeight)));
        
        this.logger.debug('Extracted label dimensions from ZPL', {
          widthDots,
          heightDots,
          calculatedWidth: calculatedWidth.toFixed(2),
          calculatedHeight: calculatedHeight.toFixed(2),
          labelWidth,
          labelHeight,
          clamped: calculatedHeight > 15 || calculatedWidth > 15
        });
      }
      
      let previewImageUrl = null;
      let pdfUrl = null;
      
      // Try Zebra ZPL Web Service first (commercial service - may require authentication)
      // Note: Zebra ZPL Web Service typically requires API keys or subscription
      const zebraFormats = [
        {
          url: 'https://zpl.zebra.com/webservice/render',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          data: { zpl, format: 'png', width: labelWidth, height: labelHeight },
          note: 'Zebra ZPL Web Service (PNG) - Commercial'
        },
        {
          url: 'https://api.zebra.com/v2/zpl/render',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          data: { zpl, format: 'png', width: labelWidth, height: labelHeight },
          note: 'Zebra API v2 (PNG) - Commercial'
        },
        {
          url: 'https://zpl.zebra.com/webservice/render',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          data: { zpl, format: 'pdf', width: labelWidth, height: labelHeight },
          note: 'Zebra ZPL Web Service (PDF) - Commercial'
        },
        {
          url: 'https://api.zebra.com/v2/zpl/render',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          data: { zpl, format: 'pdf', width: labelWidth, height: labelHeight },
          note: 'Zebra API v2 (PDF) - Commercial'
        }
      ];

      // Fallback to Labelary API (deprecated but still functional for viewer URLs)
      const labelaryFormats = [
        { url: `https://api.labelary.com/v1/printers/${dpmm}/labels/${labelWidth}x${labelHeight}/0`, accept: 'image/png', note: 'Labelary HTTPS PNG (deprecated)' },
        { url: `http://api.labelary.com/v1/printers/${dpmm}/labels/${labelWidth}x${labelHeight}/0`, accept: 'image/png', note: 'Labelary HTTP PNG (deprecated)' },
      ];

      // Additional alternative services (if available)
      // Note: These may require API keys or may not be publicly available
      const alternativeFormats = [
        // Add other potential services here as they become available
        // Example: PrintNode, custom ZPL rendering services, etc.
      ];
      
      // Check if ZPL is too large (Labelary limit is 1MB)
      const zplSizeKB = Buffer.byteLength(zpl, 'utf8') / 1024;
      const graphicsCount = (zpl.match(/\^GFA/g) || []).length;
      const hasGraphics = zpl.includes('^GFA');

      this.logger.info('Starting ZPL preview generation', {
        zplSizeKB: zplSizeKB.toFixed(2),
        hasGraphics,
        graphicsCount,
        labelWidth,
        labelHeight,
        template: template || 'none',
        type,
        services: 'Zebra ZPL Web Service (primary), Labelary (fallback), HTML preview (always), Labelary viewer URL (always)'
      });

      if (zplSizeKB > 1000) {
        this.logger.warn('ZPL content exceeds Labelary 1MB limit', {
          zplSizeKB: zplSizeKB.toFixed(2),
          note: 'Will try anyway but likely to fail with 413 error'
        });
      }

      if (hasGraphics) {
        this.logger.info('ZPL contains graphics commands', {
          graphicsCount,
          note: 'Graphics may cause rendering issues with Labelary'
        });
      }
      
      // Try PNG generation: Zebra (commercial) first, then Labelary (deprecated) as fallback
      const allPngFormats = [...zebraFormats.filter(f => f.data?.format === 'png'), ...labelaryFormats, ...alternativeFormats.filter(f => f.data?.format === 'png')];

      for (const format of allPngFormats) {
        try {
          this.logger.debug('Trying ZPL rendering service for PNG', {
            url: format.url,
            zplLength: zpl.length,
            zplSizeKB: zplSizeKB.toFixed(2),
            format: format.note,
            dimensions: `${labelWidth}x${labelHeight}`
          });

          let pngResponse;

          // Handle different API formats (Zebra vs Labelary)
          if (format.method === 'POST' && format.data) {
            // Zebra API format
            pngResponse = await axios.post(format.url, format.data, {
              responseType: 'arraybuffer',
              timeout: 20000,
              maxContentLength: 10 * 1024 * 1024, // 10MB max response
              maxBodyLength: 2 * 1024 * 1024, // 2MB max request
              headers: format.headers
            });
          } else {
            // Labelary API format
            pngResponse = await axios.post(format.url, zpl, {
              responseType: 'arraybuffer',
              timeout: 20000,
              maxContentLength: 10 * 1024 * 1024, // 10MB max response
              maxBodyLength: 2 * 1024 * 1024, // 2MB max request
              headers: {
                'Content-Type': 'text/plain',
                'Accept': format.accept
              }
            });
          }

          if (pngResponse.status === 200 && pngResponse.data && pngResponse.data.length > 0) {
            // Convert arraybuffer to base64 data URL
            const base64 = Buffer.from(pngResponse.data).toString('base64');
            previewImageUrl = `data:image/png;base64,${base64}`;
            this.logger.info('Successfully generated PNG preview', {
              service: format.note.includes('Zebra') ? 'Zebra ZPL Web Service' : 'Labelary',
              size: pngResponse.data.length,
              dimensions: `${labelWidth}x${labelHeight}`,
              format: format.note,
              url: format.url
            });
            break; // Success, stop trying other formats
          }
        } catch (error) {
          const errorDetails = {
            service: format.note.includes('Zebra') ? 'Zebra ZPL Web Service' : 'Labelary',
            format: format.note,
            url: format.url,
            status: error.response?.status,
            statusText: error.response?.statusText,
            error: error.message,
            zplLength: zpl.length,
            zplSizeKB: zplSizeKB.toFixed(2),
            dimensions: `${labelWidth}x${labelHeight}`
          };

          // Log full error details for debugging
          if (error.response?.data) {
            try {
              const errorText = Buffer.from(error.response.data).toString('utf8').substring(0, 200);
              errorDetails.responseData = errorText;
            } catch (e) {
              // Ignore parsing errors
            }
          }

          this.logger.warn('ZPL rendering service attempt failed', errorDetails);

          // If this is a 413 (payload too large), skip remaining attempts
          if (error.response?.status === 413) {
            this.logger.warn('ZPL content too large for service (1MB limit)', {
              zplSizeKB: zplSizeKB.toFixed(2),
              service: format.note.includes('Zebra') ? 'Zebra ZPL Web Service' : 'Labelary',
              note: 'ZPL exceeds service limit. Preview image generation not available.'
            });
            break;
          }
        }
      }
      
      // Try PDF if PNG failed
      if (!previewImageUrl) {
        const allPdfFormats = [...zebraFormats.filter(f => f.data?.format === 'pdf'), {
          url: `https://api.labelary.com/v1/printers/${dpmm}/labels/${labelWidth}x${labelHeight}/0`,
          accept: 'application/pdf',
          note: 'Labelary HTTPS PDF (deprecated)'
        }, {
          url: `http://api.labelary.com/v1/printers/${dpmm}/labels/${labelWidth}x${labelHeight}/0`,
          accept: 'application/pdf',
          note: 'Labelary HTTP PDF (deprecated)'
        }, ...alternativeFormats.filter(f => f.data?.format === 'pdf')];

        for (const format of allPdfFormats) {
          try {
            this.logger.debug('Trying ZPL rendering service for PDF', {
              url: format.url,
              format: format.note
            });

            let pdfResponse;

            // Handle different API formats (Zebra vs Labelary)
            if (format.method === 'POST' && format.data) {
              // Zebra API format
              pdfResponse = await axios.post(format.url, format.data, {
                responseType: 'arraybuffer',
                timeout: 20000,
                maxContentLength: 10 * 1024 * 1024,
                maxBodyLength: 2 * 1024 * 1024,
                headers: format.headers
              });
            } else {
              // Labelary API format
              pdfResponse = await axios.post(format.url, zpl, {
                responseType: 'arraybuffer',
                timeout: 20000,
                maxContentLength: 10 * 1024 * 1024,
                maxBodyLength: 2 * 1024 * 1024,
                headers: {
                  'Content-Type': 'text/plain',
                  'Accept': format.accept
                }
              });
            }

            if (pdfResponse.status === 200 && pdfResponse.data && pdfResponse.data.length > 0) {
              // Convert arraybuffer to base64 data URL
              const base64 = Buffer.from(pdfResponse.data).toString('base64');
              pdfUrl = `data:application/pdf;base64,${base64}`;
              this.logger.info('Successfully generated PDF preview', {
                service: format.note.includes('Zebra') ? 'Zebra ZPL Web Service' : 'Labelary',
                size: pdfResponse.data.length,
                dimensions: `${labelWidth}x${labelHeight}`,
                format: format.note,
                url: format.url
              });
              break;
            }
          } catch (error) {
            this.logger.debug('ZPL rendering service PDF attempt failed', {
              service: format.note.includes('Zebra') ? 'Zebra ZPL Web Service' : 'Labelary',
              format: format.note,
              status: error.response?.status,
              error: error.message
            });
            if (error.response?.status === 413) {
              break; // Payload too large
            }
          }
        }
      }
      
      // Generate a Labelary online viewer URL as fallback
      // The Labelary viewer accepts ZPL via URL parameters
      const encodedZPL = encodeURIComponent(zpl);
      const labelaryViewerUrl = `https://labelary.com/viewer.html?dpmm=${dpmm}&width=${labelWidth}&height=${labelHeight}&zpl=${encodedZPL}`;

      // Also provide a simple HTML preview as additional fallback
      const htmlPreview = this.generateHTMLPreview(zpl, { userId: req.user?.id });

      // Log ZPL content for debugging
      this.logger.info('ZPL preview generation debug', {
        zplLength: zpl.length,
        zplPreview: zpl.substring(0, 200) + (zpl.length > 200 ? '...' : ''),
        hasPreviewImage: !!previewImageUrl,
        hasPdfUrl: !!pdfUrl,
        hasLabelaryViewerUrl: !!(!previewImageUrl && !pdfUrl),
        hasHtmlPreview: !!htmlPreview,
        userId: req.user?.id
      });

      res.json({
        success: true,
        data: {
          zpl,
          preview,
          type,
          template,
          previewImage: previewImageUrl,
          pdfUrl: pdfUrl,
          labelaryViewerUrl: labelaryViewerUrl, // Always provide viewer URL as fallback
          htmlPreview: (!previewImageUrl && !pdfUrl && htmlPreview) ? htmlPreview : null,
          hasGraphics,
          warnings: (!previewImageUrl && !pdfUrl) ? [
            'Preview image generation failed. Tried: Zebra ZPL Web Service (commercial), Labelary API (deprecated endpoints). Services may be unavailable, require authentication, or the label may exceed size limits.',
            hasGraphics ? 'This label contains graphics (^GFA commands) which may not render properly in all viewers.' : null,
            'Enhanced HTML preview and Labelary viewer URL are always available as fallbacks.'
          ].filter(Boolean) : []
        }
      });
      
    } catch (error) {
      this.logger.error('Failed to generate ZPL preview', { 
        error: error.message, 
        errorCode: error.code,
        errorName: error.name,
        stack: error.stack,
        requestBody: req.body, 
        userId: req.user?.id 
      });
      
      // Handle specific error types
      if (error instanceof ZPLGeneratorError || error instanceof LabelPrintingError) {
        const statusCode = error.code === 'TEMPLATE_NOT_FOUND' || error.code === 'TEMPLATE_NO_CONTENT' ? 404 : 400;
        return res.status(statusCode).json({
          success: false,
          error: {
            code: error.code || 'PREVIEW_GENERATION_FAILED',
            message: error.message,
            details: error.details || error.message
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
   * Delete printer configuration
   * DELETE /api/v1/label-printing/printer-configurations/:id
   */
  async deletePrinterConfiguration(req, res) {
    try {
      const { id } = req.params;
      
      this.logger.info('Deleting printer configuration', { configId: id, userId: req.user?.id });
      
      const result = await printerManagementService.deletePrinterConfiguration(id);
      
      if (!result.success) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'DELETE_PRINTER_CONFIG_FAILED',
            message: result.error
          }
        });
      }
      
      res.json({
        success: true,
        data: result.data,
        message: 'Printer configuration deleted successfully'
      });
      
    } catch (error) {
      this.logger.error('Failed to delete printer configuration', { error: error.message, configId: req.params.id, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'DELETE_PRINTER_CONFIG_FAILED',
          message: 'Failed to delete printer configuration',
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
        // Check if it's a configuration not found vs connectivity failure
        if (result.error === 'Printer configuration not found') {
          return res.status(404).json({
            success: false,
            error: {
              code: 'PRINTER_CONFIG_NOT_FOUND',
              message: result.error
            }
          });
        } else {
          // Connectivity test failed (timeout, network error, etc.)
          return res.status(500).json({
            success: false,
            error: {
              code: 'TEST_PRINTER_CONNECTIVITY_FAILED',
              message: 'Failed to test printer connectivity',
              details: result.error
            }
          });
        }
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

  /**
   * Extract variables from ZPL content
   * POST /api/v1/label-printing/templates/extract-variables
   */
  async extractVariables(req, res) {
    try {
      const { zpl_content } = req.body;
      
      if (!zpl_content) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'MISSING_ZPL_CONTENT',
            message: 'ZPL content is required'
          }
        });
      }
      
      this.logger.info('Extracting variables from ZPL', { userId: req.user?.id });
      
      const variables = templateManagementService.extractVariablesFromZPL(zpl_content);
      
      res.json({
        success: true,
        variables
      });
      
    } catch (error) {
      this.logger.error('Failed to extract variables', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'EXTRACT_VARIABLES_FAILED',
          message: 'Failed to extract variables from ZPL',
          details: error.message
        }
      });
    }
  }

  /**
   * Generate a simple HTML preview of ZPL content
   * @param {string} zpl - ZPL content
   * @param {Object} context - Request context for logging
   * @returns {string|null} HTML preview or null if generation fails
   */
  generateHTMLPreview(zpl, context) {
    try {
      // Clean the ZPL content - remove start/end markers and normalize
      let cleanZpl = zpl.replace(/^\^XA\s*/, '').replace(/\s*\^XZ$/, '');

      // Split into commands and process them
      const commands = cleanZpl.split(/\^/).filter(cmd => cmd.trim());
      let htmlElements = [];
      let currentX = 10; // Start with some padding
      let currentY = 10;
      let currentFontSize = 12;
      let currentFontFamily = 'monospace';
      let inField = false;
      let fieldText = '';
      let fieldX = 0;
      let fieldY = 0;

      for (const command of commands) {
        const cmd = command.trim();
        if (!cmd) continue;

        // Field Origin (^FO) - Set position
        const foMatch = cmd.match(/^FO(\d+),(\d+)/);
        if (foMatch) {
          fieldX = Math.round(parseInt(foMatch[1], 10) * 0.3); // Convert dots to pixels (rough)
          fieldY = Math.round(parseInt(foMatch[2], 10) * 0.3);
          continue;
        }

        // Font (^A) - Set font
        const aMatch = cmd.match(/^A([A-Z])(\d+),(\d+)/);
        if (aMatch) {
          const orientation = aMatch[1];
          const height = parseInt(aMatch[2], 10);
          const width = parseInt(aMatch[3], 10);
          currentFontSize = Math.round(height * 0.3); // Convert to pixels
          // Different font families based on orientation/type
          currentFontFamily = orientation === 'N' ? 'monospace' : 'serif';
          continue;
        }

        // Field Data (^FD) - Start field with text
        const fdMatch = cmd.match(/^FD(.+)$/);
        if (fdMatch) {
          fieldText = fdMatch[1];
          inField = true;
          continue;
        }

        // Field Separator (^FS) - End field and create HTML element
        if (cmd === 'FS' && inField && fieldText.trim()) {
          // Clean the text - remove any embedded ZPL commands
          const cleanText = fieldText.replace(/\^[A-Z][A-Z0-9,]*/g, '').trim();

          if (cleanText) {
            // Check if this looks like a barcode (contains mostly numbers or specific patterns)
            const isBarcode = /^[0-9\s\-\.]+$/.test(cleanText) && cleanText.length > 8;

            if (isBarcode) {
              // Render as a simple barcode representation
              htmlElements.push(`<div style="position: absolute; left: ${fieldX}px; top: ${fieldY}px; font-family: 'Courier New', monospace; font-size: ${currentFontSize}px; background: #f0f0f0; padding: 2px; border: 1px solid #ccc;">|${cleanText.replace(/./g, '|')}|</div>`);
            } else {
              // Render as regular text
              htmlElements.push(`<div style="position: absolute; left: ${fieldX}px; top: ${fieldY}px; font-family: ${currentFontFamily}; font-size: ${currentFontSize}px; white-space: nowrap;">${cleanText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`);
            }
          }

          inField = false;
          fieldText = '';
          continue;
        }

        // If we're in a field, append any additional text (some ZPL might have multi-line fields)
        if (inField) {
          fieldText += '^' + cmd;
        }
      }

      // If we have any unclosed fields, render them
      if (inField && fieldText.trim()) {
        const cleanText = fieldText.replace(/\^[A-Z][A-Z0-9,]*/g, '').trim();
        if (cleanText) {
          htmlElements.push(`<div style="position: absolute; left: ${fieldX}px; top: ${fieldY}px; font-family: ${currentFontFamily}; font-size: ${currentFontSize}px; white-space: nowrap;">${cleanText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`);
        }
      }

      if (htmlElements.length === 0) {
        // If no elements found, show a basic representation of the ZPL
        htmlElements.push(`<pre style="font-family: monospace; font-size: 10px; white-space: pre-wrap; word-break: break-all;">${zpl.substring(0, 500)}${zpl.length > 500 ? '\n... (truncated)' : ''}</pre>`);
      }

      // Wrap in HTML container
      const html = `
        <div style="width: 400px; height: 600px; border: 1px solid #ccc; background: white; position: relative; overflow: hidden;">
          ${htmlElements.join('\n')}
          <div style="position: absolute; bottom: 5px; right: 5px; font-size: 9px; color: #666; background: rgba(255,255,255,0.8); padding: 2px;">
            HTML Preview (${htmlElements.length} elements)
          </div>
        </div>
      `;

      return html;
    } catch (error) {
      this.logger.debug('HTML preview generation failed', { error: error.message });
      // Return a basic fallback
      return `
        <div style="width: 400px; height: 600px; border: 1px solid #ccc; background: white; padding: 10px; font-family: monospace; font-size: 10px; overflow: auto;">
          <strong>ZPL Content Preview:</strong><br>
          <pre style="white-space: pre-wrap; word-break: break-all;">${zpl.substring(0, 1000)}${zpl.length > 1000 ? '\n... (truncated)' : ''}</pre>
          <div style="margin-top: 10px; color: #666; font-size: 9px;">
            HTML rendering failed, showing raw ZPL
          </div>
        </div>
      `;
    }
  }

  /**
   * Get available system data fields for mapping
   * GET /api/v1/label-printing/templates/system-fields
   */
  async getSystemFields(req, res) {
    try {
      const { labelType } = req.query;
      
      this.logger.info('Getting system fields', { labelType, userId: req.user?.id });
      
      const fields = templateManagementService.getSystemDataFields(labelType || 'PANEL_LABEL');
      
      res.json({
        success: true,
        fields
      });
      
    } catch (error) {
      this.logger.error('Failed to get system fields', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_SYSTEM_FIELDS_FAILED',
          message: 'Failed to get system fields',
          details: error.message
        }
      });
    }
  }

  /**
   * Get print settings
   * GET /api/v1/label-printing/settings
   */
  async getPrintSettings(req, res) {
    try {
      this.logger.info('Getting print settings', { userId: req.user?.id });

      if (!databaseManager || !databaseManager.isConnected) {
        // Return defaults if database not available
        return res.json({
          success: true,
        data: {
          primaryPrintServer: process.env.PRIMARY_PRINT_SERVER || 'http://print.crossroads.local:4177',
          fallbackPrintServer: process.env.FALLBACK_PRINT_SERVER || 'http://localhost:4177',
          printTimeout: 800,
          maxRetries: 3,
          retryDelay: 1000,
          defaultPrinterId: '', // Legacy support
          defaultPrinterIdForLabels: '',
          defaultPrinterIdForPallets: '',
          defaultPrinterIdForGeneral: ''
        }
        });
      }

      // Get print settings from system_configurations
      const settingsResult = await databaseManager.query(`
        SELECT config_key, config_value, config_value_json, config_value_numeric, data_type
        FROM system_configurations
        WHERE config_key LIKE 'print.%'
          AND scope = 'GLOBAL'
          AND is_active = true
        ORDER BY config_key
      `);

      // Build settings object from database
      const settings = {
        primaryPrintServer: process.env.PRIMARY_PRINT_SERVER || 'http://print.crossroads.local:4177',
        fallbackPrintServer: process.env.FALLBACK_PRINT_SERVER || 'http://localhost:4177',
        printTimeout: 800,
        maxRetries: 3,
        retryDelay: 1000,
        defaultPrinterId: '', // Legacy support
        defaultPrinterIdForLabels: '',
        defaultPrinterIdForPallets: '',
        defaultPrinterIdForGeneral: ''
      };

      // Override with database values if they exist
      settingsResult.rows.forEach(row => {
        const key = row.config_key.replace('print.', '');
        if (row.data_type === 'JSON' && row.config_value_json) {
          // If it's JSON, merge it into settings
          Object.assign(settings, row.config_value_json);
        } else if (row.data_type === 'NUMERIC' && row.config_value_numeric !== null) {
          settings[key] = Number(row.config_value_numeric);
        } else if (row.config_value !== null) {
          settings[key] = row.config_value;
        }
      });

      // Check for consolidated print settings JSON
      const consolidatedResult = await databaseManager.query(`
        SELECT config_value_json
        FROM system_configurations
        WHERE config_key = 'print.settings'
          AND scope = 'GLOBAL'
          AND is_active = true
          AND data_type = 'JSON'
        ORDER BY version DESC
        LIMIT 1
      `);

      if (consolidatedResult.rows.length > 0 && consolidatedResult.rows[0].config_value_json) {
        // Use consolidated settings if available
        Object.assign(settings, consolidatedResult.rows[0].config_value_json);
      }

      res.json({
        success: true,
        data: settings
      });

    } catch (error) {
      this.logger.error('Failed to get print settings', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'GET_PRINT_SETTINGS_FAILED',
          message: 'Failed to retrieve print settings',
          details: error.message
        }
      });
    }
  }

  /**
   * Update print settings
   * PUT /api/v1/label-printing/settings
   */
  async updatePrintSettings(req, res) {
    try {
      const {
        primaryPrintServer,
        fallbackPrintServer,
        printTimeout,
        maxRetries,
        retryDelay,
        defaultPrinterId,
        defaultPrinterIdForLabels,
        defaultPrinterIdForPallets,
        defaultPrinterIdForGeneral
      } = req.body;

      this.logger.info('Updating print settings', { userId: req.user?.id });

      if (!databaseManager || !databaseManager.isConnected) {
        return res.status(503).json({
          success: false,
          error: {
            code: 'DATABASE_UNAVAILABLE',
            message: 'Database not available. Settings cannot be saved.'
          }
        });
      }

      // Validate settings
      if (primaryPrintServer && typeof primaryPrintServer !== 'string') {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_SETTINGS',
            message: 'Invalid primaryPrintServer value'
          }
        });
      }

      if (fallbackPrintServer && typeof fallbackPrintServer !== 'string') {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_SETTINGS',
            message: 'Invalid fallbackPrintServer value'
          }
        });
      }

      if (printTimeout !== undefined && (typeof printTimeout !== 'number' || printTimeout < 100 || printTimeout > 10000)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_SETTINGS',
            message: 'printTimeout must be between 100 and 10000'
          }
        });
      }

      if (maxRetries !== undefined && (typeof maxRetries !== 'number' || maxRetries < 0 || maxRetries > 10)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_SETTINGS',
            message: 'maxRetries must be between 0 and 10'
          }
        });
      }

      if (retryDelay !== undefined && (typeof retryDelay !== 'number' || retryDelay < 100 || retryDelay > 10000)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_SETTINGS',
            message: 'retryDelay must be between 100 and 10000'
          }
        });
      }

      // Build settings object
      const settings = {
        primaryPrintServer: primaryPrintServer || process.env.PRIMARY_PRINT_SERVER || 'http://print.crossroads.local:4177',
        fallbackPrintServer: fallbackPrintServer || process.env.FALLBACK_PRINT_SERVER || 'http://localhost:4177',
        printTimeout: printTimeout !== undefined ? printTimeout : 800,
        maxRetries: maxRetries !== undefined ? maxRetries : 3,
        retryDelay: retryDelay !== undefined ? retryDelay : 1000,
        defaultPrinterId: defaultPrinterId || '', // Legacy support
        defaultPrinterIdForLabels: defaultPrinterIdForLabels || '',
        defaultPrinterIdForPallets: defaultPrinterIdForPallets || '',
        defaultPrinterIdForGeneral: defaultPrinterIdForGeneral || ''
      };

      // Check if print.settings already exists
      const existingResult = await databaseManager.query(`
        SELECT id, version, is_active
        FROM system_configurations
        WHERE config_key = 'print.settings'
          AND scope = 'GLOBAL'
        ORDER BY version DESC
        LIMIT 1
      `);


      if (existingResult.rows.length > 0) {
        // Update existing configuration (activate it if it was inactive)
        const params = [JSON.stringify(settings), req.user?.id, existingResult.rows[0].id];
        await databaseManager.query(`
          UPDATE system_configurations
          SET config_value_json = $1::jsonb,
              is_active = true,
              updated_at = CURRENT_TIMESTAMP,
              updated_by = $2
          WHERE id = $3
        `, params);

        this.logger.info('Updated existing print settings', { userId: req.user?.id });
      } else {
        // Create new configuration
        const params = [JSON.stringify(settings), req.user?.id];
        await databaseManager.query(`
          INSERT INTO system_configurations (
            config_key, config_name, config_description, config_category,
            config_subcategory, data_type, config_value_json, scope, version,
            is_active, effective_from, created_by, updated_by
          ) VALUES (
            'print.settings', 'Print Settings', 'System-wide print configuration settings',
            'INTEGRATION', 'PRINTING', 'JSON', $1::jsonb, 'GLOBAL', 1,
            true, CURRENT_TIMESTAMP, $2, $2
          )
        `, params);

        this.logger.info('Created new print settings configuration', { userId: req.user?.id });
      }

      this.logger.info('Print settings updated', { userId: req.user?.id, settings });

      res.json({
        success: true,
        message: 'Print settings updated successfully',
        data: settings
      });

    } catch (error) {
      this.logger.error('Failed to update print settings', { error: error.message, userId: req.user?.id });
      res.status(500).json({
        success: false,
        error: {
          code: 'UPDATE_PRINT_SETTINGS_FAILED',
          message: 'Failed to update print settings',
          details: error.message
        }
      });
    }
  }

  /**
   * Get all panels for a manufacturing order
   * GET /api/v1/label-printing/manufacturing-orders/:moId/panels
   */
  async getPanelsByManufacturingOrder(req, res) {
    try {
      const moId = parseInt(req.params.moId, 10);
      
      if (isNaN(moId)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_MO_ID',
            message: 'Invalid manufacturing order ID',
            details: 'Manufacturing order ID must be a valid number'
          }
        });
      }

      // Get MO status to determine if we should include barcodes from mo_barcodes
      const moResult = await databaseManager.query(
        'SELECT status FROM manufacturing_orders WHERE id = $1',
        [moId]
      );

      if (moResult.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'MO_NOT_FOUND',
            message: 'Manufacturing order not found'
          }
        });
      }

      const moStatus = moResult.rows[0].status;
      const isDraft = moStatus === 'DRAFT';

      // Get panels that have been created
      const result = await panelService.getPanelsByMO(moId, { limit: 10000 });
      const panels = result.panels || [];
      
      // Extract barcodes from panels
      const panelData = panels.map(panel => ({
        id: panel.id,
        barcode: panel.barcode,
        panel_barcode: panel.barcode, // Include both for compatibility
        status: panel.status,
        panel_type: panel.panel_type,
        mo_id: panel.mo_id,
        has_panel: true // Indicates this barcode has an associated panel
      }));

      // For draft MOs (or if no panels exist), also include barcodes from mo_barcodes
      // that don't have panels yet - this allows printing labels for draft MOs
      let barcodeData = [];
      if (isDraft || panelData.length === 0) {
        const barcodesQuery = `
          SELECT 
            mb.id,
            mb.barcode,
            mb.sequence_number,
            mb.status as barcode_status,
            mb.panel_id,
            mo.panel_type,
            mo.frame_type,
            mo.backsheet_type
          FROM mo_barcodes mb
          INNER JOIN manufacturing_orders mo ON mb.mo_id = mo.id
          WHERE mb.mo_id = $1 
            AND mb.deleted_at IS NULL
            AND mb.panel_id IS NULL
          ORDER BY mb.sequence_number ASC
          LIMIT 10000
        `;
        
        const barcodesResult = await databaseManager.query(barcodesQuery, [moId]);
        barcodeData = barcodesResult.rows.map(barcode => ({
          id: barcode.id,
          barcode: barcode.barcode,
          panel_barcode: barcode.barcode,
          status: 'GENERATED', // Barcode status from mo_barcodes
          panel_type: barcode.panel_type,
          mo_id: moId,
          has_panel: false, // Indicates this barcode doesn't have an associated panel yet
          sequence_number: barcode.sequence_number
        }));
      }

      // Combine panel data and barcode data, avoiding duplicates
      const allBarcodes = new Map();
      
      // Add panels first (these take precedence)
      panelData.forEach(panel => {
        allBarcodes.set(panel.barcode, panel);
      });
      
      // Add barcodes that don't have panels
      barcodeData.forEach(barcode => {
        if (!allBarcodes.has(barcode.barcode)) {
          allBarcodes.set(barcode.barcode, barcode);
        }
      });

      const combinedData = Array.from(allBarcodes.values());

      res.json({
        success: true,
        data: {
          panels: combinedData,
          total: combinedData.length,
          moId: moId,
          moStatus: moStatus,
          includesDraftBarcodes: isDraft && barcodeData.length > 0
        }
      });
    } catch (error) {
      this.logger.error('Failed to get panels by manufacturing order', {
        error: error.message,
        moId: req.params.moId,
        stack: error.stack
      });

      res.status(500).json({
        success: false,
        error: {
          code: 'GET_PANELS_BY_MO_FAILED',
          message: 'Failed to get panels for manufacturing order',
          details: error.message
        }
      });
    }
  }
}

// Create controller instance
const labelPrintingController = new LabelPrintingController();

// Bind all methods to preserve 'this' context when passed as callbacks
const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(labelPrintingController))
  .filter(name => name !== 'constructor' && typeof labelPrintingController[name] === 'function');

methods.forEach(method => {
  labelPrintingController[method] = labelPrintingController[method].bind(labelPrintingController);
});

export default labelPrintingController;
