/**
 * Barcode Format Service
 * Advanced barcode format detection and validation service
 */

export interface BarcodeFormat {
  name: string;
  pattern: RegExp;
  description: string;
  minLength: number;
  maxLength: number;
  supportedTypes: string[];
}

export interface BarcodeValidationResult {
  isValid: boolean;
  format: BarcodeFormat | null;
  error?: string;
  suggestions?: string[];
  confidence: number;
}

export interface BatchScanResult {
  scans: Array<{
    barcode: string;
    format: BarcodeFormat;
    timestamp: number;
    valid: boolean;
  }>;
  totalScanned: number;
  validScans: number;
  invalidScans: number;
  processingTime: number;
}

class BarcodeFormatService {
  private readonly formats: BarcodeFormat[] = [
    {
      name: 'CRS Solar Panel',
      pattern: /^CRS\d{2}[WB][TWB](36|40|60|72|144)\d{5}$/,
      description: 'Solar panel barcode format (CRSYYFBPP#####)',
      minLength: 13,
      maxLength: 15,
      supportedTypes: ['solar_panel', 'manufacturing']
    },
    {
      name: 'QR Code',
      pattern: /^[A-Za-z0-9+/=]{10,}$/,
      description: 'QR Code format',
      minLength: 10,
      maxLength: 2000,
      supportedTypes: ['qr', 'general']
    },
    {
      name: 'EAN-13',
      pattern: /^\d{13}$/,
      description: 'EAN-13 product barcode format',
      minLength: 13,
      maxLength: 13,
      supportedTypes: ['ean13', 'product']
    },
    {
      name: 'EAN-8',
      pattern: /^\d{8}$/,
      description: 'EAN-8 product barcode format',
      minLength: 8,
      maxLength: 8,
      supportedTypes: ['ean8', 'product']
    },
    {
      name: 'UPC-A',
      pattern: /^\d{12}$/,
      description: 'UPC-A product barcode format',
      minLength: 12,
      maxLength: 12,
      supportedTypes: ['upca', 'product']
    },
    {
      name: 'UPC-E',
      pattern: /^\d{8}$/,
      description: 'UPC-E product barcode format',
      minLength: 8,
      maxLength: 8,
      supportedTypes: ['upce', 'product']
    },
    {
      name: 'Code 39',
      pattern: /^[A-Z0-9\-\.\s\$\/\+\%]+$/,
      description: 'Code 39 barcode format',
      minLength: 1,
      maxLength: 43,
      supportedTypes: ['code39', 'general']
    },
    {
      name: 'Code 128',
      pattern: /^[A-Za-z0-9\-\.\s]+$/,
      description: 'Code 128 barcode format',
      minLength: 1,
      maxLength: 80,
      supportedTypes: ['code128', 'general']
    },
    {
      name: 'Data Matrix',
      pattern: /^[A-Za-z0-9\-\.\s]+$/,
      description: 'Data Matrix 2D barcode format',
      minLength: 1,
      maxLength: 2335,
      supportedTypes: ['datamatrix', '2d']
    },
    {
      name: 'PDF417',
      pattern: /^[A-Za-z0-9\-\.\s]+$/,
      description: 'PDF417 2D barcode format',
      minLength: 1,
      maxLength: 1850,
      supportedTypes: ['pdf417', '2d']
    }
  ];

  private readonly preferences = {
    preferredFormats: ['CRS Solar Panel', 'QR Code', 'Code 128'],
    autoDetect: true,
    strictValidation: false,
    caseSensitive: false
  };

  /**
   * Detect barcode format automatically
   */
  public detectFormat(barcode: string): BarcodeValidationResult {
    if (!barcode || barcode.trim().length === 0) {
      return {
        isValid: false,
        format: null,
        error: 'Empty barcode',
        confidence: 0
      };
    }

    const normalizedBarcode = this.preferences.caseSensitive ? barcode : barcode.toUpperCase();

    // Prefer strongly-typed numeric formats first (EAN-style barcodes)
    if (/^\d{13}$/.test(normalizedBarcode)) {
      const ean13 = this.formats.find(f => f.name === 'EAN-13');
      if (ean13) {
        const result = this.validateFormat(normalizedBarcode, ean13);
        if (result.isValid) {
          return {
            isValid: true,
            format: ean13,
            confidence: 0.8,
            suggestions: this.generateSuggestions(normalizedBarcode, ean13)
          };
        }
      }
    }
    
    // Try each format in order of preference
    for (const format of this.formats) {
      if (this.preferences.preferredFormats.includes(format.name)) {
        const result = this.validateFormat(normalizedBarcode, format);
        if (result.isValid) {
          return {
            isValid: true,
            format,
            confidence: 1.0,
            suggestions: this.generateSuggestions(normalizedBarcode, format)
          };
        }
      }
    }

    // Try all formats if preferred formats don't match
    for (const format of this.formats) {
      if (!this.preferences.preferredFormats.includes(format.name)) {
        const result = this.validateFormat(normalizedBarcode, format);
        if (result.isValid) {
          return {
            isValid: true,
            format,
            confidence: 0.8,
            suggestions: this.generateSuggestions(normalizedBarcode, format)
          };
        }
      }
    }

    // No format matched
    return {
      isValid: false,
      format: null,
      error: 'No supported barcode format detected',
      suggestions: this.generateFormatSuggestions(normalizedBarcode),
      confidence: 0
    };
  }

  /**
   * Validate barcode against specific format
   */
  public validateFormat(barcode: string, format: BarcodeFormat): BarcodeValidationResult {
    const normalizedBarcode = this.preferences.caseSensitive ? barcode : barcode.toUpperCase();
    
    // Check length constraints
    if (normalizedBarcode.length < format.minLength) {
      return {
        isValid: false,
        format,
        error: `Barcode too short. Minimum length: ${format.minLength}`,
        confidence: 0
      };
    }

    if (normalizedBarcode.length > format.maxLength) {
      return {
        isValid: false,
        format,
        error: `Barcode too long. Maximum length: ${format.maxLength}`,
        confidence: 0
      };
    }

    // Check pattern
    if (!format.pattern.test(normalizedBarcode)) {
      return {
        isValid: false,
        format,
        error: `Invalid ${format.name} format`,
        suggestions: this.generateSuggestions(normalizedBarcode, format),
        confidence: 0
      };
    }

    return {
      isValid: true,
      format,
      confidence: 1.0
    };
  }

  /**
   * Validate barcode with auto-detection
   */
  public validateBarcode(barcode: string): BarcodeValidationResult {
    if (!barcode || barcode.trim().length === 0) {
      return {
        isValid: false,
        format: null,
        error: 'Empty barcode',
        confidence: 0
      };
    }

    if (this.preferences.autoDetect) {
      return this.detectFormat(barcode);
    }

    // Use strict validation for preferred formats only
    for (const formatName of this.preferences.preferredFormats) {
      const format = this.formats.find(f => f.name === formatName);
      if (format) {
        const result = this.validateFormat(barcode, format);
        if (result.isValid) {
          return result;
        }
      }
    }

    return {
      isValid: false,
      format: null,
      error: 'Barcode does not match any preferred formats',
      suggestions: this.generateFormatSuggestions(barcode),
      confidence: 0
    };
  }

  /**
   * Process batch of barcodes
   */
  public processBatch(barcodes: string[]): BatchScanResult {
    const startTime = performance.now();
    const scans = barcodes.map(barcode => {
      const validation = this.validateBarcode(barcode);
      return {
        barcode,
        format: validation.format,
        timestamp: Date.now(),
        valid: validation.isValid
      };
    });

    const processingTime = performance.now() - startTime;
    const validScans = scans.filter(scan => scan.valid).length;
    const invalidScans = scans.length - validScans;

    return {
      scans,
      totalScanned: scans.length,
      validScans,
      invalidScans,
      processingTime
    };
  }

  /**
   * Get all supported formats
   */
  public getSupportedFormats(): BarcodeFormat[] {
    return [...this.formats];
  }

  /**
   * Get formats by type
   */
  public getFormatsByType(type: string): BarcodeFormat[] {
    return this.formats.filter(format => 
      format.supportedTypes.includes(type)
    );
  }

  /**
   * Update preferences
   */
  public updatePreferences(newPreferences: Partial<typeof this.preferences>): void {
    Object.assign(this.preferences, newPreferences);
  }

  /**
   * Generate suggestions for invalid barcode
   */
  private generateSuggestions(barcode: string, format: BarcodeFormat): string[] {
    const suggestions: string[] = [];

    // Length suggestions
    if (barcode.length < format.minLength) {
      suggestions.push(`Add ${format.minLength - barcode.length} more characters`);
    } else if (barcode.length > format.maxLength) {
      suggestions.push(`Remove ${barcode.length - format.maxLength} characters`);
    }

    // Pattern-specific suggestions
    if (format.name === 'CRS Solar Panel') {
      suggestions.push('Expected format: CRSYYFBPP##### (e.g., CRS25WT3600001)');
    } else if (format.name === 'QR Code') {
      suggestions.push('QR codes should contain alphanumeric characters');
    } else if (format.name === 'Code 128') {
      suggestions.push('Code 128 supports alphanumeric characters, hyphens, dots, and spaces');
    } else if (format.name === 'Code 39') {
      suggestions.push('Code 39 supports uppercase letters, numbers, and special characters (-.$/+%)');
    }

    return suggestions;
  }

  /**
   * Generate format suggestions for unknown barcode
   */
  private generateFormatSuggestions(barcode: string): string[] {
    const suggestions: string[] = [];
    
    // Analyze barcode characteristics
    const hasOnlyDigits = /^\d+$/.test(barcode);
    const hasOnlyAlphanumeric = /^[A-Za-z0-9]+$/.test(barcode);
    const hasSpecialChars = /[^A-Za-z0-9]/.test(barcode);
    const isUppercase = barcode === barcode.toUpperCase();

    if (hasOnlyDigits) {
      suggestions.push('Consider EAN-13, EAN-8, UPC-A, or UPC-E formats');
    } else if (hasOnlyAlphanumeric && !hasSpecialChars) {
      suggestions.push('Consider QR Code or Data Matrix formats');
    } else if (hasSpecialChars) {
      suggestions.push('Consider Code 128 or Code 39 formats');
    }

    // Length-based suggestions
    if (barcode.length === 13) {
      suggestions.push('Could be EAN-13 format');
    } else if (barcode.length === 8) {
      suggestions.push('Could be EAN-8 or UPC-E format');
    } else if (barcode.length === 12) {
      suggestions.push('Could be UPC-A format');
    }

    return suggestions;
  }

  /**
   * Get format statistics
   */
  public getFormatStatistics(barcodes: string[]): Record<string, number> {
    const stats: Record<string, number> = {};
    
    barcodes.forEach(barcode => {
      const validation = this.validateBarcode(barcode);
      if (validation.format) {
        const formatName = validation.format.name;
        stats[formatName] = (stats[formatName] || 0) + 1;
      }
    });

    return stats;
  }

  /**
   * Export barcode data
   */
  public exportBarcodeData(barcodes: string[]): {
    data: Array<{
      barcode: string;
      format: string | null;
      valid: boolean;
      timestamp: number;
    }>;
    statistics: Record<string, number>;
    summary: {
      total: number;
      valid: number;
      invalid: number;
      formats: string[];
    };
  } {
    const data = barcodes.map(barcode => {
      const validation = this.validateBarcode(barcode);
      return {
        barcode,
        format: validation.format?.name || null,
        valid: validation.isValid,
        timestamp: Date.now()
      };
    });

    const statistics = this.getFormatStatistics(barcodes);
    const valid = data.filter(item => item.valid).length;
    const invalid = data.length - valid;
    const formats = Object.keys(statistics);

    return {
      data,
      statistics,
      summary: {
        total: data.length,
        valid,
        invalid,
        formats
      }
    };
  }
}

// Export singleton instance
export const barcodeFormatService = new BarcodeFormatService();
