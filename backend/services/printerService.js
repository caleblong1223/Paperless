/**
 * Printer Service
 * Handles printer communication, status monitoring, and print job management
 * Supports Zebra ZT410, network printers, and local printers
 */

import { manufacturingLogger } from '../middleware/logger.js';
import { PrinterError } from '../utils/printerErrors.js';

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
      
      return isOnline;
    } catch (error) {
      this.logger.error('Failed to check printer connectivity', { error: error.message, printerId });
      await this.updatePrinterStatus(printerId, 'error', error.message);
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
        retryCount: 0
      };

      this.printQueue.push(job);
      this.logger.info(`Print job added to queue: ${job.id}`, { jobId: job.id, type: job.type });
      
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
      
      // Update printer error count
      const printer = this.getPrinter(job.printerId);
      printer.errorCount++;
      printer.updatedAt = new Date().toISOString();
      this.printers.set(printer.id, printer);
      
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
   * Get print queue status
   */
  getPrintQueueStatus() {
    return {
      totalJobs: this.printQueue.length,
      pendingJobs: this.printQueue.filter(job => job.status === 'pending').length,
      printingJobs: this.printQueue.filter(job => job.status === 'printing').length,
      failedJobs: this.printQueue.filter(job => job.status === 'failed').length,
      isProcessing: this.isProcessing
    };
  }

  /**
   * Get print job by ID
   */
  getPrintJob(jobId) {
    // Check current queue
    const queuedJob = this.printQueue.find(job => job.id === jobId);
    if (queuedJob) return queuedJob;
    
    // In real implementation, this would check completed jobs in database
    return null;
  }

  /**
   * Cancel print job
   */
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
  getPrinterStatistics() {
    const printers = this.getAllPrinters();
    const queueStatus = this.getPrintQueueStatus();
    
    return {
      totalPrinters: printers.length,
      onlinePrinters: printers.filter(p => p.status === 'online').length,
      offlinePrinters: printers.filter(p => p.status === 'offline').length,
      errorPrinters: printers.filter(p => p.status === 'error').length,
      totalJobs: printers.reduce((sum, p) => sum + p.totalJobs, 0),
      successfulJobs: printers.reduce((sum, p) => sum + p.successfulJobs, 0),
      queueStatus
    };
  }
}

// Export singleton instance
export const printerService = new PrinterService();
export default printerService;