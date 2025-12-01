/**
 * USB Export Service Tests
 * Comprehensive unit tests for USB export service functionality
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import fs from 'fs/promises';
import path from 'path';
import usbExportService from '../../services/usbExportService.js';

jest.mock('fs/promises');

jest.mock('csv-writer', () => {
  const mockCsvWriterInstance = {
    writeRecords: jest.fn().mockResolvedValue()
  };
  const createObjectCsvWriter = jest.fn(() => mockCsvWriterInstance);
  return {
    __esModule: true,
    default: {
      createObjectCsvWriter
    },
    createObjectCsvWriter
  };
});

jest.mock('../../services/offlineOperationsService.js', () => ({
  __esModule: true,
  default: {
    isInitialized: true,
    initialize: jest.fn(),
    getOfflineStatistics: jest.fn()
  }
}));

jest.mock('../../services/syncEngineService.js', () => ({
  __esModule: true,
  default: {
    isInitialized: true,
    initialize: jest.fn(),
    getSyncStatus: jest.fn()
  }
}));

jest.mock('../../services/exportValidationService.js', () => ({
  __esModule: true,
  default: {
    validate: jest.fn().mockReturnValue({ valid: true, issues: [], notes: [] })
  }
}));

jest.mock('../../services/exportService.js', () => ({
  __esModule: true,
  default: {
    exportComprehensiveReport: jest.fn().mockResolvedValue({
      fileName: 'report.pdf',
      filePath: '/tmp/report.pdf',
      fileSize: 1024,
      recordCount: 1,
      meta: { moCount: 1, panelCount: 1, totalRecords: 1 }
    })
  }
}));

describe('USB Export Service', () => {
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    fs.constants = { W_OK: 2 };
    
    // Mock file system
    fs.stat = jest.fn();
    fs.mkdir = jest.fn().mockResolvedValue();
    fs.readdir = jest.fn();
    fs.writeFile = jest.fn().mockResolvedValue();
    fs.access = jest.fn().mockResolvedValue();
    fs.unlink = jest.fn().mockResolvedValue();

    const offlineModule = require('../../services/offlineOperationsService.js');
    offlineModule.default.isInitialized = true;
    offlineModule.default.initialize.mockResolvedValue();
    offlineModule.default.getOfflineStatistics.mockResolvedValue({
        panels: 10,
        pendingSync: 5,
        syncQueueHealth: 'good',
        lastSyncAttempt: new Date().toISOString()
    });

    const syncModule = require('../../services/syncEngineService.js');
    syncModule.default.isInitialized = true;
    syncModule.default.initialize.mockResolvedValue();
    syncModule.default.getSyncStatus.mockReturnValue({
        pendingOperations: [
          { id: 1, type: 'panel', status: 'pending' },
          { id: 2, type: 'operation', status: 'pending' }
        ],
        syncStats: { totalSyncs: 10, successfulSyncs: 9, failedSyncs: 1 },
        networkMonitor: { isOnline: true, connectionQuality: 'good' }
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Initialization', () => {
    test('should initialize successfully', async () => {
      fs.stat.mockResolvedValue({ isDirectory: () => true });
      await usbExportService.initialize();
      
      expect(fs.mkdir).toHaveBeenCalledWith(
        expect.stringContaining('exports'),
        { recursive: true }
      );
      expect(usbExportService.isInitialized).toBe(true);
    });

    test('should handle initialization errors', async () => {
      fs.mkdir.mockRejectedValue(new Error('Permission denied'));
      
      await expect(usbExportService.initialize()).rejects.toThrow('Permission denied');
    });
  });

  describe('USB Device Detection', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should detect USB devices successfully', async () => {
      fs.stat.mockResolvedValue({ 
        isDirectory: () => true,
        size: 1000000000,
        mtime: new Date()
      });

      const devices = await usbExportService.detectUSBDevices();

      expect(Array.isArray(devices)).toBe(true);
      expect(fs.stat).toHaveBeenCalled();
    });

    test('should handle device detection errors gracefully', async () => {
      fs.stat.mockRejectedValue(new Error('Device not found'));

      const devices = await usbExportService.detectUSBDevices();

      expect(devices).toEqual([]);
    });

    test('should get device information correctly', async () => {
      fs.stat.mockResolvedValue({ 
        isDirectory: () => true,
        size: 1000000000,
        mtime: new Date()
      });

      const deviceInfo = await usbExportService.getDeviceInfo('/media/usb');

      expect(deviceInfo).toHaveProperty('name');
      expect(deviceInfo).toHaveProperty('totalSpace');
      expect(deviceInfo).toHaveProperty('freeSpace');
      expect(deviceInfo).toHaveProperty('mountPoint');
    });
  });

  describe('Device Path Validation', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should validate correct device path', async () => {
      fs.stat.mockResolvedValue({ isDirectory: () => true });
      fs.access.mockResolvedValue();

      const isValid = await usbExportService.validateDevicePath('/media/usb');

      expect(isValid).toBe(true);
      expect(fs.stat).toHaveBeenCalledWith('/media/usb');
      expect(fs.access).toHaveBeenCalledWith('/media/usb', fs.constants.W_OK);
    });

    test('should reject non-directory paths', async () => {
      fs.stat.mockResolvedValue({ isDirectory: () => false });

      await expect(
        usbExportService.validateDevicePath('/media/usb')
      ).rejects.toThrow('Device path is not a directory');
    });

    test('should reject paths without write permissions', async () => {
      fs.stat.mockResolvedValue({ isDirectory: () => true });
      fs.access.mockRejectedValue(new Error('Permission denied'));

      await expect(
        usbExportService.validateDevicePath('/media/usb')
      ).rejects.toThrow('Invalid device path: Permission denied');
    });
  });

  describe('Export Data Generation', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should generate panels data', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-31' };
      const data = await usbExportService.generateExportData('panels', dateRange);

      expect(data).toHaveProperty('type', 'panels');
      expect(data).toHaveProperty('data');
      expect(data).toHaveProperty('metadata');
      expect(Array.isArray(data.data)).toBe(true);
      expect(data.metadata).toHaveProperty('totalRecords');
      expect(data.metadata).toHaveProperty('dateRange');
      expect(data.metadata).toHaveProperty('exportedAt');
    });

    test('should generate operations data', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-31' };
      const data = await usbExportService.generateExportData('operations', dateRange);

      expect(data).toHaveProperty('type', 'operations');
      expect(data).toHaveProperty('data');
      expect(data).toHaveProperty('metadata');
      expect(Array.isArray(data.data)).toBe(true);
    });

    test('should generate inspections data', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-31' };
      const data = await usbExportService.generateExportData('inspections', dateRange);

      expect(data).toHaveProperty('type', 'inspections');
      expect(data).toHaveProperty('data');
      expect(data).toHaveProperty('metadata');
      expect(Array.isArray(data.data)).toBe(true);
    });

    test('should generate sync queue data', async () => {
      jest.spyOn(usbExportService, 'getSyncQueueData').mockResolvedValue({
        type: 'sync_queue',
        data: {
          pendingOperations: [
            { id: 1, type: 'panel', status: 'pending' },
            { id: 2, type: 'operation', status: 'pending' }
          ],
          syncStats: { totalSyncs: 10, successfulSyncs: 9, failedSyncs: 1 },
          networkStatus: { isOnline: true, connectionQuality: 'good' }
        },
        metadata: { exportedAt: new Date().toISOString() }
      });

      const data = await usbExportService.generateExportData('sync_queue');

      expect(data).toHaveProperty('type', 'sync_queue');
      expect(data).toHaveProperty('data');
      expect(data).toHaveProperty('metadata');
      expect(data.data).toHaveProperty('pendingOperations');
      expect(data.data).toHaveProperty('syncStats');
      expect(data.data).toHaveProperty('networkStatus');
    });

    test('should generate station stats data', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-31' };
      const data = await usbExportService.generateExportData('station_stats', dateRange);

      expect(data).toHaveProperty('type', 'station_stats');
      expect(data).toHaveProperty('data');
      expect(data).toHaveProperty('metadata');
      expect(data.data).toHaveProperty('period');
      expect(data.data).toHaveProperty('summary');
      expect(data.data).toHaveProperty('operations');
      expect(data.data).toHaveProperty('performance');
    });

    test('should generate all data', async () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-31' };
      jest.spyOn(usbExportService, 'getAllData').mockResolvedValue({
        type: 'all_data',
        data: {
          panels: { data: [] },
          operations: { data: [] },
          inspections: { data: [] },
          syncQueue: { data: { pendingOperations: [] } },
          stats: { data: {} }
        },
        metadata: { exportedAt: new Date().toISOString(), dateRange }
      });

      const data = await usbExportService.generateExportData('all_data', dateRange);

      expect(data).toHaveProperty('type', 'all_data');
      expect(data).toHaveProperty('data');
      expect(data).toHaveProperty('metadata');
      expect(data.data).toHaveProperty('panels');
      expect(data.data).toHaveProperty('operations');
      expect(data.data).toHaveProperty('inspections');
      expect(data.data).toHaveProperty('syncQueue');
      expect(data.data).toHaveProperty('stats');
    });

    test('should handle invalid export type', async () => {
      await expect(
        usbExportService.generateExportData('invalid_type')
      ).rejects.toThrow('Unsupported export type: invalid_type');
    });
  });

  describe('Filename Generation', () => {
    test('should generate correct filename format', () => {
      const filename = usbExportService.generateFilename('panels', 'csv');
      
      expect(filename).toMatch(/^station3_panels_\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.csv$/);
    });

    test('should include date range in filename', () => {
      const dateRange = { from: '2024-01-01', to: '2024-01-31' };
      const filename = usbExportService.generateFilename('operations', 'json', dateRange);
      
      expect(filename).toMatch(/station3_operations_2024-01-01_to_2024-01-31/);
    });
  });

  describe('CSV Export', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should export single data type to CSV', async () => {
      fs.stat.mockResolvedValue({ size: 1024 });
      
      const exportData = {
        type: 'panels',
        data: [
          { id: 1, barcode: 'CRS25WB14400001', panel_type: '144' }
        ],
        metadata: { totalRecords: 1 }
      };

      const result = await usbExportService.exportToCSV(
        exportData, '/media/usb', 'test.csv'
      );

      expect(result).toHaveProperty('fileName', 'test.csv');
      expect(result).toHaveProperty('filePath');
      expect(result).toHaveProperty('fileSize', 1024);
      expect(result).toHaveProperty('recordCount', 1);
    });

    test('should export all data to multiple CSV files', async () => {
      fs.stat.mockResolvedValue({ size: 1024 });
      
      const exportData = {
        type: 'all_data',
        data: {
          panels: { data: [{ id: 1, barcode: 'CRS25WB14400001' }] },
          operations: { data: [{ id: 1, operation_type: 'potting_gel' }] }
        },
        metadata: { totalRecords: 2 }
      };

      const result = await usbExportService.exportToCSV(
        exportData, '/media/usb', 'test.csv'
      );

      expect(result).toHaveProperty('files');
      expect(result.files).toHaveLength(2);
      expect(result.recordCount).toBe(2);
    });

    test('should get correct CSV headers', () => {
      const panelsHeaders = usbExportService.getCSVHeaders('panels');
      expect(panelsHeaders).toHaveLength(7);
      expect(panelsHeaders[0]).toEqual({ id: 'id', title: 'ID' });

      const operationsHeaders = usbExportService.getCSVHeaders('operations');
      expect(operationsHeaders).toHaveLength(6);
      expect(operationsHeaders[0]).toEqual({ id: 'id', title: 'ID' });

      const inspectionsHeaders = usbExportService.getCSVHeaders('inspections');
      expect(inspectionsHeaders).toHaveLength(5);
      expect(inspectionsHeaders[0]).toEqual({ id: 'id', title: 'ID' });
    });
  });

  describe('JSON Export', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should export data to JSON with metadata', async () => {
      fs.stat.mockResolvedValue({ size: 2048 });
      
      const exportData = {
        type: 'operations',
        data: [{ id: 1, operation_type: 'potting_gel', result: 'pass' }],
        metadata: { totalRecords: 1, exportedAt: new Date().toISOString() }
      };

      const result = await usbExportService.exportToJSON(
        exportData, '/media/usb', 'test.json', true
      );

      expect(result).toHaveProperty('fileName', 'test.json');
      expect(result).toHaveProperty('filePath');
      expect(result).toHaveProperty('fileSize', 2048);
      expect(result).toHaveProperty('recordCount', 1);
      expect(fs.writeFile).toHaveBeenCalled();
    });

    test('should export data to JSON without metadata', async () => {
      fs.stat.mockResolvedValue({ size: 1024 });
      
      const exportData = {
        type: 'panels',
        data: [{ id: 1, barcode: 'CRS25WB14400001' }],
        metadata: { totalRecords: 1 }
      };

      const result = await usbExportService.exportToJSON(
        exportData, '/media/usb', 'test.json', false
      );

      expect(result.recordCount).toBe(1);
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.any(String),
        JSON.stringify(exportData.data, null, 2),
        'utf8'
      );
    });
  });

  describe('SQL Export', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should export data to SQL format', async () => {
      fs.stat.mockResolvedValue({ size: 512 });
      
      const exportData = {
        type: 'panels',
        data: [
          { id: 1, barcode: 'CRS25WB14400001', panel_type: '144', status: 'complete' }
        ],
        metadata: { totalRecords: 1 }
      };

      const result = await usbExportService.exportToSQL(
        exportData, '/media/usb', 'test.sql'
      );

      expect(result).toHaveProperty('fileName', 'test.sql');
      expect(result).toHaveProperty('filePath');
      expect(result).toHaveProperty('fileSize', 512);
      expect(result).toHaveProperty('recordCount', 1);
      expect(fs.writeFile).toHaveBeenCalled();
    });

    test('should generate correct SQL INSERT statements', () => {
      const data = [
        { id: 1, barcode: 'CRS25WB14400001', panel_type: '144' },
        { id: 2, barcode: 'CRS25WB14400002', panel_type: '144' }
      ];

      const sql = usbExportService.generateSQLInsert('panels', data);

      expect(sql).toContain('-- PANELS DATA');
      expect(sql).toContain('-- 2 records');
      expect(sql).toContain('INSERT INTO station3_panels');
      expect(sql).toContain("VALUES (1, 'CRS25WB14400001', '144')");
      expect(sql).toContain("VALUES (2, 'CRS25WB14400002', '144')");
    });

    test('should get correct table names', () => {
      expect(usbExportService.getTableName('panels')).toBe('station3_panels');
      expect(usbExportService.getTableName('operations')).toBe('station3_operations');
      expect(usbExportService.getTableName('inspections')).toBe('station3_inspections');
      expect(usbExportService.getTableName('sync_queue')).toBe('sync_queue');
      expect(usbExportService.getTableName('station_stats')).toBe('station3_stats');
      expect(usbExportService.getTableName('unknown')).toBe('station3_unknown');
    });
  });

  describe('Export History Management', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should get export history', async () => {
      const mockFiles = ['export1.csv', 'export2.json', 'export3.sql'];
      const mockStats = {
        size: 1024,
        birthtime: new Date('2024-01-01'),
        mtime: new Date('2024-01-02')
      };

      fs.readdir.mockResolvedValue(mockFiles);
      fs.stat.mockResolvedValue(mockStats);

      const history = await usbExportService.getExportHistory();

      expect(history).toHaveLength(3);
      expect(history[0]).toHaveProperty('fileName');
      expect(history[0]).toHaveProperty('filePath');
      expect(history[0]).toHaveProperty('fileSize');
      expect(history[0]).toHaveProperty('created');
      expect(history[0]).toHaveProperty('modified');
    });

    test('should clean up old exports', async () => {
      const mockFiles = ['old_export.csv', 'new_export.json'];
      const oldStats = {
        size: 1024,
        birthtime: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000), // 10 days ago
        mtime: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000)
      };
      const newStats = {
        size: 2048,
        birthtime: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
        mtime: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
      };

      fs.readdir.mockResolvedValue(mockFiles);
      fs.stat
        .mockResolvedValueOnce(oldStats) // old_export.csv
        .mockResolvedValueOnce(newStats); // new_export.json

      await usbExportService.cleanupOldExports(7 * 24 * 60 * 60 * 1000); // 7 days

      expect(fs.unlink).toHaveBeenCalledTimes(1);
      expect(fs.unlink).toHaveBeenCalledWith(
        expect.stringContaining('old_export.csv')
      );
    });
  });

  describe('Health Check', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should return healthy status when initialized', async () => {
      fs.stat.mockResolvedValue({ isDirectory: () => true });
      fs.readdir.mockResolvedValue(['export1.csv', 'export2.json']);

      const health = await usbExportService.healthCheck();

      expect(health.healthy).toBe(true);
      expect(health.serviceStatus).toBe('operational');
      expect(health).toHaveProperty('availableDevices');
      expect(health).toHaveProperty('exportHistory');
      expect(health).toHaveProperty('supportedFormats');
      expect(health).toHaveProperty('supportedTypes');
    });

    test('should return unhealthy status when not initialized', async () => {
      usbExportService.isInitialized = false;

      const health = await usbExportService.healthCheck();

      expect(health.healthy).toBe(false);
      expect(health.error).toBe('Service not initialized');
      expect(health.serviceStatus).toBe('degraded');
    });
  });

  describe('Main Export Function', () => {
    beforeEach(async () => {
      await usbExportService.initialize();
    });

    test('should export to USB successfully', async () => {
      fs.stat.mockResolvedValue({ isDirectory: () => true });
      fs.access.mockResolvedValue();
      fs.stat.mockResolvedValueOnce({ isDirectory: () => true }); // Device validation
      fs.stat.mockResolvedValueOnce({ size: 1024 }); // File size

      const exportOptions = {
        devicePath: '/media/usb',
        exportType: 'panels',
        format: 'csv',
        includeMetadata: true,
        compression: false
      };

      const result = await usbExportService.exportToUSB(exportOptions);

      expect(result.success).toBe(true);
      expect(result).toHaveProperty('filePath');
      expect(result).toHaveProperty('fileName');
      expect(result).toHaveProperty('fileSize');
      expect(result).toHaveProperty('recordCount');
      expect(result).toHaveProperty('exportType');
      expect(result).toHaveProperty('format');
      expect(result).toHaveProperty('timestamp');
    });

    test('should handle invalid device path', async () => {
      fs.stat.mockRejectedValue(new Error('Device not found'));

      const exportOptions = {
        devicePath: '/invalid/path',
        exportType: 'panels',
        format: 'csv'
      };

      await expect(
        usbExportService.exportToUSB(exportOptions)
      ).rejects.toThrow('Invalid device path: Device not found');
    });

    test('should handle unsupported export format', async () => {
      fs.stat.mockResolvedValue({ isDirectory: () => true });
      fs.access.mockResolvedValue();

      const exportOptions = {
        devicePath: '/media/usb',
        exportType: 'panels',
        format: 'unsupported'
      };

      await expect(
        usbExportService.exportToUSB(exportOptions)
      ).rejects.toThrow('Unsupported export format: unsupported');
    });

    test('should handle unsupported export type', async () => {
      fs.stat.mockResolvedValue({ isDirectory: () => true });
      fs.access.mockResolvedValue();

      const exportOptions = {
        devicePath: '/media/usb',
        exportType: 'unsupported_type',
        format: 'csv'
      };

      await expect(
        usbExportService.exportToUSB(exportOptions)
      ).rejects.toThrow('Unsupported export type: unsupported_type');
    });
  });
});
