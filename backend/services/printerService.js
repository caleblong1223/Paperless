/**
 * Printer Service
 * Handles printer communication, status monitoring, and print job management
 * Supports Zebra ZT410, network printers, and local printers
 */

import { manufacturingLogger } from '../middleware/logger.js';
import { PrinterError } from '../utils/printerErrors.js';
import { databaseManager } from '../config/database.js';

const JOB_TYPE_RUNTIME_TO_DB = {
  panel: 'PANEL_LABEL',
  pallet: 'PALLET_SHEET',
  compliance: 'COMPLIANCE_STICKER',
  custom: 'CUSTOM'
};

const JOB_TYPE_DB_TO_RUNTIME = {
  PANEL_LABEL: 'panel',
  PALLET_SHEET: 'pallet',
  COMPLIANCE_STICKER: 'custom',
  CUSTOM: 'custom'
};

const STATUS_RUNTIME_TO_DB = {
  pending: 'PENDING',
  queued: 'QUEUED',
  printing: 'PRINTING',
  completed: 'COMPLETED',
  failed: 'FAILED',
  cancelled: 'CANCELED',
  canceled: 'CANCELED',
  retrying: 'RETRYING'
};

const STATUS_DB_TO_RUNTIME = {
  PENDING: 'pending',
  QUEUED: 'queued',
  PRINTING: 'printing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELED: 'cancelled',
  RETRYING: 'retrying'
};

/**
 * Printer Service Error
 */
export class PrinterServiceError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'PrinterServiceError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Printer Service
 * Manages printer communication and print job processing
 */
export class PrinterService {
  constructor() {
    this.logger = manufacturingLogger;
    this.printers = new Map();
    this.printQueue = [];
    this.isProcessing = false;
    this.initialized = false;
    this.db = databaseManager;
    
    // Printer configuration
    this.config = {
      // Default printer settings
      defaultTimeout: 30000, // 30 seconds
      maxRetries: 3,
      retryDelay: 1000, // 1 second
      
      // Queue management
      maxQueueSize: 100,
      processingInterval: 1000, // 1 second
      
      // Printer types and capabilities
      printerTypes: {
        ZEBRA: {
          name: 'Zebra ZT410',
          capabilities: ['ZPL', 'thermal', '4x6', '2x1'],
          defaultSettings: {
            printSpeed: 6,
            printDensity: 14,
            labelLength: 4,
            labelWidth: 6
          }
        },
        NETWORK: {
          name: 'Network Printer',
          capabilities: ['PDF', 'A4', 'color', 'duplex'],
          defaultSettings: {
            paperSize: 'A4',
            orientation: 'portrait',
            colorMode: 'color'
          }
        },
        LOCAL: {
          name: 'Local Printer',
          capabilities: ['PDF', 'A4', 'monochrome'],
          defaultSettings: {
            paperSize: 'A4',
            orientation: 'portrait',
            colorMode: 'monochrome'
          }
        }
      }
    };
    
    // Initialize default printers
    this.initializeDefaultPrinters();
  }

  isDatabaseAvailable() {
    return !!this.db && this.db.isConnected;
  }

  async initialize() {
    if (!this.isDatabaseAvailable()) {
      this.logger.warn('PrinterService initialized without database persistence (development mode)');
      return;
    }

    if (this.initialized) {
      return;
    }

    await this.loadPendingJobsFromDatabase();
    this.initialized = true;
  }

  async loadPendingJobsFromDatabase() {
    try {
      // Mark printing jobs as failed (they were interrupted) and capture event
      const printingResult = await this.db.query(`
        SELECT job_id
        FROM label_print_jobs
        WHERE status = 'PRINTING'
      `);

      for (const row of printingResult.rows) {
        await this.db.query(
          `
            UPDATE label_print_jobs
            SET status = 'FAILED',
                last_error = 'Recovered job marked as failed after unexpected shutdown',
                completed_at = CURRENT_TIMESTAMP,
                status_details = jsonb_set(
                  COALESCE(status_details, '{}'::jsonb),
                  '{recovery}',
                  '"marked_failed_on_recovery"'
                )
            WHERE job_id = $1
          `,
          [row.job_id]
        );
        await this.recordJobEvent(row.job_id, 'FAILED', { recovery: true }, 'Marked failed on service recovery');
      }

      // Load pending/queued/retrying jobs back into memory
      const pendingResult = await this.db.query(
        `
          SELECT job_id,
                 template_id,
                 template_version_id,
                 printer_id,
                 job_type,
                 status,
                 priority,
                 variables_data,
                 metadata,
                 submitted_by,
                 created_at,
                 started_at,
                 completed_at,
                 last_error
          FROM label_print_jobs
          WHERE status IN ('PENDING', 'QUEUED', 'RETRYING')
          ORDER BY created_at ASC
        `
      );

      for (const record of pendingResult.rows) {
        const job = this.mapJobRecordToRuntime(record);
        this.printQueue.push(job);
      }

      this.logger.info('PrinterService loaded pending jobs from database', {
        count: pendingResult.rows.length
      });
    } catch (error) {
      this.logger.error('Failed to load pending print jobs from database', {
        error: error.message
      });
    }
  }

  /**
   * Initialize default printer configurations
   */
  initializeDefaultPrinters() {
    const defaultPrinters = [
      {
        id: 'zebra-station-4',
        name: 'Zebra ZT410 - Station 4',
        type: 'ZEBRA',
        location: 'Station 4 - Final Inspection',
        ipAddress: '192.168.1.100',
        port: 9100,
        status: 'offline',
        capabilities: ['ZPL', 'thermal', '4x6'],
        settings: {
          printSpeed: 6,
          printDensity: 14,
          labelLength: 4,
          labelWidth: 6
        }
      },
      {
        id: 'network-admin',
        name: 'Network Printer - Admin Office',
        type: 'NETWORK',
        location: 'Admin Office',
        ipAddress: '192.168.1.101',
        port: 631,
        status: 'offline',
        capabilities: ['PDF', 'A4', 'color'],
        settings: {
          paperSize: 'A4',
          orientation: 'portrait',
          colorMode: 'color'
        }
      }
    ];

    defaultPrinters.forEach(printer => {
      this.registerPrinter(printer);
    });
  }

  mapRuntimeTypeToDb(type = 'custom') {
    return JOB_TYPE_RUNTIME_TO_DB[type] || 'CUSTOM';
  }

  mapDbTypeToRuntime(type = 'CUSTOM') {
    return JOB_TYPE_DB_TO_RUNTIME[type] || 'custom';
  }

  mapRuntimeStatusToDb(status = 'pending') {
    return STATUS_RUNTIME_TO_DB[status] || 'PENDING';
  }

  mapDbStatusToRuntime(status = 'PENDING') {
    return STATUS_DB_TO_RUNTIME[status] || 'pending';
  }

  mapPriorityToDb(priority = 'medium') {
    return (priority || 'medium').toUpperCase();
  }

  mapPriorityFromDb(priority = 'MEDIUM') {
    return (priority || 'MEDIUM').toLowerCase();
  }

  mapJobRecordToRuntime(record) {
    return {
      id: record.job_id,
      type: this.mapDbTypeToRuntime(record.job_type),
      printerId: record.printer_id,
      priority: this.mapPriorityFromDb(record.priority),
      status: this.mapDbStatusToRuntime(record.status),
      data: record.variables_data || {},
      template: record.template_id ? String(record.template_id) : null,
      templateVersionId: record.template_version_id,
      settings: record.metadata?.settings || {},
      metadata: record.metadata || {},
      createdAt: record.created_at ? new Date(record.created_at).toISOString() : null,
      startedAt: record.started_at ? new Date(record.started_at).toISOString() : null,
      completedAt: record.completed_at ? new Date(record.completed_at).toISOString() : null,
      error: record.last_error || null,
      submittedBy: record.submitted_by || null,
      retryCount: record.metadata?.retryCount || 0
    };
  }

  async persistJobRecord(job, { submittedBy, templateId, templateVersionId, settings } = {}) {
    if (!this.isDatabaseAvailable()) {
      return;
    }

    const metadata = {
      ...job.metadata,
      settings: settings || job.settings || {},
      retryCount: job.retryCount || 0
    };

    await this.db.query(
      `
        INSERT INTO label_print_jobs (
          job_id,
          template_id,
          template_version_id,
          printer_id,
          job_type,
          status,
          priority,
          variables_data,
          metadata,
          submitted_by,
          created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (job_id) DO NOTHING
      `,
      [
        job.id,
        templateId || null,
        templateVersionId || null,
        job.printerId || null,
        this.mapRuntimeTypeToDb(job.type),
        this.mapRuntimeStatusToDb(job.status),
        this.mapPriorityToDb(job.priority),
        job.data || {},
        metadata,
        submittedBy || null,
        job.createdAt ? new Date(job.createdAt) : new Date()
      ]
    );
  }

  async updateJobRecord(jobId, updates = {}) {
    if (!this.isDatabaseAvailable()) {
      return;
    }

    const setClauses = [];
    const values = [];
    let index = 1;

    if (updates.status) {
      setClauses.push(`status = $${index++}`);
      values.push(this.mapRuntimeStatusToDb(updates.status));
    }
    if (updates.startedAt !== undefined) {
      setClauses.push(`started_at = $${index++}`);
      values.push(updates.startedAt ? new Date(updates.startedAt) : null);
    }
    if (updates.completedAt !== undefined) {
      setClauses.push(`completed_at = $${index++}`);
      values.push(updates.completedAt ? new Date(updates.completedAt) : null);
    }
    if (updates.error !== undefined) {
      setClauses.push(`last_error = $${index++}`);
      values.push(updates.error);
    }
    if (updates.statusDetails !== undefined) {
      setClauses.push(`status_details = COALESCE(status_details, '{}'::jsonb) || $${index++}`);
      const statusDetailsValue = typeof updates.statusDetails === 'string'
        ? (() => {
            try {
              return JSON.parse(updates.statusDetails);
            } catch {
              return {};
            }
          })()
        : updates.statusDetails || {};
      values.push(statusDetailsValue);
    }
    if (updates.metadata !== undefined) {
      setClauses.push(`metadata = $${index++}`);
      const metadataValue = typeof updates.metadata === 'string'
        ? (() => {
            try {
              return JSON.parse(updates.metadata);
            } catch {
              return {};
            }
          })()
        : updates.metadata || {};
      values.push(metadataValue);
    }

    if (setClauses.length === 0) {
      return;
    }

    values.push(jobId);

    await this.db.query(
      `
        UPDATE label_print_jobs
        SET ${setClauses.join(', ')}
        WHERE job_id = $${values.length}
      `,
      values
    );
  }

  async recordJobEvent(jobId, eventType, payload = {}, errorMessage = null, userId = null) {
    if (!this.isDatabaseAvailable()) {
      return;
    }

    await this.db.query(
      `
        INSERT INTO label_print_job_events (
          job_id,
          event_type,
          payload,
          error_message,
          created_by
        )
        VALUES ($1, $2, $3, $4, $5)
      `,
      [jobId, eventType, payload || {}, errorMessage, userId]
    );
  }

  async logPrinterEvent(printerId, eventType, details = {}, message = null, userId = null, printerConfigId = null, status = null) {
    if (!this.isDatabaseAvailable()) {
      return;
    }

    await this.db.query(
      `
        INSERT INTO label_printer_event_logs (
          printer_id,
          printer_config_id,
          event_type,
          status,
          details,
          message,
          created_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [printerId, printerConfigId, eventType, status, details || {}, message, userId]
    );
  }
  /**
   * Register a new printer
   */
  registerPrinter(printerConfig) {
    try {
      const printer = {
        id: printerConfig.id,
        name: printerConfig.name,
        type: printerConfig.type,
        location: printerConfig.location,
        ipAddress: printerConfig.ipAddress,
        port: printerConfig.port,
        status: 'offline',
        capabilities: printerConfig.capabilities || [],
        settings: { ...this.config.printerTypes[printerConfig.type]?.defaultSettings, ...printerConfig.settings },
        lastSeen: null,
        errorCount: 0,
        totalJobs: 0,
        successfulJobs: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      this.printers.set(printer.id, printer);
      this.logger.info(`Printer registered: ${printer.name} (${printer.id})`, { printerId: printer.id });
      
      return printer;
    } catch (error) {
      this.logger.error('Failed to register printer', { error: error.message, printerConfig });
      throw new PrinterServiceError('Failed to register printer', 'REGISTRATION_FAILED', error.message);
    }
  }

  /**
   * Get all registered printers
   */
  getAllPrinters() {
    return Array.from(this.printers.values());
  }

  /**
   * Get printer by ID
   */
  getPrinter(printerId) {
    const printer = this.printers.get(printerId);
    if (!printer) {
      throw new PrinterServiceError(`Printer not found: ${printerId}`, 'PRINTER_NOT_FOUND');
    }
    return printer;
  }

  /**
   * Update printer status
   */
  async updatePrinterStatus(printerId, status, error = null) {
    try {
      const printer = this.getPrinter(printerId);
      
      printer.status = status;
      printer.lastSeen = new Date().toISOString();
      printer.updatedAt = new Date().toISOString();
      
      if (error) {
        printer.errorCount++;
        printer.lastError = error;
      } else {
        printer.errorCount = 0;
        printer.lastError = null;
      }

      this.printers.set(printerId, printer);
      
      this.logger.info(`Printer status updated: ${printer.name} - ${status}`, { 
        printerId, 
        status, 
        errorCount: printer.errorCount 
      });

      await this.logPrinterEvent(
        printerId,
        'STATUS_UPDATE',
        { status, error, errorCount: printer.errorCount },
        error || null,
        null,
        null,
        status
      );
      
      return printer;
    } catch (error) {
      this.logger.error('Failed to update printer status', { error: error.message, printerId, status });
      throw new PrinterServiceError('Failed to update printer status', 'STATUS_UPDATE_FAILED', error.message);
    }
  }

  /**
   * Check printer connectivity
   */
  async checkPrinterConnectivity(printerId) {
    try {
      const printer = this.getPrinter(printerId);
      
      // Simulate connectivity check (in real implementation, this would ping the printer)
      const isOnline = await this.pingPrinter(printer);
      
      if (isOnline) {
        await this.updatePrinterStatus(printerId, 'online');
      } else {
        await this.updatePrinterStatus(printerId, 'offline', 'Connection timeout');
      }

      await this.logPrinterEvent(
        printerId,
        isOnline ? 'PING_SUCCESS' : 'PING_FAILURE',
        { result: isOnline ? 'online' : 'offline' },
        isOnline ? null : 'Printer ping failed'
      );
      
      return isOnline;
    } catch (error) {
      this.logger.error('Failed to check printer connectivity', { error: error.message, printerId });
      await this.updatePrinterStatus(printerId, 'error', error.message);
      await this.logPrinterEvent(
        printerId,
        'ERROR',
        { action: 'checkPrinterConnectivity' },
        error.message
      );
      return false;
    }
  }

  /**
   * Ping printer to check connectivity
   */
  async pingPrinter(printer) {
    try {
      // Simulate ping (in real implementation, this would use actual network ping)
      // For development, we'll simulate random connectivity
      const isOnline = Math.random() > 0.3; // 70% chance of being online
      
      if (printer.type === 'ZEBRA') {
        // Simulate Zebra printer ping
        return isOnline;
      } else if (printer.type === 'NETWORK') {
        // Simulate network printer ping
        return isOnline;
      }
      
      return false;
    } catch (error) {
      this.logger.error('Printer ping failed', { error: error.message, printerId: printer.id });
      return false;
    }
  }

  /**
   * Add print job to queue
   */
  async addPrintJob(jobData) {
    try {
      if (this.printQueue.length >= this.config.maxQueueSize) {
        throw new PrinterServiceError('Print queue is full', 'QUEUE_FULL');
      }

      const submittedBy = jobData.submittedBy || null;
      const templateId = jobData.template ? parseInt(jobData.template, 10) || null : null;
      const templateVersionId = jobData.templateVersionId || null;

      const job = {
        id: this.generateJobId(),
        type: jobData.type, // 'panel', 'pallet', 'custom'
        printerId: jobData.printerId,
        priority: jobData.priority || 'medium',
        status: 'pending',
        data: jobData.data,
        template: jobData.template,
        settings: jobData.settings || {},
        createdAt: new Date().toISOString(),
        startedAt: null,
        completedAt: null,
        error: null,
        retryCount: 0,
        metadata: jobData.metadata || {},
        submittedBy
      };

      this.printQueue.push(job);
      this.logger.info(`Print job added to queue: ${job.id}`, { jobId: job.id, type: job.type });

      if (this.isDatabaseAvailable()) {
        await this.persistJobRecord(job, {
          submittedBy,
          templateId,
      templateVersionId: templateVersionId ? parseInt(templateVersionId, 10) || null : null,
          settings: job.settings
        });
        await this.recordJobEvent(
          job.id,
          'CREATED',
          {
            type: job.type,
            printerId: job.printerId,
            priority: this.mapPriorityToDb(job.priority),
            templateId,
            templateVersionId
          },
          null,
          submittedBy
        );
        await this.recordJobEvent(
          job.id,
          'QUEUED',
          {
            queueSize: this.printQueue.length,
            priority: this.mapPriorityToDb(job.priority)
          },
          null,
          submittedBy
        );
        await this.updateJobRecord(job.id, {
          status: 'queued',
          statusDetails: { lastTransition: 'queued', updatedAt: new Date().toISOString() }
        });
        job.status = 'queued';
      }
      
      // Start processing if not already running
      if (!this.isProcessing) {
        this.processPrintQueue();
      }
      
      return job;
    } catch (error) {
      this.logger.error('Failed to add print job', { error: error.message, jobData });
      throw new PrinterServiceError('Failed to add print job', 'JOB_ADD_FAILED', error.message);
    }
  }

  /**
   * Process print queue
   */
  async processPrintQueue() {
    if (this.isProcessing) return;
    
    this.isProcessing = true;
    this.logger.info('Starting print queue processing');
    
    while (this.printQueue.length > 0) {
      const job = this.printQueue.shift();
      
      try {
        await this.processPrintJob(job);
      } catch (error) {
        this.logger.error('Failed to process print job', { error: error.message, jobId: job.id });
        job.status = 'failed';
        job.error = error.message;
        job.retryCount++;
        
        // Retry if under retry limit
        if (job.retryCount < this.config.maxRetries) {
          job.status = 'retrying';
          job.startedAt = null;
          job.completedAt = null;

          if (this.isDatabaseAvailable()) {
            await this.updateJobRecord(job.id, {
              status: 'retrying',
              error: job.error,
              statusDetails: {
                lastTransition: 'retrying',
                retryCount: job.retryCount,
                updatedAt: new Date().toISOString()
              },
              metadata: {
                ...(job.metadata || {}),
                retryCount: job.retryCount
              }
            });
            await this.recordJobEvent(
              job.id,
              'RETRYING',
              { retryCount: job.retryCount },
              null,
              job.submittedBy || null
            );
          }

          this.printQueue.unshift(job); // Put back at front of queue
        }
      }
      
      // Small delay between jobs
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    this.isProcessing = false;
    this.logger.info('Print queue processing completed');
  }

  /**
   * Process individual print job
   */
  async processPrintJob(job) {
    try {
      this.logger.info(`Processing print job: ${job.id}`, { jobId: job.id, type: job.type });
      
      job.status = 'printing';
      job.startedAt = new Date().toISOString();
      if (this.isDatabaseAvailable()) {
        await this.updateJobRecord(job.id, {
          status: 'printing',
          startedAt: job.startedAt,
          statusDetails: { lastTransition: 'printing', updatedAt: new Date().toISOString() }
        });
        await this.recordJobEvent(
          job.id,
          'PRINTING',
          { printerId: job.printerId },
          null,
          job.submittedBy || null
        );
      }
      
      const printer = this.getPrinter(job.printerId);
      
      // Check printer connectivity
      const isOnline = await this.checkPrinterConnectivity(job.printerId);
      if (!isOnline) {
        throw new PrinterServiceError('Printer is offline', 'PRINTER_OFFLINE');
      }
      
      // Generate print data based on job type
      let printData;
      if (job.type === 'panel') {
        printData = await this.generatePanelLabel(job.data, job.template, printer);
      } else if (job.type === 'pallet') {
        printData = await this.generatePalletSheet(job.data, job.template, printer);
      } else if (job.type === 'custom') {
        printData = await this.generateCustomLabel(job.data, job.template, printer);
      } else {
        throw new PrinterServiceError(`Unknown job type: ${job.type}`, 'INVALID_JOB_TYPE');
      }
      
      // Send to printer
      await this.sendToPrinter(printer, printData);
      
      // Update job status
      job.status = 'completed';
      job.completedAt = new Date().toISOString();

      if (this.isDatabaseAvailable()) {
        await this.updateJobRecord(job.id, {
          status: 'completed',
          completedAt: job.completedAt,
          statusDetails: {
            lastTransition: 'completed',
            updatedAt: new Date().toISOString()
          },
          metadata: {
            ...(job.metadata || {}),
            printDataSummary: { type: printData?.type || job.type }
          }
        });
        await this.recordJobEvent(
          job.id,
          'COMPLETED',
          { printerId: job.printerId },
          null,
          job.submittedBy || null
        );
      }
      
      // Update printer statistics
      printer.totalJobs++;
      printer.successfulJobs++;
      printer.updatedAt = new Date().toISOString();
      this.printers.set(printer.id, printer);
      
      this.logger.info(`Print job completed: ${job.id}`, { jobId: job.id, printerId: printer.id });
      
    } catch (error) {
      this.logger.error(`Print job failed: ${job.id}`, { error: error.message, jobId: job.id });
      
      job.status = 'failed';
      job.error = error.message;
      job.completedAt = new Date().toISOString();
      
      // Update printer error count
      const printer = this.getPrinter(job.printerId);
      printer.errorCount++;
      printer.updatedAt = new Date().toISOString();
      this.printers.set(printer.id, printer);

      if (this.isDatabaseAvailable()) {
        await this.updateJobRecord(job.id, {
          status: 'failed',
          completedAt: job.completedAt,
          error: error.message,
          statusDetails: {
            lastTransition: 'failed',
            updatedAt: new Date().toISOString()
          }
        });
        await this.recordJobEvent(
          job.id,
          'FAILED',
          { printerId: job.printerId },
          error.message,
          job.submittedBy || null
        );
      }
      
      throw error;
    }
  }

  /**
   * Generate panel label data
   */
  async generatePanelLabel(panelData, template, printer) {
    // This would integrate with ZPLGenerator service
    // For now, return mock data
    return {
      type: 'panel',
      data: panelData,
      template: template,
      printerSettings: printer.settings
    };
  }

  /**
   * Generate pallet sheet data
   */
  async generatePalletSheet(palletData, template, printer) {
    // This would integrate with existing palletSheetService
    // For now, return mock data
    return {
      type: 'pallet',
      data: palletData,
      template: template,
      printerSettings: printer.settings
    };
  }

  /**
   * Generate custom label data
   */
  async generateCustomLabel(customData, template, printer) {
    return {
      type: 'custom',
      data: customData,
      template: template,
      printerSettings: printer.settings
    };
  }

  /**
   * Send data to printer
   */
  async sendToPrinter(printer, printData) {
    try {
      if (printer.type === 'ZEBRA') {
        await this.sendToZebraPrinter(printer, printData);
      } else if (printer.type === 'NETWORK') {
        await this.sendToNetworkPrinter(printer, printData);
      } else {
        throw new PrinterServiceError(`Unsupported printer type: ${printer.type}`, 'UNSUPPORTED_PRINTER_TYPE');
      }
    } catch (error) {
      this.logger.error('Failed to send to printer', { error: error.message, printerId: printer.id });
      throw new PrinterServiceError('Failed to send to printer', 'PRINT_FAILED', error.message);
    }
  }

  /**
   * Send to Zebra printer
   */
  async sendToZebraPrinter(printer, printData) {
    // Simulate Zebra printer communication
    this.logger.info(`Sending to Zebra printer: ${printer.name}`, { printerId: printer.id });
    
    // In real implementation, this would use TCP socket to send ZPL commands
    // For now, simulate with a delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    this.logger.info(`Zebra print job completed: ${printer.name}`, { printerId: printer.id });
  }

  /**
   * Send to network printer
   */
  async sendToNetworkPrinter(printer, printData) {
    // Simulate network printer communication
    this.logger.info(`Sending to network printer: ${printer.name}`, { printerId: printer.id });
    
    // In real implementation, this would use IPP or other network printing protocol
    // For now, simulate with a delay
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    this.logger.info(`Network print job completed: ${printer.name}`, { printerId: printer.id });
  }

  /**
   * Get print job by ID
   */
  async getPrintJob(jobId) {
    // Check current queue
    const queuedJob = this.printQueue.find(job => job.id === jobId);
    if (queuedJob) return queuedJob;
    
    if (!this.isDatabaseAvailable()) {
      return null;
    }

    const result = await this.db.query(
      `
        SELECT job_id,
               template_id,
               template_version_id,
               printer_id,
               job_type,
               status,
               priority,
               variables_data,
               metadata,
               submitted_by,
               created_at,
               started_at,
               completed_at,
               last_error
        FROM label_print_jobs
        WHERE job_id = $1
        LIMIT 1
      `,
      [jobId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    const job = this.mapJobRecordToRuntime(result.rows[0]);

    const eventsResult = await this.db.query(
      `
        SELECT event_type, payload, error_message, created_at
        FROM label_print_job_events
        WHERE job_id = $1
        ORDER BY created_at ASC
      `,
      [jobId]
    );

    job.events = eventsResult.rows.map((event) => ({
      type: event.event_type.toLowerCase(),
      payload: event.payload || {},
      error: event.error_message || null,
      createdAt: event.created_at ? new Date(event.created_at).toISOString() : null
    }));

    return job;
  }

  async getPrintJobs(filters = {}) {
    if (!this.isDatabaseAvailable()) {
      const jobs = this.printQueue.map(job => ({ ...job, source: 'memory' }));
      return {
        jobs,
        pagination: {
          total: jobs.length,
          limit: jobs.length,
          offset: 0
        }
      };
    }

    const conditions = [];
    const values = [];
    let idx = 1;

    if (filters.status) {
      conditions.push(`status = $${idx++}`);
      values.push(this.mapRuntimeStatusToDb(filters.status.toLowerCase()));
    }

    if (filters.printerId) {
      conditions.push(`printer_id = $${idx++}`);
      values.push(filters.printerId);
    }

    if (filters.type) {
      conditions.push(`job_type = $${idx++}`);
      values.push(this.mapRuntimeTypeToDb(filters.type.toLowerCase()));
    }

    if (filters.startDate) {
      conditions.push(`created_at >= $${idx++}`);
      values.push(new Date(filters.startDate));
    }

    if (filters.endDate) {
      conditions.push(`created_at <= $${idx++}`);
      values.push(new Date(filters.endDate));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.min(Number(filters.limit) || 25, 200);
    const offset = Number(filters.offset) || 0;
    const orderDir = filters.order === 'ASC' ? 'ASC' : 'DESC';

    const queryValues = [...values, limit, offset];
    const jobsResult = await this.db.query(
      `
        SELECT job_id,
               template_id,
               template_version_id,
               printer_id,
               job_type,
               status,
               priority,
               variables_data,
               metadata,
               submitted_by,
               created_at,
               started_at,
               completed_at,
               last_error
        FROM label_print_jobs
        ${whereClause}
        ORDER BY created_at ${orderDir}
        LIMIT $${values.length + 1}
        OFFSET $${values.length + 2}
      `,
      queryValues
    );

    const totalResult = await this.db.query(
      `
        SELECT COUNT(*) AS count
        FROM label_print_jobs
        ${whereClause}
      `,
      values
    );

    const jobs = jobsResult.rows.map((record) => this.mapJobRecordToRuntime(record));

    return {
      jobs,
      pagination: {
        total: parseInt(totalResult.rows[0]?.count || '0', 10),
        limit,
        offset
      }
    };
  }

  async getPrintQueueStatus() {
    if (!this.isDatabaseAvailable()) {
      return {
        totalJobs: this.printQueue.length,
        pendingJobs: this.printQueue.filter(job => job.status === 'pending' || job.status === 'queued').length,
        printingJobs: this.printQueue.filter(job => job.status === 'printing').length,
        failedJobs: this.printQueue.filter(job => job.status === 'failed').length,
        isProcessing: this.isProcessing
      };
    }

    const result = await this.db.query(
      `
        SELECT status, COUNT(*) AS count
        FROM label_print_jobs
        WHERE status IN ('PENDING', 'QUEUED', 'PRINTING', 'FAILED', 'RETRYING')
        GROUP BY status
      `
    );

    const counts = {
      pending: 0,
      queued: 0,
      printing: 0,
      failed: 0,
      retrying: 0
    };

    for (const row of result.rows) {
      const runtimeStatus = this.mapDbStatusToRuntime(row.status);
      if (runtimeStatus in counts) {
        counts[runtimeStatus] = parseInt(row.count, 10);
      }
    }

    return {
      totalJobs: counts.pending + counts.queued + counts.printing + counts.failed + counts.retrying,
      pendingJobs: counts.pending + counts.queued + counts.retrying,
      printingJobs: counts.printing,
      failedJobs: counts.failed,
      isProcessing: this.isProcessing
    };
  }

  async cancelPrintJob(jobId) {
    const jobIndex = this.printQueue.findIndex(job => job.id === jobId);
    if (jobIndex === -1) {
      throw new PrinterServiceError(`Print job not found: ${jobId}`, 'JOB_NOT_FOUND');
    }
    
    const job = this.printQueue[jobIndex];
    if (job.status === 'printing') {
      throw new PrinterServiceError('Cannot cancel job that is currently printing', 'JOB_IN_PROGRESS');
    }
    
    this.printQueue.splice(jobIndex, 1);
    job.status = 'cancelled';
    job.completedAt = new Date().toISOString();
    
    this.logger.info(`Print job cancelled: ${jobId}`, { jobId });

    if (this.isDatabaseAvailable()) {
      await this.updateJobRecord(job.id, {
        status: 'cancelled',
        completedAt: job.completedAt,
        statusDetails: {
          lastTransition: 'cancelled',
          updatedAt: new Date().toISOString()
        }
      });
      await this.recordJobEvent(
        job.id,
        'CANCELED',
        { reason: 'User cancellation' },
        null,
        job.submittedBy || null
      );
    }
    return job;
  }

  /**
   * Generate unique job ID
   */
  generateJobId() {
    return `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get printer statistics
   */
  async getPrinterStatistics() {
    const printers = this.getAllPrinters();
    const queueStatus = await this.getPrintQueueStatus();

    let totalJobs = printers.reduce((sum, p) => sum + (p.totalJobs || 0), 0);
    let successfulJobs = printers.reduce((sum, p) => sum + (p.successfulJobs || 0), 0);

    if (this.isDatabaseAvailable()) {
      const result = await this.db.query(
        `
          SELECT
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE status = 'COMPLETED') AS completed_count,
            COUNT(*) FILTER (WHERE status = 'FAILED') AS failed_count,
            COUNT(*) FILTER (WHERE status = 'CANCELED') AS canceled_count
          FROM label_print_jobs
        `
      );

      if (result.rowCount > 0) {
        totalJobs = parseInt(result.rows[0].total || '0', 10);
        successfulJobs = parseInt(result.rows[0].completed_count || '0', 10);
      }
    }

    return {
      totalPrinters: printers.length,
      onlinePrinters: printers.filter(p => p.status === 'online').length,
      offlinePrinters: printers.filter(p => p.status === 'offline').length,
      errorPrinters: printers.filter(p => p.status === 'error').length,
      totalJobs,
      successfulJobs,
      queueStatus
    };
  }
}

// Export singleton instance
export const printerService = new PrinterService();
export default printerService;