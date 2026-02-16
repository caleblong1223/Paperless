/**
 * Printer Management Service
 * Handles CRUD operations for printer configurations, status monitoring, and maintenance
 */

import { manufacturingLogger } from '../middleware/logger.js';
import dbManager from '../config/database.js';
import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';

const logger = manufacturingLogger;

export class PrinterManagementService {
  constructor() {
    this.logger = logger;
  }

  /**
   * Get all printer types
   */
  async getPrinterTypes() {
    try {
      const result = await dbManager.query(`
        SELECT id, name, description, supported_formats, default_port, connection_type, created_at
        FROM printer_types
        ORDER BY name
      `);
      
      this.logger.debug('Retrieved printer types', {
        count: result.rows.length,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: result.rows
      };
    } catch (error) {
      this.logger.error('Failed to get printer types', {
        error: error.message,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Get all printer configurations with status
   */
  async getPrinterConfigurations(filters = {}) {
    try {
      let query = `
        SELECT 
          pc.id, pc.name, pc.description, pc.ip_address, pc.port, pc.connection_string,
          pc.connection_timeout, pc.retry_attempts, pc.retry_delay, pc.is_active, pc.is_default,
          pc.location, pc.department, pc.created_at, pc.updated_at,
          pt.name as printer_type_name, pt.connection_type, pt.supported_formats,
          ps.status, ps.last_heartbeat, ps.error_message, ps.jobs_in_queue, ps.total_jobs_printed,
          ps.last_job_completed, ps.uptime_seconds,
          u.username as created_by_username
        FROM printer_configurations pc
        LEFT JOIN printer_types pt ON pc.printer_type_id = pt.id
        LEFT JOIN printer_status ps ON pc.id = ps.printer_config_id
        LEFT JOIN users u ON pc.created_by = u.id
        WHERE 1=1
      `;
      
      const params = [];
      let paramCount = 0;
      
      if (filters.printer_type_id) {
        paramCount++;
        query += ` AND pc.printer_type_id = $${paramCount}`;
        params.push(filters.printer_type_id);
      }
      
      if (filters.is_active !== undefined) {
        paramCount++;
        query += ` AND pc.is_active = $${paramCount}`;
        params.push(filters.is_active);
      }
      
      if (filters.status) {
        paramCount++;
        query += ` AND ps.status = $${paramCount}`;
        params.push(filters.status);
      }
      
      if (filters.location) {
        paramCount++;
        query += ` AND pc.location ILIKE $${paramCount}`;
        params.push(`%${filters.location}%`);
      }
      
      if (filters.department) {
        paramCount++;
        query += ` AND pc.department = $${paramCount}`;
        params.push(filters.department);
      }
      
      query += ` ORDER BY pc.name`;
      
      const result = await dbManager.query(query, params);
      
      this.logger.debug('Retrieved printer configurations', {
        count: result.rows.length,
        filters,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: result.rows
      };
    } catch (error) {
      this.logger.error('Failed to get printer configurations', {
        error: error.message,
        filters,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Get printer configuration by ID with full details
   */
  async getPrinterConfigurationById(configId) {
    try {
      // Get configuration details
      const configResult = await dbManager.query(`
        SELECT 
          pc.id, pc.name, pc.description, pc.ip_address, pc.port, pc.connection_string,
          pc.connection_timeout, pc.retry_attempts, pc.retry_delay, pc.is_active, pc.is_default,
          pc.location, pc.department, pc.created_at, pc.updated_at,
          pt.name as printer_type_name, pt.connection_type, pt.supported_formats,
          u.username as created_by_username
        FROM printer_configurations pc
        LEFT JOIN printer_types pt ON pc.printer_type_id = pt.id
        LEFT JOIN users u ON pc.created_by = u.id
        WHERE pc.id = $1
      `, [configId]);
      
      if (configResult.rows.length === 0) {
        return {
          success: false,
          error: 'Printer configuration not found'
        };
      }
      
      const config = configResult.rows[0];
      
      // Get current status
      const statusResult = await dbManager.query(`
        SELECT status, last_heartbeat, error_message, jobs_in_queue, 
               total_jobs_printed, last_job_completed, uptime_seconds, updated_at
        FROM printer_status
        WHERE printer_config_id = $1
        ORDER BY updated_at DESC
        LIMIT 1
      `, [configId]);
      
      // Get capabilities
      const capabilitiesResult = await dbManager.query(`
        SELECT max_width_mm, max_height_mm, supported_resolutions, supported_colors,
               supported_materials, max_speed_mm_per_sec, memory_mb, firmware_version, last_updated
        FROM printer_capabilities
        WHERE printer_config_id = $1
      `, [configId]);
      
      // Get recent alerts
      const alertsResult = await dbManager.query(`
        SELECT id, alert_type, severity, title, message, is_resolved, created_at
        FROM printer_alerts
        WHERE printer_config_id = $1
        ORDER BY created_at DESC
        LIMIT 10
      `, [configId]);
      
      // Get recent maintenance
      const maintenanceResult = await dbManager.query(`
        SELECT id, maintenance_type, description, performed_at, next_maintenance_due, notes, cost
        FROM printer_maintenance
        WHERE printer_config_id = $1
        ORDER BY performed_at DESC
        LIMIT 5
      `, [configId]);
      
      config.current_status = statusResult.rows[0] || null;
      config.capabilities = capabilitiesResult.rows[0] || null;
      config.recent_alerts = alertsResult.rows;
      config.recent_maintenance = maintenanceResult.rows;
      
      this.logger.debug('Retrieved printer configuration details', {
        configId,
        hasStatus: !!config.current_status,
        hasCapabilities: !!config.capabilities,
        alertCount: config.recent_alerts.length,
        maintenanceCount: config.recent_maintenance.length,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: config
      };
    } catch (error) {
      this.logger.error('Failed to get printer configuration by ID', {
        error: error.message,
        configId,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Create new printer configuration
   */
  async createPrinterConfiguration(configData, userId) {
    try {
      const {
        name, description, printer_type_id, ip_address, port, connection_string,
        connection_timeout, retry_attempts, retry_delay, is_default, location, department,
        capabilities
      } = configData;
      
      // Start transaction
      await dbManager.query('BEGIN');
      
      try {
        // Create printer configuration
        const configResult = await dbManager.query(`
          INSERT INTO printer_configurations (
            name, description, printer_type_id, ip_address, port, connection_string,
            connection_timeout, retry_attempts, retry_delay, is_default, location, department, created_by
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          RETURNING id, name, description, ip_address, port, is_active, is_default,
                    location, department, created_at, updated_at
        `, [name, description, printer_type_id, ip_address, port, connection_string,
            connection_timeout || 5000, retry_attempts || 3, retry_delay || 1000,
            is_default || false, location, department, userId]);
        
        const config = configResult.rows[0];
        
        // Create initial status
        await dbManager.query(`
          INSERT INTO printer_status (printer_config_id, status, last_heartbeat, jobs_in_queue, total_jobs_printed)
          VALUES ($1, $2, CURRENT_TIMESTAMP, 0, 0)
        `, [config.id, 'UNKNOWN']);
        
        // Create capabilities if provided
        if (capabilities) {
          await dbManager.query(`
            INSERT INTO printer_capabilities (
              printer_config_id, max_width_mm, max_height_mm, supported_resolutions,
              supported_colors, supported_materials, max_speed_mm_per_sec, memory_mb, firmware_version
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          `, [
            config.id, capabilities.max_width_mm, capabilities.max_height_mm,
            JSON.stringify(capabilities.supported_resolutions || []),
            JSON.stringify(capabilities.supported_colors || []),
            JSON.stringify(capabilities.supported_materials || []),
            capabilities.max_speed_mm_per_sec, capabilities.memory_mb, capabilities.firmware_version
          ]);
        }
        
        await dbManager.query('COMMIT');
        
        this.logger.info('Created printer configuration', {
          configId: config.id,
          name: config.name,
          printerTypeId: printer_type_id,
          ipAddress: ip_address,
          userId,
          category: 'printer_management'
        });
        
        return {
          success: true,
          data: config
        };
        
      } catch (error) {
        await dbManager.query('ROLLBACK');
        throw error;
      }
      
    } catch (error) {
      this.logger.error('Failed to create printer configuration', {
        error: error.message,
        configData,
        userId,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Update printer configuration
   */
  async updatePrinterConfiguration(configId, updateData, userId) {
    try {
      const {
        name, description, ip_address, port, connection_string, connection_timeout,
        retry_attempts, retry_delay, is_active, is_default, location, department
      } = updateData;
      
      const result = await dbManager.query(`
        UPDATE printer_configurations
        SET name = COALESCE($1, name),
            description = COALESCE($2, description),
            ip_address = COALESCE($3, ip_address),
            port = COALESCE($4, port),
            connection_string = COALESCE($5, connection_string),
            connection_timeout = COALESCE($6, connection_timeout),
            retry_attempts = COALESCE($7, retry_attempts),
            retry_delay = COALESCE($8, retry_delay),
            is_active = COALESCE($9, is_active),
            is_default = COALESCE($10, is_default),
            location = COALESCE($11, location),
            department = COALESCE($12, department),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $13
        RETURNING id, name, description, ip_address, port, is_active, is_default,
                  location, department, created_at, updated_at
      `, [name, description, ip_address, port, connection_string, connection_timeout,
          retry_attempts, retry_delay, is_active, is_default, location, department, configId]);
      
      if (result.rows.length === 0) {
        return {
          success: false,
          error: 'Printer configuration not found'
        };
      }
      
      this.logger.info('Updated printer configuration', {
        configId,
        updateData,
        userId,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: result.rows[0]
      };
    } catch (error) {
      this.logger.error('Failed to update printer configuration', {
        error: error.message,
        configId,
        updateData,
        userId,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Update printer status
   */
  async updatePrinterStatus(configId, statusData) {
    try {
      const {
        status, error_message, jobs_in_queue, total_jobs_printed,
        last_job_completed, uptime_seconds
      } = statusData;
      
      const result = await dbManager.query(`
        UPDATE printer_status
        SET status = COALESCE($1, status),
            error_message = COALESCE($2, error_message),
            jobs_in_queue = COALESCE($3, jobs_in_queue),
            total_jobs_printed = COALESCE($4, total_jobs_printed),
            last_job_completed = COALESCE($5, last_job_completed),
            uptime_seconds = COALESCE($6, uptime_seconds),
            last_heartbeat = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE printer_config_id = $7
        RETURNING id, status, last_heartbeat, error_message, jobs_in_queue,
                  total_jobs_printed, last_job_completed, uptime_seconds, updated_at
      `, [status, error_message, jobs_in_queue, total_jobs_printed,
          last_job_completed, uptime_seconds, configId]);
      
      if (result.rows.length === 0) {
        // Create new status record if it doesn't exist
        const newResult = await dbManager.query(`
          INSERT INTO printer_status (
            printer_config_id, status, error_message, jobs_in_queue,
            total_jobs_printed, last_job_completed, uptime_seconds
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          RETURNING id, status, last_heartbeat, error_message, jobs_in_queue,
                    total_jobs_printed, last_job_completed, uptime_seconds, updated_at
        `, [configId, status, error_message, jobs_in_queue || 0,
            total_jobs_printed || 0, last_job_completed, uptime_seconds || 0]);
        
        return {
          success: true,
          data: newResult.rows[0]
        };
      }
      
      this.logger.debug('Updated printer status', {
        configId,
        status,
        jobsInQueue: jobs_in_queue,
        totalJobsPrinted: total_jobs_printed,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: result.rows[0]
      };
    } catch (error) {
      this.logger.error('Failed to update printer status', {
        error: error.message,
        configId,
        statusData,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Create printer alert
   */
  async createPrinterAlert(configId, alertData) {
    try {
      const {
        alert_type, severity, title, message
      } = alertData;
      
      const result = await dbManager.query(`
        INSERT INTO printer_alerts (printer_config_id, alert_type, severity, title, message)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, alert_type, severity, title, message, is_resolved, created_at
      `, [configId, alert_type, severity, title, message]);
      
      this.logger.info('Created printer alert', {
        configId,
        alertId: result.rows[0].id,
        alertType: alert_type,
        severity,
        title,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: result.rows[0]
      };
    } catch (error) {
      this.logger.error('Failed to create printer alert', {
        error: error.message,
        configId,
        alertData,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Resolve printer alert
   */
  async resolvePrinterAlert(alertId, userId) {
    try {
      const result = await dbManager.query(`
        UPDATE printer_alerts
        SET is_resolved = true, resolved_by = $1, resolved_at = CURRENT_TIMESTAMP
        WHERE id = $2
        RETURNING id, alert_type, severity, title, message, is_resolved, resolved_at
      `, [userId, alertId]);
      
      if (result.rows.length === 0) {
        return {
          success: false,
          error: 'Alert not found'
        };
      }
      
      this.logger.info('Resolved printer alert', {
        alertId,
        userId,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: result.rows[0]
      };
    } catch (error) {
      this.logger.error('Failed to resolve printer alert', {
        error: error.message,
        alertId,
        userId,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Get printer usage statistics
   */
  async getPrinterUsageStats(configId, dateRange = {}) {
    try {
      let query = `
        SELECT date, total_jobs, successful_jobs, failed_jobs, total_pages, total_labels,
               avg_job_time_seconds, peak_usage_hour, downtime_minutes
        FROM printer_usage_stats
        WHERE printer_config_id = $1
      `;
      
      const params = [configId];
      let paramCount = 1;
      
      if (dateRange.start_date) {
        paramCount++;
        query += ` AND date >= $${paramCount}`;
        params.push(dateRange.start_date);
      }
      
      if (dateRange.end_date) {
        paramCount++;
        query += ` AND date <= $${paramCount}`;
        params.push(dateRange.end_date);
      }
      
      query += ` ORDER BY date DESC LIMIT 30`;
      
      const result = await dbManager.query(query, params);
      
      this.logger.debug('Retrieved printer usage stats', {
        configId,
        recordCount: result.rows.length,
        dateRange,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: result.rows
      };
    } catch (error) {
      this.logger.error('Failed to get printer usage stats', {
        error: error.message,
        configId,
        dateRange,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Delete printer configuration
   */
  async deletePrinterConfiguration(configId) {
    try {
      // Check if printer is in use
      const usageResult = await dbManager.query(`
        SELECT COUNT(*) as count
        FROM label_print_jobs
        WHERE printer_id = $1
      `, [configId]);
      
      if (parseInt(usageResult.rows[0].count) > 0) {
        return {
          success: false,
          error: 'Cannot delete printer that has been used in print jobs'
        };
      }
      
      // Delete printer configuration (cascade will handle related records)
      const result = await dbManager.query(`
        DELETE FROM printer_configurations
        WHERE id = $1
        RETURNING id, name
      `, [configId]);
      
      if (result.rows.length === 0) {
        return {
          success: false,
          error: 'Printer configuration not found'
        };
      }
      
      this.logger.info('Deleted printer configuration', {
        configId,
        printerName: result.rows[0].name,
        category: 'printer_management'
      });
      
      return {
        success: true,
        data: result.rows[0]
      };
    } catch (error) {
      this.logger.error('Failed to delete printer configuration', {
        error: error.message,
        configId,
        category: 'printer_management'
      });
      throw error;
    }
  }

  /**
   * Test printer connectivity
   */
  async testPrinterConnectivity(configId) {
    const startTime = Date.now();
    let printServerUrl; // Declare outside try block for error logging
    let printServerPrinterId; // Declare outside try block for error logging
    try {
      // Get printer configuration
      const configResult = await dbManager.query(`
        SELECT pc.name, pc.ip_address, pc.port, pc.connection_timeout, pt.name as printer_type
        FROM printer_configurations pc
        LEFT JOIN printer_types pt ON pc.printer_type_id = pt.id
        WHERE pc.id = $1
      `, [configId]);

      // Map database IDs to print server identifiers
      const printerIdMap = {
        7: 'packout-printer',
        8: 'packout-label-printer',
        9: 'office-printer'
      };

      printServerPrinterId = printerIdMap[configId] || configId.toString();

      if (configResult.rows.length === 0) {
        return {
          success: false,
          error: 'Printer configuration not found'
        };
      }

      const config = configResult.rows[0];

      // Get print server URL from system settings
      printServerUrl = 'http://localhost:4177'; // Default fallback

      try {
        const settingsResult = await dbManager.query(`
          SELECT config_value_json
          FROM system_configurations
          WHERE config_key = 'print.settings'
            AND scope = 'GLOBAL'
            AND is_active = true
        `);

        if (settingsResult.rows.length > 0) {
          const settings = settingsResult.rows[0].config_value_json;
          printServerUrl = settings.primaryPrintServer || settings.fallbackPrintServer || printServerUrl;
        }
      } catch (settingsError) {
        this.logger.warn('Could not load print server settings, using default', { error: settingsError.message });
      }
      if (!printServerUrl || !printServerUrl.startsWith('http')) {
        throw new Error(`Invalid print server URL: ${printServerUrl}`);
      }

      // Create a minimal test ZPL for connectivity testing
      const testZPL = '^XA^FO50,50^A0N,20,20^FDTEST^FS^XZ';
      const testJobId = `test-${configId}-${Date.now()}`;

      // Make HTTP request to print server
      const requestData = {
        zpl: testZPL,
        printer: printServerPrinterId, // Use mapped printer identifier
        copies: 1,
        jobId: testJobId
      };

      // Final safety check for printServerUrl
      if (!printServerUrl || typeof printServerUrl !== 'string') {
        throw new Error(`Print server URL is not properly configured: ${printServerUrl}`);
      }


      const response = await axios.post(`${printServerUrl}/print`, requestData, {
        timeout: 10000, // 10 second timeout
        headers: {
          'Content-Type': 'application/json'
        }
      });

      const responseTime = Date.now() - startTime;
      const isReachable = response.status === 200;

      const testResult = {
        configId,
        printerName: config.name,
        ipAddress: config.ip_address,
        port: config.port,
        printerType: config.printer_type,
        isReachable,
        responseTime,
        lastTested: new Date().toISOString(),
        printServerUrl
      };

      // Update status based on test result
      await this.updatePrinterStatus(configId, {
        status: isReachable ? 'ONLINE' : 'OFFLINE',
        error_message: isReachable ? null : 'Print server connection failed'
      });

      this.logger.info('Tested printer connectivity via print server', {
        configId,
        printerName: config.name,
        printServerPrinterId,
        isReachable,
        responseTime,
        printServerUrl,
        status: response.status,
        category: 'printer_management'
      });

      return {
        success: true,
        data: testResult
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;

      this.logger.error('Failed to test printer connectivity', {
        error: error.message,
        configId,
        responseTime,
        status: error.response?.status,
        statusText: error.response?.statusText,
        responseData: error.response?.data,
        printServerUrl,
        printServerPrinterId,
        category: 'printer_management'
      });

      // Update status to offline on error
      await this.updatePrinterStatus(configId, {
        status: 'OFFLINE',
        error_message: `Connection test failed: ${error.message}`
      });

      return {
        success: false,
        error: error.message,
        data: {
          configId,
          isReachable: false,
          responseTime,
          lastTested: new Date().toISOString(),
          error: error.message
        }
      };
    }
  }
}

export const printerManagementService = new PrinterManagementService();
