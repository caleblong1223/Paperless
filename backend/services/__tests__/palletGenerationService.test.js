/**
 * Unit Tests for Pallet Generation Service
 * Tests automatic and manual pallet creation functionality
 */

import { jest } from '@jest/globals';
import palletGenerationService, { PalletGenerationError } from '../palletGenerationService.js';

// Mock dependencies
jest.mock('../../config/database.js', () => ({
  query: jest.fn(),
  getClient: jest.fn(),
  getPool: jest.fn(() => ({}))
}));

jest.mock('../../middleware/logger.js', () => ({
  manufacturingLogger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  }
}));

jest.mock('../eventWebSocket.js', () => ({
  getEventWebSocket: jest.fn(() => ({
    emit: jest.fn()
  }))
}));

import db from '../../config/database.js';
import { manufacturingLogger } from '../../middleware/logger.js';
import { getEventWebSocket } from '../eventWebSocket.js';

describe('PalletGenerationService', () => {
  let mockClient;
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mock client
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    
    db.getClient.mockResolvedValue(mockClient);
    db.getPool.mockReturnValue({});
  });

  describe('Initialization', () => {
    test('should initialize successfully', async () => {
      await palletGenerationService.initialize();
      
      expect(manufacturingLogger.info).toHaveBeenCalledWith(
        'Initializing Pallet Generation Service'
      );
      expect(manufacturingLogger.info).toHaveBeenCalledWith(
        'Pallet Generation Service initialized successfully'
      );
    });

  });

  describe('getActiveManufacturingOrders', () => {
    test('should return active manufacturing orders', async () => {
      const mockMOs = [
        {
          id: 1,
          order_number: 'MO-001',
          panel_type: '72_CELL',
          target_quantity: 100,
          completed_quantity: 25,
          status: 'IN_PROGRESS',
          line_assignment: 'LINE_1'
        },
        {
          id: 2,
          order_number: 'MO-002',
          panel_type: '144_CELL',
          target_quantity: 50,
          completed_quantity: 26,
          status: 'ACTIVE',
          line_assignment: 'LINE_2'
        }
      ];
      
      db.query.mockResolvedValue({ rows: mockMOs });
      
      const result = await palletGenerationService.getActiveManufacturingOrders();
      
      expect(result).toEqual(mockMOs);
      expect(db.query).toHaveBeenCalledWith(expect.stringContaining('SELECT'));
    });

    test('should handle database errors', async () => {
      const error = new Error('Database connection failed');
      db.query.mockRejectedValue(error);
      
      await expect(palletGenerationService.getActiveManufacturingOrders()).rejects.toThrow(error);
    });
  });

  describe('getReadyPanelsForPallet', () => {
    test('should return panels ready for palletization', async () => {
      const moId = 1;
      const mockPanels = [
        {
          id: 1,
          barcode: 'PANEL-001',
          panel_type: '72_CELL',
          wattage: 350.5,
          vmp: 40.2,
          imp: 8.72,
          quality_status: 'PASSED',
          current_station: 'STATION_4'
        },
        {
          id: 2,
          barcode: 'PANEL-002',
          panel_type: '72_CELL',
          wattage: 349.8,
          vmp: 40.1,
          imp: 8.71,
          quality_status: 'PASSED',
          current_station: 'STATION_4'
        }
      ];
      
      db.query.mockResolvedValue({ rows: mockPanels });
      
      const result = await palletGenerationService.getReadyPanelsForPallet(moId);
      
      expect(result).toEqual(mockPanels);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [moId]
      );
    });
  });

  describe('getRequiredCapacity', () => {
    test('should return large panel capacity for 144-cell panels', () => {
      const result = palletGenerationService.getRequiredCapacity('144_CELL');
      expect(result).toBe(26);
    });

    test('should return default capacity for other panel types', () => {
      const result = palletGenerationService.getRequiredCapacity('72_CELL');
      expect(result).toBe(25);
    });

    test('should return default capacity for unknown panel types', () => {
      const result = palletGenerationService.getRequiredCapacity('UNKNOWN');
      expect(result).toBe(25);
    });
  });

  describe('generatePalletNumber', () => {
    test('should return pallet number from database function', async () => {
      const moId = 1;
      db.query.mockResolvedValue({ rows: [{ pallet_number: 'PLTMO-2025-0001001' }] });

      const result = await palletGenerationService.generatePalletNumber(moId);

      expect(result).toBe('PLTMO-2025-0001001');
      expect(db.query).toHaveBeenCalledWith(
        'SELECT generate_pallet_number($1) AS pallet_number',
        [moId]
      );
    });

    test('should throw when database function fails to return value', async () => {
      const moId = 1;
      db.query.mockResolvedValue({ rows: [] });

      await expect(
        palletGenerationService.generatePalletNumber(moId)
      ).rejects.toThrow(PalletGenerationError);

      expect(db.query).toHaveBeenCalledWith(
        'SELECT generate_pallet_number($1) AS pallet_number',
        [moId]
      );
    });
  });

  describe('createAutomaticPallet', () => {
    test('should create automatic pallet successfully', async () => {
      const mo = {
        id: 1,
        order_number: 'MO-001',
        panel_type: '72_CELL',
        line_assignment: 'LINE_1'
      };
      
      const panels = [
        {
          id: 1,
          barcode: 'PANEL-001',
          panel_type: '72_CELL',
          wattage: 350.5,
          vmp: 40.2,
          imp: 8.72
        },
        {
          id: 2,
          barcode: 'PANEL-002',
          panel_type: '72_CELL',
          wattage: 349.8,
          vmp: 40.1,
          imp: 8.71
        }
      ];
      
      // Mock database operations
      mockClient.query.mockImplementation(async (query) => {
        if (typeof query === 'string' && query.includes('INSERT INTO pallets')) {
          return { rows: [{ id: 100 }] };
        }
        return {};
      });
      
      // Mock pallet number generation
      jest.spyOn(palletGenerationService, 'generatePalletNumber').mockResolvedValue('P2024120110001');
      jest.spyOn(palletGenerationService, 'addPanelsToPallet').mockResolvedValue();
      jest.spyOn(palletGenerationService, 'updatePalletStatistics').mockResolvedValue();
      
      const result = await palletGenerationService.createAutomaticPallet(mo, panels);
      
      expect(result).toEqual({
        palletId: 100,
        palletNumber: 'P2024120110001',
        moId: 1,
        panelCount: 2,
        status: 'COMPLETE'
      });
      
      expect(manufacturingLogger.info).toHaveBeenCalledWith(
        'Automatic pallet created',
        expect.objectContaining({
          palletId: 100,
          palletNumber: 'P2024120110001',
          moId: 1,
          panelCount: 2
        })
      );
    });

    test('should handle automatic pallet creation errors', async () => {
      const mo = { id: 1 };
      const panels = [{ id: 1, barcode: 'PANEL-001' }];
      
      mockClient.query
        .mockRejectedValueOnce(new Error('Database error'))
        .mockResolvedValue({});
      
      await expect(
        palletGenerationService.createAutomaticPallet(mo, panels)
      ).rejects.toThrow(PalletGenerationError);
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('createManualPallet', () => {
    test('should create manual pallet successfully', async () => {
      const moId = 1;
      const options = {
        capacity: 30,
        createdBy: 'test-user'
      };
      
      const mockMO = {
        id: 1,
        order_number: 'MO-001',
        panel_type: '72_CELL',
        line_assignment: 'LINE_1'
      };
      
      // Mock database operations
      mockClient.query.mockImplementation(async (query) => {
        if (typeof query === 'string' && query.includes('SELECT * FROM manufacturing_orders')) {
          return { rows: [mockMO] };
        }
        if (typeof query === 'string' && query.includes('INSERT INTO pallets')) {
          return { rows: [{ id: 100 }] };
        }
        return {};
      });
      
      // Mock pallet number generation
      jest.spyOn(palletGenerationService, 'generatePalletNumber').mockResolvedValue('P2024120110002');
      
      const result = await palletGenerationService.createManualPallet(moId, options);
      
      expect(result).toEqual({
        palletId: 100,
        palletNumber: 'P2024120110002',
        moId: 1,
        capacity: 30,
        quantity: 30,
        status: 'OPEN',
        isPartialPallet: false
      });
    });

    test('should handle MO not found error', async () => {
      const moId = 999;
      const options = { capacity: 25 };
      
      mockClient.query.mockImplementation(async (query) => {
        if (typeof query === 'string' && query.includes('SELECT * FROM manufacturing_orders')) {
          return { rows: [] };
        }
        return {};
      });
      
      await expect(
        palletGenerationService.createManualPallet(moId, options)
      ).rejects.toThrow(PalletGenerationError);
    });
  });

  describe('addPanelToPallet (mixed MO)', () => {
    test('should allow adding a panel from a different MO to the pallet', async () => {
      const panelId = 'panel-uuid-1';
      const palletId = 101;

      db.query.mockImplementation(async (query, params = []) => {
        const sql = String(query);

        if (sql.includes('SELECT id, barcode, panel_type, wattage_pmax, vmp, imp, status, mo_id')) {
          return {
            rows: [{
              id: panelId,
              barcode: 'CRS26WT7200019',
              panel_type: '220WT',
              wattage_pmax: 225,
              vmp: 30.1,
              imp: 7.48,
              status: 'COMPLETED',
              mo_id: 2,
              station_1_completed_at: '2026-02-16T00:00:00.000Z',
              station_2_completed_at: '2026-02-16T00:00:00.000Z',
              station_3_completed_at: '2026-02-16T00:00:00.000Z',
              station_4_completed_at: '2026-02-16T00:00:00.000Z'
            }]
          };
        }

        if (sql.includes('FROM pallets p') && sql.includes('GROUP BY p.id')) {
          return {
            rows: [{
              id: palletId,
              pallet_number: 'PLTMO-2026-0001001',
              mo_id: 1,
              max_capacity: 25,
              current_panel_count: 0,
              status: 'OPEN',
              actual_panel_count: 0
            }]
          };
        }

        if (sql.includes('SELECT id, pallet_id, position FROM pallet_panels WHERE panel_id = $1')) {
          return { rows: [] };
        }

        if (sql.includes('INSERT INTO pallet_panels')) {
          return { rows: [{ id: 5001, position: 1 }] };
        }

        if (sql.includes('SELECT status FROM pallets WHERE id = $1')) {
          return { rows: [{ status: 'OPEN' }] };
        }

        return { rows: [] };
      });

      jest.spyOn(palletGenerationService, 'logPalletAssignmentEvent').mockResolvedValue();

      const result = await palletGenerationService.addPanelToPallet({
        palletId,
        panelId,
        position: 1,
        addedBy: 'test-user',
        finalGrade: 'A'
      });

      expect(result).toEqual({
        id: 5001,
        position: 1,
        panel: {
          id: panelId,
          barcode: 'CRS26WT7200019',
          wattage: 225,
          vmp: 30.1,
          imp: 7.48
        }
      });
    });
  });

  describe('getGenerationStatistics', () => {
    test('should return generation statistics', async () => {
      const mockStats = {
        total_pallets: 10,
        complete_pallets: 8,
        open_pallets: 2,
        avg_panel_count: 24.5,
        total_panels_palletized: 245
      };
      
      db.query.mockResolvedValue({ rows: [mockStats] });
      
      const result = await palletGenerationService.getGenerationStatistics();
      
      expect(result).toEqual(mockStats);
    });
  });

  describe('getCurrentPallet', () => {
    test('should return null for user-scoped request when no active pallet is set', async () => {
      db.query.mockResolvedValueOnce({ rows: [] });

      const result = await palletGenerationService.getCurrentPallet({ userId: 'user-1' });

      expect(result).toBeNull();
      expect(db.query).toHaveBeenCalledTimes(1);
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('FROM system_configurations'),
        expect.arrayContaining([expect.arrayContaining([
          'pallet_manager.current_pallet_id.user.user-1',
          'pallet_manager.current_pallet_id'
        ])])
      );
    });

    test('should fallback to latest open/full pallet for non-user-scoped request', async () => {
      const fallbackPallet = {
        id: 42,
        palletNumber: 'P20260042',
        status: 'OPEN'
      };

      db.query
        .mockResolvedValueOnce({ rows: [] }) // no configured active pallet
        .mockResolvedValueOnce({ rows: [fallbackPallet] }); // fallback query

      const result = await palletGenerationService.getCurrentPallet();

      expect(result).toEqual(fallbackPallet);
      expect(db.query).toHaveBeenCalledTimes(2);
      expect(db.query).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining("WHERE p.status IN ('OPEN','FULL')")
      );
    });
  });

  describe('getStatus', () => {
    test('should return service status', () => {
      const status = palletGenerationService.getStatus();
      
      expect(status).toEqual(
        expect.objectContaining({
          initialized: true,
          autoGenerationEnabled: false,
          activePallets: 0,
          config: expect.objectContaining({
            defaultCapacity: 25,
            largePanelCapacity: 26,
            autoGenerationEnabled: false,
            checkInterval: 30000,
            requireSamePanelType: true,
            requireSameManufacturingOrder: false,
            qualityThresholds: expect.objectContaining({
              minPassRate: 0.95,
              maxReworkRate: 0.05
            })
          })
        })
      );
      expect(status.generationHistorySize).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Error Handling', () => {
    test('should create PalletGenerationError with correct properties', () => {
      const error = new PalletGenerationError(
        'Test error',
        'TEST_ERROR',
        { test: 'data' }
      );
      
      expect(error.name).toBe('PalletGenerationError');
      expect(error.code).toBe('TEST_ERROR');
      expect(error.details).toEqual({ test: 'data' });
      expect(error.timestamp).toBeDefined();
    });
  });
});
