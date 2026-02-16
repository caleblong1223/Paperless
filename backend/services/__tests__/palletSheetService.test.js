/**
 * Unit Tests for Pallet Sheet Service
 * Tests PDF generation and QR code functionality
 */

import { jest } from '@jest/globals';
import palletSheetService, { PalletSheetError } from '../palletSheetService.js';

// Mock dependencies
jest.mock('fs/promises', () => ({
  mkdir: jest.fn(),
  stat: jest.fn(),
  readdir: jest.fn(),
  unlink: jest.fn(),
  open: jest.fn()
}));

jest.mock('fs', () => {
  const createReadStream = jest.fn(() => ({
    pipe: jest.fn()
  }));

  const createWriteStream = jest.fn(() => {
    const listeners = {};
    return {
      on: jest.fn((event, handler) => {
        listeners[event] = handler;
        if (event === 'finish') {
          setImmediate(handler);
        }
      }),
      once: jest.fn((event, handler) => {
        listeners[event] = handler;
      }),
      emit: (event, ...args) => {
        if (listeners[event]) {
          listeners[event](...args);
        }
      }
    };
  });

  return {
    __esModule: true,
    createReadStream,
    createWriteStream
  };
});

jest.mock('qrcode', () => ({
  toDataURL: jest.fn()
}));

jest.mock('pdfkit', () => {
  const mockDoc = {
    pipe: jest.fn(),
    end: jest.fn(),
    on: jest.fn(),
    fontSize: jest.fn().mockReturnThis(),
    fillColor: jest.fn().mockReturnThis(),
    text: jest.fn().mockReturnThis(),
    rect: jest.fn().mockReturnThis(),
    stroke: jest.fn().mockReturnThis(),
    image: jest.fn().mockReturnThis()
  };
  return jest.fn(() => mockDoc);
});

jest.mock('../palletDataService.js', () => ({
  __esModule: true,
  default: {
    compilePalletData: jest.fn()
  }
}));

jest.mock('../../middleware/logger.js', () => ({
  manufacturingLogger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  }
}));

import fs from 'fs/promises';
import fsSync from 'fs';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import palletDataService from '../palletDataService.js';
import { manufacturingLogger } from '../../middleware/logger.js';

describe('PalletSheetService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    palletSheetService.generatedSheets.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Initialization', () => {
    test('should initialize successfully', async () => {
      fs.mkdir.mockResolvedValue();
      fs.readdir.mockResolvedValue([]);
      
      await palletSheetService.initialize();
      
      expect(manufacturingLogger.info).toHaveBeenCalledWith(
        'Initializing Pallet Sheet Service'
      );
      expect(manufacturingLogger.info).toHaveBeenCalledWith(
        'Pallet Sheet Service initialized successfully'
      );
    });

    test('should handle initialization errors', async () => {
      const error = new Error('Directory creation failed');
      fs.mkdir.mockRejectedValue(error);
      
      await expect(palletSheetService.initialize()).rejects.toThrow(error);
      
      expect(manufacturingLogger.error).toHaveBeenCalledWith(
        'Failed to initialize Pallet Sheet Service',
        { error: error.message }
      );
    });
  });

  describe('generateQRCode', () => {
    test('should generate QR code successfully', async () => {
      const mockPalletData = {
        palletInfo: {
          id: 1,
          pallet_number: 'P2024120110001',
          mo_id: 1,
          order_number: 'MO-001'
        },
        aggregatedData: {
          totalPanels: 25,
          wattageStats: { total: 8762.5 }
        }
      };
      
      const mockQRCodeDataURL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      
      QRCode.toDataURL.mockResolvedValue(mockQRCodeDataURL);
      
      const result = await palletSheetService.generateQRCode(mockPalletData);
      
      expect(result).toBe(mockQRCodeDataURL);
      expect(QRCode.toDataURL).toHaveBeenCalledWith(
        expect.stringContaining('palletId'),
        expect.objectContaining({
          width: 50,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: expect.objectContaining({
            dark: expect.any(String),
            light: '#FFFFFF'
          })
        })
      );
    });

    test('should handle QR code generation errors', async () => {
      const mockPalletData = { palletInfo: { id: 1 } };
      const error = new Error('QR code generation failed');
      
      QRCode.toDataURL.mockRejectedValue(error);
      
      await expect(
        palletSheetService.generateQRCode(mockPalletData)
      ).rejects.toThrow(PalletSheetError);
    });
  });

  describe('generatePalletSheet', () => {
    test('should generate pallet sheet successfully', async () => {
      const palletId = 1;
      const options = {};
      
      const mockPalletData = {
        palletInfo: {
          id: 1,
          pallet_number: 'P2024120110001',
          mo_id: 1,
          order_number: 'MO-001',
          panel_type: '72_CELL',
          line_assignment: 'LINE_1',
          status: 'COMPLETE',
          created_at: '2024-12-01T10:00:00Z',
          completed_at: '2024-12-01T11:00:00Z',
          created_by: 'SYSTEM'
        },
        aggregatedData: {
          totalPanels: 25,
          wattageStats: {
            total: 8762.5,
            average: 350.5,
            minimum: 349.8,
            maximum: 351.2
          },
          qualityMetrics: {
            passCount: 25,
            failCount: 0,
            passRate: 100
          },
          utilizationRate: 100,
          timelineData: {
            firstAssignment: '2024-12-01T10:00:00Z',
            lastAssignment: '2024-12-01T11:00:00Z',
            totalDuration: 3600000
          }
        },
        panelData: [
          {
            position: 1,
            panel_barcode: 'PANEL-001',
            panel_wattage: 350.5,
            panel_vmp: 40.2,
            panel_imp: 8.72,
            assigned_at: '2024-12-01T10:00:00Z',
            quality_status: 'PASSED'
          }
        ]
      };
      
      const mockQRCodeDataURL = 'data:image/png;base64,mockqrcode';
      
      // Mock service methods
      palletDataService.compilePalletData.mockResolvedValue(mockPalletData);
      jest.spyOn(palletSheetService, 'generateQRCode').mockResolvedValue(mockQRCodeDataURL);
      jest.spyOn(palletSheetService, 'createPDFDocument').mockResolvedValue('/path/to/pallet-sheet.pdf');
      jest.spyOn(palletSheetService, 'trackGeneratedSheet').mockImplementation();
      
      fs.stat.mockResolvedValue({ size: 1024 });
      
      const result = await palletSheetService.generatePalletSheet(palletId, options);
      
      expect(result).toEqual({
        success: true,
        palletId: 1,
        palletNumber: 'P2024120110001',
        pdfPath: '/path/to/pallet-sheet.pdf',
        fileSize: 1024,
        generatedAt: expect.any(String),
        downloadUrl: '/api/v1/pallets/1/sheet/download'
      });
      
      expect(manufacturingLogger.info).toHaveBeenCalledWith(
        'Pallet sheet generated successfully',
        expect.objectContaining({
          palletId: 1,
          palletNumber: 'P2024120110001'
        })
      );
    });

    test('should handle pallet data compilation errors', async () => {
      const palletId = 1;
      const error = new Error('Pallet data compilation failed');
      
      palletDataService.compilePalletData.mockRejectedValue(error);
      
      await expect(
        palletSheetService.generatePalletSheet(palletId)
      ).rejects.toThrow(PalletSheetError);
    });
  });

  describe('trackGeneratedSheet', () => {
    test('should track generated sheet information', () => {
      const palletId = 1;
      const pdfPath = '/path/to/sheet.pdf';
      const palletData = {
        palletInfo: {
          pallet_number: 'P2024120110001'
        },
        aggregatedData: {
          totalPanels: 25,
          wattageStats: { total: 8762.5 },
          qualityMetrics: { passRate: 100 }
        }
      };
      
      palletSheetService.trackGeneratedSheet(palletId, pdfPath, palletData);
      
      const sheetInfo = palletSheetService.getGeneratedSheetInfo(palletId);
      
      expect(sheetInfo).toEqual({
        palletId: 1,
        palletNumber: 'P2024120110001',
        pdfPath: '/path/to/sheet.pdf',
        generatedAt: expect.any(String),
        fileSize: 0,
        palletData: {
          panelCount: 25,
          totalWattage: 8762.5,
          qualityPassRate: 100
        }
      });
    });
  });

  describe('cleanupOldFiles', () => {
    test('should cleanup old files', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 35); // 35 days old
      
      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 5); // 5 days old
      
      const mockFiles = [
        { name: 'old-sheet.pdf', mtime: oldDate },
        { name: 'recent-sheet.pdf', mtime: recentDate }
      ];
      
      fs.readdir.mockResolvedValue(['old-sheet.pdf', 'recent-sheet.pdf']);
      
      // Mock stat for each file - need isFile() method
      fs.stat
        .mockResolvedValueOnce({ mtime: oldDate, isFile: () => true, isDirectory: () => false }) // old-sheet.pdf
        .mockResolvedValueOnce({ mtime: recentDate, isFile: () => true, isDirectory: () => false }); // recent-sheet.pdf
      
      await palletSheetService.cleanupOldFiles();
      
      expect(fs.unlink).toHaveBeenCalledWith(
        expect.stringContaining('old-sheet.pdf')
      );
      expect(fs.unlink).not.toHaveBeenCalledWith(
        expect.stringContaining('recent-sheet.pdf')
      );
    });

    test('should handle cleanup errors gracefully', async () => {
      const error = new Error('File system error');
      fs.readdir.mockRejectedValue(error);
      
      await palletSheetService.cleanupOldFiles();
      
      expect(manufacturingLogger.error).toHaveBeenCalledWith(
        'Failed to cleanup old files',
        { error: error.message }
      );
    });
  });

  describe('getGeneratedSheetInfo', () => {
    test('should return sheet info for tracked pallet', () => {
      const palletId = 1;
      const pdfPath = '/path/to/sheet.pdf';
      const palletData = {
        palletInfo: { pallet_number: 'P2024120110001' },
        aggregatedData: {
          totalPanels: 25,
          wattageStats: { total: 8762.5 },
          qualityMetrics: { passRate: 98 }
        }
      };
      
      palletSheetService.trackGeneratedSheet(palletId, pdfPath, palletData);
      
      const result = palletSheetService.getGeneratedSheetInfo(palletId);
      
      expect(result).toBeDefined();
      expect(result.palletId).toBe(1);
      expect(result.palletNumber).toBe('P2024120110001');
    });

    test('should return null for non-tracked pallet', () => {
      const result = palletSheetService.getGeneratedSheetInfo(999);
      expect(result).toBeNull();
    });
  });

  describe('getStatus', () => {
    test('should return service status', () => {
      const status = palletSheetService.getStatus();
      
      expect(status.initialized).toBe(true);
      expect(status.generatedSheetsCount).toBe(0);
      expect(status.outputDirectory).toEqual(expect.any(String));
      expect(status.timestamp).toEqual(expect.any(String));
      expect(status.config.pdf.pageSize).toBe('A4');
      expect(status.config.pdf.margin).toBe(50);
      expect(status.config.qrCode.size).toBe(50);
      expect(status.config.company.name).toBe('Crossroads Solar');
    });
  });

  describe('Error Handling', () => {
    test('should create PalletSheetError with correct properties', () => {
      const error = new PalletSheetError(
        'Test error',
        'TEST_ERROR',
        { test: 'data' }
      );
      
      expect(error.name).toBe('PalletSheetError');
      expect(error.code).toBe('TEST_ERROR');
      expect(error.details).toEqual({ test: 'data' });
      expect(error.timestamp).toBeDefined();
    });
  });

  describe('PDF Document Creation', () => {
    test('should create PDF document with correct structure', async () => {
      const mockPalletData = {
        palletInfo: {
          pallet_number: 'P2024120110001',
          palletNumber: 'P2024120110001',
          order_number: 'MO-001',
          orderNumber: 'MO-001',
          panel_type: '72_CELL',
          panelType: '72_CELL',
          line_assignment: 'LINE_1',
          lineAssignment: 'LINE_1',
          status: 'COMPLETE',
          created_at: '2024-12-01T10:00:00Z',
          completed_at: '2024-12-01T11:00:00Z',
          created_by: 'SYSTEM'
        },
        aggregatedData: {
          totalPanels: 25,
          wattageStats: {
            total: 8762.5,
            average: 350.5,
            minimum: 349.8,
            maximum: 351.2
          },
          qualityMetrics: {
            passCount: 25,
            failCount: 0,
            passRate: 100
          },
          utilizationRate: 100,
          timelineData: {
            firstAssignment: '2024-12-01T10:00:00Z',
            lastAssignment: '2024-12-01T11:00:00Z',
            totalDuration: 3600000
          }
        },
        panelData: [
          {
            position: 1,
            panel_barcode: 'PANEL-001',
            panel_wattage: 350.5,
            panel_vmp: 40.2,
            panel_imp: 8.72,
            assigned_at: '2024-12-01T10:00:00Z',
            quality_status: 'PASSED'
          }
        ]
      };
      
      const mockQRCodeDataURL = 'data:image/png;base64,mockqrcode';
      const result = await palletSheetService.createPDFDocument(
        mockPalletData,
        mockQRCodeDataURL,
        {}
      );

      expect(result).toContain('pallet-sheet-P2024120110001');
      const mockDocInstance = PDFDocument.mock.results[PDFDocument.mock.results.length - 1]?.value;
      expect(mockDocInstance.pipe).toHaveBeenCalled();
      expect(mockDocInstance.end).toHaveBeenCalled();
    });

    test('should handle PDF creation errors', async () => {
      const mockPalletData = { 
        palletInfo: {},
        aggregatedData: {
          totalPanels: 0,
          wattageStats: { total: 0 },
          qualityMetrics: { passRate: 0 }
        },
        panelData: []
      };
      const mockQRCodeDataURL = 'data:image/png;base64,mockqrcode';
      
      const fsSyncInstance = jest.requireMock('fs');
      const createWriteStreamMock = fsSyncInstance.createWriteStream;
      const createPDFPromise = palletSheetService.createPDFDocument(
        mockPalletData,
        mockQRCodeDataURL,
        {}
      );

      setImmediate(() => {
        try {
          const writeStreamInstance = createWriteStreamMock.mock.results[createWriteStreamMock.mock.results.length - 1]?.value;
          if (!writeStreamInstance) {
            throw new Error('writeStreamInstance not created');
          }
          writeStreamInstance.emit('error', new Error('PDF creation failed'));
        } catch (error) {
          // eslint-disable-next-line no-console
          console.error('Failed to emit error on write stream:', error);
        }
      });
      
      await expect(createPDFPromise).rejects.toThrow(PalletSheetError);
    });
  });
});
