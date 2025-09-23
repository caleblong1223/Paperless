/**
 * Performance Tests for Station 2 Implementation
 * Tests high-volume operations and system performance under load
 */

import { jest } from '@jest/globals';
import palletGenerationService from '../palletGenerationService.js';
import palletDataService from '../palletDataService.js';
import palletSheetService from '../palletSheetService.js';

// Mock dependencies for performance testing
jest.mock('../../config/database.js', () => ({
  query: jest.fn(),
  getClient: jest.fn()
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

jest.mock('fs/promises', () => ({
  mkdir: jest.fn(),
  stat: jest.fn(),
  readdir: jest.fn(),
  unlink: jest.fn(),
  open: jest.fn()
}));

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

import db from '../../config/database.js';
import fs from 'fs/promises';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';

describe('Station 2 Performance Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup common mocks
    db.query.mockResolvedValue({ rows: [] });
    fs.mkdir.mockResolvedValue();
    fs.readdir.mockResolvedValue([]);
    fs.stat.mockResolvedValue({ size: 1024 });
    QRCode.toDataURL.mockResolvedValue('data:image/png;base64,mockqrcode');
  });

  describe('Pallet Generation Service Performance', () => {
    test('should handle high-volume pallet creation', async () => {
      const startTime = Date.now();
      const palletCount = 100;
      
      // Mock successful pallet creation
      const mockClient = {
        query: jest.fn()
          .mockResolvedValueOnce({ rows: [{ id: 1 }] }) // Pallet creation
          .mockResolvedValueOnce({}) // Panel assignments
          .mockResolvedValueOnce({}) // Statistics update
          .mockResolvedValueOnce({}), // Commit
        release: jest.fn()
      };
      
      db.getClient.mockResolvedValue(mockClient);
      
      // Mock pallet number generation
      jest.spyOn(palletGenerationService, 'generatePalletNumber').mockResolvedValue('P2024120110001');
      jest.spyOn(palletGenerationService, 'addPanelsToPallet').mockResolvedValue();
      jest.spyOn(palletGenerationService, 'updatePalletStatistics').mockResolvedValue();
      
      const mo = {
        id: 1,
        order_number: 'MO-001',
        panel_type: '72_CELL',
        line_assignment: 'LINE_1'
      };
      
      const panels = Array.from({ length: 25 }, (_, i) => ({
        id: i + 1,
        barcode: `PANEL-${i + 1}`,
        panel_type: '72_CELL',
        wattage: 350.5,
        vmp: 40.2,
        imp: 8.72
      }));
      
      // Create multiple pallets
      const promises = Array.from({ length: palletCount }, () =>
        palletGenerationService.createAutomaticPallet(mo, panels)
      );
      
      const results = await Promise.all(promises);
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      // Performance assertions
      expect(results).toHaveLength(palletCount);
      expect(duration).toBeLessThan(5000); // Should complete within 5 seconds
      expect(results[0]).toEqual({
        palletId: 1,
        palletNumber: 'P2024120110001',
        moId: 1,
        panelCount: 25,
        status: 'COMPLETE'
      });
      
      console.log(`Created ${palletCount} pallets in ${duration}ms (${duration/palletCount}ms per pallet)`);
    });

    test('should handle concurrent pallet generation efficiently', async () => {
      const concurrentCount = 50;
      const startTime = Date.now();
      
      // Mock database operations
      const mockClient = {
        query: jest.fn()
          .mockResolvedValueOnce({ rows: [{ id: 1 }] })
          .mockResolvedValueOnce({})
          .mockResolvedValueOnce({})
          .mockResolvedValueOnce({}),
        release: jest.fn()
      };
      
      db.getClient.mockResolvedValue(mockClient);
      
      jest.spyOn(palletGenerationService, 'generatePalletNumber').mockResolvedValue('P2024120110001');
      jest.spyOn(palletGenerationService, 'addPanelsToPallet').mockResolvedValue();
      jest.spyOn(palletGenerationService, 'updatePalletStatistics').mockResolvedValue();
      
      const mo = { id: 1, order_number: 'MO-001', panel_type: '72_CELL' };
      const panels = Array.from({ length: 25 }, (_, i) => ({
        id: i + 1,
        barcode: `PANEL-${i + 1}`,
        wattage: 350.5
      }));
      
      // Simulate concurrent pallet creation
      const promises = Array.from({ length: concurrentCount }, (_, i) =>
        palletGenerationService.createAutomaticPallet({ ...mo, id: i + 1 }, panels)
      );
      
      const results = await Promise.all(promises);
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      expect(results).toHaveLength(concurrentCount);
      expect(duration).toBeLessThan(10000); // Should complete within 10 seconds
      
      console.log(`Concurrent creation of ${concurrentCount} pallets in ${duration}ms`);
    });
  });

  describe('Pallet Data Service Performance', () => {
    test('should compile large pallet data efficiently', async () => {
      const panelCount = 50;
      const startTime = Date.now();
      
      // Mock large pallet data
      const mockPalletInfo = {
        id: 1,
        pallet_number: 'P2024120110001',
        mo_id: 1,
        current_panel_count: panelCount,
        panel_type: '72_CELL'
      };
      
      const mockPanelData = Array.from({ length: panelCount }, (_, i) => ({
        position: i + 1,
        panel_barcode: `PANEL-${i + 1}`,
        panel_wattage: 350 + Math.random() * 2,
        panel_vmp: 40 + Math.random() * 0.5,
        panel_imp: 8.7 + Math.random() * 0.1,
        assigned_at: new Date(Date.now() + i * 60000).toISOString(),
        quality_status: 'PASSED'
      }));
      
      // Mock service methods
      jest.spyOn(palletDataService, 'getPalletBasicInfo').mockResolvedValue(mockPalletInfo);
      jest.spyOn(palletDataService, 'getPalletPanelData').mockResolvedValue(mockPanelData);
      jest.spyOn(palletDataService, 'validatePalletData').mockResolvedValue();
      jest.spyOn(palletDataService, 'compileAggregatedData').mockImplementation((palletInfo, panelData) => {
        const wattages = panelData.map(p => p.panel_wattage);
        const total = wattages.reduce((sum, w) => sum + w, 0);
        const average = total / wattages.length;
        
        return {
          totalPanels: panelData.length,
          wattageStats: { total, average },
          qualityMetrics: { passRate: 100 }
        };
      });
      jest.spyOn(palletDataService, 'generateAuditTrail').mockResolvedValue({});
      jest.spyOn(palletDataService, 'performDataIntegrityChecks').mockResolvedValue([]);
      
      const result = await palletDataService.compilePalletData(1);
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      // Performance assertions
      expect(result.panelData).toHaveLength(panelCount);
      expect(result.aggregatedData.totalPanels).toBe(panelCount);
      expect(duration).toBeLessThan(1000); // Should complete within 1 second
      
      console.log(`Compiled data for ${panelCount} panels in ${duration}ms`);
    });

    test('should handle multiple concurrent data compilations', async () => {
      const concurrentCount = 20;
      const panelCount = 25;
      const startTime = Date.now();
      
      // Mock data for multiple pallets
      const mockPalletInfo = {
        id: 1,
        pallet_number: 'P2024120110001',
        current_panel_count: panelCount,
        panel_type: '72_CELL'
      };
      
      const mockPanelData = Array.from({ length: panelCount }, (_, i) => ({
        position: i + 1,
        panel_barcode: `PANEL-${i + 1}`,
        panel_wattage: 350.5,
        quality_status: 'PASSED'
      }));
      
      // Mock service methods
      jest.spyOn(palletDataService, 'getPalletBasicInfo').mockResolvedValue(mockPalletInfo);
      jest.spyOn(palletDataService, 'getPalletPanelData').mockResolvedValue(mockPanelData);
      jest.spyOn(palletDataService, 'validatePalletData').mockResolvedValue();
      jest.spyOn(palletDataService, 'compileAggregatedData').mockResolvedValue({
        totalPanels: panelCount,
        wattageStats: { total: 8762.5 },
        qualityMetrics: { passRate: 100 }
      });
      jest.spyOn(palletDataService, 'generateAuditTrail').mockResolvedValue({});
      jest.spyOn(palletDataService, 'performDataIntegrityChecks').mockResolvedValue([]);
      
      // Simulate concurrent data compilation
      const promises = Array.from({ length: concurrentCount }, (_, i) =>
        palletDataService.compilePalletData(i + 1)
      );
      
      const results = await Promise.all(promises);
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      expect(results).toHaveLength(concurrentCount);
      expect(duration).toBeLessThan(5000); // Should complete within 5 seconds
      
      console.log(`Concurrent compilation of ${concurrentCount} pallets in ${duration}ms`);
    });
  });

  describe('Pallet Sheet Service Performance', () => {
    test('should generate multiple PDF sheets efficiently', async () => {
      const sheetCount = 10;
      const startTime = Date.now();
      
      // Mock pallet data
      const mockPalletData = {
        palletInfo: {
          id: 1,
          pallet_number: 'P2024120110001',
          mo_id: 1,
          order_number: 'MO-001',
          panel_type: '72_CELL',
          status: 'COMPLETE'
        },
        aggregatedData: {
          totalPanels: 25,
          wattageStats: { total: 8762.5, average: 350.5 },
          qualityMetrics: { passRate: 100 }
        },
        panelData: Array.from({ length: 25 }, (_, i) => ({
          position: i + 1,
          panel_barcode: `PANEL-${i + 1}`,
          panel_wattage: 350.5,
          quality_status: 'PASSED'
        }))
      };
      
      // Mock service methods
      jest.spyOn(palletDataService, 'compilePalletData').mockResolvedValue(mockPalletData);
      jest.spyOn(palletSheetService, 'generateQRCode').mockResolvedValue('data:image/png;base64,mockqrcode');
      jest.spyOn(palletSheetService, 'createPDFDocument').mockImplementation(async (data, qrCode, options) => {
        // Simulate PDF creation time
        await new Promise(resolve => setTimeout(resolve, 50));
        return `/path/to/pallet-sheet-${data.palletInfo.id}.pdf`;
      });
      jest.spyOn(palletSheetService, 'trackGeneratedSheet').mockImplementation();
      
      // Generate multiple sheets
      const promises = Array.from({ length: sheetCount }, (_, i) =>
        palletSheetService.generatePalletSheet(i + 1, {})
      );
      
      const results = await Promise.all(promises);
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      expect(results).toHaveLength(sheetCount);
      expect(duration).toBeLessThan(2000); // Should complete within 2 seconds
      
      console.log(`Generated ${sheetCount} PDF sheets in ${duration}ms (${duration/sheetCount}ms per sheet)`);
    });

    test('should handle large pallet data in PDF generation', async () => {
      const panelCount = 100;
      const startTime = Date.now();
      
      // Mock large pallet data
      const mockPalletData = {
        palletInfo: {
          id: 1,
          pallet_number: 'P2024120110001',
          mo_id: 1,
          order_number: 'MO-001',
          panel_type: '72_CELL',
          status: 'COMPLETE'
        },
        aggregatedData: {
          totalPanels: panelCount,
          wattageStats: { 
            total: panelCount * 350.5, 
            average: 350.5,
            minimum: 349.8,
            maximum: 351.2
          },
          qualityMetrics: { passRate: 100 }
        },
        panelData: Array.from({ length: panelCount }, (_, i) => ({
          position: i + 1,
          panel_barcode: `PANEL-${String(i + 1).padStart(3, '0')}`,
          panel_wattage: 350.5,
          panel_vmp: 40.2,
          panel_imp: 8.72,
          assigned_at: new Date().toISOString(),
          quality_status: 'PASSED'
        }))
      };
      
      // Mock service methods
      jest.spyOn(palletDataService, 'compilePalletData').mockResolvedValue(mockPalletData);
      jest.spyOn(palletSheetService, 'generateQRCode').mockResolvedValue('data:image/png;base64,mockqrcode');
      jest.spyOn(palletSheetService, 'createPDFDocument').mockResolvedValue('/path/to/large-pallet-sheet.pdf');
      jest.spyOn(palletSheetService, 'trackGeneratedSheet').mockImplementation();
      
      const result = await palletSheetService.generatePalletSheet(1, {});
      
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      expect(result.success).toBe(true);
      expect(duration).toBeLessThan(3000); // Should complete within 3 seconds
      
      console.log(`Generated PDF for ${panelCount} panels in ${duration}ms`);
    });
  });

  describe('Memory Usage Tests', () => {
    test('should not have memory leaks in pallet generation', async () => {
      const initialMemory = process.memoryUsage();
      
      // Generate many pallets
      const palletCount = 100;
      const mockClient = {
        query: jest.fn()
          .mockResolvedValueOnce({ rows: [{ id: 1 }] })
          .mockResolvedValueOnce({})
          .mockResolvedValueOnce({})
          .mockResolvedValueOnce({}),
        release: jest.fn()
      };
      
      db.getClient.mockResolvedValue(mockClient);
      
      jest.spyOn(palletGenerationService, 'generatePalletNumber').mockResolvedValue('P2024120110001');
      jest.spyOn(palletGenerationService, 'addPanelsToPallet').mockResolvedValue();
      jest.spyOn(palletGenerationService, 'updatePalletStatistics').mockResolvedValue();
      
      const mo = { id: 1, order_number: 'MO-001', panel_type: '72_CELL' };
      const panels = Array.from({ length: 25 }, (_, i) => ({
        id: i + 1,
        barcode: `PANEL-${i + 1}`,
        wattage: 350.5
      }));
      
      for (let i = 0; i < palletCount; i++) {
        await palletGenerationService.createAutomaticPallet(mo, panels);
      }
      
      const finalMemory = process.memoryUsage();
      const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;
      
      // Memory increase should be reasonable (less than 50MB)
      expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024);
      
      console.log(`Memory increase after ${palletCount} pallet generations: ${Math.round(memoryIncrease / 1024 / 1024)}MB`);
    });

    test('should handle garbage collection efficiently', async () => {
      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }
      
      const initialMemory = process.memoryUsage();
      
      // Create and destroy many objects
      const iterations = 1000;
      for (let i = 0; i < iterations; i++) {
        const palletData = {
          id: i,
          panels: Array.from({ length: 25 }, (_, j) => ({
            id: j,
            wattage: 350.5
          }))
        };
        
        // Simulate processing
        const totalWattage = palletData.panels.reduce((sum, p) => sum + p.wattage, 0);
        expect(totalWattage).toBe(8762.5);
        
        // Clear reference
        palletData.panels = null;
      }
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }
      
      const finalMemory = process.memoryUsage();
      const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;
      
      // Memory should be relatively stable
      expect(memoryIncrease).toBeLessThan(10 * 1024 * 1024); // Less than 10MB
      
      console.log(`Memory increase after ${iterations} iterations: ${Math.round(memoryIncrease / 1024 / 1024)}MB`);
    });
  });

  describe('Error Handling Under Load', () => {
    test('should handle database errors gracefully under load', async () => {
      const errorCount = 10;
      const successCount = 90;
      const totalCount = errorCount + successCount;
      
      // Mock some successful and some failed operations
      let callCount = 0;
      db.query.mockImplementation(() => {
        callCount++;
        if (callCount <= errorCount) {
          return Promise.reject(new Error('Database connection failed'));
        }
        return Promise.resolve({ rows: [{ id: 1 }] });
      });
      
      const mockClient = {
        query: jest.fn(),
        release: jest.fn()
      };
      
      db.getClient.mockResolvedValue(mockClient);
      
      jest.spyOn(palletGenerationService, 'generatePalletNumber').mockResolvedValue('P2024120110001');
      jest.spyOn(palletGenerationService, 'addPanelsToPallet').mockResolvedValue();
      jest.spyOn(palletGenerationService, 'updatePalletStatistics').mockResolvedValue();
      
      const mo = { id: 1, order_number: 'MO-001', panel_type: '72_CELL' };
      const panels = Array.from({ length: 25 }, (_, i) => ({
        id: i + 1,
        barcode: `PANEL-${i + 1}`,
        wattage: 350.5
      }));
      
      const promises = Array.from({ length: totalCount }, () =>
        palletGenerationService.createAutomaticPallet(mo, panels)
          .catch(error => ({ error: error.message }))
      );
      
      const results = await Promise.all(promises);
      
      const errors = results.filter(r => r.error);
      const successes = results.filter(r => !r.error);
      
      expect(errors).toHaveLength(errorCount);
      expect(successes).toHaveLength(successCount);
      
      console.log(`Handled ${errorCount} errors and ${successCount} successes gracefully`);
    });
  });
});
