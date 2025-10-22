// Data Mapping Engine
// Flexible column mapping and data transformation for external data imports
// Task 19.2 - Data Mapping and Validation Engine

import { ManufacturingLogger } from '../middleware/logger.js';
import { parseBarcode, validateBarcodeComponents, processBarcodeComplete, BARCODE_CONFIG } from '../utils/barcodeProcessor.js';

const logger = new ManufacturingLogger('DataMappingEngine');

/**
 * Data Mapping Error
 */
export class DataMappingError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'DataMappingError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Standard field mapping templates for different equipment vendors
 */
export const MAPPING_TEMPLATES = {
  // Generic solar panel test equipment
  GENERIC: {
    name: 'Generic Test Equipment',
    description: 'Standard mapping for most test equipment',
    columnMappings: {
      // External column name -> Internal field name
      'Barcode': 'barcode',
      'Serial Number': 'barcode',
      'Panel ID': 'barcode',
      'Panel Type': 'panel_type',
      'Type': 'panel_type',
      'Wattage': 'wattage_pmax',
      'Power (W)': 'wattage_pmax',
      'Pmax': 'wattage_pmax',
      'Pmax (W)': 'wattage_pmax',
      'Vmp': 'vmp',
      'Vmp (V)': 'vmp',
      'Voltage at Max Power': 'vmp',
      'Imp': 'imp',
      'Imp (A)': 'imp',
      'Current at Max Power': 'imp',
      'Voc': 'voc',
      'Voc (V)': 'voc',
      'Open Circuit Voltage': 'voc',
      'Isc': 'isc',
      'Isc (A)': 'isc',
      'Short Circuit Current': 'isc',
      'Test Date': 'test_date',
      'Date': 'test_date',
      'Timestamp': 'test_date'
    }
  },

  // Sun Simulator specific
  SUN_SIMULATOR: {
    name: 'Sun Simulator',
    description: 'Mapping for Sun Simulator test equipment',
    columnMappings: {
      'Panel_ID': 'barcode',
      'Barcode': 'barcode',
      'Panel_Type': 'panel_type',
      'Pmax_W': 'wattage_pmax',
      'Vmp_V': 'vmp',
      'Imp_A': 'imp',
      'Voc_V': 'voc',
      'Isc_A': 'isc',
      'FF': 'fill_factor',
      'Efficiency': 'efficiency',
      'Test_DateTime': 'test_date',
      'Operator': 'operator_id'
    }
  },

  // Custom template for specific vendor
  CUSTOM: {
    name: 'Custom Mapping',
    description: 'User-defined custom mapping',
    columnMappings: {}
  }
};

/**
 * Data type converters
 */
export const DATA_CONVERTERS = {
  /**
   * Convert to decimal (for wattage, voltage, current)
   */
  toDecimal: (value, precision = 3) => {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    
    const num = parseFloat(value);
    if (isNaN(num)) {
      throw new Error(`Cannot convert '${value}' to decimal`);
    }
    
    return parseFloat(num.toFixed(precision));
  },

  /**
   * Convert to integer
   */
  toInteger: (value) => {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    
    const num = parseInt(value, 10);
    if (isNaN(num)) {
      throw new Error(`Cannot convert '${value}' to integer`);
    }
    
    return num;
  },

  /**
   * Convert to string (trim and uppercase for barcodes)
   */
  toString: (value, options = {}) => {
    if (value === null || value === undefined) {
      return null;
    }
    
    let str = String(value);
    
    if (options.trim !== false) {
      str = str.trim();
    }
    
    if (options.uppercase) {
      str = str.toUpperCase();
    }
    
    if (options.lowercase) {
      str = str.toLowerCase();
    }
    
    return str;
  },

  /**
   * Convert to date
   */
  toDate: (value) => {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    
    const date = new Date(value);
    if (isNaN(date.getTime())) {
      throw new Error(`Cannot convert '${value}' to date`);
    }
    
    return date.toISOString();
  },

  /**
   * Convert panel type to enum format
   */
  toPanelTypeEnum: (value) => {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    
    const str = String(value).toUpperCase().replace(/[^0-9]/g, '');
    
    // Map to TYPE_XX format
    const validTypes = ['36', '40', '60', '72', '144'];
    if (validTypes.includes(str)) {
      return `TYPE_${str}`;
    }
    
    // Try to extract from longer strings
    for (const type of validTypes) {
      if (value.toString().includes(type)) {
        return `TYPE_${type}`;
      }
    }
    
    throw new Error(`Invalid panel type: ${value}`);
  }
};

/**
 * Field validation rules
 */
export const VALIDATION_RULES = {
  barcode: {
    required: true,
    validator: (value) => {
      try {
        const result = processBarcodeComplete(value);
        if (result.success) {
          return { valid: true };
        } else {
          return { valid: false, error: result.error || 'Invalid barcode format' };
        }
      } catch (error) {
        return { valid: false, error: error.message };
      }
    }
  },

  wattage_pmax: {
    required: false,
    type: 'decimal',
    min: 0,
    max: 1000,
    precision: 3
  },

  vmp: {
    required: false,
    type: 'decimal',
    min: 0,
    max: 100,
    precision: 2
  },

  imp: {
    required: false,
    type: 'decimal',
    min: 0,
    max: 20,
    precision: 2
  },

  voc: {
    required: false,
    type: 'decimal',
    min: 0,
    max: 150,
    precision: 2
  },

  isc: {
    required: false,
    type: 'decimal',
    min: 0,
    max: 25,
    precision: 2
  },

  panel_type: {
    required: false,
    validator: (value) => {
      const validTypes = ['TYPE_36', 'TYPE_40', 'TYPE_60', 'TYPE_72', 'TYPE_144'];
      if (validTypes.includes(value)) {
        return { valid: true };
      }
      return { valid: false, error: `Invalid panel type: ${value}` };
    }
  },

  test_date: {
    required: false,
    type: 'date'
  }
};

/**
 * Data Mapping Engine Class
 */
export class DataMappingEngine {
  constructor(options = {}) {
    this.template = options.template || 'GENERIC';
    this.customMappings = options.customMappings || {};
    this.strictMode = options.strictMode !== false; // Default to strict
    this.allowUnmapped = options.allowUnmapped || false;
    this.logger = logger;
  }

  /**
   * Get column mappings for current template
   * @returns {Object} Column mappings
   */
  getColumnMappings() {
    const template = MAPPING_TEMPLATES[this.template] || MAPPING_TEMPLATES.GENERIC;
    return { ...template.columnMappings, ...this.customMappings };
  }

  /**
   * Map external column name to internal field name
   * @param {string} externalColumn - External column name
   * @returns {string|null} Internal field name or null if not mapped
   */
  mapColumn(externalColumn) {
    const mappings = this.getColumnMappings();
    
    // Try exact match first
    if (mappings[externalColumn]) {
      return mappings[externalColumn];
    }

    // Try case-insensitive match
    const lowerColumn = externalColumn.toLowerCase();
    for (const [key, value] of Object.entries(mappings)) {
      if (key.toLowerCase() === lowerColumn) {
        return value;
      }
    }

    return null;
  }

  /**
   * Map a single record from external to internal format
   * @param {Object} externalRecord - External record
   * @param {Object} options - Mapping options
   * @returns {Object} Mapped record
   */
  mapRecord(externalRecord, options = {}) {
    const mapped = {};
    const errors = [];
    const warnings = [];
    const unmappedColumns = [];

    for (const [externalColumn, externalValue] of Object.entries(externalRecord)) {
      const internalField = this.mapColumn(externalColumn);

      if (!internalField) {
        unmappedColumns.push(externalColumn);
        if (this.allowUnmapped) {
          // Keep unmapped columns in a separate object
          if (!mapped._unmapped) {
            mapped._unmapped = {};
          }
          mapped._unmapped[externalColumn] = externalValue;
        }
        continue;
      }

      // Convert value to appropriate type
      try {
        const convertedValue = this.convertValue(internalField, externalValue);
        mapped[internalField] = convertedValue;
      } catch (error) {
        errors.push({
          field: internalField,
          externalColumn,
          value: externalValue,
          error: error.message
        });

        // In non-strict mode, set to null
        if (!this.strictMode) {
          mapped[internalField] = null;
          warnings.push({
            field: internalField,
            message: `Conversion failed, set to null: ${error.message}`
          });
        }
      }
    }

    if (unmappedColumns.length > 0) {
      this.logger.debug('Unmapped columns found', {
        count: unmappedColumns.length,
        columns: unmappedColumns.slice(0, 5) // Log first 5
      });
    }

    return {
      success: errors.length === 0,
      data: mapped,
      errors,
      warnings,
      unmappedColumns
    };
  }

  /**
   * Convert value to appropriate type based on field
   * @param {string} internalField - Internal field name
   * @param {any} value - Value to convert
   * @returns {any} Converted value
   */
  convertValue(internalField, value) {
    // Handle null/undefined
    if (value === null || value === undefined || value === '') {
      return null;
    }

    // Special handling for barcode
    if (internalField === 'barcode') {
      return DATA_CONVERTERS.toString(value, { trim: true, uppercase: true });
    }

    // Special handling for panel_type
    if (internalField === 'panel_type') {
      return DATA_CONVERTERS.toPanelTypeEnum(value);
    }

    // Get validation rule for field
    const rule = VALIDATION_RULES[internalField];
    if (!rule) {
      // No rule, return as string
      return DATA_CONVERTERS.toString(value);
    }

    // Convert based on type
    switch (rule.type) {
      case 'decimal':
        return DATA_CONVERTERS.toDecimal(value, rule.precision);
      case 'integer':
        return DATA_CONVERTERS.toInteger(value);
      case 'date':
        return DATA_CONVERTERS.toDate(value);
      default:
        return DATA_CONVERTERS.toString(value);
    }
  }

  /**
   * Map array of records
   * @param {Array} externalRecords - Array of external records
   * @param {Object} options - Mapping options
   * @returns {Object} Mapping result
   */
  mapRecords(externalRecords, options = {}) {
    const startTime = Date.now();
    const mappedRecords = [];
    const recordErrors = [];
    const duplicates = [];

    this.logger.info('Starting record mapping', {
      recordCount: externalRecords.length,
      template: this.template
    });

    // Track barcodes to detect duplicates
    const seenBarcodes = new Set();

    for (let i = 0; i < externalRecords.length; i++) {
      const record = externalRecords[i];
      const result = this.mapRecord(record, options);

      if (result.success || !this.strictMode) {
        // Check for duplicate barcodes
        if (result.data.barcode) {
          if (seenBarcodes.has(result.data.barcode)) {
            duplicates.push({
              rowIndex: i + 1,
              barcode: result.data.barcode
            });
          } else {
            seenBarcodes.add(result.data.barcode);
          }
        }

        mappedRecords.push({
          rowIndex: i + 1,
          originalData: record,
          mappedData: result.data,
          warnings: result.warnings,
          unmappedColumns: result.unmappedColumns
        });
      }

      if (result.errors.length > 0) {
        recordErrors.push({
          rowIndex: i + 1,
          errors: result.errors
        });
      }
    }

    const duration = Date.now() - startTime;

    this.logger.info('Record mapping completed', {
      totalRecords: externalRecords.length,
      mappedRecords: mappedRecords.length,
      errorRecords: recordErrors.length,
      duplicates: duplicates.length,
      duration: `${duration}ms`
    });

    return {
      success: recordErrors.length === 0,
      records: mappedRecords,
      errors: recordErrors,
      duplicates,
      summary: {
        totalRecords: externalRecords.length,
        mappedRecords: mappedRecords.length,
        errorRecords: recordErrors.length,
        duplicateRecords: duplicates.length,
        duration
      }
    };
  }

  /**
   * Validate mapped record against business rules
   * @param {Object} mappedData - Mapped data
   * @returns {Object} Validation result
   */
  validateRecord(mappedData) {
    const errors = [];
    const warnings = [];

    for (const [field, value] of Object.entries(mappedData)) {
      // Skip unmapped fields
      if (field === '_unmapped') {
        continue;
      }

      const rule = VALIDATION_RULES[field];
      if (!rule) {
        continue;
      }

      // Check required
      if (rule.required && (value === null || value === undefined)) {
        errors.push({
          field,
          error: `${field} is required`
        });
        continue;
      }

      // Skip null values for optional fields
      if (value === null || value === undefined) {
        continue;
      }

      // Custom validator
      if (rule.validator) {
        const result = rule.validator(value);
        if (!result.valid) {
          errors.push({
            field,
            error: result.error || `Invalid ${field}`
          });
        }
        continue;
      }

      // Range validation
      if (rule.min !== undefined && value < rule.min) {
        errors.push({
          field,
          error: `${field} must be >= ${rule.min}, got ${value}`
        });
      }

      if (rule.max !== undefined && value > rule.max) {
        errors.push({
          field,
          error: `${field} must be <= ${rule.max}, got ${value}`
        });
      }

      // Warning for edge values
      if (rule.warningMin !== undefined && value < rule.warningMin) {
        warnings.push({
          field,
          warning: `${field} is unusually low: ${value}`
        });
      }

      if (rule.warningMax !== undefined && value > rule.warningMax) {
        warnings.push({
          field,
          warning: `${field} is unusually high: ${value}`
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Detect and suggest column mappings from headers
   * @param {Array} headers - Array of column headers
   * @returns {Object} Suggested mappings
   */
  suggestMappings(headers) {
    const suggestions = {};
    const unmapped = [];

    for (const header of headers) {
      const mapping = this.mapColumn(header);
      if (mapping) {
        suggestions[header] = mapping;
      } else {
        unmapped.push(header);
      }
    }

    this.logger.info('Mapping suggestions generated', {
      totalHeaders: headers.length,
      mapped: Object.keys(suggestions).length,
      unmapped: unmapped.length
    });

    return {
      suggestions,
      unmapped,
      coverage: (Object.keys(suggestions).length / headers.length * 100).toFixed(1)
    };
  }
}

/**
 * Create a data mapping engine instance
 * @param {Object} options - Configuration options
 * @returns {DataMappingEngine} Data mapping engine instance
 */
export function createDataMappingEngine(options = {}) {
  return new DataMappingEngine(options);
}

// Export default instance
export default new DataMappingEngine();

