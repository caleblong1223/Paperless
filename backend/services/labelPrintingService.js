/**
 * Label Printing Service
 * Handles automated label printing with rule-based configuration
 */

import axios from 'axios';
import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { labelRulesService } from './labelRulesService.js';

const logger = new ManufacturingLogger('LabelPrintingService');

/**
 * Label Printing Error
 */
export class LabelPrintingError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'LabelPrintingError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Label Printing Service
 * Manages automated label printing with rule-based configuration
 */
export class LabelPrintingService {
  constructor() {
    this.logger = logger;
    this.db = databaseManager;

    // Print server configuration
    this.printServers = {
      primary: process.env.PRIMARY_PRINT_SERVER || 'http://print.crossroads.local:4177',
      fallback: process.env.FALLBACK_PRINT_SERVER || 'http://localhost:4177'
    };

    this.printTimeout = 800; // 800ms timeout for print server requests
  }

  isDatabaseAvailable() {
    return !!this.db && this.db.isConnected;
  }

  /**
   * Print panel label with automatic rule resolution
   * Uses idempotency to prevent duplicate prints
   *
   * @param {Object} context - Printing context
   * @returns {Object} - Print job result
   */
  async printPanelLabel(context) {
    try {
      const {
        panelSerial,
        panelId,
        moNumber,
        finalInspectionId,
        palletId,
        userId,
        manualPrint = false
      } = context;

      if (!panelSerial) {
        throw new LabelPrintingError('Panel serial is required', 'MISSING_PANEL_SERIAL');
      }

      // Get MO details for rule resolution
      let moDetails = null;
      if (moNumber) {
        try {
          moDetails = await labelRulesService.getMODetails(moNumber);
        } catch (error) {
          this.logger.warn('Could not get MO details, using basic context', {
            moNumber,
            error: error.message
          });
        }
      }

      // Resolve label configuration
      const labelType = 'PANEL_BARCODE_LABEL';
      const ruleContext = {
        moNumber: moDetails?.moNumber,
        customer: moDetails?.customer,
        sku: moDetails?.sku
      };

      const labelConfig = await labelRulesService.resolveLabelConfig(labelType, ruleContext);

      this.logger.info('Label config resolved for panel print', {
        panelSerial,
        ruleId: labelConfig.ruleId,
        templateId: labelConfig.templateId,
        printerId: labelConfig.printerId
      });

      // Create idempotency key
      const idempotencyKey = this.generateIdempotencyKey({
        type: manualPrint ? 'manual' : 'auto',
        finalInspectionId,
        palletId,
        panelId,
        panelSerial,
        labelType
      });

      // Check if job already exists
      const existingJob = await this.getJobByIdempotencyKey(idempotencyKey);
      if (existingJob) {
        this.logger.info('Print job already exists (idempotency)', {
          idempotencyKey,
          jobId: existingJob.job_id,
          status: existingJob.status
        });

        return {
          success: true,
          jobId: existingJob.job_id,
          status: existingJob.status,
          printSource: existingJob.print_source,
          duplicate: true,
          message: 'Label already printed or queued'
        };
      }

      // Get template details
      const template = await this.getTemplate(labelConfig.templateId, labelConfig.version);

      // Generate ZPL
      const zplData = this.generatePanelLabelZPL({
        panelSerial,
        moNumber: moDetails?.moNumber,
        customer: moDetails?.customer,
        sku: moDetails?.sku,
        timestamp: new Date().toISOString()
      });

      // Create print job record
      const jobId = this.generateJobId();
      await this.createPrintJobRecord({
        jobId,
        templateId: labelConfig.templateId,
        templateVersion: labelConfig.version,
        printerId: labelConfig.printerId,
        labelType,
        zplCommand: zplData,
        variablesData: {
          panelSerial,
          moNumber: moDetails?.moNumber,
          customer: moDetails?.customer,
          sku: moDetails?.sku
        },
        idempotencyKey,
        finalInspectionId,
        palletId,
        panelSerial,
        printedBy: userId,
        copies: labelConfig.copies
      });

      // Try to print
      const printResult = await this.sendToPrintServer({
        jobId,
        zplData,
        printerId: labelConfig.printerId,
        copies: labelConfig.copies
      });

      // Update job record with result
      await this.updatePrintJobStatus({
        jobId,
        status: printResult.success ? 'COMPLETED' : 'FAILED',
        printSource: printResult.source,
        error: printResult.error
      });

      return {
        success: printResult.success,
        jobId,
        status: printResult.success ? 'COMPLETED' : 'FAILED',
        printSource: printResult.source,
        message: printResult.message,
        duplicate: false
      };

    } catch (error) {
      this.logger.error('Failed to print panel label', {
        error: error.message,
        context
      });
      throw error instanceof LabelPrintingError
        ? error
        : new LabelPrintingError('Failed to print panel label', 'PRINT_FAILED', error.message);
    }
  }

  /**
   * Send print job to print server with fallback
   * Tries primary server first (800ms timeout), then fallback
   *
   * @param {Object} printData - Print data
   * @returns {Object} - Print result
   */
  async sendToPrintServer(printData) {
    const { jobId, zplData, printerId, copies } = printData;

    // Try primary print server
    try {
      this.logger.info('Sending to primary print server', {
        jobId,
        server: this.printServers.primary
      });

      const response = await axios.post(
        `${this.printServers.primary}/print`,
        {
          zpl: zplData,
          printer: printerId,
          copies: copies || 1,
          jobId
        },
        { timeout: this.printTimeout }
      );

      if (response.status === 200) {
        return {
          success: true,
          source: 'primary',
          message: 'Print job sent successfully to primary server'
        };
      }
    } catch (error) {
      this.logger.warn('Primary print server failed, trying fallback', {
        jobId,
        primaryError: error.message
      });
    }

    // Try fallback print server
    try {
      this.logger.info('Sending to fallback print server', {
        jobId,
        server: this.printServers.fallback
      });

      const response = await axios.post(
        `${this.printServers.fallback}/print`,
        {
          zpl: zplData,
          printer: printerId,
          copies: copies || 1,
          jobId
        },
        { timeout: this.printTimeout }
      );

      if (response.status === 200) {
        return {
          success: true,
          source: 'fallback',
          message: 'Print job sent successfully to fallback server'
        };
      }
    } catch (error) {
      this.logger.error('Fallback print server also failed', {
        jobId,
        fallbackError: error.message
      });

      return {
        success: false,
        source: 'none',
        error: 'Both primary and fallback print servers failed',
        message: 'Print job could not be sent to any print server'
      };
    }
  }

  /**
   * Generate idempotency key for print jobs
   */
  generateIdempotencyKey(context) {
    const { type, finalInspectionId, palletId, panelId, panelSerial, labelType } = context;

    if (finalInspectionId) {
      return `finalInspection-${finalInspectionId}-${labelType}`;
    }

    if (palletId && panelId) {
      return `pallet-${palletId}-panel-${panelId}-${labelType}-${type}`;
    }

    if (panelSerial) {
      return `panel-${panelSerial}-${labelType}-${type}-${Date.now()}`;
    }

    return `${type}-${labelType}-${Date.now()}`;
  }

  /**
   * Get job by idempotency key
   */
  async getJobByIdempotencyKey(idempotencyKey) {
    if (!this.isDatabaseAvailable()) {
      return null;
    }

    const result = await this.db.query(`
      SELECT job_id, status, print_source, created_at
      FROM label_print_jobs
      WHERE idempotency_key = $1
      LIMIT 1
    `, [idempotencyKey]);

    return result.rows[0] || null;
  }

  /**
   * Create print job record in database
   */
  async createPrintJobRecord(jobData) {
    if (!this.isDatabaseAvailable()) {
      throw new LabelPrintingError('Database not available', 'DATABASE_UNAVAILABLE');
    }

    const {
      jobId,
      templateId,
      templateVersion,
      printerId,
      labelType,
      zplCommand,
      variablesData,
      idempotencyKey,
      finalInspectionId,
      palletId,
      panelSerial,
      printedBy,
      copies
    } = jobData;

    await this.db.query(`
      INSERT INTO label_print_jobs (
        job_id,
        template_id,
        printer_id,
        job_type,
        status,
        quantity,
        variables_data,
        zpl_command,
        idempotency_key,
        final_inspection_id,
        pallet_id,
        panel_serial,
        printed_by,
        created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    `, [
      jobId,
      templateId,
      printerId,
      labelType,
      'PENDING',
      copies || 1,
      variablesData || {},
      zplCommand,
      idempotencyKey,
      finalInspectionId || null,
      palletId || null,
      panelSerial,
      printedBy,
      printedBy
    ]);

    this.logger.info('Print job record created', { jobId, idempotencyKey });
  }

  /**
   * Update print job status
   */
  async updatePrintJobStatus({ jobId, status, printSource, error }) {
    if (!this.isDatabaseAvailable()) {
      return;
    }

    const completedAt = status === 'COMPLETED' || status === 'FAILED'
      ? new Date()
      : null;

    await this.db.query(`
      UPDATE label_print_jobs
      SET status = $1,
          print_source = $2,
          last_error = $3,
          completed_at = $4,
          retry_count = retry_count + CASE WHEN $1 = 'FAILED' THEN 1 ELSE 0 END
      WHERE job_id = $5
    `, [status, printSource, error || null, completedAt, jobId]);

    this.logger.info('Print job status updated', { jobId, status, printSource });
  }

  /**
   * Get template details
   */
  async getTemplate(templateId, version) {
    if (!this.isDatabaseAvailable()) {
      throw new LabelPrintingError('Database not available', 'DATABASE_UNAVAILABLE');
    }

    const result = await this.db.query(`
      SELECT
        lt.id,
        lt.name,
        lt.label_type,
        ltv.zpl_content,
        ltv.version_number
      FROM label_templates lt
      JOIN label_template_versions ltv ON lt.id = ltv.template_id
      WHERE lt.id = $1
        AND (ltv.version_number = $2 OR ($2 IS NULL AND ltv.is_current = true))
      LIMIT 1
    `, [templateId, version || null]);

    if (result.rows.length === 0) {
      throw new LabelPrintingError('Template not found', 'TEMPLATE_NOT_FOUND', {
        templateId,
        version
      });
    }

    return result.rows[0];
  }

  /**
   * Generate label ZPL from template with variable mappings
   */
  async generateLabelZPL(templateId, data, version = null) {
    if (!this.isDatabaseAvailable()) {
      throw new LabelPrintingError('Database not available', 'DATABASE_UNAVAILABLE');
    }

    // Get template
    const template = await this.getTemplate(templateId, version);
    const zplContent = template.zpl_content;

    if (!zplContent) {
      throw new LabelPrintingError('Template has no ZPL content', 'TEMPLATE_NO_CONTENT');
    }

    // Get variable mappings from template
    const variablesResult = await this.db.query(`
      SELECT variable_name, validation_rules
      FROM label_template_variables
      WHERE template_id = $1
    `, [templateId]);

    // Build data map from system data using variable mappings
    const variableData = {};
    variablesResult.rows.forEach(variable => {
      const systemField = variable.validation_rules?.system_field;
      if (systemField && data[systemField] !== undefined) {
        variableData[variable.variable_name] = data[systemField];
      }
    });

    // Fallback: If no variable mappings exist, use direct field name mapping
    // This ensures common variables work even without explicit mappings
    if (Object.keys(variableData).length === 0) {
      this.logger.info('No variable mappings found, using direct field mapping fallback', { templateId });
      // Map common system fields directly to their variable names
      const directMappings = {
        'mo_number': data.mo_number,
        'moNumber': data.mo_number,
        'mo-number': data.mo_number,
        'panel_barcode': data.panel_barcode,
        'panelBarcode': data.panel_barcode,
        'panel-barcode': data.panel_barcode,
        'panel_serial': data.panel_serial,
        'panelSerial': data.panel_serial,
        'panel-serial': data.panel_serial,
        'panel_type': data.panel_type,
        'panelType': data.panel_type,
        'panel-type': data.panel_type,
        'manufacturing_date': data.manufacturing_date,
        'manufacturingDate': data.manufacturing_date,
        'manufacturing-date': data.manufacturing_date,
        'line_number': data.line_number,
        'lineNumber': data.line_number,
        'line-number': data.line_number
      };
      
      // Only add non-undefined values
      Object.entries(directMappings).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          variableData[key] = value;
        }
      });
      
      this.logger.info('Direct mapping fallback variables', {
        variableNames: Object.keys(variableData),
        mo_number: variableData.mo_number || variableData.moNumber || variableData['mo-number']
      });
    }

    // Replace variables in ZPL (support both {variable} and {{variable}} syntax)
    let finalZPL = zplContent;
    Object.entries(variableData).forEach(([varName, value]) => {
      // Replace both {variable} and {{variable}} syntax
      const patterns = [
        new RegExp(`\\{\\{${varName}\\}\\}`, 'g'),  // {{variable}}
        new RegExp(`\\{${varName}\\}`, 'g')        // {variable}
      ];
      
      patterns.forEach(pattern => {
        finalZPL = finalZPL.replace(pattern, String(value));
      });
    });
    
    this.logger.info('ZPL variable substitution complete', {
      variablesUsed: Object.keys(variableData).length,
      zplLength: finalZPL.length
    });

    return finalZPL;
  }

  /**
   * Generate panel label ZPL
   * Uses Code128 barcode format as specified
   */
  generatePanelLabelZPL(data) {
    const { panelSerial, moNumber, sku, timestamp } = data;

    // Generate ZPL with Code128 barcode
    let zpl = '';
    zpl += '^XA'; // Start format
    zpl += '^FO50,50^A0N,30,30^FDPanel Serial:^FS'; // Title
    zpl += '^FO50,90^A0N,40,40^FD' + panelSerial + '^FS'; // Panel Serial (text)
    zpl += '^FO50,150^BCN,100,Y,N,N^FD' + panelSerial + '^FS'; // Code128 barcode

    if (moNumber) {
      zpl += '^FO50,270^A0N,25,25^FDMO: ' + moNumber + '^FS';
    }

    if (sku) {
      zpl += '^FO50,305^A0N,25,25^FDSKU: ' + sku + '^FS';
    }

    if (timestamp) {
      const date = new Date(timestamp).toLocaleString();
      zpl += '^FO50,340^A0N,20,20^FD' + date + '^FS';
    }

    zpl += '^XZ'; // End format

    return zpl;
  }

  /**
   * Generate job ID
   */
  generateJobId() {
    return `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Batch print panel labels
   * For Pallet Manager bulk operations
   */
  async batchPrintPanelLabels(panelContexts, userId) {
    const results = {
      successful: [],
      failed: [],
      duplicates: []
    };

    this.logger.info('Starting batch print operation', {
      batchSize: panelContexts.length,
      userId
    });

    for (const context of panelContexts) {
      try {
        const result = await this.printPanelLabel({
          ...context,
          userId,
          manualPrint: true
        });

        if (result.duplicate) {
          results.duplicates.push({
            panelSerial: context.panelSerial,
            reason: result.message
          });
        } else if (result.success) {
          results.successful.push({
            panelSerial: context.panelSerial,
            jobId: result.jobId,
            printSource: result.printSource
          });
        } else {
          results.failed.push({
            panelSerial: context.panelSerial,
            error: result.message
          });
        }
      } catch (error) {
        results.failed.push({
          panelSerial: context.panelSerial,
          error: error.message
        });
      }
    }

    this.logger.info('Batch print operation completed', {
      successful: results.successful.length,
      failed: results.failed.length,
      duplicates: results.duplicates.length
    });

    return results;
  }
}

export const labelPrintingService = new LabelPrintingService();
