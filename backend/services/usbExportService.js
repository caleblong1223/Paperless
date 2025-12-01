/**
 * USB Export Service
 * Handles data export to USB devices in various formats (CSV, JSON, SQL)
 */

import fs from 'fs/promises';
import path from 'path';
import csv from 'csv-writer';
import offlineOperationsService from './offlineOperationsService.js';
import syncEngineService from './syncEngineService.js';
import exportService from './exportService.js';
import exportValidationService from './exportValidationService.js';

const resolvedDirname = path.resolve(process.cwd(), 'backend/services');

class USBExportService {
  constructor() {
    this.isInitialized = false;
    this.exportFormats = {
      CSV: 'csv',
      JSON: 'json',
      SQL: 'sql',
      EXCEL: 'xlsx',
      PDF: 'pdf'
    };
    this.exportTypes = {
      PANELS: 'panels',
      OPERATIONS: 'operations',
      INSPECTIONS: 'inspections',
      SYNC_QUEUE: 'sync_queue',
      STATION_STATS: 'station_stats',
      ALL_DATA: 'all_data'
    };
    this.defaultExportPath = path.join(resolvedDirname, '../../exports');
    this.usbMountPath = '/media/usb'; // Common USB mount path on Linux
    this.maxFileSize = 100 * 1024 * 1024; // 100MB max file size
  }

  /**
   * Initialize the USB Export Service
   */
  async initialize() {
    try {
      console.log('🔧 Initializing USB Export Service...');
      
      // Ensure export directory exists
      await this.ensureExportDirectory();
      
      // Ensure required services are initialized
      if (!offlineOperationsService.isInitialized) {
        await offlineOperationsService.initialize();
      }
      
      if (!syncEngineService.isInitialized) {
        await syncEngineService.initialize();
      }
      
      this.isInitialized = true;
      console.log('✅ USB Export Service initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize USB Export Service:', error);
      throw error;
    }
  }

  /**
   * Ensure export directory exists
   */
  async ensureExportDirectory() {
    try {
      await fs.mkdir(this.defaultExportPath, { recursive: true });
    } catch (error) {
      console.error('Failed to create export directory:', error);
      throw error;
    }
  }

  /**
   * Detect available USB devices
   */
  async detectUSBDevices() {
    try {
      const devices = [];
      
      // Check common USB mount points
      const usbPaths = [
        '/media/usb',
        '/mnt/usb',
        '/media/*/usb*',
        '/mnt/usb*'
      ];

      for (const usbPath of usbPaths) {
        try {
          const stats = await fs.stat(usbPath);
          if (stats.isDirectory()) {
            const deviceInfo = await this.getDeviceInfo(usbPath);
            if (deviceInfo) {
              devices.push({
                path: usbPath,
                ...deviceInfo,
                available: true
              });
            }
          }
        } catch (error) {
          // Path doesn't exist or not accessible
          continue;
        }
      }

      return devices;
    } catch (error) {
      console.error('Failed to detect USB devices:', error);
      return [];
    }
  }

  /**
   * Get device information
   */
  async getDeviceInfo(devicePath) {
    try {
      const stats = await fs.stat(devicePath);
      const freeSpace = await this.getFreeSpace(devicePath);
      
      return {
        name: path.basename(devicePath),
        totalSpace: stats.size || 0,
        freeSpace: freeSpace,
        mountPoint: devicePath,
        lastModified: stats.mtime
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Get free space on device
   */
  async getFreeSpace(devicePath) {
    try {
      // This is a simplified implementation
      // In a real system, you'd use platform-specific commands
      return 1024 * 1024 * 1024; // 1GB placeholder
    } catch (error) {
      return 0;
    }
  }

  /**
   * Export data to USB device
   */
  async exportToUSB(exportOptions) {
    if (!this.isInitialized) {
      throw new Error('USB Export service not initialized');
    }

    const {
      devicePath,
      exportType,
      format,
      dateRange,
      includeMetadata = true,
      compression = false
    } = exportOptions;

    try {
      // Validate device path
      await this.validateDevicePath(devicePath);

      // Generate export data
      const exportData = await this.generateExportData(exportType, dateRange);

      // Create filename
      const filename = this.generateFilename(exportType, format, dateRange);

      // Export based on format
      let exportResult;
      switch (format.toLowerCase()) {
        case 'csv':
          exportResult = await this.exportToCSV(exportData, devicePath, filename);
          break;
        case 'json':
          exportResult = await this.exportToJSON(exportData, devicePath, filename, includeMetadata);
          break;
        case 'sql':
          exportResult = await this.exportToSQL(exportData, devicePath, filename);
          break;
        case 'xlsx':
        case 'excel':
          exportResult = await this.exportToExcelReport(devicePath, filename, exportType, dateRange);
          break;
        case 'pdf':
          exportResult = await this.exportToPDFReport(devicePath, filename, exportType, dateRange);
          break;
        default:
          throw new Error(`Unsupported export format: ${format}`);
      }

      // Add compression if requested
      if (compression) {
        exportResult = await this.compressExport(exportResult);
      }

      const validation = this.validateExportPayload(format, exportType, exportData, exportResult.meta);

      return {
        success: true,
        filePath: exportResult.filePath,
        fileName: exportResult.fileName,
        fileSize: exportResult.fileSize,
        recordCount: exportResult.recordCount,
        exportType,
        format,
        timestamp: new Date().toISOString(),
        validation
      };

    } catch (error) {
      console.error('USB export failed:', error);
      throw error;
    }
  }

  /**
   * Validate device path
   */
  async validateDevicePath(devicePath) {
    try {
      const stats = await fs.stat(devicePath);
      if (!stats.isDirectory()) {
        throw new Error('Device path is not a directory');
      }

      // Check write permissions
      await fs.access(devicePath, fs.constants.W_OK);
      
      return true;
    } catch (error) {
      throw new Error(`Invalid device path: ${error.message}`);
    }
  }

  /**
   * Generate export data based on type
   */
  async generateExportData(exportType, dateRange) {
    try {
      switch (exportType) {
        case this.exportTypes.PANELS:
          return await this.getPanelsData(dateRange);
        case this.exportTypes.OPERATIONS:
          return await this.getOperationsData(dateRange);
        case this.exportTypes.INSPECTIONS:
          return await this.getInspectionsData(dateRange);
        case this.exportTypes.SYNC_QUEUE:
          return await this.getSyncQueueData();
        case this.exportTypes.STATION_STATS:
          return await this.getStationStatsData(dateRange);
        case this.exportTypes.ALL_DATA:
          return await this.getAllData(dateRange);
        default:
          throw new Error(`Unsupported export type: ${exportType}`);
      }
    } catch (error) {
      console.error('Failed to generate export data:', error);
      throw error;
    }
  }

  /**
   * Get panels data
   */
  async getPanelsData(dateRange) {
    // This would typically query the offline database
    // For now, return sample data structure
    return {
      type: 'panels',
      data: [
        {
          id: 1,
          barcode: 'CRS25WB14400001',
          panel_type: '144',
          line_number: 2,
          status: 'station_3_complete',
          created_at: new Date().toISOString(),
          completed_at: new Date().toISOString()
        }
      ],
      metadata: {
        totalRecords: 1,
        dateRange: dateRange,
        exportedAt: new Date().toISOString()
      }
    };
  }

  /**
   * Get operations data
   */
  async getOperationsData(dateRange) {
    return {
      type: 'operations',
      data: [
        {
          id: 1,
          panel_id: 1,
          operation_type: 'potting_gel',
          result: 'pass',
          timestamp: new Date().toISOString(),
          operator_id: 'system'
        }
      ],
      metadata: {
        totalRecords: 1,
        dateRange: dateRange,
        exportedAt: new Date().toISOString()
      }
    };
  }

  /**
   * Get inspections data
   */
  async getInspectionsData(dateRange) {
    return {
      type: 'inspections',
      data: [
        {
          id: 1,
          panel_id: 1,
          station_id: 3,
          result: 'pass',
          criteria_data: {},
          timestamp: new Date().toISOString()
        }
      ],
      metadata: {
        totalRecords: 1,
        dateRange: dateRange,
        exportedAt: new Date().toISOString()
      }
    };
  }

  /**
   * Get sync queue data
   */
  async getSyncQueueData() {
    const syncStatus = syncEngineService.getSyncStatus();
    return {
      type: 'sync_queue',
      data: {
        pendingOperations: syncStatus.pendingOperations || [],
        syncStats: syncStatus.syncStats || {},
        networkStatus: syncStatus.networkMonitor || {}
      },
      metadata: {
        exportedAt: new Date().toISOString()
      }
    };
  }

  /**
   * Get station stats data
   */
  async getStationStatsData(dateRange) {
    return {
      type: 'station_stats',
      data: {
        period: dateRange || 'today',
        summary: {
          totalOperations: 45,
          passRate: 95.2,
          averageProcessingTime: 18.5
        },
        operations: {},
        performance: {}
      },
      metadata: {
        exportedAt: new Date().toISOString()
      }
    };
  }

  /**
   * Get all data
   */
  async getAllData(dateRange) {
    const [panels, operations, inspections, syncQueue, stats] = await Promise.all([
      this.getPanelsData(dateRange),
      this.getOperationsData(dateRange),
      this.getInspectionsData(dateRange),
      this.getSyncQueueData(),
      this.getStationStatsData(dateRange)
    ]);

    return {
      type: 'all_data',
      data: {
        panels,
        operations,
        inspections,
        syncQueue,
        stats
      },
      metadata: {
        totalRecords: panels.metadata.totalRecords + operations.metadata.totalRecords + inspections.metadata.totalRecords,
        dateRange: dateRange,
        exportedAt: new Date().toISOString()
      }
    };
  }

  /**
   * Generate filename
   */
  generateFilename(exportType, format, dateRange) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dateStr = dateRange ? `_${dateRange.from}_to_${dateRange.to}` : '';
    return `station3_${exportType}${dateStr}_${timestamp}.${format}`;
  }

  buildReportFilters(dateRange) {
    const now = new Date();
    const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1);
    const from = dateRange?.from ? new Date(dateRange.from) : defaultFrom;
    const to = dateRange?.to ? new Date(dateRange.to) : now;

    return {
      dateFrom: from.toISOString(),
      dateTo: to.toISOString()
    };
  }

  buildReportOptions(exportType, format) {
    const baseOptions = {
      format,
      includeMOData: true,
      includePanelData: true,
      includeFBReports: exportType === this.exportTypes.ALL_DATA || exportType === this.exportTypes.INSPECTIONS,
      includeMetrics: true
    };

    if (exportType === this.exportTypes.STATION_STATS) {
      baseOptions.includeMOData = false;
      baseOptions.includePanelData = false;
    }

    if (exportType === this.exportTypes.SYNC_QUEUE) {
      baseOptions.includeMOData = false;
      baseOptions.includePanelData = false;
      baseOptions.includeFBReports = false;
    }

    return baseOptions;
  }

  async copyReportToDevice(reportResult, devicePath, filename) {
    const destinationPath = path.join(devicePath, filename);
    await fs.copyFile(reportResult.filepath, destinationPath);

    try {
      await fs.unlink(reportResult.filepath);
    } catch {
      // Ignore cleanup errors; file may be reused elsewhere
    }

    const stats = await fs.stat(destinationPath);

    return {
      fileName: filename,
      filePath: destinationPath,
      fileSize: stats.size,
      recordCount: reportResult.meta?.totalRecords ?? reportResult.meta?.recordCount ?? 0,
      meta: reportResult.meta ?? {}
    };
  }

  async exportToExcelReport(devicePath, filename, exportType, dateRange) {
    const filters = this.buildReportFilters(dateRange);
    const options = this.buildReportOptions(exportType, 'Excel');

    const reportResult = await exportService.exportComprehensiveReport(filters, options);
    return await this.copyReportToDevice(reportResult, devicePath, filename);
  }

  async exportToPDFReport(devicePath, filename, exportType, dateRange) {
    const filters = this.buildReportFilters(dateRange);
    const options = this.buildReportOptions(exportType, 'PDF');

    const reportResult = await exportService.exportComprehensiveReport(filters, options);
    return await this.copyReportToDevice(reportResult, devicePath, filename);
  }

  validateExportPayload(format, exportType, exportData, reportMeta) {
    if (['csv', 'json', 'sql'].includes(format.toLowerCase())) {
      if (!exportData) {
        return {
          valid: false,
          issues: [{
            code: 'MISSING_DATA',
            message: 'No export data generated for validation.',
            severity: 'error'
          }],
          notes: []
        };
      }

      if (exportType === this.exportTypes.ALL_DATA && exportData.data) {
        const issues = [];
        Object.entries(exportData.data).forEach(([key, dataset]) => {
          const validation = exportValidationService.validate(key, dataset.data ?? dataset);
          validation.issues.forEach(issue => {
            issues.push({
              ...issue,
              dataset: key
            });
          });
        });
        return {
          valid: issues.every(issue => issue.severity !== 'error'),
          issues,
          notes: issues.length ? [] : ['All PRD-required fields present in sampled records.']
        };
      }

      return exportValidationService.validate(exportType, exportData.data ?? exportData);
    }

    const meta = reportMeta || {};
    const requiredMetaFields = ['moCount', 'panelCount', 'totalRecords'];
    const missingMeta = requiredMetaFields.filter(field => meta[field] === undefined);

    if (missingMeta.length > 0) {
      return {
        valid: false,
        issues: missingMeta.map(field => ({
          code: 'MISSING_METADATA',
          message: `Report metadata missing required field '${field}'.`,
          severity: 'error'
        })),
        notes: []
      };
    }

    return {
      valid: true,
      issues: [],
      notes: ['Report metadata verified for completeness.']
    };
  }

  /**
   * Export to CSV format
   */
  async exportToCSV(exportData, devicePath, filename) {
    const filePath = path.join(devicePath, filename);
    
    if (exportData.type === 'all_data') {
      // For all data, create separate CSV files for each data type
      const results = [];
      for (const [dataType, data] of Object.entries(exportData.data)) {
        if (Array.isArray(data.data)) {
          const csvFilename = filename.replace('.csv', `_${dataType}.csv`);
          const csvFilePath = path.join(devicePath, csvFilename);
          
          const csvWriter = csv.createObjectCsvWriter({
            path: csvFilePath,
            header: this.getCSVHeaders(dataType)
          });
          
          await csvWriter.writeRecords(data.data);
          results.push({
            fileName: csvFilename,
            filePath: csvFilePath,
            recordCount: data.data.length
          });
        }
      }
      return {
        fileName: filename,
        filePath: devicePath,
        recordCount: exportData.metadata.totalRecords,
        files: results
      };
    } else {
      // Single CSV file
      const csvWriter = csv.createObjectCsvWriter({
        path: filePath,
        header: this.getCSVHeaders(exportData.type)
      });
      
      await csvWriter.writeRecords(exportData.data);
      
      const stats = await fs.stat(filePath);
      return {
        fileName: filename,
        filePath: filePath,
        fileSize: stats.size,
        recordCount: exportData.data.length
      };
    }
  }

  /**
   * Get CSV headers for data type
   */
  getCSVHeaders(dataType) {
    const headerMap = {
      panels: [
        { id: 'id', title: 'ID' },
        { id: 'barcode', title: 'Barcode' },
        { id: 'panel_type', title: 'Panel Type' },
        { id: 'line_number', title: 'Line Number' },
        { id: 'status', title: 'Status' },
        { id: 'created_at', title: 'Created At' },
        { id: 'completed_at', title: 'Completed At' }
      ],
      operations: [
        { id: 'id', title: 'ID' },
        { id: 'panel_id', title: 'Panel ID' },
        { id: 'operation_type', title: 'Operation Type' },
        { id: 'result', title: 'Result' },
        { id: 'timestamp', title: 'Timestamp' },
        { id: 'operator_id', title: 'Operator ID' }
      ],
      inspections: [
        { id: 'id', title: 'ID' },
        { id: 'panel_id', title: 'Panel ID' },
        { id: 'station_id', title: 'Station ID' },
        { id: 'result', title: 'Result' },
        { id: 'timestamp', title: 'Timestamp' }
      ]
    };
    
    return headerMap[dataType] || [];
  }

  /**
   * Export to JSON format
   */
  async exportToJSON(exportData, devicePath, filename, includeMetadata) {
    const filePath = path.join(devicePath, filename);
    
    const jsonData = includeMetadata ? exportData : exportData.data;
    
    await fs.writeFile(filePath, JSON.stringify(jsonData, null, 2), 'utf8');
    
    const stats = await fs.stat(filePath);
    return {
      fileName: filename,
      filePath: filePath,
      fileSize: stats.size,
      recordCount: Array.isArray(exportData.data) ? exportData.data.length : 1
    };
  }

  /**
   * Export to SQL format
   */
  async exportToSQL(exportData, devicePath, filename) {
    const filePath = path.join(devicePath, filename);
    
    let sqlContent = '-- Station 3 Data Export\n';
    sqlContent += `-- Exported: ${new Date().toISOString()}\n\n`;
    
    if (exportData.type === 'all_data') {
      // Generate SQL for all data types
      for (const [dataType, data] of Object.entries(exportData.data)) {
        sqlContent += this.generateSQLInsert(dataType, data.data);
      }
    } else {
      // Generate SQL for single data type
      sqlContent += this.generateSQLInsert(exportData.type, exportData.data);
    }
    
    await fs.writeFile(filePath, sqlContent, 'utf8');
    
    const stats = await fs.stat(filePath);
    return {
      fileName: filename,
      filePath: filePath,
      fileSize: stats.size,
      recordCount: exportData.metadata?.totalRecords || 1
    };
  }

  /**
   * Generate SQL INSERT statements
   */
  generateSQLInsert(dataType, data) {
    if (!Array.isArray(data) || data.length === 0) return '';
    
    const tableName = this.getTableName(dataType);
    const columns = Object.keys(data[0]);
    
    let sql = `-- ${dataType.toUpperCase()} DATA\n`;
    sql += `-- ${data.length} records\n\n`;
    
    data.forEach((record, index) => {
      const values = columns.map(col => {
        const value = record[col];
        if (value === null || value === undefined) return 'NULL';
        if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
        if (typeof value === 'object') return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
        return value;
      }).join(', ');
      
      sql += `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${values});\n`;
    });
    
    sql += '\n';
    return sql;
  }

  /**
   * Get table name for data type
   */
  getTableName(dataType) {
    const tableMap = {
      panels: 'station3_panels',
      operations: 'station3_operations',
      inspections: 'station3_inspections',
      sync_queue: 'sync_queue',
      station_stats: 'station3_stats'
    };
    
    return tableMap[dataType] || `station3_${dataType}`;
  }

  /**
   * Compress export file
   */
  async compressExport(exportResult) {
    // This would typically use a compression library like archiver
    // For now, return the original result
    return exportResult;
  }

  /**
   * Get export history
   */
  async getExportHistory() {
    try {
      const files = await fs.readdir(this.defaultExportPath);
      const history = [];
      
      for (const file of files) {
        const filePath = path.join(this.defaultExportPath, file);
        const stats = await fs.stat(filePath);
        
        history.push({
          fileName: file,
          filePath: filePath,
          fileSize: stats.size,
          created: stats.birthtime,
          modified: stats.mtime
        });
      }
      
      return history.sort((a, b) => b.modified - a.modified);
    } catch (error) {
      console.error('Failed to get export history:', error);
      return [];
    }
  }

  /**
   * Clean up old exports
   */
  async cleanupOldExports(maxAge = 7 * 24 * 60 * 60 * 1000) { // 7 days default
    try {
      const history = await this.getExportHistory();
      const cutoffDate = new Date(Date.now() - maxAge);
      
      for (const exportFile of history) {
        if (exportFile.created < cutoffDate) {
          await fs.unlink(exportFile.filePath);
          console.log(`Cleaned up old export: ${exportFile.fileName}`);
        }
      }
    } catch (error) {
      console.error('Failed to cleanup old exports:', error);
    }
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      if (!this.isInitialized) {
        return { healthy: false, error: 'Service not initialized', serviceStatus: 'degraded' };
      }

      const devices = await this.detectUSBDevices();
      const history = await this.getExportHistory();

      return {
        healthy: true,
        serviceStatus: 'operational',
        availableDevices: devices.length,
        exportHistory: history.length,
        supportedFormats: Object.keys(this.exportFormats),
        supportedTypes: Object.keys(this.exportTypes)
      };
    } catch (error) {
      return {
        healthy: false,
        error: error.message,
        serviceStatus: 'degraded'
      };
    }
  }
}

// Create singleton instance
const usbExportService = new USBExportService();

export default usbExportService;
