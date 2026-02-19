// Barcode Processing and Validation System
// Handles CRSYYFBPP##### format parsing and validation for solar panel tracking

import { config } from '../config/index.js';
import { performanceCache } from './performanceCache.js';
import { metricsService } from '../services/metricsService.js';
import { databaseManager } from '../config/database.js';

/**
 * Barcode format: CRSYYFBPP#####
 * - CRS: Crossroads Solar (company prefix)
 * - YY: Year (2 digits, e.g., 25 for 2025)
 * - F: Frame type (W=silver, B=black)
 * - B: Backsheet type (T=transparent, W=white, B=black)
 * - PP: Panel type (36, 40, 60, 72, 144)
 * - #####: Sequential number (4-6 alphanumeric characters, A-Z and 0-9)
 */

// Barcode format constants
export const BARCODE_CONFIG = {
  // Total length including all components (variable: 13-17 depending on year length (2-3 digits), panel type and sequence)
  MIN_LENGTH: 13,
  MAX_LENGTH: 17,
  
  // Component positions and lengths
  COMPANY_PREFIX: { start: 0, length: 3, value: 'CRS' },
  YEAR: { start: 3, length: 2 },
  FRAME_TYPE: { start: 5, length: 1 },
  BACKSHEET_TYPE: { start: 6, length: 1 },
  PANEL_TYPE: { start: 7, length: 3 }, // Changed to 3 to accommodate 144
  SEQUENCE: { start: 10, length: 6 }, // Variable length: 4-6 alphanumeric characters
  
  // Valid values
  VALID_PANEL_TYPES: ['36', '40', '60', '72', '144'],
  VALID_FRAME_TYPES: ['W', 'B'], // W=silver, B=black
  VALID_BACKSHEET_TYPES: ['T', 'W', 'B'], // T=transparent, W=white, B=black
  
  // Line assignment rules
  LINE_ASSIGNMENTS: {
    LINE_1: ['200W', '220W', '220M6', '330W', '36', '40', '60', '72'],
    LINE_2: ['450W', '144']
  },

  // Additional properties for barcode generator compatibility
  format: 'CRSYYFBPPP#####',
  panelTypes: ['36', '40', '60', '72', '144'],
  companyCodes: ['CRS'],
  frameTypes: [
    { code: 'W', name: 'Silver Frame' },
    { code: 'B', name: 'Black Frame' }
  ],
  backsheetTypes: [
    { code: 'T', name: 'Transparent' },
    { code: 'W', name: 'White' },
    { code: 'B', name: 'Black' }
  ]
};

/**
 * Custom error class for barcode processing errors
 */
export class BarcodeError extends Error {
  constructor(message, code, component = null) {
    super(message);
    this.name = 'BarcodeError';
    this.code = code;
    this.component = component;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Parse barcode components from raw barcode string
 */
export function parseBarcode(barcodeString) {
  if (!barcodeString || typeof barcodeString !== 'string') {
    throw new BarcodeError('Invalid barcode input', 'INVALID_INPUT');
  }

  // Remove any whitespace and convert to uppercase
  const cleanBarcode = barcodeString.trim().toUpperCase();
  
  // Check total length (variable based on panel type)
  if (cleanBarcode.length < BARCODE_CONFIG.MIN_LENGTH || cleanBarcode.length > BARCODE_CONFIG.MAX_LENGTH) {
    throw new BarcodeError(
      `Invalid barcode length. Expected ${BARCODE_CONFIG.MIN_LENGTH}-${BARCODE_CONFIG.MAX_LENGTH}, got ${cleanBarcode.length}`,
      'INVALID_LENGTH'
    );
  }

  // Extract fixed components
  // Support both 2-digit and 3-digit year codes
  const companyPrefix = cleanBarcode.substring(0, 3); // CRS
  
  // Determine year length by checking if position 5 is a digit (3-digit year) or letter (2-digit year)
  let yearStart = 3;
  let yearEnd = 5;
  if (cleanBarcode.length >= 6 && /^\d$/.test(cleanBarcode[5])) {
    // 3-digit year (e.g., CRS256...)
    yearEnd = 6;
  }
  const year = cleanBarcode.substring(yearStart, yearEnd);
  const frameType = cleanBarcode.substring(yearEnd, yearEnd + 1); // F
  const backsheetType = cleanBarcode.substring(yearEnd + 1, yearEnd + 2); // B
  
  // Extract variable-length components (panel type + sequence)
  const remainingPart = cleanBarcode.substring(yearEnd + 2); // Everything after CRSYY(Y)FB
  
  // Find panel type by matching against valid types (longest first to match 144 before 14)
  let panelType = '';
  let sequence = '';
  const sortedPanelTypes = BARCODE_CONFIG.VALID_PANEL_TYPES.sort((a, b) => b.length - a.length);
  
  for (const validPanelType of sortedPanelTypes) {
    if (remainingPart.startsWith(validPanelType)) {
      panelType = validPanelType;
      sequence = remainingPart.substring(validPanelType.length);
      break;
    }
  }
  
  if (!panelType || sequence.length < 4 || sequence.length > 6) {
    throw new BarcodeError(
      `Invalid panel type or sequence in barcode: ${remainingPart} (sequence length: ${sequence.length})`,
      'INVALID_PANEL_SEQUENCE'
    );
  }
  
  const components = {
    raw: cleanBarcode,
    companyPrefix,
    year,
    frameType,
    backsheetType,
    panelType,
    sequence
  };

  return components;
}

/**
 * Validate individual barcode components
 */
export function validateBarcodeComponents(components) {
  const errors = [];

  // Validate company prefix
  if (components.companyPrefix !== BARCODE_CONFIG.COMPANY_PREFIX.value) {
    errors.push({
      component: 'companyPrefix',
      message: `Invalid company prefix. Expected '${BARCODE_CONFIG.COMPANY_PREFIX.value}', got '${components.companyPrefix}'`,
      code: 'INVALID_COMPANY_PREFIX'
    });
  }

  // Validate year (must be numeric and reasonable)
  const yearNum = parseInt(components.year);
  const currentYear = new Date().getFullYear() % 100; // Get last 2 digits
  if (isNaN(yearNum) || yearNum < 20 || yearNum > currentYear + 5) {
    errors.push({
      component: 'year',
      message: `Invalid year '${components.year}'. Must be between 20 and ${currentYear + 5}`,
      code: 'INVALID_YEAR'
    });
  }

  // Validate frame type
  if (!BARCODE_CONFIG.VALID_FRAME_TYPES.includes(components.frameType)) {
    errors.push({
      component: 'frameType',
      message: `Invalid frame type '${components.frameType}'. Valid codes: ${BARCODE_CONFIG.VALID_FRAME_TYPES.join(', ')} (W=silver, B=black)`,
      code: 'INVALID_FRAME_TYPE'
    });
  }

  // Validate backsheet type
  if (!BARCODE_CONFIG.VALID_BACKSHEET_TYPES.includes(components.backsheetType)) {
    errors.push({
      component: 'backsheetType',
      message: `Invalid backsheet type '${components.backsheetType}'. Valid codes: ${BARCODE_CONFIG.VALID_BACKSHEET_TYPES.join(', ')} (T=transparent, W=white, B=black)`,
      code: 'INVALID_BACKSHEET_TYPE'
    });
  }

  // Validate panel type (normalize by removing leading zeros)
  const normalizedPanelType = components.panelType.replace(/^0+/, '') || '0';
  if (!BARCODE_CONFIG.VALID_PANEL_TYPES.includes(normalizedPanelType)) {
    errors.push({
      component: 'panelType',
      message: `Invalid panel type '${components.panelType}' (normalized: '${normalizedPanelType}'). Valid types: ${BARCODE_CONFIG.VALID_PANEL_TYPES.join(', ')}`,
      code: 'INVALID_PANEL_TYPE'
    });
  }
  
  // Update component with normalized value for consistency
  components.panelType = normalizedPanelType;

  // Validate sequence number - support 4-6 alphanumeric characters
  // Extract numeric portion for validation (e.g., "A00224" → 224)
  const sequenceNumeric = parseInt(components.sequence.replace(/^[A-Z]+/, ''));
  const isValidLength = components.sequence.length >= 4 && components.sequence.length <= 6;
  const isValidFormat = /^[A-Z0-9]{4,6}$/.test(components.sequence);
  
  if (!isValidLength || !isValidFormat || isNaN(sequenceNumeric) || sequenceNumeric < 1 || sequenceNumeric > 999999) {
    errors.push({
      component: 'sequence',
      message: `Invalid sequence number '${components.sequence}'. Must be 4-6 alphanumeric characters (A-Z, 0-9)`,
      code: 'INVALID_SEQUENCE'
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    validationTimestamp: new Date().toISOString()
  };
}

/**
 * Determine production line assignment based on panel type
 */
export function determineLineAssignment(panelType) {
  if (!panelType) {
    throw new BarcodeError('Panel type is required for line assignment', 'MISSING_PANEL_TYPE');
  }

  // Check Line 1 assignment
  if (BARCODE_CONFIG.LINE_ASSIGNMENTS.LINE_1.includes(panelType)) {
    return {
      lineNumber: 1,
      lineName: 'Line 1',
      panelType,
      stationRange: [1, 2, 3, 4], // Stations 1-4 for Line 1
      isValid: true
    };
  }

  // Check Line 2 assignment
  if (BARCODE_CONFIG.LINE_ASSIGNMENTS.LINE_2.includes(panelType)) {
    return {
      lineNumber: 2,
      lineName: 'Line 2', 
      panelType,
      stationRange: [5, 6, 7, 8], // Stations 5-8 for Line 2
      isValid: true
    };
  }

  // Invalid panel type
  throw new BarcodeError(
    `Cannot determine line assignment for panel type '${panelType}'. Valid types: ${BARCODE_CONFIG.VALID_PANEL_TYPES.join(', ')}`,
    'INVALID_PANEL_TYPE_FOR_LINE',
    'panelType'
  );
}

/**
 * Complete barcode processing pipeline
 * Parses, validates, and determines line assignment in one operation
 * Also queries database for MO association and power rating
 */
export async function processBarcodeComplete(barcodeString, metadata = {}) {
  const startTime = performance.now();
  
  try {
    // Step 1: Parse barcode components
    const components = parseBarcode(barcodeString);

    // Step 2: Validate components
    const validation = validateBarcodeComponents(components);

    // Step 3: Determine line assignment (only if validation passes)
    let lineAssignment = null;
    if (validation.isValid) {
      lineAssignment = determineLineAssignment(components.panelType);
    }

    // Step 4: Query database for MO association and power rating
    let moData = null;
    let powerRating = null;
    
    if (validation.isValid && metadata.includeDBData !== false) {
      try {        
        // Query mo_barcodes table for MO association
        const barcodeQuery = `
          SELECT 
            mb.mo_id,
            mb.status as barcode_status,
            mo.order_number,
            mo.target_quantity,
            mo.panel_type
          FROM mo_barcodes mb
          LEFT JOIN manufacturing_orders mo ON mb.mo_id = mo.id
          WHERE mb.barcode = $1 AND mb.deleted_at IS NULL
          LIMIT 1
        `;
        
        const result = await databaseManager.query(barcodeQuery, [barcodeString]);
        
        if (result.rows.length > 0) {
          const row = result.rows[0];
          moData = {
            moId: row.mo_id,
            orderNumber: row.order_number,
            targetQuantity: row.target_quantity,
            barcodeStatus: row.barcode_status
          };
          
          // Derive power rating from panel type (approximate values)
          const powerRatings = {
            'TYPE_36': 200,
            'TYPE_40': 220,
            'TYPE_60': 330,
            'TYPE_72': 220,
            'TYPE_144': 450
          };
          powerRating = powerRatings[row.panel_type] || null;
        }
      } catch (dbError) {
        // Don't fail barcode processing if DB query fails
        console.warn('Failed to query MO data for barcode:', dbError.message);
        console.warn('Database error stack:', dbError.stack);
      }
    }

    // Step 5: Create comprehensive result
    const result = {
      success: validation.isValid,
      barcode: components.raw,
      components: {
        ...components,
        powerRating: powerRating || null
      },
      validation,
      lineAssignment,
      moData,
      processedAt: new Date().toISOString(),
      
      // Manufacturing metadata
      manufacturing: {
        panelTypeEnum: components.panelType ? `TYPE_${components.panelType}` : null,
        lineType: lineAssignment ? lineAssignment.lineName : null,
        initialStation: lineAssignment ? lineAssignment.stationRange[0] : null
      }
    };

    // Step 6: Record metrics
    const processingTime = performance.now() - startTime;
    try {
      metricsService.recordBarcodeEvent({
        barcode: barcodeString,
        success: validation.isValid,
        errorCode: validation.isValid ? null : 'BARCODE_VALIDATION_FAILED',
        errorMessage: validation.isValid ? null : validation.errors.map(e => e.message).join(', '),
        processingTime,
        lineAssignment,
        moId: metadata.moId || null,
        stationId: metadata.stationId || null,
        userId: metadata.userId || null
      });
    } catch (metricsError) {
      // Don't fail barcode processing if metrics recording fails
      console.warn('Failed to record barcode metrics:', metricsError.message);
    }

    return result;

  } catch (error) {
    const processingTime = performance.now() - startTime;
    
    // Record error metrics
    try {
      metricsService.recordBarcodeEvent({
        barcode: barcodeString,
        success: false,
        errorCode: error instanceof BarcodeError ? error.code : 'PROCESSING_ERROR',
        errorMessage: error.message,
        processingTime,
        lineAssignment: null,
        moId: metadata.moId || null,
        stationId: metadata.stationId || null,
        userId: metadata.userId || null
      });
    } catch (metricsError) {
      console.warn('Failed to record barcode error metrics:', metricsError.message);
    }
    
    if (error instanceof BarcodeError) {
      return {
        success: false,
        barcode: barcodeString,
        error: {
          message: error.message,
          code: error.code,
          component: error.component,
          timestamp: error.timestamp
        },
        processedAt: new Date().toISOString()
      };
    }
    
    // Unexpected error
    throw error;
  }
}

/**
 * Generate a valid barcode for testing purposes
 */
export function generateTestBarcode(options = {}) {
  const {
    year = new Date().getFullYear() % 100,
    factory = 'W',
    batch = 'T',
    panelType = '36',
    sequence = 1
  } = options;

  // Validate inputs
  if (!BARCODE_CONFIG.VALID_PANEL_TYPES.includes(panelType.toString())) {
    throw new BarcodeError(`Invalid panel type for test barcode: ${panelType}`, 'INVALID_TEST_PANEL_TYPE');
  }

  const paddedSequence = sequence.toString().padStart(5, '0');
  const barcode = `CRS${year.toString().padStart(2, '0')}${factory}${batch}${panelType}${paddedSequence}`;

  return barcode;
}

/**
 * Utility function to get barcode format information
 */
export function getBarcodeFormatInfo() {
  return {
    format: 'CRSYYFBPP#####',
    description: 'Solar Panel Barcode Format',
    components: {
      CRS: 'Crossroads Solar (company prefix)',
      YY: 'Year (2 digits, e.g., 25 for 2025)',
      F: 'Frame type (W=silver, B=black)',
      B: 'Backsheet type (T=transparent, W=white, B=black)',
      PP: 'Panel type (36/40/60/72/144)',
      '#####': 'Sequential number (4-6 alphanumeric characters, A-Z and 0-9)'
    },
    minLength: BARCODE_CONFIG.MIN_LENGTH,
    maxLength: BARCODE_CONFIG.MAX_LENGTH,
    validPanelTypes: BARCODE_CONFIG.VALID_PANEL_TYPES,
    validFrameTypes: BARCODE_CONFIG.VALID_FRAME_TYPES,
    validBacksheetTypes: BARCODE_CONFIG.VALID_BACKSHEET_TYPES,
    lineAssignments: BARCODE_CONFIG.LINE_ASSIGNMENTS,
    examples: [
      'CRS25WT3600001',    // 2025, Silver frame, Transparent backsheet, 36-cell, 5-digit numeric
      'CRS25BB7200001',    // 2025, Black frame, Black backsheet, 72-cell, 5-digit numeric
      'CRS25BT144A00224'   // 2025, Black frame, Transparent backsheet, 144-cell, 6-digit alphanumeric
    ]
  };
}

export default {
  parseBarcode,
  validateBarcodeComponents,
  determineLineAssignment,
  processBarcodeComplete,
  generateTestBarcode,
  getBarcodeFormatInfo,
  BARCODE_CONFIG,
  BarcodeError
};
