/**
 * Printer Service
 * Handles printer communication, status monitoring, and print job management
 * Supports Zebra ZT410, network printers, and local printers
 */

import { manufacturingLogger } from '../middleware/logger.js';
import { PrinterError } from '../utils/printerErrors.js';
import { databaseManager } from '../config/database.js';
import net from 'net';
import { exec } from 'child_process';
import { promisify } from 'util';
import { writeFile, unlink } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { panelService } from './panelService.js';
import { LabelPrintingService } from './labelPrintingService.js';

const execAsync = promisify(exec);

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
    
    // Default printers initialization removed - printers should be configured via database
    // this.initializeDefaultPrinters();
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

    await this.loadAllPrinters();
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
   * DISABLED: Placeholder printers removed - printers should be configured via database
   */
  // initializeDefaultPrinters() {
  //   const defaultPrinters = [
  //     {
  //       id: 'zebra-station-4',
  //       name: 'Zebra ZT410 - Station 4',
  //       type: 'ZEBRA',
  //       location: 'Station 4 - Final Inspection',
  //       ipAddress: '192.168.254.254', // Printer's actual IP from display panel
  //       port: 9100,
  //       status: 'offline',
  //       capabilities: ['ZPL', 'thermal', '4x6'],
  //       settings: {
  //         printSpeed: 6,
  //         printDensity: 14,
  //         labelLength: 4,
  //         labelWidth: 6
  //       }
  //     },
  //     {
  //       id: 'network-admin',
  //       name: 'Network Printer - Admin Office',
  //       type: 'NETWORK',
  //       location: 'Admin Office',
  //       ipAddress: '192.168.1.101',
  //       port: 631,
  //       status: 'offline',
  //       capabilities: ['PDF', 'A4', 'color'],
  //       settings: {
  //         paperSize: 'A4',
  //         orientation: 'portrait',
  //         colorMode: 'color'
  //       }
  //     }
  //   ];

  //   defaultPrinters.forEach(printer => {
  //     this.registerPrinter(printer);
  //   });
  // }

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
        connectionString: printerConfig.connectionString || printerConfig.connection_string || null,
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
   * Load printer configuration from database
   * @private
   */
  async loadPrinterFromDatabase(printerId) {
    try {
      // Try to find by ID (could be numeric ID from database or string ID)
      const query = `
        SELECT 
          pc.id,
          pc.name,
          pc.ip_address as "ipAddress",
          pc.port,
          pc.connection_string as "connection_string",
          pc.location,
          pt.name as type,
          pt.connection_type,
          pc.is_active as "isActive"
        FROM printer_configurations pc
        LEFT JOIN printer_types pt ON pc.printer_type_id = pt.id
        WHERE pc.id = $1 OR pc.name = $2
        LIMIT 1
      `;
      
      // Try both numeric ID and string ID
      const numericId = parseInt(printerId, 10);
      const result = await this.db.query(query, [isNaN(numericId) ? null : numericId, printerId]);
      
      if (result.rows.length === 0) {
        return null;
      }
      
      const row = result.rows[0];
      
      // Map database row to printer config format
      return {
        id: String(row.id), // Convert to string for consistency
        name: row.name,
        type: row.type || 'ZEBRA', // Default to ZEBRA if type not found
        location: row.location || 'Unknown',
        ipAddress: row.ipAddress,
        port: row.port || 9100,
        connectionString: row.connection_string || null, // For USB printers
        status: row.isActive ? 'offline' : 'disabled',
        capabilities: ['ZPL', 'thermal', '4x6'] // Default capabilities
      };
    } catch (error) {
      this.logger.error('Failed to load printer from database', {
        printerId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Load all active printers from database
   * @private
   */
  async loadAllPrinters() {
    try {
      if (!this.isDatabaseAvailable()) {
        this.logger.warn('Cannot load printers from database - database not available');
        return;
      }

      const query = `
        SELECT
          pc.id,
          pc.name,
          pc.ip_address as "ipAddress",
          pc.port,
          pc.connection_string as "connection_string",
          pc.location,
          pt.name as type,
          pt.connection_type,
          pc.is_active as "isActive"
        FROM printer_configurations pc
        LEFT JOIN printer_types pt ON pc.printer_type_id = pt.id
        WHERE pc.is_active = true
        ORDER BY pc.name
      `;

      const result = await this.db.query(query);

      this.logger.info(`Loading ${result.rows.length} printers from database`);

      for (const row of result.rows) {
        const printer = {
          id: String(row.id), // Convert to string for consistency
          name: row.name,
          type: row.type || 'ZEBRA', // Default to ZEBRA if type not found
          location: row.location || 'Unknown',
          ipAddress: row.ipAddress,
          port: row.port || 9100,
          connectionString: row.connection_string || null, // For USB printers
          status: 'offline', // Will be updated when checked
          capabilities: ['ZPL', 'thermal', '4x6'], // Default capabilities
          settings: this.config.printerTypes[row.type]?.defaultSettings || {},
          lastSeen: null,
          lastError: null,
          errorCount: 0,
          totalJobs: 0,
          successfulJobs: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        this.printers.set(printer.id, printer);
        this.logger.info(`Loaded printer: ${printer.name} (${printer.id})`);

        // Check connectivity asynchronously (don't block loading)
        this.checkPrinterConnectivity(printer.id).catch(error => {
          this.logger.warn(`Failed to check connectivity for printer ${printer.id}`, { error: error.message });
        });
      }

    } catch (error) {
      this.logger.error('Failed to load printers from database', { error: error.message });
      throw new PrinterServiceError('Failed to load printers from database', 'LOAD_PRINTERS_FAILED', error.message);
    }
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

      // Try real connectivity check first
      let isOnline = await this.pingPrinter(printer);

      // For development: if real check fails, simulate online status occasionally
      const isDevelopment = process.env.NODE_ENV !== 'production';
      if (!isOnline && isDevelopment) {
        // 70% chance of being "online" in development for testing when real checks fail
        isOnline = Math.random() < 0.7;
        this.logger.info(`Development mode: simulating ${isOnline ? 'ONLINE' : 'OFFLINE'} status for printer ${printerId} (real check failed)`);
      }

      if (isOnline) {
        await this.updatePrinterStatus(printerId, 'online');
        this.logger.info(`Printer ${printerId} connectivity check: ONLINE`);
      } else {
        await this.updatePrinterStatus(printerId, 'offline', 'Connection check failed');
        this.logger.info(`Printer ${printerId} connectivity check: OFFLINE`);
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
      this.logger.info(`Checking connectivity for printer ${printer.id} (${printer.name})`, {
        hasConnectionString: !!printer.connectionString,
        hasIpAddress: !!printer.ipAddress,
        port: printer.port
      });

      // Determine connection type based on available configuration data
      if (printer.connectionString && !printer.ipAddress) {
        // Has connection string but no IP - USB printer
        this.logger.info(`Printer ${printer.id} is USB printer, checking connection string: ${printer.connectionString}`);
        return await this.checkUSBPrinterConnectivity(printer.connectionString);
      } else if (printer.ipAddress && printer.port === 3911) {
        // Has IP and port 3911 - likely WSD printer
        this.logger.info(`Printer ${printer.id} is WSD printer, checking ${printer.ipAddress}:${printer.port}`);
        return await this.checkWSDPrinterConnectivity(printer.ipAddress, printer.port);
      } else if (printer.ipAddress) {
        // Has IP address - TCP/IP printer
        this.logger.info(`Printer ${printer.id} is TCP printer, checking ${printer.ipAddress}:${printer.port || 9100}`);
        return await this.checkTCPPrinterConnectivity(printer.ipAddress, printer.port || 9100);
      }

      // If no valid connection method, assume offline
      this.logger.warn(`Printer ${printer.id} has no valid connection method configured`);
      return false;
    } catch (error) {
      this.logger.error('Printer ping failed', { error: error.message, printerId: printer.id });
      return false;
    }
  }

  /**
   * Check USB printer connectivity by testing print command
   */
  async checkUSBPrinterConnectivity(printerName) {
    try {
      const { exec } = require('child_process');
      const { promisify } = require('util');
      const execAsync = promisify(exec);
      const os = require('os');

      if (os.platform() === 'win32') {
        // Windows: Use rundll32 to check printer
        const command = `rundll32.exe printui.dll,PrintUIEntry /dd /q /n"${printerName}" /q && echo "Printer exists" || echo "Printer not found"`;

        await execAsync(command, {
          timeout: 5000,
          windowsHide: true
        });
        return true;
      } else if (os.platform() === 'darwin') {
        // macOS: Use lpstat to check printer
        const command = `lpstat -p "${printerName}"`;

        const { stdout } = await execAsync(command, {
          timeout: 5000
        });

        // If lpstat succeeds and shows printer info, it's available
        return stdout.includes(printerName);
      } else {
        // Linux/Unix: Use lpstat or cups commands
        const command = `lpstat -p "${printerName}"`;

        const { stdout } = await execAsync(command, {
          timeout: 5000
        });

        return stdout.includes(printerName);
      }
    } catch (error) {
      // If command fails, printer is not accessible
      this.logger.debug(`USB printer ${printerName} check failed: ${error.message}`);
      return false;
    }
  }

  /**
   * Check TCP/IP printer connectivity by attempting socket connection
   */
  async checkTCPPrinterConnectivity(ipAddress, port) {
    return new Promise((resolve) => {
      const net = require('net');
      const socket = new net.Socket();
      let connected = false;

      const timeout = setTimeout(() => {
        if (!connected) {
          socket.destroy();
          resolve(false);
        }
      }, 3000); // 3 second timeout

      socket.connect(port, ipAddress, () => {
        connected = true;
        clearTimeout(timeout);
        socket.end();
        resolve(true);
      });

      socket.on('error', () => {
        clearTimeout(timeout);
        resolve(false);
      });
    });
  }

  /**
   * Check WSD printer connectivity
   */
  async checkWSDPrinterConnectivity(ipAddress, port) {
    return new Promise((resolve) => {
      const net = require('net');
      const socket = new net.Socket();
      let connected = false;

      const timeout = setTimeout(() => {
        if (!connected) {
          socket.destroy();
          resolve(false);
        }
      }, 3000); // 3 second timeout

      socket.connect(port, ipAddress, () => {
        connected = true;
        clearTimeout(timeout);
        socket.end();
        resolve(true);
      });

      socket.on('error', () => {
        clearTimeout(timeout);
        resolve(false);
      });
    });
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
    try {
      // If panelData is just panelId (barcode), fetch full panel data
      let panel = null;
      const panelId = panelData?.panelId || panelData?.barcode || panelData?.id;
      const normalizedPanelId = panelId ? panelId.toUpperCase().trim() : '';
      
      if (panelId) {
        try {
          panel = await panelService.findByBarcode(normalizedPanelId);
          
          // If panel not found in panels table, check mo_barcodes (for draft MOs)
          if (!panel && this.isDatabaseAvailable()) {
            try {
              const { databaseManager } = await import('../config/database.js');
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
              
              if (barcodeResult.rows.length > 0) {
                const barcodeRow = barcodeResult.rows[0];
                this.logger.info('Found barcode in mo_barcodes for print job', {
                  barcode: barcodeRow.barcode,
                  mo_id: barcodeRow.mo_id,
                  mo_order_number: barcodeRow.mo_order_number
                });
                
                // Create a panel-like object from barcode data
                panel = {
                  id: barcodeRow.id,
                  barcode: barcodeRow.barcode,
                  mo_id: barcodeRow.mo_id,
                  mo_order_number: barcodeRow.mo_order_number,
                  mo_status: barcodeRow.mo_status,
                  panel_type: barcodeRow.panel_type,
                  frame_type: barcodeRow.frame_type,
                  backsheet_type: barcodeRow.backsheet_type,
                  mo_label_template_id: barcodeRow.mo_label_template_id,
                  status: 'GENERATED',
                  line_assignment: null,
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
            } catch (error) {
              this.logger.warn('Could not check mo_barcodes, using provided data', {
                panelId: normalizedPanelId,
                error: error.message
              });
            }
          }
        } catch (error) {
          this.logger.warn('Could not fetch panel data, using provided data', {
            panelId: normalizedPanelId,
            error: error.message
          });
        }
      }
      
      // If no template provided, check MO's default template
      if (!template && panel?.mo_id && this.isDatabaseAvailable()) {
        try {
          const moResult = await this.db.query(`
            SELECT default_template_id 
            FROM manufacturing_orders 
            WHERE id = $1
          `, [panel.mo_id]);
          
          if (moResult.rows[0]?.default_template_id) {
            template = String(moResult.rows[0].default_template_id);
            this.logger.info('Using MO default template', {
              moId: panel.mo_id,
              templateId: template,
              panelBarcode: panel?.barcode
            });
          }
        } catch (error) {
          this.logger.warn('Failed to lookup MO default template', {
            moId: panel.mo_id,
            error: error.message
          });
        }
      }
      
      // If we have a template ID, use it with variable mappings
      if (template && typeof template === 'string') {
        const labelPrintingService = new LabelPrintingService();
        
        // Always fetch MO order number from database if we have mo_id
        let moNumber = panelData?.moNumber || '';
        const moId = panel?.mo_id || panelData?.moId || panel?.moId;
        
        this.logger.info('🔍 MO number resolution for print job - START', {
          panelId: panelId,
          normalizedPanelId: normalizedPanelId,
          panel_exists: !!panel,
          panel_mo_id: panel?.mo_id,
          panel_moId: panel?.moId,
          panelData_moId: panelData?.moId,
          moId: moId,
          panel_mo_order_number: panel?.mo_order_number,
          panelData_moNumber: panelData?.moNumber,
          initial_moNumber: moNumber,
          panel_keys: panel ? Object.keys(panel).slice(0, 15) : []
        });
        
        // ALWAYS try to fetch from database if we have mo_id
        if (moId) {
          this.logger.info('🔍 Attempting to fetch MO order number from database', { mo_id: moId });
          try {
            // Use databaseManager directly instead of this.db to ensure we can query
            const { databaseManager } = await import('../config/database.js');
            
            // Ensure database is initialized
            if (!databaseManager.isInitialized) {
              await databaseManager.initialize();
            }
            
            const moResult = await databaseManager.query(
              'SELECT order_number FROM manufacturing_orders WHERE id = $1',
              [moId]
            );
            
            this.logger.info('🔍 MO query executed', {
              mo_id: moId,
              rowCount: moResult.rows.length,
              firstRow: moResult.rows[0] || null
            });
            
            if (moResult.rows.length > 0 && moResult.rows[0].order_number) {
              moNumber = moResult.rows[0].order_number;
              this.logger.info('✅ SUCCESS: Fetched MO order number for print job', {
                mo_id: moId,
                order_number: moNumber,
                panelId: panelId
              });
            } else {
              // Fallback to panel.mo_order_number or construct from mo_id
              moNumber = panel?.mo_order_number || panelData?.moNumber || (moId ? `MO-${moId}` : '');
              this.logger.warn('⚠️ MO order number not found in database, using fallback', {
                mo_id: moId,
                fallback: moNumber,
                queryResult: moResult.rows,
                panel_mo_order_number: panel?.mo_order_number
              });
            }
          } catch (error) {
            this.logger.error('❌ ERROR: Failed to fetch MO order number for print job', {
              mo_id: moId,
              error: error.message,
              errorName: error.name,
              stack: error.stack?.split('\n').slice(0, 5).join('\n')
            });
            // Fallback to panel.mo_order_number or construct from mo_id
            moNumber = panel?.mo_order_number || panelData?.moNumber || (moId ? `MO-${moId}` : '');
          }
        } else {
          // Fallback: use panel.mo_order_number if available
          moNumber = panel?.mo_order_number || panelData?.moNumber || '';
          this.logger.warn('⚠️ No mo_id available, using panel.mo_order_number or empty', {
            moNumber: moNumber,
            panel_mo_order_number: panel?.mo_order_number,
            panelData_moNumber: panelData?.moNumber,
            panel_mo_id: panel?.mo_id,
            panelData_moId: panelData?.moId
          });
        }
        
        this.logger.info('🔍 MO number resolution for print job - FINAL', {
          final_mo_number: moNumber,
          panelId: panelId,
          will_be_used_in_systemData: true
        });
        
        // Build system data object from panel
        // IMPORTANT: Put panelData spread FIRST, then override with our computed values
        // This ensures mo_number is not overwritten by panelData
        const systemData = {
          // Include any additional data from panelData first
          ...panelData,
          // Then override with our computed values (these take precedence)
          panel_barcode: panel?.barcode || panelData?.panelId || panelData?.barcode || '',
          panel_type: panel?.panel_type || panelData?.panelType || '',
          panel_serial: panel?.barcode || panelData?.panelId || panelData?.barcode || '',
          mo_number: moNumber, // This MUST come after the spread to override any mo_number from panelData
          manufacturing_date: panel?.created_at ? new Date(panel.created_at).toLocaleDateString() : new Date().toLocaleDateString(),
          line_number: panel?.line_assignment === 'LINE_1' ? '1' : (panel?.line_assignment === 'LINE_2' ? '2' : ''),
        };
        
        this.logger.info('System data for label generation', {
          mo_number: systemData.mo_number,
          panel_barcode: systemData.panel_barcode,
          panelId: panelId
        });
        
        try {
          const zpl = await labelPrintingService.generateLabelZPL(template, systemData);
          
          return {
            type: 'panel',
            zpl: zpl,
            data: systemData,
            template: template,
            printerSettings: printer.settings
          };
        } catch (error) {
          this.logger.error('Failed to generate ZPL from template', {
            template,
            error: error.message
          });
          // Fall through to default generation
        }
      }
      
      // Fallback: Generate basic ZPL if no template or template generation failed
      const barcode = panel?.barcode || panelData?.panelId || panelData?.barcode || 'UNKNOWN';
      const basicZPL = `^XA
^FO50,50^A0N,50,50^FD${barcode}^FS
^FO50,120^BY3^BCN,100,Y,N,N^FD${barcode}^FS
^XZ`;
      
      return {
        type: 'panel',
        zpl: basicZPL,
        data: panel || panelData,
        template: template || null,
        printerSettings: printer.settings
      };
      
    } catch (error) {
      this.logger.error('Failed to generate panel label', {
        error: error.message,
        panelData,
        template
      });
      throw new PrinterServiceError(
        'Failed to generate panel label',
        'GENERATION_FAILED',
        { originalError: error.message }
      );
    }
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
   * TODO: REMOVE AFTER TESTING - Direct print to printer via TCP socket (Testing Feature)
   * Sends ZPL directly to printer without using print server or job queue
   * 
   * @param {string} printerId - Printer ID
   * @param {string} zpl - ZPL content to print
   * @param {number} copies - Number of copies to print
   * @returns {Promise<Object>} - Print result
   */
  async directPrint(printerId, zpl, copies = 1) {
    try {
      // Try to get printer from memory first
      let printer = this.printers.get(printerId);
      
      // If not found in memory, try to load from database
      if (!printer && this.isDatabaseAvailable()) {
        this.logger.info(`Printer ${printerId} not found in memory, loading from database`);
        try {
          const printerConfig = await this.loadPrinterFromDatabase(printerId);
          if (printerConfig) {
            printer = this.registerPrinter(printerConfig);
            this.logger.info(`Loaded printer ${printerId} from database and registered`, { printerName: printer.name });
          }
        } catch (dbError) {
          this.logger.warn(`Failed to load printer ${printerId} from database`, { error: dbError.message });
        }
      }
      
      // If printer exists in memory but database has a different IP, update it
      if (printer && this.isDatabaseAvailable()) {
        try {
          const dbConfig = await this.loadPrinterFromDatabase(printerId);
          if (dbConfig && dbConfig.ipAddress && dbConfig.ipAddress !== printer.ipAddress) {
            this.logger.info(`Updating printer IP from database`, {
              printerId,
              oldIP: printer.ipAddress,
              newIP: dbConfig.ipAddress
            });
            printer.ipAddress = dbConfig.ipAddress;
            printer.port = dbConfig.port || printer.port;
            printer.connectionString = dbConfig.connectionString || printer.connectionString;
            this.printers.set(printerId, printer);
          }
        } catch (dbError) {
          // Ignore database errors - use in-memory config
          this.logger.debug(`Could not check database for printer ${printerId}`, { error: dbError.message });
        }
      }
      
      if (!printer) {
        throw new PrinterServiceError(`Printer not found: ${printerId}`, 'PRINTER_NOT_FOUND');
      }

      // Always prefer system printing (uses OS default connection method)
      // This works for USB, Bluetooth, WiFi, Ethernet - whatever is configured in the OS
      // Only fall back to direct TCP/IP if system printing fails or isn't available
      const printerName = printer.connectionString || printer.name;
      
      // Try system printing first (if we have a printer name)
      if (printerName) {
        // Check if printer exists in system before attempting
        const printerExists = await this.checkPrinterExists(printerName);
        
        if (printerExists) {
          try {
            this.logger.warn(`[TESTING FEATURE] Direct printing via system print spooler: ${printerName}`, {
              printerId,
              printerName: printerName,
              connectionString: printer.connectionString,
              ipAddress: printer.ipAddress,
              copies,
              note: 'Using OS default connection method (USB/Bluetooth/WiFi/Ethernet)'
            });

            // Send ZPL via system print spooler (handles all connection types automatically)
            for (let i = 0; i < copies; i++) {
              await this.sendZPLViaSystemPrint(printer, zpl);
              if (i < copies - 1) {
                // Small delay between copies
                await new Promise(resolve => setTimeout(resolve, 500));
              }
            }
            
            // Success - return early
            return {
              success: true,
              message: `Direct print completed: ${copies} ${copies === 1 ? 'copy' : 'copies'} sent to ${printer.name} via system print spooler`,
              printerId,
              printerName: printer.name,
              copies,
              method: 'system_print_spooler'
            };
          } catch (systemPrintError) {
            // System printing failed even though printer exists - log and try TCP/IP fallback if available
            this.logger.warn('System printing failed, attempting TCP/IP fallback', {
              printerName,
              error: systemPrintError.message,
              hasIP: !!printer.ipAddress
            });
            
            // Only try TCP/IP if we have an IP address
            if (printer.ipAddress) {
              this.logger.warn(`[TESTING FEATURE] Falling back to direct TCP/IP: ${printer.ipAddress}:${printer.port || 9100}`, {
                printerId,
                printerName: printer.name,
                copies
              });

              const ipAddress = printer.ipAddress;
              const port = printer.port || 9100;

              // Send ZPL directly via TCP socket
              for (let i = 0; i < copies; i++) {
                await this.sendZPLViaTCP(ipAddress, port, zpl);
                if (i < copies - 1) {
                  // Small delay between copies
                  await new Promise(resolve => setTimeout(resolve, 500));
                }
              }
              
              return {
                success: true,
                message: `Direct print completed: ${copies} ${copies === 1 ? 'copy' : 'copies'} sent to ${printer.name} via TCP/IP (system printing failed)`,
                printerId,
                printerName: printer.name,
                copies,
                method: 'tcp_ip_fallback',
                warning: 'System printing failed, used TCP/IP fallback'
              };
            } else {
              // No IP address available for fallback - throw the original system printing error
              throw systemPrintError;
            }
          }
        } else {
          // Printer doesn't exist in system - skip system printing and go straight to TCP/IP if available
          this.logger.warn(`Printer "${printerName}" not found in system printer list (${process.platform}). Skipping system printing.`, {
            printerId,
            printerName,
            hasIP: !!printer.ipAddress,
            note: 'For USB printers on a different machine, use TCP/IP network printing'
          });
          
          if (printer.ipAddress) {
            // Go straight to TCP/IP
            const ipAddress = printer.ipAddress;
            const port = printer.port || 9100;

            this.logger.warn(`[TESTING FEATURE] Using direct TCP/IP (printer not in system): ${ipAddress}:${port}`, {
              printerId,
              printerName: printer.name,
              copies
            });

            // Send ZPL directly via TCP socket
            for (let i = 0; i < copies; i++) {
              await this.sendZPLViaTCP(ipAddress, port, zpl);
              if (i < copies - 1) {
                // Small delay between copies
                await new Promise(resolve => setTimeout(resolve, 500));
              }
            }
            
            return {
              success: true,
              message: `Direct print completed: ${copies} ${copies === 1 ? 'copy' : 'copies'} sent to ${printer.name} via TCP/IP`,
              printerId,
              printerName: printer.name,
              copies,
              method: 'tcp_ip',
              note: 'Printer not found in system, used TCP/IP directly'
            };
          } else {
            // No IP address - can't print
            throw new PrinterServiceError(
              `Printer "${printerName}" not found in system printer list (${process.platform}) and no IP address configured. For USB printers on a different machine, configure the printer's IP address for network printing.`,
              'PRINTER_NOT_FOUND'
            );
          }
        }
      } else if (printer.ipAddress) {
        // No printer name, but we have an IP - use direct TCP/IP
        const ipAddress = printer.ipAddress;
        const port = printer.port || 9100;

        this.logger.warn(`[TESTING FEATURE] Direct printing via TCP/IP (no system printer name): ${ipAddress}:${port}`, {
          printerId,
          printerName: printer.name,
          copies
        });

        // Send ZPL directly via TCP socket
        for (let i = 0; i < copies; i++) {
          await this.sendZPLViaTCP(ipAddress, port, zpl);
          if (i < copies - 1) {
            // Small delay between copies
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        }
        
        return {
          success: true,
          message: `Direct print completed: ${copies} ${copies === 1 ? 'copy' : 'copies'} sent to ${printer.name} via TCP/IP`,
          printerId,
          printerName: printer.name,
          copies,
          method: 'tcp_ip'
        };
      } else {
        throw new PrinterServiceError(
          `Printer ${printerId} does not have a connection configured. Please set connection_string (printer name) or ip_address.`,
          'PRINTER_NO_CONNECTION'
        );
      }

      return {
        success: true,
        message: `Direct print completed: ${copies} ${copies === 1 ? 'copy' : 'copies'} sent to ${printer.name}`,
        printerId,
        printerName: printer.name,
        copies
      };
    } catch (error) {
      this.logger.error('Direct print failed', { 
        printerId, 
        error: error.message,
        stack: error.stack 
      });
      
      // If it's already a PrinterServiceError, re-throw it
      if (error instanceof PrinterServiceError) {
        throw error;
      }
      
      throw new PrinterServiceError(
        `Direct print failed: ${error.message}`,
        'DIRECT_PRINT_FAILED',
        { printerId, originalError: error.message }
      );
    }
  }

  /**
   * Check if a printer exists in the system's printer list
   * @private
   */
  async checkPrinterExists(printerName) {
    try {
      const platform = process.platform;
      
      if (platform === 'win32') {
        // Windows: Use wmic to list printers
        const { stdout } = await execAsync('wmic printer get name', { timeout: 5000 });
        const printerNames = stdout.split('\n')
          .map(line => line.trim())
          .filter(line => line && !line.toLowerCase().includes('name'));
        return printerNames.some(name => name === printerName);
      } else if (platform === 'darwin') {
        // macOS: Use lpstat to list printers
        const { stdout } = await execAsync('lpstat -p', { timeout: 5000 });
        const printerNames = stdout.split('\n')
          .map(line => {
            const match = line.match(/^printer\s+(\S+)/);
            return match ? match[1] : null;
          })
          .filter(name => name);
        return printerNames.some(name => name === printerName);
      } else {
        // Linux: Use lpstat to list printers
        const { stdout } = await execAsync('lpstat -p', { timeout: 5000 });
        const printerNames = stdout.split('\n')
          .map(line => {
            const match = line.match(/^printer\s+(\S+)/);
            return match ? match[1] : null;
          })
          .filter(name => name);
        return printerNames.some(name => name === printerName);
      }
    } catch (error) {
      this.logger.warn('Failed to check if printer exists in system', {
        printerName,
        error: error.message
      });
      // If we can't check, assume it exists and let the print command fail
      return true;
    }
  }

  /**
   * Send ZPL via system print spooler (supports USB, Bluetooth, WiFi, Ethernet)
   * Uses the OS default connection method for the printer
   * @private
   */
  async sendZPLViaSystemPrint(printer, zpl) {
    // Use system print spooler which automatically handles:
    // - USB printers
    // - Bluetooth printers
    // - WiFi/Ethernet network printers (via Windows printer sharing or CUPS)
    // The connection_string should be the system printer name
    
    const printerName = printer.connectionString || printer.name;
    let tempFilePath = null;
    
    try {
      // Check if printer exists in system before attempting to print
      const printerExists = await this.checkPrinterExists(printerName);
      if (!printerExists) {
        throw new Error(`Printer "${printerName}" not found in system printer list. The printer must be installed and configured on this machine (${process.platform}). For USB printers on a different machine, use TCP/IP network printing instead.`);
      }
      
      // Create temporary file with ZPL content
      const tempFileName = `zpl_${Date.now()}_${Math.random().toString(36).substring(7)}.zpl`;
      tempFilePath = join(tmpdir(), tempFileName);
      
      await writeFile(tempFilePath, zpl, 'utf8');
      this.logger.info(`Created temporary ZPL file: ${tempFilePath}`);
      
      // Determine OS and use appropriate system print command
      const platform = process.platform;
      
      if (platform === 'win32') {
        // Windows: Use print command with /RAW flag to send raw data
        // The Windows print spooler automatically routes to the printer's default connection
        // Format: print /D:"Printer Name" /RAW filename
        const printCommand = `print /D:"${printerName}" /RAW "${tempFilePath}"`;
        this.logger.info(`Executing Windows print command: ${printCommand}`);
        
        const { stdout, stderr } = await execAsync(printCommand, {
          timeout: 30000, // 30 second timeout
          maxBuffer: 10 * 1024 * 1024 // 10MB buffer
        });
        
        // Windows print command may output to stderr even on success
        if (stderr && !stderr.includes('is currently being printed') && !stderr.includes('is being printed')) {
          this.logger.warn(`Print command stderr: ${stderr}`);
        }
        
        this.logger.info(`ZPL sent to printer via system spooler: ${printerName}`, { stdout, stderr });
      } else if (platform === 'darwin') {
        // macOS: Use lpr command with raw option
        // CUPS handles the connection automatically (USB, Bluetooth, Network, etc.)
        const printCommand = `lpr -P "${printerName}" -o raw "${tempFilePath}"`;
        this.logger.info(`Executing macOS print command: ${printCommand}`);
        
        const { stdout, stderr } = await execAsync(printCommand, {
          timeout: 30000,
          maxBuffer: 10 * 1024 * 1024
        });
        
        if (stderr) {
          this.logger.warn(`Print command stderr: ${stderr}`);
        }
        
        this.logger.info(`ZPL sent to printer via CUPS: ${printerName}`, { stdout });
      } else {
        // Linux: Use lp command with raw option
        // CUPS handles the connection automatically (USB, Bluetooth, Network, etc.)
        const printCommand = `lp -d "${printerName}" -o raw "${tempFilePath}"`;
        this.logger.info(`Executing Linux print command: ${printCommand}`);
        
        const { stdout, stderr } = await execAsync(printCommand, {
          timeout: 30000,
          maxBuffer: 10 * 1024 * 1024
        });
        
        if (stderr) {
          this.logger.warn(`Print command stderr: ${stderr}`);
        }
        
        this.logger.info(`ZPL sent to printer via CUPS: ${printerName}`, { stdout });
      }
      
    } catch (error) {
      this.logger.error('Failed to send ZPL via system print spooler', {
        printerName,
        error: error.message,
        stack: error.stack,
        platform: process.platform
      });
      
      // Provide more helpful error message
      const errorMessage = error.message.includes('not found in system printer list')
        ? error.message
        : `Failed to print to printer "${printerName}" via system spooler: ${error.message}. Make sure the printer is installed and configured on this machine (${process.platform}). For USB printers on a different machine, use TCP/IP network printing instead.`;
      
      throw new Error(errorMessage);
    } finally {
      // Clean up temporary file
      if (tempFilePath) {
        try {
          await unlink(tempFilePath);
          this.logger.debug(`Cleaned up temporary file: ${tempFilePath}`);
        } catch (cleanupError) {
          this.logger.warn(`Failed to delete temporary file: ${tempFilePath}`, {
            error: cleanupError.message
          });
        }
      }
    }
  }

  /**
   * Send ZPL to printer via TCP socket
   * @private
   */
  async sendZPLViaTCP(ipAddress, port, zpl) {
    return new Promise((resolve, reject) => {
      const socket = new net.Socket();
      let connected = false;
      let dataSent = false;
      let resolved = false;

      const timeout = setTimeout(() => {
        if (!resolved && (!connected || !dataSent)) {
          resolved = true;
          socket.destroy();
          const errorMsg = !connected 
            ? `Connection timeout: Could not connect to printer at ${ipAddress}:${port}. Check that the printer is online and the IP address is correct.`
            : `Connection timeout: Connected to ${ipAddress}:${port} but data was not sent.`;
          reject(new Error(errorMsg));
        }
      }, 10000); // 10 second timeout

      socket.connect(port, ipAddress, () => {
        connected = true;
        this.logger.info(`Connected to printer ${ipAddress}:${port}`);
        
        // Send ZPL data
        socket.write(zpl, 'utf8', (err) => {
          if (err) {
            if (!resolved) {
              resolved = true;
              clearTimeout(timeout);
              socket.destroy();
              reject(new Error(`Failed to send ZPL: ${err.message}`));
            }
            return;
          }
          dataSent = true;
          this.logger.info(`ZPL data sent to ${ipAddress}:${port}`);
          
          // Close connection after sending
          socket.end();
        });
      });

      socket.on('error', (err) => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timeout);
          if (socket && !socket.destroyed) {
            socket.destroy();
          }
          reject(new Error(`Socket error: ${err.message}`));
        }
      });

      socket.on('close', () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timeout);
          if (connected && dataSent) {
            resolve();
          } else if (!connected) {
            reject(new Error(`Connection closed before data was sent`));
          } else {
            reject(new Error(`Connection closed before data was confirmed sent`));
          }
        }
      });
    });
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