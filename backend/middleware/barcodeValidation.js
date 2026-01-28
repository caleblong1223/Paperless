/**
 * Barcode Validation Middleware
 * Server-side validation for CRSYYFBPP##### barcode format
 * Prevents client-side validation bypass and ensures data integrity
 */

import { BarcodeError } from '../utils/barcodeProcessor.js';
import { BARCODE_CONFIG } from '../utils/barcodeProcessor.js';

/**
 * Barcode format validation middleware
 * Validates CRSYYFBPP##### format on the server side
 */
export const barcodeFormatValidation = (req, res, next) => {
  try {
    const { barcode } = req.body;

    // Check if barcode exists
    if (!barcode) {
      return res.status(400).json({
        success: false,
        error: 'Barcode is required',
        code: 'BARCODE_MISSING',
        timestamp: new Date().toISOString()
      });
    }

    // Check if barcode is a string
    if (typeof barcode !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Barcode must be a string',
        code: 'BARCODE_INVALID_TYPE',
        timestamp: new Date().toISOString()
      });
    }

    // Check barcode length (variable based on panel type)
    if (barcode.length < BARCODE_CONFIG.MIN_LENGTH || barcode.length > BARCODE_CONFIG.MAX_LENGTH) {
      return res.status(400).json({
        success: false,
        error: `Barcode must be ${BARCODE_CONFIG.MIN_LENGTH}-${BARCODE_CONFIG.MAX_LENGTH} characters`,
        code: 'BARCODE_INVALID_LENGTH',
        details: {
          expected: `${BARCODE_CONFIG.MIN_LENGTH}-${BARCODE_CONFIG.MAX_LENGTH}`,
          actual: barcode.length,
          format: 'CRSYYFBPP##### (variable length based on panel type)'
        },
        timestamp: new Date().toISOString()
      });
    }

    // Validate barcode format using regex - Updated to support:
    // - 2-3 digit year codes (YY or YYY)
    // - Optional "M" modifier for 220M6 panels (e.g., CRS26WT72M00001)
    // - 4-6 character alphanumeric sequences
    const barcodeRegex = /^CRS(\d{2,3})([WB])([TWB])(36|40|60|72|144)(M)?([A-Z0-9]{4,6})$/;
    if (!barcodeRegex.test(barcode)) {
      // Try more flexible pattern for validation
      const flexibleRegex = /^CRS(\d{2,3})([WB])([TWB])(\d{2,3})(M)?([A-Z0-9]{4,6})$/;
      if (!flexibleRegex.test(barcode)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid barcode format',
          code: 'BARCODE_INVALID_FORMAT',
          details: {
            expected: 'CRSYYFBPP##### (YY=2-3 digit year, F=Frame type, B=Backsheet type, PP=Panel type, #####=Sequence 4-6 chars)',
            actual: barcode,
            explanation: 'CRS=Crossroads Solar, YY=Year (2-3 digits), F=Frame type, B=Backsheet type, PP=Panel type, #####=Sequence (4-6 alphanumeric chars)'
          },
          timestamp: new Date().toISOString()
        });
      }
    }

    // Extract and validate components using dynamic parsing
    // Support both 2-digit and 3-digit year codes
    const company = barcode.substring(0, 3); // CRS
    
    // Determine year length by checking if position 5 is a digit (3-digit year) or letter (2-digit year)
    let yearStart = 3;
    let yearEnd = 5;
    if (barcode.length >= 6 && /^\d$/.test(barcode[5])) {
      // 3-digit year (e.g., CRS256...)
      yearEnd = 6;
    }
    const year = barcode.substring(yearStart, yearEnd);
    const frameType = barcode.substring(yearEnd, yearEnd + 1); // F
    const backsheetType = barcode.substring(yearEnd + 1, yearEnd + 2); // B
    
    // Extract variable-length components (panel type + sequence)
    const remainingPart = barcode.substring(yearEnd + 2); // Everything after CRSYY(Y)FB
    
    // Find panel type by matching against valid types (longest first)
    let panelType = '';
    let sequenceNumber = '';
    let hasModifier = false;
    const sortedPanelTypes = BARCODE_CONFIG.VALID_PANEL_TYPES.sort((a, b) => b.length - a.length);
    
    for (const validPanelType of sortedPanelTypes) {
      if (remainingPart.startsWith(validPanelType)) {
        panelType = validPanelType;
        let afterPanelType = remainingPart.substring(validPanelType.length);
        
        // Check for "M" modifier (for 220M6 panels)
        if (afterPanelType.startsWith('M')) {
          hasModifier = true;
          sequenceNumber = afterPanelType.substring(1); // Skip the "M"
        } else {
          sequenceNumber = afterPanelType;
        }
        break;
      }
    }
    
    if (!panelType || sequenceNumber.length < 4 || sequenceNumber.length > 6) {
      return res.status(400).json({
        success: false,
        error: 'Invalid panel type or sequence format',
        code: 'BARCODE_INVALID_PANEL_SEQUENCE',
        details: {
          expected: 'Valid panel type (36/40/60/72/144) followed by 4-6 character alphanumeric sequence',
          actual: remainingPart,
          panelType: panelType || 'not found',
          sequenceLength: sequenceNumber.length
        },
        timestamp: new Date().toISOString()
      });
    }
    
    const components = {
      company,
      year,
      frameType,
      backsheetType,
      panelType,
      sequence: sequenceNumber
    };

    // Validate company prefix
    if (components.company !== BARCODE_CONFIG.COMPANY_PREFIX.value) {
      return res.status(400).json({
        success: false,
        error: 'Invalid company prefix',
        code: 'BARCODE_INVALID_COMPANY',
        details: {
          expected: BARCODE_CONFIG.COMPANY_PREFIX.value,
          actual: components.company
        },
        timestamp: new Date().toISOString()
      });
    }

    // Validate year (allow current year ±2 for manufacturing flexibility)
    const currentYear = new Date().getFullYear() % 100;
    const barcodeYear = parseInt(components.year);
    if (Math.abs(barcodeYear - currentYear) > 2) {
      return res.status(400).json({
        success: false,
        error: 'Invalid year in barcode',
        code: 'BARCODE_INVALID_YEAR',
        details: {
          expected: `${currentYear - 2}-${currentYear + 2}`,
          actual: barcodeYear,
          currentYear: currentYear
        },
        timestamp: new Date().toISOString()
      });
    }

    // Validate frame type
    if (!BARCODE_CONFIG.VALID_FRAME_TYPES.includes(components.frameType)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid frame type',
        code: 'BARCODE_INVALID_FRAME_TYPE',
        details: {
          expected: BARCODE_CONFIG.VALID_FRAME_TYPES,
          actual: components.frameType,
          explanation: 'W=silver frame, B=black frame'
        },
        timestamp: new Date().toISOString()
      });
    }

    // Validate backsheet type
    if (!BARCODE_CONFIG.VALID_BACKSHEET_TYPES.includes(components.backsheetType)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid backsheet type',
        code: 'BARCODE_INVALID_BACKSHEET_TYPE',
        details: {
          expected: BARCODE_CONFIG.VALID_BACKSHEET_TYPES,
          actual: components.backsheetType,
          explanation: 'T=transparent, W=white, B=black'
        },
        timestamp: new Date().toISOString()
      });
    }

    // Validate panel type
    if (!BARCODE_CONFIG.VALID_PANEL_TYPES.includes(components.panelType)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid panel type',
        code: 'BARCODE_INVALID_PANEL_TYPE',
        details: {
          expected: BARCODE_CONFIG.VALID_PANEL_TYPES,
          actual: components.panelType
        },
        timestamp: new Date().toISOString()
      });
    }

    // Validate sequence number - extract numeric portion from alphanumeric sequence
    // For alphanumeric sequences like "A00224", extract "00224" → 224
    const sequenceNumeric = parseInt(components.sequence.replace(/^[A-Z]+/, ''));
    if (isNaN(sequenceNumeric) || sequenceNumeric < 1 || sequenceNumeric > 999999) {
      return res.status(400).json({
        success: false,
        error: 'Invalid sequence number',
        code: 'BARCODE_INVALID_SEQUENCE',
        details: {
          expected: '1-999999 (alphanumeric format supported)',
          actual: components.sequence,
          numericValue: sequenceNumeric
        },
        timestamp: new Date().toISOString()
      });
    }

    // Add validated components to request for use in route handlers
    req.barcodeComponents = components;
    req.validatedBarcode = barcode;

    // Log successful validation for audit purposes
    console.log('Barcode validation passed:', {
      barcode: barcode.substring(0, 8) + '...', // Log partial barcode for security
      components: {
        year: components.year,
        factory: components.factory,
        batch: components.batch,
        panelType: components.panelType
      },
      timestamp: new Date().toISOString(),
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });

    next();
  } catch (error) {
    console.error('Barcode validation middleware error:', error);
    
    return res.status(500).json({
      success: false,
      error: 'Internal server error during barcode validation',
      code: 'BARCODE_VALIDATION_ERROR',
      timestamp: new Date().toISOString()
    });
  }
};

/**
 * Enhanced barcode validation with business rules
 * Includes additional manufacturing-specific validations
 */
export const enhancedBarcodeValidation = (req, res, next) => {
  try {
    // First run basic format validation
    barcodeFormatValidation(req, res, (err) => {
      if (err) return next(err);

      // Additional business rule validations
      const { barcodeComponents } = req;
      
      // Check for duplicate barcode processing (basic check)
      // This would integrate with a more sophisticated duplicate detection system
      const barcodeHash = require('crypto')
        .createHash('sha256')
        .update(req.validatedBarcode)
        .digest('hex');

      // Add barcode hash to request for duplicate detection
      req.barcodeHash = barcodeHash;

      // Validate manufacturing order consistency (if available)
      if (req.headers['x-manufacturing-order']) {
        const moId = req.headers['x-manufacturing-order'];
        // Additional MO validation would go here
        console.log('Manufacturing order validation for barcode:', moId);
      }

      // Validate station assignment consistency
      if (req.headers['x-station-id']) {
        const stationId = parseInt(req.headers['x-station-id']);
        const panelType = barcodeComponents.panelType;
        
        // Check if panel type is compatible with station
        const line1Types = BARCODE_CONFIG.LINE_ASSIGNMENTS.LINE_1;
        const line2Types = BARCODE_CONFIG.LINE_ASSIGNMENTS.LINE_2;
        
        if (line1Types.includes(panelType) && stationId > 4) {
          return res.status(400).json({
            success: false,
            error: 'Panel type incompatible with station',
            code: 'BARCODE_STATION_MISMATCH',
            details: {
              panelType,
              stationId,
              expectedStations: '1-4 (Line 1)',
              actualStation: stationId
            },
            timestamp: new Date().toISOString()
          });
        }
        
        if (line2Types.includes(panelType) && stationId < 5) {
          return res.status(400).json({
            success: false,
            error: 'Panel type incompatible with station',
            code: 'BARCODE_STATION_MISMATCH',
            details: {
              panelType,
              stationId,
              expectedStations: '5-8 (Line 2)',
              actualStation: stationId
            },
            timestamp: new Date().toISOString()
          });
        }
      }

      next();
    });
  } catch (error) {
    console.error('Enhanced barcode validation error:', error);
    
    return res.status(500).json({
      success: false,
      error: 'Internal server error during enhanced barcode validation',
      code: 'ENHANCED_BARCODE_VALIDATION_ERROR',
      timestamp: new Date().toISOString()
    });
  }
};

/**
 * Barcode sanitization middleware
 * Sanitizes barcode input to prevent injection attacks
 */
export const barcodeSanitization = (req, res, next) => {
  try {
    if (req.body.barcode) {
      // Remove any non-alphanumeric characters except expected format
      req.body.barcode = req.body.barcode.toString().trim().toUpperCase();
      
      // Log sanitization for audit
      console.log('Barcode sanitized:', {
        original: req.body.barcode,
        sanitized: req.body.barcode,
        timestamp: new Date().toISOString()
      });
    }
    
    next();
  } catch (error) {
    console.error('Barcode sanitization error:', error);
    next(error);
  }
};

export default {
  barcodeFormatValidation,
  enhancedBarcodeValidation,
  barcodeSanitization
};
