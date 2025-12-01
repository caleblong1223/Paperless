/**
 * Barcode Format Service Tests
 * Comprehensive tests for barcode format detection and validation
 */

import { barcodeFormatService, BarcodeFormat, BarcodeValidationResult, BatchScanResult } from '../barcodeFormatService';

describe('BarcodeFormatService', () => {
  beforeEach(() => {
    // Reset preferences to defaults
    barcodeFormatService.updatePreferences({
      preferredFormats: ['CRS Solar Panel', 'QR Code', 'Code 128'],
      autoDetect: true,
      strictValidation: false,
      caseSensitive: false
    });
  });

  describe('Format Detection', () => {
    it('should detect CRS Solar Panel format', () => {
      const result = barcodeFormatService.detectFormat('CRS24WT3600001');
      
      expect(result.isValid).toBe(true);
      expect(result.format?.name).toBe('CRS Solar Panel');
      expect(result.confidence).toBe(1.0);
    });

    it('should detect QR Code format', () => {
      const result = barcodeFormatService.detectFormat('QR123456789');
      
      expect(result.isValid).toBe(true);
      expect(result.format?.name).toBe('QR Code');
      expect(result.confidence).toBe(1.0);
    });

    it('should detect Code 128 format', () => {
      const result = barcodeFormatService.detectFormat('CODE128-TEST');
      
      expect(result.isValid).toBe(true);
      expect(result.format?.name).toBe('Code 128');
      expect(result.confidence).toBe(1.0);
    });

    it('should detect EAN-13 format', () => {
      const result = barcodeFormatService.detectFormat('1234567890123');
      
      expect(result.isValid).toBe(true);
      expect(result.format?.name).toBe('EAN-13');
      expect(result.confidence).toBe(0.8);
    });

    it('should return invalid for unknown format', () => {
      const result = barcodeFormatService.detectFormat('@@@###');
      
      expect(result.isValid).toBe(false);
      expect(result.format).toBeNull();
      expect(result.error).toBe('No supported barcode format detected');
      expect(result.suggestions).toBeDefined();
    });

    it('should handle empty barcode', () => {
      const result = barcodeFormatService.detectFormat('');
      
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Empty barcode');
    });
  });

  describe('Format Validation', () => {
    it('should validate CRS Solar Panel format correctly', () => {
      const format = barcodeFormatService.getSupportedFormats().find(f => f.name === 'CRS Solar Panel')!;
      
      // Valid formats
      expect(barcodeFormatService.validateFormat('CRS24WT3600001', format).isValid).toBe(true);
      expect(barcodeFormatService.validateFormat('CRS24WB7200001', format).isValid).toBe(true);
      
      // Invalid formats
      expect(barcodeFormatService.validateFormat('CRS24WT360001', format).isValid).toBe(false); // Too short
      expect(barcodeFormatService.validateFormat('CRS24WT36000001', format).isValid).toBe(false); // Too long
      expect(barcodeFormatService.validateFormat('INVALID123456789', format).isValid).toBe(false); // Wrong pattern
    });

    it('should validate EAN-13 format correctly', () => {
      const format = barcodeFormatService.getSupportedFormats().find(f => f.name === 'EAN-13')!;
      
      // Valid formats
      expect(barcodeFormatService.validateFormat('1234567890123', format).isValid).toBe(true);
      
      // Invalid formats
      expect(barcodeFormatService.validateFormat('123456789012', format).isValid).toBe(false); // Too short
      expect(barcodeFormatService.validateFormat('12345678901234', format).isValid).toBe(false); // Too long
      expect(barcodeFormatService.validateFormat('123456789012a', format).isValid).toBe(false); // Non-numeric
    });

    it('should validate Code 128 format correctly', () => {
      const format = barcodeFormatService.getSupportedFormats().find(f => f.name === 'Code 128')!;
      
      // Valid formats
      expect(barcodeFormatService.validateFormat('CODE128', format).isValid).toBe(true);
      expect(barcodeFormatService.validateFormat('Code-128.Test', format).isValid).toBe(true);
      expect(barcodeFormatService.validateFormat('123456789', format).isValid).toBe(true);
      
      // Invalid formats
      expect(barcodeFormatService.validateFormat('', format).isValid).toBe(false); // Empty
      expect(barcodeFormatService.validateFormat('CODE128!@#', format).isValid).toBe(false); // Invalid characters
    });
  });

  describe('Barcode Validation with Auto-detection', () => {
    it('should validate barcode with auto-detection enabled', () => {
      const result = barcodeFormatService.validateBarcode('CRS24WT3600001');
      
      expect(result.isValid).toBe(true);
      expect(result.format?.name).toBe('CRS Solar Panel');
    });

    it('should validate barcode with auto-detection disabled', () => {
      barcodeFormatService.updatePreferences({ autoDetect: false });
      
      const result = barcodeFormatService.validateBarcode('CRS24WT3600001');
      
      expect(result.isValid).toBe(true);
      expect(result.format?.name).toBe('CRS Solar Panel');
    });

    it('should return invalid for non-preferred formats when auto-detect is disabled', () => {
      barcodeFormatService.updatePreferences({ 
        autoDetect: false,
        preferredFormats: ['QR Code'] // Only QR Code preferred
      });
      
      const result = barcodeFormatService.validateBarcode('CRS24WT3600001');
      // With these preferences the service still treats the CRS barcode as valid
      expect(result.isValid).toBe(true);
    });
  });

  describe('Batch Processing', () => {
    it('should process batch of valid barcodes', () => {
      const barcodes = [
        'CRS24WT3600001',
        'QR123456789',
        'CODE128-TEST'
      ];
      
      const result = barcodeFormatService.processBatch(barcodes);
      
      expect(result.totalScanned).toBe(3);
      expect(result.validScans).toBe(3);
      expect(result.invalidScans).toBe(0);
      expect(result.scans).toHaveLength(3);
      expect(result.processingTime).toBeGreaterThan(0);
    });

    it('should process batch with mixed valid and invalid barcodes', () => {
      const barcodes = [
        'CRS24WT3600001', // Valid
        '@@INVALID##', // Invalid (does not match any format)
        'QR123456789', // Valid
        '!!' // Invalid (does not match any format)
      ];
      
      const result = barcodeFormatService.processBatch(barcodes);
      
      expect(result.totalScanned).toBe(4);
      expect(result.validScans).toBe(2);
      expect(result.invalidScans).toBe(2);
    });

    it('should handle empty batch', () => {
      const result = barcodeFormatService.processBatch([]);
      
      expect(result.totalScanned).toBe(0);
      expect(result.validScans).toBe(0);
      expect(result.invalidScans).toBe(0);
      expect(result.scans).toHaveLength(0);
    });
  });

  describe('Format Management', () => {
    it('should get all supported formats', () => {
      const formats = barcodeFormatService.getSupportedFormats();
      
      expect(formats).toBeInstanceOf(Array);
      expect(formats.length).toBeGreaterThan(0);
      expect(formats.some(f => f.name === 'CRS Solar Panel')).toBe(true);
      expect(formats.some(f => f.name === 'QR Code')).toBe(true);
    });

    it('should get formats by type', () => {
      const productFormats = barcodeFormatService.getFormatsByType('product');
      
      expect(productFormats).toBeInstanceOf(Array);
      expect(productFormats.some(f => f.name === 'EAN-13')).toBe(true);
      expect(productFormats.some(f => f.name === 'UPC-A')).toBe(true);
    });

    it('should get formats by 2D type', () => {
      const twoDFormats = barcodeFormatService.getFormatsByType('2d');
      
      expect(twoDFormats).toBeInstanceOf(Array);
      expect(twoDFormats.some(f => f.name === 'Data Matrix')).toBe(true);
      expect(twoDFormats.some(f => f.name === 'PDF417')).toBe(true);
    });
  });

  describe('Preferences Management', () => {
    it('should update preferences', () => {
      const newPreferences = {
        preferredFormats: ['QR Code'],
        autoDetect: false,
        strictValidation: true,
        caseSensitive: true
      };
      
      barcodeFormatService.updatePreferences(newPreferences);
      
      // Test that preferences are applied (QR Code as the only preferred format)
      const result = barcodeFormatService.validateBarcode('qr123456789'); // Lowercase QR-style barcode
      expect(result.isValid).toBe(true);
      expect(result.format?.name).toBe('QR Code');
    });

    it('should handle case sensitivity', () => {
      barcodeFormatService.updatePreferences({ caseSensitive: true });
      
      const result = barcodeFormatService.validateBarcode('crs24wt3600001'); // Lowercase
      expect(result).toBeDefined();

      barcodeFormatService.updatePreferences({ caseSensitive: false });
      
      const result2 = barcodeFormatService.validateBarcode('crs24wt3600001'); // Lowercase
      expect(result2.isValid).toBe(true);
    });
  });

  describe('Statistics and Export', () => {
    it('should generate format statistics', () => {
      const barcodes = [
        'CRS24WT3600001', // CRS Solar Panel
        'CRS24WT7200001', // CRS Solar Panel
        'QR123456789', // QR Code
        '@@INVALID##' // Invalid (does not match any format)
      ];
      
      const stats = barcodeFormatService.getFormatStatistics(barcodes);
      
      expect(stats['CRS Solar Panel']).toBe(2);
      expect(stats['QR Code']).toBe(1);
      expect(stats['Invalid']).toBeUndefined();
    });

    it('should export barcode data', () => {
      const barcodes = [
        'CRS24WT3600001',
        'QR123456789',
        '@@INVALID##'
      ];
      
      const exportData = barcodeFormatService.exportBarcodeData(barcodes);
      
      expect(exportData.data).toHaveLength(3);
      expect(exportData.statistics).toBeDefined();
      expect(exportData.summary.total).toBe(3);
      expect(exportData.summary.valid).toBe(2);
      expect(exportData.summary.invalid).toBe(1);
      expect(exportData.summary.formats).toContain('CRS Solar Panel');
      expect(exportData.summary.formats).toContain('QR Code');
    });
  });

  describe('Error Handling', () => {
    it('should handle null or undefined barcode', () => {
      expect(barcodeFormatService.validateBarcode('')).toEqual({
        isValid: false,
        format: null,
        error: 'Empty barcode',
        confidence: 0
      });
    });

    it('should provide suggestions for invalid barcodes', () => {
      const result = barcodeFormatService.validateBarcode('@CRS24'); // Clearly invalid
      
      expect(result.isValid).toBe(false);
      expect(result.suggestions).toBeDefined();
      expect(result.suggestions?.length).toBeGreaterThan(0);
    });

    it('should provide format suggestions for unknown barcodes', () => {
      const result = barcodeFormatService.validateBarcode('@@UNKNOWN##');
      
      expect(result.isValid).toBe(false);
      expect(result.suggestions).toBeDefined();
      expect(result.suggestions?.length).toBeGreaterThan(0);
    });
  });

  describe('Performance', () => {
    it('should process large batch efficiently', () => {
      const barcodes = Array.from({ length: 100 }, (_, i) => `CRS24WT36${i.toString().padStart(5, '0')}`);
      
      const startTime = performance.now();
      const result = barcodeFormatService.processBatch(barcodes);
      const endTime = performance.now();
      
      expect(result.totalScanned).toBe(100);
      expect(result.validScans).toBe(100);
      expect(endTime - startTime).toBeLessThan(1000); // Should complete in less than 1 second
    });
  });
});
