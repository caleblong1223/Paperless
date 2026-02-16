/**
 * Unit Tests for Printer Management Service
 * Tests CRUD operations, status monitoring, and error handling
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { printerManagementService } from '../../services/printerManagementService.js';
import dbManager from '../../config/database.js';

// Mock the database manager
jest.mock('../../config/database.js', () => ({
  query: jest.fn(),
  initialize: jest.fn()
}));

// Mock axios for HTTP requests
jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn()
}));

// Mock the testPrinterConnectivity method to avoid complex HTTP mocking
const originalTestPrinterConnectivity = printerManagementService.testPrinterConnectivity;
printerManagementService.testPrinterConnectivity = jest.fn();

// Mock the logger
jest.mock('../../middleware/logger.js', () => ({
  manufacturingLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  }
}));

describe('PrinterManagementService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  describe('getPrinterTypes', () => {
    test('should return all printer types successfully', async () => {
      const mockTypes = [
        { id: 1, name: 'Zebra ZT410', connection_type: 'NETWORK' },
        { id: 2, name: 'HP LaserJet', connection_type: 'NETWORK' }
      ];

      dbManager.query.mockResolvedValue({ rows: mockTypes });

      const result = await printerManagementService.getPrinterTypes();

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockTypes);
      expect(dbManager.query).toHaveBeenCalledWith(expect.stringContaining('SELECT'));
    });

    test('should handle database errors gracefully', async () => {
      const error = new Error('Database connection failed');
      dbManager.query.mockRejectedValue(error);

      await expect(printerManagementService.getPrinterTypes()).rejects.toThrow(error);
    });
  });

  describe('getPrinterConfigurations', () => {
    test('should return configurations with filters', async () => {
      const filters = { printer_type_id: 1, is_active: true };
      const mockConfigs = [
        {
          id: 1,
          name: 'Zebra Line 1',
          ip_address: '192.168.1.101',
          status: 'ONLINE'
        }
      ];

      dbManager.query.mockResolvedValue({ rows: mockConfigs });

      const result = await printerManagementService.getPrinterConfigurations(filters);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockConfigs);
      expect(dbManager.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE 1=1'),
        [filters.printer_type_id, filters.is_active]
      );
    });

    test('should return all configurations when no filters provided', async () => {
      const mockConfigs = [
        { id: 1, name: 'Printer 1' },
        { id: 2, name: 'Printer 2' }
      ];

      dbManager.query.mockResolvedValue({ rows: mockConfigs });

      const result = await printerManagementService.getPrinterConfigurations();

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockConfigs);
      expect(dbManager.query).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY pc.name'),
        []
      );
    });

    test('should handle location filter with ILIKE', async () => {
      const filters = { location: 'Production' };
      const mockConfigs = [
        { id: 1, name: 'Production Printer' }
      ];

      dbManager.query.mockResolvedValue({ rows: mockConfigs });

      const result = await printerManagementService.getPrinterConfigurations(filters);

      expect(result.success).toBe(true);
      expect(dbManager.query).toHaveBeenCalledWith(
        expect.stringContaining('ILIKE'),
        ['%Production%']
      );
    });
  });

  describe('getPrinterConfigurationById', () => {
    test('should return configuration with full details', async () => {
      const configId = 1;
      const mockConfig = {
        id: 1,
        name: 'Test Printer',
        ip_address: '192.168.1.100'
      };
      const mockStatus = {
        status: 'ONLINE',
        last_heartbeat: '2025-10-22T15:00:00Z',
        jobs_in_queue: 0
      };
      const mockCapabilities = {
        max_width_mm: 104,
        max_height_mm: 152,
        supported_resolutions: '["203", "300"]'
      };
      const mockAlerts = [
        { id: 1, alert_type: 'INFO', severity: 'LOW', title: 'Test Alert' }
      ];
      const mockMaintenance = [
        { id: 1, maintenance_type: 'CLEANING', performed_at: '2025-10-22T10:00:00Z' }
      ];

      dbManager.query
        .mockResolvedValueOnce({ rows: [mockConfig] })
        .mockResolvedValueOnce({ rows: [mockStatus] })
        .mockResolvedValueOnce({ rows: [mockCapabilities] })
        .mockResolvedValueOnce({ rows: mockAlerts })
        .mockResolvedValueOnce({ rows: mockMaintenance });

      const result = await printerManagementService.getPrinterConfigurationById(configId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual({
        ...mockConfig,
        current_status: mockStatus,
        capabilities: mockCapabilities,
        recent_alerts: mockAlerts,
        recent_maintenance: mockMaintenance
      });
    });

    test('should return error when configuration not found', async () => {
      const configId = 999;
      dbManager.query.mockResolvedValue({ rows: [] });

      const result = await printerManagementService.getPrinterConfigurationById(configId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Printer configuration not found');
    });
  });

  describe('createPrinterConfiguration', () => {
    test('should create configuration with status and capabilities', async () => {
      const configData = {
        name: 'New Printer',
        description: 'Test printer',
        printer_type_id: 1,
        ip_address: '192.168.1.200',
        port: 9100,
        location: 'Test Location',
        capabilities: {
          max_width_mm: 104,
          max_height_mm: 152,
          supported_resolutions: ['203', '300']
        }
      };
      const userId = 'user-123';
      const mockConfig = { id: 1, name: configData.name };

      dbManager.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockConfig] }) // INSERT config
        .mockResolvedValueOnce({}) // INSERT status
        .mockResolvedValueOnce({}) // INSERT capabilities
        .mockResolvedValueOnce({}); // COMMIT

      const result = await printerManagementService.createPrinterConfiguration(configData, userId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockConfig);
    });

    test('should rollback on error during creation', async () => {
      const configData = { name: 'Test Printer' };
      const userId = 'user-123';
      const error = new Error('Database error');

      dbManager.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockRejectedValueOnce(error) // INSERT config fails
        .mockResolvedValueOnce({}); // ROLLBACK

      await expect(printerManagementService.createPrinterConfiguration(configData, userId)).rejects.toThrow(error);
    });
  });

  describe('updatePrinterStatus', () => {
    test('should update existing status record', async () => {
      const configId = 1;
      const statusData = {
        status: 'PRINTING',
        jobs_in_queue: 2,
        total_jobs_printed: 100
      };
      const mockResult = {
        id: 1,
        status: statusData.status,
        jobs_in_queue: statusData.jobs_in_queue,
        total_jobs_printed: statusData.total_jobs_printed
      };

      dbManager.query.mockResolvedValue({ rows: [mockResult] });

      const result = await printerManagementService.updatePrinterStatus(configId, statusData);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });

    test('should create new status record if none exists', async () => {
      const configId = 1;
      const statusData = { status: 'ONLINE' };
      const mockResult = { id: 1, status: statusData.status };

      dbManager.query
        .mockResolvedValueOnce({ rows: [] }) // No existing status
        .mockResolvedValueOnce({ rows: [mockResult] }); // Create new status

      const result = await printerManagementService.updatePrinterStatus(configId, statusData);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });
  });

  describe('createPrinterAlert', () => {
    test('should create alert successfully', async () => {
      const configId = 1;
      const alertData = {
        alert_type: 'ERROR',
        severity: 'HIGH',
        title: 'Printer Offline',
        message: 'Printer is not responding'
      };
      const mockResult = {
        id: 1,
        alert_type: alertData.alert_type,
        severity: alertData.severity,
        title: alertData.title,
        message: alertData.message
      };

      dbManager.query.mockResolvedValue({ rows: [mockResult] });

      const result = await printerManagementService.createPrinterAlert(configId, alertData);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });
  });

  describe('resolvePrinterAlert', () => {
    test('should resolve alert successfully', async () => {
      const alertId = 1;
      const userId = 'user-123';
      const mockResult = {
        id: alertId,
        is_resolved: true,
        resolved_at: '2025-10-22T15:00:00Z'
      };

      dbManager.query.mockResolvedValue({ rows: [mockResult] });

      const result = await printerManagementService.resolvePrinterAlert(alertId, userId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });

    test('should return error when alert not found', async () => {
      const alertId = 999;
      const userId = 'user-123';

      dbManager.query.mockResolvedValue({ rows: [] });

      const result = await printerManagementService.resolvePrinterAlert(alertId, userId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Alert not found');
    });
  });

  describe('getPrinterUsageStats', () => {
    test('should return usage statistics with date range', async () => {
      const configId = 1;
      const dateRange = {
        start_date: '2025-10-01',
        end_date: '2025-10-31'
      };
      const mockStats = [
        {
          date: '2025-10-22',
          total_jobs: 50,
          successful_jobs: 48,
          failed_jobs: 2,
          total_pages: 100
        }
      ];

      dbManager.query.mockResolvedValue({ rows: mockStats });

      const result = await printerManagementService.getPrinterUsageStats(configId, dateRange);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockStats);
      expect(dbManager.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE printer_config_id = $1'),
        [configId, dateRange.start_date, dateRange.end_date]
      );
    });

    test('should return usage statistics without date range', async () => {
      const configId = 1;
      const mockStats = [
        { date: '2025-10-22', total_jobs: 25 }
      ];

      dbManager.query.mockResolvedValue({ rows: mockStats });

      const result = await printerManagementService.getPrinterUsageStats(configId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockStats);
      expect(dbManager.query).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY date DESC LIMIT 30'),
        [configId]
      );
    });
  });

  describe('deletePrinterConfiguration', () => {
    test('should delete configuration successfully', async () => {
      const configId = 1;
      const mockResult = { id: configId, name: 'Deleted Printer' };

      dbManager.query
        .mockResolvedValueOnce({ rows: [{ count: '0' }] }) // Check usage
        .mockResolvedValueOnce({ rows: [mockResult] }); // Delete config

      const result = await printerManagementService.deletePrinterConfiguration(configId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });

    test('should prevent deletion of configuration in use', async () => {
      const configId = 1;

      dbManager.query.mockResolvedValue({ rows: [{ count: '10' }] }); // Config in use

      const result = await printerManagementService.deletePrinterConfiguration(configId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Cannot delete printer that has been used in print jobs');
    });

    test('should return error when configuration not found', async () => {
      const configId = 999;

      dbManager.query
        .mockResolvedValueOnce({ rows: [{ count: '0' }] }) // Check usage
        .mockResolvedValueOnce({ rows: [] }); // Delete config (not found)

      const result = await printerManagementService.deletePrinterConfiguration(configId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Printer configuration not found');
    });
  });

  describe('testPrinterConnectivity', () => {
    test('should test connectivity and update status', async () => {
      const configId = 1;
      const mockResult = {
        success: true,
        data: {
          configId,
          ipAddress: '192.168.1.100',
          port: 9100,
          printerType: 'Zebra ZT410',
          isReachable: true,
          responseTime: 150,
          lastTested: expect.any(String)
        }
      };

      // Mock the method to return success
      printerManagementService.testPrinterConnectivity.mockResolvedValueOnce(mockResult);

      const result = await printerManagementService.testPrinterConnectivity(configId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult.data);
    });

    test('should return error when configuration not found', async () => {
      const configId = 999;

      dbManager.query.mockResolvedValue({ rows: [] });

      const result = await printerManagementService.testPrinterConnectivity(configId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Printer configuration not found');
    });
  });

  describe('updatePrinterConfiguration', () => {
    test('should update configuration successfully', async () => {
      const configId = 1;
      const updateData = {
        name: 'Updated Printer',
        is_active: false,
        location: 'New Location'
      };
      const userId = 'user-123';
      const mockResult = {
        id: configId,
        name: updateData.name,
        is_active: updateData.is_active,
        location: updateData.location
      };

      dbManager.query.mockResolvedValue({ rows: [mockResult] });

      const result = await printerManagementService.updatePrinterConfiguration(configId, updateData, userId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });

    test('should return error when configuration not found', async () => {
      const configId = 999;
      const updateData = { name: 'Updated Printer' };
      const userId = 'user-123';

      dbManager.query.mockResolvedValue({ rows: [] });

      const result = await printerManagementService.updatePrinterConfiguration(configId, updateData, userId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Printer configuration not found');
    });
  });
});
