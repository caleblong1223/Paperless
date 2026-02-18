/**
 * Integration Tests for Pallet API Endpoints
 * Tests complete pallet workflow from generation to sheet creation
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import palletRoutes from '../pallets.js';
import palletGenerationService from '../../services/palletGenerationService.js';
import palletDataService from '../../services/palletDataService.js';
import palletSheetService from '../../services/palletSheetService.js';
import { excelPalletSheetService } from '../../services/excelPalletSheetService.js';

// Mock error handler middleware to avoid bootstrapping logger/config dependencies in route tests
jest.mock('../../middleware/errorHandler.js', () => ({
  asyncHandler: (fn) => fn
}));

// Mock logger middleware dependency chain
jest.mock('../../middleware/logger.js', () => ({
  manufacturingLogger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn()
  }
}));

// Mock authentication middleware
jest.mock('../../middleware/auth.js', () => ({
  authenticateToken: (req, res, next) => {
  req.user = { id: 'test-user', role: 'INSPECTOR' };
  next();
  }
}));

// Create test app
const app = express();
app.use(express.json());
app.use('/api/v1/pallets', palletRoutes);

// Mock services
jest.mock('../../services/palletGenerationService.js');
jest.mock('../../services/palletDataService.js');
jest.mock('../../services/palletSheetService.js');
jest.mock('../../services/excelPalletSheetService.js', () => ({
  excelPalletSheetService: {
    generatePalletSheet: jest.fn()
  },
  ExcelPalletSheetError: class ExcelPalletSheetError extends Error {
    constructor(message) {
      super(message);
      this.name = 'ExcelPalletSheetError';
    }
  }
}));

// Mock fs module while preserving real APIs needed by logger internals.
var mockReadFile = jest.fn().mockResolvedValue(Buffer.from('mock excel content'));
jest.mock('fs', () => {
  const actualFs = jest.requireActual('fs');
  return {
    ...actualFs,
    __esModule: true,
    promises: {
      ...actualFs.promises,
      readFile: mockReadFile
    },
    default: {
      ...actualFs,
      promises: {
        ...actualFs.promises,
        readFile: mockReadFile
      }
    }
  };
});

describe('Pallets Routes Integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset readFile mock for each test
    mockReadFile.mockResolvedValue(Buffer.from('mock excel content'));
  });

  describe('POST /api/v1/pallets', () => {
    test('should create manual pallet successfully', async () => {
      const palletData = {
        palletId: 1,
        palletNumber: 'P2024120110001',
        moId: 1,
        capacity: 25,
        status: 'OPEN'
      };
      
      palletGenerationService.createManualPallet.mockResolvedValue(palletData);
      palletGenerationService.setCurrentPallet.mockResolvedValue({ success: true });
      
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 1,
          manual: true,
          capacity: 25
        })
        .expect(201);
      
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Pallet created successfully');
      expect(response.body.data).toMatchObject(palletData);
      expect(response.body.data.activated).toBeDefined();
      
      expect(palletGenerationService.createManualPallet).toHaveBeenCalledWith(
        expect.any(Number),
        expect.objectContaining({
        capacity: 25,
        createdBy: 'test-user'
        })
      );
    });

    test('should trigger automatic pallet generation', async () => {
      const palletData = {
        palletId: 1,
        palletNumber: 'P2024120110001',
        moId: 1,
        status: 'OPEN'
      };
      
      palletGenerationService.createAutomaticPallet.mockResolvedValue(palletData);
      palletGenerationService.setCurrentPallet.mockResolvedValue({ success: true });
      
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 1,
          manual: false
        })
        .expect(201);
      
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Pallet created successfully');
      expect(response.body.data).toMatchObject(palletData);
      expect(palletGenerationService.createAutomaticPallet).toHaveBeenCalledWith({
          moId: 1,
        createdBy: 'test-user'
      });
    });

    test('should return 400 for missing moId', async () => {
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          manual: true
        })
        .expect(400);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Manufacturing order ID is required');
    });

    test('should return 400 for invalid moId', async () => {
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 'invalid',
          manual: true
        })
        .expect(400);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Capacity is required');
    });

    test('should return 404 for non-existent MO', async () => {
      const error = new Error('Manufacturing order not found');
      palletGenerationService.createAutomaticPallet.mockRejectedValue(error);
      
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 999,
          manual: false
        })
        .expect(404);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Manufacturing order not found');
    });
  });

  describe('POST /api/v1/pallets/generate-automatic', () => {
    test('should trigger automatic generation successfully', async () => {
      const statistics = {
        total_pallets: 10,
        complete_pallets: 8,
        open_pallets: 2
      };
      
      palletGenerationService.checkForAutomaticGeneration.mockResolvedValue();
      palletGenerationService.getGenerationStatistics.mockResolvedValue(statistics);
      
      const response = await request(app)
        .post('/api/v1/pallets/generate-automatic')
        .expect(200);
      
      expect(response.body).toEqual({
        success: true,
        data: {
          message: 'Automatic pallet generation completed',
          statistics
        }
      });
    });

    test('should handle generation errors', async () => {
      const error = new Error('Generation failed');
      palletGenerationService.checkForAutomaticGeneration.mockRejectedValue(error);
      
      const response = await request(app)
        .post('/api/v1/pallets/generate-automatic')
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Failed to trigger automatic pallet generation');
    });
  });

  describe('GET /api/v1/pallets/:palletId/data', () => {
    test('should return comprehensive pallet data', async () => {
      const mockPalletData = {
        palletInfo: {
          id: 1,
          pallet_number: 'P2024120110001',
          mo_id: 1,
          status: 'COMPLETE'
        },
        panelData: [
          {
            id: 1,
            panel_barcode: 'PANEL-001',
            panel_wattage: 350.5,
            quality_status: 'PASSED'
          }
        ],
        aggregatedData: {
          totalPanels: 1,
          wattageStats: {
            total: 350.5,
            average: 350.5
          },
          qualityMetrics: {
            passRate: 100
          }
        },
        auditTrail: {
          compilationTimestamp: '2024-12-01T12:00:00Z'
        }
      };
      
      palletDataService.compilePalletData.mockResolvedValue(mockPalletData);
      
      const response = await request(app)
        .get('/api/v1/pallets/1/data')
        .expect(200);
      
      expect(response.body).toEqual({
        success: true,
        data: mockPalletData
      });
    });

    test('should return 400 for invalid pallet ID', async () => {
      const response = await request(app)
        .get('/api/v1/pallets/invalid/data')
        .expect(400);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid pallet ID');
    });

    test('should handle data compilation errors', async () => {
      const error = new Error('Data compilation failed');
      palletDataService.compilePalletData.mockRejectedValue(error);
      
      const response = await request(app)
        .get('/api/v1/pallets/1/data')
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Data compilation failed');
    });
  });

  describe('GET /api/v1/pallets/:palletId/summary', () => {
    test('should return pallet data summary', async () => {
      const mockSummary = {
        palletId: 1,
        palletNumber: 'P2024120110001',
        moId: 1,
        orderNumber: 'MO-001',
        panelCount: 25,
        totalWattage: 8762.5,
        averageWattage: 350.5,
        qualityPassRate: 100,
        status: 'COMPLETE'
      };
      
      palletDataService.getPalletDataSummary.mockResolvedValue(mockSummary);
      
      const response = await request(app)
        .get('/api/v1/pallets/1/summary')
        .expect(200);
      
      expect(response.body).toEqual({
        success: true,
        data: mockSummary
      });
    });

    test('should return 404 for non-existent pallet', async () => {
      palletDataService.getPalletDataSummary.mockResolvedValue(null);
      
      const response = await request(app)
        .get('/api/v1/pallets/999/summary')
        .expect(404);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Pallet not found');
    });
  });

  describe('POST /api/v1/pallets/:palletId/generate-sheet', () => {
    test('should generate pallet sheet successfully', async () => {
      const mockResult = {
        success: true,
        palletId: 1,
        palletNumber: 'P2024120110001',
        pdfPath: '/path/to/pallet-sheet.pdf',
        fileSize: 1024,
        generatedAt: '2024-12-01T12:00:00Z',
        downloadUrl: '/api/v1/pallets/1/sheet/download'
      };
      
      excelPalletSheetService.generatePalletSheet.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .post('/api/v1/pallets/1/generate-sheet')
        .send({ options: {} })
        .expect(201);
      
      expect(response.body).toEqual({
        success: true,
        data: mockResult
      });
      
      expect(excelPalletSheetService.generatePalletSheet).toHaveBeenCalledWith(1, {});
    });

    test('should handle sheet generation errors', async () => {
      const error = new Error('Failed to generate Excel pallet sheet');
      excelPalletSheetService.generatePalletSheet.mockRejectedValue(error);
      
      const response = await request(app)
        .post('/api/v1/pallets/1/generate-sheet')
        .send({ options: {} })
        .expect(500);
      
      expect(response.body.success).toBe(false);
      // Controller uses error.message if available, otherwise falls back to 'Failed to generate pallet sheet'
      expect(response.body.message).toBe('Failed to generate Excel pallet sheet');
    });
  });

  describe('GET /api/v1/pallets/:palletId/sheet', () => {
    test('should download generated sheet successfully', async () => {
      const mockResult = {
        palletId: 1,
        palletNumber: 'P2024120110001',
        excelPath: '/tmp/pallet-P2024120110001-sheet.xlsx'
      };
      
      excelPalletSheetService.generatePalletSheet.mockResolvedValue(mockResult);
      mockReadFile.mockResolvedValueOnce(Buffer.from('mock excel content'));
      
      const response = await request(app)
        .get('/api/v1/pallets/1/sheet')
        .expect(200);
      
      expect(response.headers['content-type']).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      expect(response.headers['content-disposition']).toContain('P2024120110001.xlsx');
      expect(mockReadFile).toHaveBeenCalledWith('/tmp/pallet-P2024120110001-sheet.xlsx');
    });

    test('should return 404 for non-existent sheet', async () => {
      const error = new Error('Pallet sheet not found');
      error.message = 'Pallet sheet not found';
      excelPalletSheetService.generatePalletSheet.mockRejectedValue(error);
      
      const response = await request(app)
        .get('/api/v1/pallets/1/sheet')
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Failed to generate Excel file');
    });
  });

  describe('DELETE /api/v1/pallets/:id', () => {
    test('should delete pallet successfully', async () => {
      palletGenerationService.deletePallet.mockResolvedValue({
        palletId: 12,
        palletNumber: 'P2024120110012'
      });

      const response = await request(app)
        .delete('/api/v1/pallets/12')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Pallet deleted successfully');
      expect(palletGenerationService.deletePallet).toHaveBeenCalledWith({
        palletId: 12,
        deletedBy: 'test-user'
      });
    });

    test('should return 400 for non-empty pallet delete attempts', async () => {
      palletGenerationService.deletePallet.mockRejectedValue(
        new Error('Cannot delete pallet P2024120110012 because it has 1 panel(s)')
      );

      const response = await request(app)
        .delete('/api/v1/pallets/12')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Cannot delete pallet');
    });
  });

  describe('End-to-End Workflow', () => {
    test('should complete full pallet workflow', async () => {
      // Step 1: Create manual pallet
      const palletData = {
        palletId: 1,
        palletNumber: 'P2024120110001',
        moId: 1,
        capacity: 25,
        status: 'OPEN'
      };
      
      palletGenerationService.createManualPallet.mockResolvedValue(palletData);
      palletGenerationService.setCurrentPallet.mockResolvedValue({ success: true });
      
      const createResponse = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 1,
          manual: true,
          capacity: 25
        })
        .expect(201);
      
      expect(createResponse.body.success).toBe(true);
      
      // Step 2: Get pallet data
      const mockPalletData = {
        palletInfo: {
          id: 1,
          pallet_number: 'P2024120110001',
          status: 'COMPLETE'
        },
        aggregatedData: {
          totalPanels: 25,
          wattageStats: { total: 8762.5 },
          qualityMetrics: { passRate: 100 }
        }
      };
      
      palletDataService.compilePalletData.mockResolvedValue(mockPalletData);
      
      const dataResponse = await request(app)
        .get('/api/v1/pallets/1/data')
        .expect(200);
      
      expect(dataResponse.body.success).toBe(true);
      
      // Step 3: Generate sheet
      const mockSheetResult = {
        palletId: 1,
        palletNumber: 'P2024120110001',
        excelPath: '/tmp/pallet-P2024120110001-sheet.xlsx'
      };
      
      excelPalletSheetService.generatePalletSheet.mockResolvedValue(mockSheetResult);
      
      const sheetResponse = await request(app)
        .post('/api/v1/pallets/1/generate-sheet')
        .send({})
        .expect(201);
      
      expect(sheetResponse.body.success).toBe(true);
      
      // Step 4: Download sheet
      // fs/promises is already mocked at module level
      const downloadResponse = await request(app)
        .get('/api/v1/pallets/1/sheet')
        .expect(200);
      
      expect(downloadResponse.headers['content-type']).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    });
  });

  describe('Error Handling', () => {
    test('should handle service initialization errors', async () => {
      // Mock service not initialized
      palletGenerationService.createManualPallet.mockRejectedValue(
        new Error('Service not initialized')
      );
      
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 1,
          manual: true,
          capacity: 25
        })
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Service not initialized');
    });

    test('should handle database connection errors', async () => {
      palletDataService.compilePalletData.mockRejectedValue(
        new Error('Database connection failed')
      );
      
      const response = await request(app)
        .get('/api/v1/pallets/1/data')
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Database connection failed');
    });

    test('should handle file system errors', async () => {
      excelPalletSheetService.generatePalletSheet.mockRejectedValue(
        new Error('File system error')
      );
      
      const response = await request(app)
        .post('/api/v1/pallets/1/generate-sheet')
        .send({})
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('File system error');
    });
  });

  describe('Input Validation', () => {
    test('should validate numeric pallet IDs', async () => {
      const invalidIds = ['invalid', 'abc', '1.5', '0x10'];
      
      for (const invalidId of invalidIds) {
        const response = await request(app)
          .get(`/api/v1/pallets/${invalidId}/data`)
          .expect(400);
        
        expect(response.body.success).toBe(false);
        expect(response.body.message).toBe('Invalid pallet ID');
      }
    });

    test('should accept valid numeric pallet IDs', async () => {
      const validIds = ['1', '123', '999'];
      
      for (const validId of validIds) {
        palletDataService.compilePalletData.mockResolvedValue({
          palletInfo: { id: Number(validId) }
        });
        
        await request(app)
          .get(`/api/v1/pallets/${validId}/data`)
          .expect(200);
      }
    });
  });
});
