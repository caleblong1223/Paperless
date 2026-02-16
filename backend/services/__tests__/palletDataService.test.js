/**
 * Unit Tests for Pallet Data Service
 * Tests data compilation, validation, and aggregation functionality
 */

import { jest } from '@jest/globals';
import palletDataService, { PalletDataError } from '../palletDataService.js';

// Mock dependencies
jest.mock('../../config/database.js', () => ({
  query: jest.fn()
}));

jest.mock('../../middleware/logger.js', () => ({
  manufacturingLogger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  }
}));

import db from '../../config/database.js';
import { manufacturingLogger } from '../../middleware/logger.js';

describe('PalletDataService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Initialization', () => {
    test('should initialize successfully', async () => {
      await palletDataService.initialize();
      
      expect(manufacturingLogger.info).toHaveBeenCalledWith(
        'Initializing Pallet Data Service'
      );
      expect(manufacturingLogger.info).toHaveBeenCalledWith(
        'Pallet Data Service initialized successfully'
      );
    });
  });

  describe('getPalletBasicInfo', () => {
    test('should return pallet basic information', async () => {
      const palletId = 1;
      // Database returns snake_case, but method converts to camelCase
      const mockDbRow = {
        id: 1,
        pallet_number: 'P2024120110001',
        mo_id: 1,
        max_capacity: 25,
        current_panel_count: 25,
        status: 'COMPLETE',
        panel_type: '72_CELL',
        line_assignment: 'LINE_1',
        total_wattage: 8762.5,
        avg_wattage: 350.5,
        min_wattage: 349.8,
        max_wattage: 351.2,
        created_at: '2024-12-01T10:00:00Z',
        completed_at: '2024-12-01T11:00:00Z',
        created_by: 'SYSTEM',
        order_number: 'MO-001',
        target_quantity: 100,
        completed_quantity: 100,
        failed_quantity: 5
      };
      
      db.query.mockResolvedValue({ rows: [mockDbRow] });
      
      const result = await palletDataService.getPalletBasicInfo(palletId);
      
      // Method converts to camelCase
      expect(result).toEqual({
        id: 1,
        palletNumber: 'P2024120110001',
        moId: 1,
        maxCapacity: 25,
        currentPanelCount: 25,
        status: 'COMPLETE',
        panelType: '72_CELL',
        lineAssignment: 'LINE_1',
        totalWattage: 8762.5,
        avgWattage: 350.5,
        minWattage: 349.8,
        maxWattage: 351.2,
        createdAt: '2024-12-01T10:00:00Z',
        completedAt: '2024-12-01T11:00:00Z',
        createdBy: 'SYSTEM',
        orderNumber: 'MO-001',
        targetQuantity: 100,
        completedQuantity: 100,
        failedQuantity: 5
      });
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [palletId]
      );
    });

    test('should return null for non-existent pallet', async () => {
      const palletId = 999;
      db.query.mockResolvedValue({ rows: [] });
      
      const result = await palletDataService.getPalletBasicInfo(palletId);
      
      expect(result).toBeNull();
    });
  });

  describe('getPalletPanelData', () => {
    test('should return pallet panel data', async () => {
      const palletId = 1;
      const mockPanelData = [
        {
          id: 1,
          pallet_id: 1,
          panel_id: 1,
          position: 1,
          panel_barcode: 'PANEL-001',
          panel_wattage: 350.5,
          panel_vmp: 40.2,
          panel_imp: 8.72,
          assigned_at: '2024-12-01T10:00:00Z',
          assigned_by: 'SYSTEM',
          quality_status: 'PASSED',
          current_station: 'STATION_4',
          wattage_pmax: null,
          vmp: null,
          imp: null,
          final_grade_metadata: null,
          manufacturing_order_number: 'MO-001'
        },
        {
          id: 2,
          pallet_id: 1,
          panel_id: 2,
          position: 2,
          panel_barcode: 'PANEL-002',
          panel_wattage: 349.8,
          panel_vmp: 40.1,
          panel_imp: 8.71,
          assigned_at: '2024-12-01T10:05:00Z',
          assigned_by: 'SYSTEM',
          quality_status: 'PASSED',
          current_station: 'STATION_4',
          wattage_pmax: null,
          vmp: null,
          imp: null,
          final_grade_metadata: null,
          manufacturing_order_number: 'MO-001'
        }
      ];
      
      db.query.mockResolvedValue({ rows: mockPanelData });
      
      const result = await palletDataService.getPalletPanelData(palletId);
      
      // Method adds final_grade and manufacturing_order_number fields
      expect(result).toEqual([
        {
          ...mockPanelData[0],
          final_grade: 'A', // Default when no metadata
          manufacturing_order_number: 'MO-001'
        },
        {
          ...mockPanelData[1],
          final_grade: 'A', // Default when no metadata
          manufacturing_order_number: 'MO-001'
        }
      ]);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [palletId]
      );
    });
  });

  describe('validatePalletData', () => {
    test('should pass validation with valid data', async () => {
      // Method expects camelCase from getPalletBasicInfo
      const palletInfo = {
        id: 1,
        currentPanelCount: 2
      };
      
      const panelData = [
        {
          position: 1,
          panel_barcode: 'PANEL-001',
          panel_wattage: 350.5,
          assigned_at: '2024-12-01T10:00:00Z'
        },
        {
          position: 2,
          panel_barcode: 'PANEL-002',
          panel_wattage: 349.8,
          assigned_at: '2024-12-01T10:05:00Z'
        }
      ];
      
      await expect(
        palletDataService.validatePalletData(palletInfo, panelData)
      ).resolves.not.toThrow();
    });

    test('should fail validation with missing pallet info', async () => {
      const panelData = [{ panel_barcode: 'PANEL-001' }];
      
      await expect(
        palletDataService.validatePalletData(null, panelData)
      ).rejects.toThrow(PalletDataError);
    });

    test('should fail validation with panel count mismatch', async () => {
      // Method expects camelCase
      const palletInfo = {
        id: 1,
        currentPanelCount: 3
      };
      
      const panelData = [
        { panel_barcode: 'PANEL-001', panel_wattage: 350.5, assigned_at: '2024-12-01T10:00:00Z' },
        { panel_barcode: 'PANEL-002', panel_wattage: 349.8, assigned_at: '2024-12-01T10:05:00Z' }
      ];
      
      await expect(
        palletDataService.validatePalletData(palletInfo, panelData)
      ).rejects.toThrow(PalletDataError);
    });

    test('should fail validation with missing required fields', async () => {
      // Method expects camelCase
      const palletInfo = {
        id: 1,
        currentPanelCount: 1
      };
      
      const panelData = [
        {
          position: 1,
          panel_barcode: null, // Missing barcode
          panel_wattage: 350.5,
          assigned_at: '2024-12-01T10:00:00Z'
        }
      ];
      
      await expect(
        palletDataService.validatePalletData(palletInfo, panelData)
      ).rejects.toThrow(PalletDataError);
    });
  });

  describe('calculateWattageStatistics', () => {
    test('should calculate correct wattage statistics', () => {
      const panelData = [
        { panel_wattage: 350.5 },
        { panel_wattage: 349.8 },
        { panel_wattage: 351.2 },
        { panel_wattage: 350.0 }
      ];
      
      const result = palletDataService.calculateWattageStatistics(panelData);
      
      expect(result.total).toBe(1401.5);
      expect(result.average).toBe(350.375);
      expect(result.minimum).toBe(349.8);
      expect(result.maximum).toBe(351.2);
      expect(result.range).toBe(1.4);
      expect(result.dataPoints).toBe(4);
    });

    test('should handle empty panel data', () => {
      const panelData = [];
      
      const result = palletDataService.calculateWattageStatistics(panelData);
      
      expect(result.total).toBe(0);
      expect(result.average).toBe(0);
      expect(result.minimum).toBe(0);
      expect(result.maximum).toBe(0);
      expect(result.range).toBe(0);
    });

    test('should handle invalid wattage values', () => {
      const panelData = [
        { panel_wattage: 350.5 },
        { panel_wattage: null },
        { panel_wattage: 'invalid' },
        { panel_wattage: 349.8 }
      ];
      
      const result = palletDataService.calculateWattageStatistics(panelData);
      
      expect(result.dataPoints).toBe(2); // Only valid values
      expect(result.total).toBe(700.3);
    });
  });

  describe('calculateElectricalStatistics', () => {
    test('should calculate electrical statistics correctly', () => {
      const panelData = [
        { panel_vmp: 40.2, panel_imp: 8.72 },
        { panel_vmp: 40.1, panel_imp: 8.71 },
        { panel_vmp: 40.3, panel_imp: 8.73 },
        { panel_vmp: null, panel_imp: 8.70 } // Missing Vmp
      ];
      
      const result = palletDataService.calculateElectricalStatistics(panelData);
      
      expect(result.vmp.dataPoints).toBe(3);
      expect(result.imp.dataPoints).toBe(4);
      expect(result.dataCompleteness.vmp).toBe(75); // 3/4 * 100
      expect(result.dataCompleteness.imp).toBe(100); // 4/4 * 100
    });
  });

  describe('calculateQualityMetrics', () => {
    test('should calculate quality metrics correctly', () => {
      // Method uses 'status' field, not 'quality_status'
      const panelData = [
        { status: 'COMPLETED' },
        { status: 'COMPLETED' },
        { status: 'COMPLETED' },
        { status: 'IN_PROGRESS' },
        { status: 'COMPLETED' }
      ];
      
      const result = palletDataService.calculateQualityMetrics(panelData);
      
      expect(result.passCount).toBe(4); // 4 COMPLETED
      expect(result.failCount).toBe(0); // Failed panels don't make it to pallets
      expect(result.passRate).toBe(80); // 4/5 * 100
      expect(result.qualityConsistency).toBe(false); // Not all COMPLETED
    });

    test('should detect consistent quality', () => {
      // Method uses 'status' field
      const panelData = [
        { status: 'COMPLETED' },
        { status: 'COMPLETED' },
        { status: 'COMPLETED' }
      ];
      
      const result = palletDataService.calculateQualityMetrics(panelData);
      
      expect(result.qualityConsistency).toBe(true); // All COMPLETED
    });
  });

  describe('calculateTimelineData', () => {
    test('should calculate timeline data correctly', () => {
      const panelData = [
        { assigned_at: '2024-12-01T10:00:00Z' },
        { assigned_at: '2024-12-01T10:05:00Z' },
        { assigned_at: '2024-12-01T10:10:00Z' }
      ];
      
      const result = palletDataService.calculateTimelineData(panelData);
      
      expect(result.assignmentCount).toBe(3);
      expect(result.totalDuration).toBe(600000); // 10 minutes in milliseconds
      expect(result.averageInterval).toBe(300000); // 5 minutes in milliseconds
    });

    test('should handle empty timeline data', () => {
      const panelData = [];
      
      const result = palletDataService.calculateTimelineData(panelData);
      
      expect(result.firstAssignment).toBeNull();
      expect(result.lastAssignment).toBeNull();
      expect(result.totalDuration).toBe(0);
    });
  });

  describe('compilePalletData', () => {
    test('should compile complete pallet data', async () => {
      const palletId = 1;
      const mockPalletInfo = {
        id: 1,
        pallet_number: 'P2024120110001',
        mo_id: 1,
        current_panel_count: 2,
        panel_type: '72_CELL'
      };
      
      const mockPanelData = [
        {
          position: 1,
          panel_barcode: 'PANEL-001',
          panel_wattage: 350.5,
          panel_vmp: 40.2,
          panel_imp: 8.72,
          assigned_at: '2024-12-01T10:00:00Z',
          quality_status: 'PASSED'
        },
        {
          position: 2,
          panel_barcode: 'PANEL-002',
          panel_wattage: 349.8,
          panel_vmp: 40.1,
          panel_imp: 8.71,
          assigned_at: '2024-12-01T10:05:00Z',
          quality_status: 'PASSED'
        }
      ];
      
      // Mock service methods
      jest.spyOn(palletDataService, 'getPalletBasicInfo').mockResolvedValue(mockPalletInfo);
      jest.spyOn(palletDataService, 'getPalletPanelData').mockResolvedValue(mockPanelData);
      jest.spyOn(palletDataService, 'validatePalletData').mockResolvedValue();
      jest.spyOn(palletDataService, 'compileAggregatedData').mockResolvedValue({
        totalPanels: 2,
        wattageStats: { total: 700.3, average: 350.15 },
        qualityMetrics: { passRate: 100 }
      });
      jest.spyOn(palletDataService, 'generateAuditTrail').mockResolvedValue({
        compilationTimestamp: '2024-12-01T12:00:00Z'
      });
      jest.spyOn(palletDataService, 'performDataIntegrityChecks').mockResolvedValue([
        { check: 'panel_count_consistency', status: 'PASS' }
      ]);
      
      const result = await palletDataService.compilePalletData(palletId);
      
      expect(result).toEqual({
        palletInfo: mockPalletInfo,
        panelData: mockPanelData,
        aggregatedData: expect.objectContaining({
          totalPanels: 2,
          wattageStats: expect.objectContaining({
            total: 700.3
          })
        }),
        auditTrail: expect.objectContaining({
          compilationTimestamp: '2024-12-01T12:00:00Z'
        }),
        compilationTimestamp: expect.any(String),
        dataIntegrity: {
          status: 'VALID',
          checks: expect.any(Array)
        }
      });
    });

    test('should handle pallet not found', async () => {
      const palletId = 999;
      
      jest.spyOn(palletDataService, 'getPalletBasicInfo').mockResolvedValue(null);
      
      await expect(
        palletDataService.compilePalletData(palletId)
      ).rejects.toThrow(PalletDataError);
    });
  });

  describe('getPalletDataSummary', () => {
    test('should return pallet data summary', async () => {
      const palletId = 1;
      // getPalletBasicInfo returns camelCase, so mock should match
      const mockPalletInfo = {
        id: 1,
        palletNumber: 'P2024120110001',
        moId: 1,
        orderNumber: 'MO-001',
        status: 'COMPLETE',
        completedAt: '2024-12-01T11:00:00Z'
      };
      
      const mockPanelData = [
        { panel_wattage: 350.5, quality_status: 'PASSED' },
        { panel_wattage: 349.8, quality_status: 'PASSED' }
      ];
      
      jest.spyOn(palletDataService, 'getPalletBasicInfo').mockResolvedValue(mockPalletInfo);
      jest.spyOn(palletDataService, 'getPalletPanelData').mockResolvedValue(mockPanelData);
      jest.spyOn(palletDataService, 'compileAggregatedData').mockResolvedValue({
        totalPanels: 2,
        wattageStats: { total: 700.3, average: 350.15 },
        qualityMetrics: { passRate: 100 }
      });
      
      const result = await palletDataService.getPalletDataSummary(palletId);
      
      expect(result).toEqual({
        palletId: 1,
        palletNumber: 'P2024120110001',
        moId: 1,
        orderNumber: 'MO-001',
        panelCount: 2,
        totalWattage: 700.3,
        averageWattage: 350.15,
        qualityPassRate: 100,
        status: 'COMPLETE',
        completedAt: '2024-12-01T11:00:00Z'
      });
    });

    test('should return null for non-existent pallet', async () => {
      const palletId = 999;
      
      jest.spyOn(palletDataService, 'getPalletBasicInfo').mockResolvedValue(null);
      
      const result = await palletDataService.getPalletDataSummary(palletId);
      
      expect(result).toBeNull();
    });
  });

  describe('getStatus', () => {
    test('should return service status', () => {
      const status = palletDataService.getStatus();
      
      expect(status).toEqual({
        initialized: true,
        config: expect.objectContaining({
          validation: expect.objectContaining({
            requireSerialNumbers: true,
            requireWattageData: true
          })
        }),
        timestamp: expect.any(String)
      });
    });
  });

  describe('Error Handling', () => {
    test('should create PalletDataError with correct properties', () => {
      const error = new PalletDataError(
        'Test error',
        'TEST_ERROR',
        { test: 'data' }
      );
      
      expect(error.name).toBe('PalletDataError');
      expect(error.code).toBe('TEST_ERROR');
      expect(error.details).toEqual({ test: 'data' });
      expect(error.timestamp).toBeDefined();
    });
  });
});
