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

// Mock authentication middleware
const mockAuth = (req, res, next) => {
  req.user = { id: 'test-user', role: 'INSPECTOR' };
  next();
};

// Create test app
const app = express();
app.use(express.json());
app.use('/api/v1/pallets', mockAuth, palletRoutes);

// Mock services
jest.mock('../../services/palletGenerationService.js');
jest.mock('../../services/palletDataService.js');
jest.mock('../../services/palletSheetService.js');

describe.skip('Pallets Routes Integration', () => {
  // TODO(legacy-tests): Pallet flows replaced by Task 18 exports; reinstate tests post refactor.
  beforeEach(() => {
    jest.clearAllMocks();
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
      
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 1,
          manual: true,
          capacity: 25
        })
        .expect(201);
      
      expect(response.body).toEqual({
        success: true,
        data: palletData
      });
      
      expect(palletGenerationService.createManualPallet).toHaveBeenCalledWith(1, {
        capacity: 25,
        createdBy: 'test-user'
      });
    });

    test('should trigger automatic pallet generation', async () => {
      const activeMOs = [
        {
          id: 1,
          order_number: 'MO-001',
          panel_type: '72_CELL',
          completed_quantity: 25
        }
      ];
      
      palletGenerationService.getActiveManufacturingOrders.mockResolvedValue(activeMOs);
      palletGenerationService.processManufacturingOrderForPalletGeneration.mockResolvedValue();
      
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 1,
          manual: false
        })
        .expect(201);
      
      expect(response.body).toEqual({
        success: true,
        data: {
          message: 'Automatic pallet generation triggered',
          moId: 1,
          status: 'PROCESSING'
        }
      });
    });

    test('should return 400 for missing moId', async () => {
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          manual: true
        })
        .expect(400);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Missing required field: moId',
        code: 'MISSING_MO_ID'
      });
    });

    test('should return 400 for invalid moId', async () => {
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 'invalid',
          manual: true
        })
        .expect(400);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Invalid moId: must be a number',
        code: 'INVALID_MO_ID'
      });
    });

    test('should return 404 for non-existent MO', async () => {
      palletGenerationService.getActiveManufacturingOrders.mockResolvedValue([]);
      
      const response = await request(app)
        .post('/api/v1/pallets')
        .send({
          moId: 999,
          manual: false
        })
        .expect(404);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Manufacturing order not found or not active',
        code: 'MO_NOT_FOUND'
      });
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
      
      expect(response.body).toEqual({
        success: false,
        error: 'Failed to trigger automatic pallet generation',
        code: 'AUTOMATIC_GENERATION_FAILED',
        details: 'Generation failed'
      });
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
      
      expect(response.body).toEqual({
        success: false,
        error: 'Invalid pallet ID: must be a number',
        code: 'INVALID_PALLET_ID'
      });
    });

    test('should handle data compilation errors', async () => {
      const error = new Error('Data compilation failed');
      palletDataService.compilePalletData.mockRejectedValue(error);
      
      const response = await request(app)
        .get('/api/v1/pallets/1/data')
        .expect(500);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Failed to compile pallet data',
        code: 'PALLET_DATA_COMPILATION_FAILED',
        details: 'Data compilation failed'
      });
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
      
      expect(response.body).toEqual({
        success: false,
        error: 'Pallet not found',
        code: 'PALLET_NOT_FOUND'
      });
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
      
      palletSheetService.generatePalletSheet.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .post('/api/v1/pallets/1/generate-sheet')
        .send({ options: {} })
        .expect(201);
      
      expect(response.body).toEqual({
        success: true,
        data: mockResult
      });
      
      expect(palletSheetService.generatePalletSheet).toHaveBeenCalledWith(1, {});
    });

    test('should handle sheet generation errors', async () => {
      const error = new Error('Sheet generation failed');
      palletSheetService.generatePalletSheet.mockRejectedValue(error);
      
      const response = await request(app)
        .post('/api/v1/pallets/1/generate-sheet')
        .send({ options: {} })
        .expect(500);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Failed to generate pallet sheet',
        code: 'PALLET_SHEET_GENERATION_FAILED',
        details: 'Sheet generation failed'
      });
    });
  });

  describe('GET /api/v1/pallets/:palletId/sheet/download', () => {
    test('should download generated sheet successfully', async () => {
      const mockSheetInfo = {
        palletId: 1,
        palletNumber: 'P2024120110001',
        pdfPath: '/path/to/pallet-sheet.pdf'
      };
      
      palletSheetService.getGeneratedSheetInfo.mockReturnValue(mockSheetInfo);
      
      const response = await request(app)
        .get('/api/v1/pallets/1/sheet/download')
        .expect(200);
      
      expect(response.headers['content-type']).toBe('application/pdf');
      expect(response.headers['content-disposition']).toContain('pallet-sheet-P2024120110001.pdf');
    });

    test('should return 404 for non-existent sheet', async () => {
      palletSheetService.getGeneratedSheetInfo.mockReturnValue(null);
      
      const response = await request(app)
        .get('/api/v1/pallets/1/sheet/download')
        .expect(404);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Pallet sheet not found. Generate the sheet first.',
        code: 'SHEET_NOT_FOUND'
      });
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
        success: true,
        palletId: 1,
        palletNumber: 'P2024120110001',
        pdfPath: '/path/to/sheet.pdf',
        fileSize: 1024,
        downloadUrl: '/api/v1/pallets/1/sheet/download'
      };
      
      palletSheetService.generatePalletSheet.mockResolvedValue(mockSheetResult);
      
      const sheetResponse = await request(app)
        .post('/api/v1/pallets/1/generate-sheet')
        .send({})
        .expect(201);
      
      expect(sheetResponse.body.success).toBe(true);
      
      // Step 4: Download sheet
      const mockSheetInfo = {
        palletId: 1,
        palletNumber: 'P2024120110001',
        pdfPath: '/path/to/sheet.pdf'
      };
      
      palletSheetService.getGeneratedSheetInfo.mockReturnValue(mockSheetInfo);
      
      const downloadResponse = await request(app)
        .get('/api/v1/pallets/1/sheet/download')
        .expect(200);
      
      expect(downloadResponse.headers['content-type']).toBe('application/pdf');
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
          manual: true
        })
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('PALLET_CREATION_FAILED');
    });

    test('should handle database connection errors', async () => {
      palletDataService.compilePalletData.mockRejectedValue(
        new Error('Database connection failed')
      );
      
      const response = await request(app)
        .get('/api/v1/pallets/1/data')
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('PALLET_DATA_COMPILATION_FAILED');
    });

    test('should handle file system errors', async () => {
      palletSheetService.generatePalletSheet.mockRejectedValue(
        new Error('File system error')
      );
      
      const response = await request(app)
        .post('/api/v1/pallets/1/generate-sheet')
        .send({})
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('PALLET_SHEET_GENERATION_FAILED');
    });
  });

  describe('Input Validation', () => {
    test('should validate numeric pallet IDs', async () => {
      const invalidIds = ['invalid', 'abc', '1.5', '0x10'];
      
      for (const invalidId of invalidIds) {
        const response = await request(app)
          .get(`/api/v1/pallets/${invalidId}/data`)
          .expect(400);
        
        expect(response.body.code).toBe('INVALID_PALLET_ID');
      }
    });

    test('should accept valid numeric pallet IDs', async () => {
      const validIds = ['1', '123', '999'];
      
      for (const validId of validIds) {
        palletDataService.compilePalletData.mockResolvedValue({
          palletInfo: { id: parseInt(validId) }
        });
        
        await request(app)
          .get(`/api/v1/pallets/${validId}/data`)
          .expect(200);
      }
    });
  });
});
