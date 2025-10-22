/**
 * Scheduled Export Service
 * Handles automated export generation and distribution
 * Task 18.2 - Automated Export Scheduling
 */

import cron from 'node-cron';
import exportService from './exportService.js';
import emailService from './emailService.js';
import { manufacturingLogger } from '../middleware/logger.js';

class ScheduledExportService {
  constructor() {
    this.logger = manufacturingLogger;
    this.jobs = new Map();
    this.exportHistory = [];
    this.isInitialized = false;
    
    // Default configuration
    this.config = {
      daily: {
        enabled: true,
        cronTime: '0 2 * * *', // 2 AM daily
        formats: ['csv', 'xlsx'],
        emailRecipients: [],
        includeMetrics: false
      },
      weekly: {
        enabled: true,
        cronTime: '0 0 * * 0', // Sunday midnight
        formats: ['xlsx', 'pdf'],
        emailRecipients: [],
        includeMetrics: true,
        includeCharts: true
      },
      monthly: {
        enabled: true,
        cronTime: '0 23 L * *', // Last day of month at 11 PM
        formats: ['xlsx', 'pdf'],
        emailRecipients: [],
        includeMetrics: true,
        includeCharts: true,
        comprehensive: true
      }
    };
  }

  /**
   * Initialize the scheduling service
   */
  async initialize() {
    try {
      this.logger.info('Initializing Scheduled Export Service...');
      
      // Start configured schedules
      if (this.config.daily.enabled) {
        this.scheduleDailyExport();
      }
      
      if (this.config.weekly.enabled) {
        this.scheduleWeeklyReport();
      }
      
      if (this.config.monthly.enabled) {
        this.scheduleMonthlyReport();
      }
      
      this.isInitialized = true;
      this.logger.info('Scheduled Export Service initialized successfully', {
        activeSchedules: Array.from(this.jobs.keys())
      });
      
    } catch (error) {
      this.logger.error('Failed to initialize Scheduled Export Service', {
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Schedule daily export (2 AM, previous day data)
   */
  scheduleDailyExport() {
    const job = cron.schedule(this.config.daily.cronTime, async () => {
      this.logger.info('Running scheduled daily export...');
      
      try {
        await this.runExport('daily', {
          dateFrom: this.getYesterday(),
          dateTo: this.getToday(),
          formats: this.config.daily.formats,
          includeMetrics: this.config.daily.includeMetrics,
          emailRecipients: this.config.daily.emailRecipients
        });
      } catch (error) {
        this.logger.error('Daily export failed', { error: error.message });
      }
    });
    
    this.jobs.set('daily', job);
    this.logger.info('Daily export scheduled', { 
      cronTime: this.config.daily.cronTime,
      formats: this.config.daily.formats
    });
  }

  /**
   * Schedule weekly report (Sunday midnight, last 7 days)
   */
  scheduleWeeklyReport() {
    const job = cron.schedule(this.config.weekly.cronTime, async () => {
      this.logger.info('Running scheduled weekly report...');
      
      try {
        await this.runExport('weekly', {
          dateFrom: this.getLastWeek(),
          dateTo: this.getToday(),
          formats: this.config.weekly.formats,
          includeMetrics: this.config.weekly.includeMetrics,
          includeCharts: this.config.weekly.includeCharts,
          emailRecipients: this.config.weekly.emailRecipients
        });
      } catch (error) {
        this.logger.error('Weekly report failed', { error: error.message });
      }
    });
    
    this.jobs.set('weekly', job);
    this.logger.info('Weekly report scheduled', { 
      cronTime: this.config.weekly.cronTime,
      formats: this.config.weekly.formats
    });
  }

  /**
   * Schedule monthly report (last day of month, full month)
   */
  scheduleMonthlyReport() {
    const job = cron.schedule(this.config.monthly.cronTime, async () => {
      this.logger.info('Running scheduled monthly report...');
      
      try {
        await this.runExport('monthly', {
          dateFrom: this.getStartOfMonth(),
          dateTo: this.getEndOfMonth(),
          formats: this.config.monthly.formats,
          includeMetrics: this.config.monthly.includeMetrics,
          includeCharts: this.config.monthly.includeCharts,
          comprehensive: this.config.monthly.comprehensive,
          emailRecipients: this.config.monthly.emailRecipients
        });
      } catch (error) {
        this.logger.error('Monthly report failed', { error: error.message });
      }
    });
    
    this.jobs.set('monthly', job);
    this.logger.info('Monthly report scheduled', { 
      cronTime: this.config.monthly.cronTime,
      formats: this.config.monthly.formats
    });
  }

  /**
   * Run export based on configuration
   */
  async runExport(type, config) {
    const startTime = new Date();
    const results = [];
    
    try {
      this.logger.info(`Starting ${type} export`, config);
      
      // Generate exports for each format
      for (const format of config.formats) {
        let result;
        
        if (config.comprehensive) {
          // Comprehensive report (all data)
          result = await exportService.exportComprehensiveReport({
            dateFrom: config.dateFrom,
            dateTo: config.dateTo
          }, {
            format: format.charAt(0).toUpperCase() + format.slice(1),
            includeMOData: true,
            includePanelData: true,
            includeMetrics: config.includeMetrics || false
          });
        } else if (format === 'pdf' && config.includeMetrics) {
          // PDF metrics report
          result = await exportService.exportProductionMetricsToPDF({
            dateFrom: config.dateFrom,
            dateTo: config.dateTo
          }, {
            includeCharts: config.includeCharts || false,
            includeRecommendations: true,
            includeDetailedMetrics: true
          });
        } else if (format === 'csv') {
          // CSV panel export
          result = await exportService.exportPanelsToCSV({
            dateFrom: config.dateFrom,
            dateTo: config.dateTo
          });
        } else {
          // Default comprehensive report
          result = await exportService.exportComprehensiveReport({
            dateFrom: config.dateFrom,
            dateTo: config.dateTo
          }, { format: format.charAt(0).toUpperCase() + format.slice(1) });
        }
        
        results.push(result);
      }
      
      const endTime = new Date();
      const duration = endTime - startTime;
      
      // Log to history
      const historyEntry = {
        type,
        results,
        config,
        timestamp: endTime,
        duration,
        success: true
      };
      
      this.exportHistory.push(historyEntry);
      
      // Keep only last 100 exports in memory
      if (this.exportHistory.length > 100) {
        this.exportHistory.shift();
      }
      
      this.logger.info(`${type} export completed successfully`, {
        fileCount: results.length,
        duration: `${duration}ms`
      });
      
      // Send email notification
      if (config.emailRecipients && config.emailRecipients.length > 0) {
        await this.sendNotification(type, results, config.emailRecipients);
      }
      
      return { success: true, results, historyEntry };
      
    } catch (error) {
      this.logger.error(`${type} export failed`, {
        error: error.message,
        config
      });
      
      // Log failure to history
      this.exportHistory.push({
        type,
        config,
        timestamp: new Date(),
        success: false,
        error: error.message
      });
      
      // Send error notification
      if (config.emailRecipients && config.emailRecipients.length > 0) {
        await this.sendErrorNotification(type, error, config.emailRecipients);
      }
      
      throw error;
    }
  }

  /**
   * Send email notification for successful export
   */
  async sendNotification(type, results, recipients) {
    try {
      const typeName = type.charAt(0).toUpperCase() + type.slice(1);
      
      const fileList = results
        .map(r => `- ${r.filename} (${r.recordCount || 0} records, ${r.format})`)
        .join('\n');
      
      const emailBody = `
${typeName} Export Completed Successfully

The scheduled ${type} export has been generated.

Files Generated:
${fileList}

Generated: ${new Date().toLocaleString()}

You can find these files in the exports directory.

---
Solar Panel Manufacturing System
Automated Export Service
      `.trim();
      
      await emailService.sendEmail({
        to: recipients,
        subject: `${typeName} Export Complete - ${new Date().toLocaleDateString()}`,
        text: emailBody,
        attachments: results.map(r => ({
          filename: r.filename,
          path: r.filepath
        }))
      });
      
      this.logger.info('Export notification sent', {
        type,
        recipients: recipients.length,
        fileCount: results.length
      });
      
    } catch (error) {
      this.logger.error('Failed to send export notification', {
        error: error.message,
        type
      });
      // Don't throw - notification failure shouldn't fail the export
    }
  }

  /**
   * Send error notification
   */
  async sendErrorNotification(type, error, recipients) {
    try {
      const typeName = type.charAt(0).toUpperCase() + type.slice(1);
      
      const emailBody = `
${typeName} Export Failed

The scheduled ${type} export encountered an error.

Error: ${error.message}

Timestamp: ${new Date().toLocaleString()}

Please check the logs for more details and retry if necessary.

---
Solar Panel Manufacturing System
Automated Export Service
      `.trim();
      
      await emailService.sendEmail({
        to: recipients,
        subject: `⚠️ ${typeName} Export Failed - ${new Date().toLocaleDateString()}`,
        text: emailBody
      });
      
    } catch (emailError) {
      this.logger.error('Failed to send error notification', {
        error: emailError.message
      });
    }
  }

  /**
   * Update schedule configuration
   */
  updateSchedule(type, config) {
    if (!['daily', 'weekly', 'monthly'].includes(type)) {
      throw new Error(`Invalid schedule type: ${type}`);
    }
    
    // Stop existing schedule
    this.stopSchedule(type);
    
    // Update configuration
    this.config[type] = { ...this.config[type], ...config };
    
    // Restart if enabled
    if (this.config[type].enabled) {
      if (type === 'daily') {
        this.scheduleDailyExport();
      } else if (type === 'weekly') {
        this.scheduleWeeklyReport();
      } else if (type === 'monthly') {
        this.scheduleMonthlyReport();
      }
    }
    
    this.logger.info('Schedule updated', { type, config: this.config[type] });
    
    return { success: true, schedule: this.config[type] };
  }

  /**
   * Stop a specific schedule
   */
  stopSchedule(type) {
    const job = this.jobs.get(type);
    
    if (job) {
      job.stop();
      this.jobs.delete(type);
      this.logger.info('Schedule stopped', { type });
      return { success: true, message: `${type} schedule stopped` };
    }
    
    return { success: false, message: `No ${type} schedule found` };
  }

  /**
   * Stop all schedules
   */
  stopAll() {
    this.jobs.forEach((job, type) => {
      job.stop();
      this.logger.info('Schedule stopped', { type });
    });
    
    this.jobs.clear();
    this.logger.info('All schedules stopped');
    
    return { success: true, message: 'All schedules stopped' };
  }

  /**
   * Get schedule status
   */
  getStatus() {
    const schedules = {};
    
    ['daily', 'weekly', 'monthly'].forEach(type => {
      schedules[type] = {
        ...this.config[type],
        isActive: this.jobs.has(type)
      };
    });
    
    return {
      schedules,
      activeJobCount: this.jobs.size,
      lastExports: this.exportHistory.slice(-5).reverse()
    };
  }

  /**
   * Get export history
   */
  getHistory(limit = 10) {
    return this.exportHistory
      .slice(-limit)
      .reverse()
      .map(entry => ({
        type: entry.type,
        timestamp: entry.timestamp,
        success: entry.success,
        fileCount: entry.results?.length || 0,
        duration: entry.duration,
        error: entry.error
      }));
  }

  /**
   * Test run a schedule immediately
   */
  async testRun(type) {
    if (!['daily', 'weekly', 'monthly'].includes(type)) {
      throw new Error(`Invalid schedule type: ${type}`);
    }
    
    this.logger.info(`Running test export for ${type} schedule...`);
    
    let config;
    
    if (type === 'daily') {
      config = {
        dateFrom: this.getYesterday(),
        dateTo: this.getToday(),
        formats: this.config.daily.formats,
        includeMetrics: this.config.daily.includeMetrics,
        emailRecipients: this.config.daily.emailRecipients
      };
    } else if (type === 'weekly') {
      config = {
        dateFrom: this.getLastWeek(),
        dateTo: this.getToday(),
        formats: this.config.weekly.formats,
        includeMetrics: this.config.weekly.includeMetrics,
        includeCharts: this.config.weekly.includeCharts,
        emailRecipients: this.config.weekly.emailRecipients
      };
    } else if (type === 'monthly') {
      config = {
        dateFrom: this.getStartOfMonth(),
        dateTo: this.getEndOfMonth(),
        formats: this.config.monthly.formats,
        includeMetrics: this.config.monthly.includeMetrics,
        includeCharts: this.config.monthly.includeCharts,
        comprehensive: this.config.monthly.comprehensive,
        emailRecipients: this.config.monthly.emailRecipients
      };
    }
    
    return await this.runExport(`${type}-test`, config);
  }

  /**
   * Update email recipients for a schedule type
   */
  updateRecipients(type, recipients) {
    if (!['daily', 'weekly', 'monthly'].includes(type)) {
      throw new Error(`Invalid schedule type: ${type}`);
    }
    
    if (!Array.isArray(recipients)) {
      throw new Error('Recipients must be an array');
    }
    
    this.config[type].emailRecipients = recipients;
    
    this.logger.info('Recipients updated', {
      type,
      recipientCount: recipients.length
    });
    
    return { success: true, recipients };
  }

  /**
   * Get configuration for a schedule type
   */
  getScheduleConfig(type) {
    if (!['daily', 'weekly', 'monthly'].includes(type)) {
      throw new Error(`Invalid schedule type: ${type}`);
    }
    
    return {
      ...this.config[type],
      isActive: this.jobs.has(type)
    };
  }

  // Date helper methods
  getYesterday() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  }

  getToday() {
    return new Date().toISOString().split('T')[0];
  }

  getLastWeek() {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().split('T')[0];
  }

  getStartOfMonth() {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split('T')[0];
  }

  getEndOfMonth() {
    const d = new Date();
    d.setMonth(d.getMonth() + 1, 0);
    return d.toISOString().split('T')[0];
  }

  /**
   * Validate cron time format
   */
  validateCronTime(cronTime) {
    return cron.validate(cronTime);
  }
}

export default new ScheduledExportService();

