// Barcode Generation Utilities
// Tools for creating valid test barcodes, MO-specific ranges, and bulk generation

import { 
  BARCODE_CONFIG, 
  parseBarcode,
  validateBarcodeComponents,
  determineLineAssignment
} from './barcodeProcessor.js';

/**
 * Custom error class for barcode generation operations
 */
export class BarcodeGenerationError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'BarcodeGenerationError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Barcode Generator Class
 * Handles creation of valid test barcodes and MO-specific ranges
 */
export class BarcodeGenerator {
  constructor() {
    this.generatedBarcodes = new Set();
    this.moRanges = new Map();
  }

  /**
   * Generate a single valid barcode
   */
  generateBarcode(options = {}) {
    const {
      factoryCode = 'CRS',
      productionYear = new Date().getFullYear().toString().slice(-2),
      panelType = null,
      frameType = null,
      backsheetType = null,
      constructionType = null,
      sequence = null,
      ensureUnique = true
    } = options;

    try {
      const selectedPanelType = panelType || this._selectRandomPanelType();
      const selectedFrame = frameType || this._selectFrameType(selectedPanelType);
      const normalizedBacksheetPreference = this._normalizeBacksheetInput(backsheetType || constructionType);
      const selectedBacksheet = normalizedBacksheetPreference || this._selectBacksheetType(selectedPanelType);
      const sequenceNumber = sequence || this._generateSequenceNumber();
      
      const barcodeFormat = `${factoryCode}${productionYear}${selectedFrame}${selectedBacksheet}${selectedPanelType}${sequenceNumber.toString().padStart(5, '0')}`;

      if (ensureUnique && this.generatedBarcodes.has(barcodeFormat)) {
        return this.generateBarcode({
          ...options,
          sequence: this._generateSequenceNumber()
        });
      }

      const parsedComponents = parseBarcode(barcodeFormat);
      const validation = validateBarcodeComponents(parsedComponents);

      if (!validation.isValid) {
        throw new BarcodeGenerationError(
          'Generated invalid barcode',
          'GENERATION_FAILED',
          { barcode: barcodeFormat, errors: validation.errors }
        );
      }

      if (ensureUnique) {
        this.generatedBarcodes.add(barcodeFormat);
      }

      const lineAssignment = determineLineAssignment(parsedComponents.panelType);
      const processingSnapshot = this._buildProcessingSnapshot(parsedComponents, validation, lineAssignment);

      return {
        barcode: barcodeFormat,
        components: {
          factoryCode,
          productionYear,
          frameType: selectedFrame,
          backsheetType: selectedBacksheet,
          constructionType: this._mapBacksheetToConstruction(selectedBacksheet),
          panelType: selectedPanelType,
          sequenceNumber
        },
        processing: processingSnapshot,
        generatedAt: new Date().toISOString()
      };

    } catch (error) {
      if (error instanceof BarcodeGenerationError) {
        throw error;
      }

      throw new BarcodeGenerationError(
        'Barcode generation failed',
        'GENERATION_ERROR',
        { originalError: error.message, options }
      );
    }
  }

  _mapBacksheetToConstruction(code) {
    if (!code) {
      return 'monofacial';
    }
    return code.toUpperCase() === 'T' ? 'bifacial' : 'monofacial';
  }

  _buildProcessingSnapshot(parsedComponents, validation, lineAssignment) {
    return {
      success: validation.isValid,
      barcode: parsedComponents.raw,
      components: parsedComponents,
      validation,
      result: {
        panelSpecs: {
          panelType: parsedComponents.panelType,
          constructionType: this._mapBacksheetToConstruction(parsedComponents.backsheetType),
          frameType: parsedComponents.frameType,
          backsheetType: parsedComponents.backsheetType
        },
        lineAssignment
      }
    };
  }

  /**
   * Generate multiple barcodes
   */
  generateBarcodes(count, options = {}) {
    if (count <= 0 || count > 10000) {
      throw new BarcodeGenerationError(
        'Invalid count: must be between 1 and 10000',
        'INVALID_COUNT',
        { requestedCount: count }
      );
    }

    const barcodes = [];
    const errors = [];

    for (let i = 0; i < count; i++) {
      try {
        const barcode = this.generateBarcode(options);
        barcodes.push(barcode);
      } catch (error) {
        errors.push({
          index: i,
          error: error.message,
          code: error.code
        });
      }
    }

    return {
      success: errors.length === 0,
      barcodes,
      errors,
      statistics: {
        requested: count,
        generated: barcodes.length,
        failed: errors.length,
        successRate: ((barcodes.length / count) * 100).toFixed(2) + '%'
      },
      generatedAt: new Date().toISOString()
    };
  }

  /**
   * Generate barcode range for a Manufacturing Order
   */
  generateMORange(moId, targetQuantity, options = {}) {
    const {
      factoryCode = 'CRS',
      productionYear = new Date().getFullYear().toString().slice(-2),
      panelType = null,
      frameType = null,
      backsheetType = null,
      constructionType = null,
      startSequence = null,
      reserveExtra = 0.1 // Reserve 10% extra for potential rework
    } = options;

    try {
      if (targetQuantity <= 0 || targetQuantity > 50000) {
        throw new BarcodeGenerationError(
          'Invalid target quantity: must be between 1 and 50000',
          'INVALID_QUANTITY',
          { targetQuantity }
        );
      }

      // Calculate total needed (including reserve)
      const reserveQuantity = Math.ceil(targetQuantity * reserveExtra);
      const totalQuantity = targetQuantity + reserveQuantity;

      // Determine starting sequence
      const startSeq = startSequence || this._generateStartingSequence(moId);
      
      // Determine panel specifications
      const selectedPanelType = panelType || this._selectRandomPanelType();
      const selectedFrame = frameType || this._selectFrameType(selectedPanelType);
      const normalizedBacksheetPreference = this._normalizeBacksheetInput(backsheetType || constructionType);
      const selectedBacksheet = normalizedBacksheetPreference || this._selectBacksheetType(selectedPanelType);

      // Generate range template
      const template = this._createBarcodeTemplate({
        factoryCode,
        productionYear,
        frameType: selectedFrame,
        backsheetType: selectedBacksheet,
        panelType: selectedPanelType
      });

      // Generate the range
      const range = {
        moId,
        template,
        startSequence: startSeq,
        endSequence: startSeq + totalQuantity - 1,
        targetQuantity,
        reserveQuantity,
        totalQuantity,
        specifications: {
          factoryCode,
          productionYear,
          panelType: selectedPanelType,
          frameType: selectedFrame,
          backsheetType: selectedBacksheet,
          constructionType: this._mapBacksheetToConstruction(selectedBacksheet)
        },
        sampleBarcodes: [],
        createdAt: new Date().toISOString()
      };

      // Generate sample barcodes
      const sampleIndices = [0, Math.floor(totalQuantity / 4), Math.floor(totalQuantity / 2), Math.floor(totalQuantity * 0.75), totalQuantity - 1];
      
      for (const index of sampleIndices) {
        const sequence = startSeq + index;
        const sampleBarcode = template.replace('#####', sequence.toString().padStart(5, '0'));
        const parsed = parseBarcode(sampleBarcode);
        const validation = validateBarcodeComponents(parsed);
        const lineInfo = determineLineAssignment(parsed.panelType);
        
        range.sampleBarcodes.push({
          position: index + 1,
          sequence,
          barcode: sampleBarcode,
          processing: this._buildProcessingSnapshot(parsed, validation, lineInfo)
        });
      }

      // Store range for future reference
      this.moRanges.set(moId, range);

      return range;

    } catch (error) {
      if (error instanceof BarcodeGenerationError) {
        throw error;
      }

      throw new BarcodeGenerationError(
        'MO range generation failed',
        'MO_RANGE_ERROR',
        { originalError: error.message, moId, targetQuantity }
      );
    }
  }

  /**
   * Generate specific barcode from MO range
   */
  generateFromMORange(moId, position) {
    const range = this.moRanges.get(moId);
    
    if (!range) {
      throw new BarcodeGenerationError(
        `MO range not found: ${moId}`,
        'MO_RANGE_NOT_FOUND',
        { moId }
      );
    }

    if (position < 1 || position > range.totalQuantity) {
      throw new BarcodeGenerationError(
        `Position out of range: ${position}`,
        'POSITION_OUT_OF_RANGE',
        { position, range: `1-${range.totalQuantity}` }
      );
    }

    const sequence = range.startSequence + position - 1;
    const barcode = range.template.replace('#####', sequence.toString().padStart(5, '0'));

    const parsed = parseBarcode(barcode);
    const validation = validateBarcodeComponents(parsed);
    const lineAssignment = determineLineAssignment(parsed.panelType);

    return {
      moId,
      position,
      sequence,
      barcode,
      isReserve: position > range.targetQuantity,
      processing: this._buildProcessingSnapshot(parsed, validation, lineAssignment),
      generatedAt: new Date().toISOString()
    };
  }

  /**
   * Generate complete test dataset
   */
  generateTestDataset(options = {}) {
    const {
      samplesPerType = 5,
      includeEdgeCases = true,
      includeInvalid = false
    } = options;

    const dataset = {
      valid: [],
      edgeCases: [],
      invalid: [],
      moRanges: [],
      generatedAt: new Date().toISOString()
    };

    try {
      // Generate samples for each panel type and construction/backsheet combination
      const constructionCodes = this._getBacksheetCodes();
      for (const panelType of BARCODE_CONFIG.VALID_PANEL_TYPES) {
        for (const backsheet of constructionCodes) {
          const barcodeResult = this.generateBarcodes(samplesPerType, {
            panelType,
            backsheetType: backsheet
          });
          
          dataset.valid.push({
            panelType,
            backsheetType: backsheet,
            constructionType: this._mapBacksheetToConstruction(backsheet),
            samples: barcodeResult.barcodes
          });
        }
      }

      // Generate edge cases
      if (includeEdgeCases) {
        try {
        dataset.edgeCases = [
            this.generateBarcode({ sequence: 1, frameType: 'W', backsheetType: 'W' }), // First possible sequence
            this.generateBarcode({ sequence: 99999, frameType: 'W', backsheetType: 'W' }), // Last possible sequence
            this.generateBarcode({ productionYear: '24', frameType: 'W', backsheetType: 'W' }), // Current year format
            this.generateBarcode({ productionYear: '25', frameType: 'W', backsheetType: 'W' }), // Next year format
        ];
        } catch (edgeError) {
          // If edge cases fail, continue without them
          console.warn('Failed to generate some edge cases:', edgeError.message);
          dataset.edgeCases = [];
        }
      }

      // Generate MO ranges
      for (let i = 1; i <= 3; i++) {
        const moRange = this.generateMORange(i, 1000 + (i * 500), {
          panelType: BARCODE_CONFIG.VALID_PANEL_TYPES[i - 1]
        });
        dataset.moRanges.push(moRange);
      }

      // Generate invalid barcodes if requested
      if (includeInvalid) {
        dataset.invalid = [
          'INVALID123',
          'CRS24WT3600', // Too short
          'CRS24WT360000000', // Too long
          'XYZ24WT3600001', // Invalid factory
          'CRS24ZT3600001', // Invalid construction
          'CRS24W99600001', // Invalid panel type
        ];
      }

      return dataset;

    } catch (error) {
      throw new BarcodeGenerationError(
        `Test dataset generation failed: ${error.message}`,
        'DATASET_ERROR',
        { originalError: error.message, stack: error.stack }
      );
    }
  }

  /**
   * Validate MO barcode template
   */
  validateMOTemplate(template, moSpecifications = {}) {
    const { panelType, backsheetType, constructionType, expectedQuantity } = moSpecifications;
    const errors = [];
    
    try {
      if (!template.includes('#####')) {
        throw new BarcodeGenerationError(
          'Template must include ##### for sequence number',
          'INVALID_TEMPLATE_FORMAT'
        );
      }

      const sampleBarcode = template.replace('#####', '00001');
      const parsed = parseBarcode(sampleBarcode);
      const validation = validateBarcodeComponents(parsed);
      
      if (!validation.isValid) {
        throw new BarcodeGenerationError(
          'Template generates invalid barcodes',
          'INVALID_TEMPLATE',
          validation.errors
        );
      }

      if (panelType && parsed.panelType !== panelType) {
        errors.push(`Panel type mismatch: template produces ${parsed.panelType}, expected ${panelType}`);
      }

      const normalizedBacksheet = this._normalizeBacksheetInput(backsheetType || constructionType);
      if (normalizedBacksheet && parsed.backsheetType !== normalizedBacksheet) {
        errors.push(`Backsheet type mismatch: template uses ${parsed.backsheetType}, expected ${normalizedBacksheet}`);
      }

      const maxSequence = 99999;
      if (expectedQuantity && expectedQuantity > maxSequence) {
        errors.push(`Expected quantity ${expectedQuantity} exceeds maximum sequence capacity ${maxSequence}`);
      }

      return {
        template,
        isValid: errors.length === 0,
        errors,
        sampleBarcode,
        validation,
        capacity: {
          maxCapacity: maxSequence
        },
        validatedAt: new Date().toISOString()
      };

    } catch (error) {
      if (error instanceof BarcodeGenerationError) {
        throw error;
      }

      throw new BarcodeGenerationError(
        'Template validation failed',
        'VALIDATION_ERROR',
        { originalError: error.message, template }
      );
    }
  }

  /**
   * Get generation statistics
   */
  getStatistics() {
    return {
      totalGenerated: this.generatedBarcodes.size,
      moRangesCreated: this.moRanges.size,
      availableRanges: Array.from(this.moRanges.keys()),
      generationCapacity: {
        maxSequence: 99999,
        panelTypes: BARCODE_CONFIG.VALID_PANEL_TYPES,
        frameTypes: this._getFrameCodes(),
        backsheetTypes: this._getBacksheetCodes()
      },
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Clear generated barcode tracking
   */
  clearCache() {
    this.generatedBarcodes.clear();
    this.moRanges.clear();
    
    return {
      success: true,
      message: 'Generation cache cleared',
      clearedAt: new Date().toISOString()
    };
  }

  /**
   * Determine line assignment for panel type
   */
  _determineLineAssignment(panelType) {
    if (panelType === '144') {
      return 'LINE_2';
    } else {
      return 'LINE_1';
    }
  }

  // Private helper methods

  _selectRandomPanelType() {
    const types = BARCODE_CONFIG.VALID_PANEL_TYPES;
    return types[Math.floor(Math.random() * types.length)];
  }

  _getFrameCodes() {
    if (Array.isArray(BARCODE_CONFIG.frameTypes)) {
      return BARCODE_CONFIG.frameTypes.map(frame => frame.code);
    }
    return BARCODE_CONFIG.VALID_FRAME_TYPES || ['W', 'B'];
  }

  _getBacksheetCodes() {
    if (Array.isArray(BARCODE_CONFIG.backsheetTypes)) {
      return BARCODE_CONFIG.backsheetTypes.map(type => type.code);
    }
    return BARCODE_CONFIG.VALID_BACKSHEET_TYPES || ['T', 'W', 'B'];
  }

  _selectFrameType() {
    const frames = this._getFrameCodes();
    return frames[Math.floor(Math.random() * frames.length)] || 'W';
  }

  _selectBacksheetType(panelType) {
    const backsheets = this._getBacksheetCodes();
    if (panelType === '144') {
      return Math.random() < 0.7
        ? 'T'
        : backsheets.find(code => code !== 'T') || 'W';
    }
    return Math.random() < 0.8
      ? 'W'
      : backsheets.find(code => code !== 'W') || 'T';
  }

  _normalizeBacksheetInput(input) {
    if (!input) {
      return null;
    }

    const normalized = input.toString().trim().toUpperCase();
    if (this._getBacksheetCodes().includes(normalized)) {
      return normalized;
    }

    if (normalized.startsWith('BI')) {
      return 'T';
    }

    if (normalized.startsWith('MONO')) {
      return 'W';
    }

    return null;
  }

  _generateSequenceNumber() {
    return Math.floor(Math.random() * 99999) + 1;
  }

  _generateStartingSequence(moId) {
    // Generate predictable but spread-out starting sequences for MOs
    const base = (moId * 10000) % 90000;
    return base + 1000;
  }

  _createBarcodeTemplate(specs) {
    const { factoryCode = 'CRS', productionYear, frameType, backsheetType, panelType } = specs;
    
    const selectedFrame = frameType || this._selectFrameType(panelType);
    const selectedBacksheet = backsheetType || this._selectBacksheetType(panelType);
    
    return `${factoryCode}${productionYear}${selectedFrame}${selectedBacksheet}${panelType}#####`;
  }
}

// Export singleton instance
export const barcodeGenerator = new BarcodeGenerator();

// Utility functions for common use cases

/**
 * Generate a single random barcode quickly
 */
export function generateRandomBarcode(options = {}) {
  return barcodeGenerator.generateBarcode(options);
}

/**
 * Generate test barcodes for a specific panel type
 */
export function generateTestBarcodes(panelType, count = 10) {
  return barcodeGenerator.generateBarcodes(count, { panelType });
}

/**
 * Generate MO barcode range
 */
export function generateMOBarcodeRange(moId, quantity, specifications = {}) {
  return barcodeGenerator.generateMORange(moId, quantity, specifications);
}

/**
 * Create complete test dataset
 */
export function createTestDataset(options = {}) {
  return barcodeGenerator.generateTestDataset(options);
}

/**
 * Validate MO barcode template
 */
export function validateMOBarcodeTemplate(template, specifications) {
  return barcodeGenerator.validateMOTemplate(template, specifications);
}

export default {
  BarcodeGenerator,
  BarcodeGenerationError,
  barcodeGenerator,
  generateRandomBarcode,
  generateTestBarcodes,
  generateMOBarcodeRange,
  createTestDataset,
  validateMOBarcodeTemplate
};
