// Input validation middleware for manufacturing environment
// Production-grade validation for barcode processing and manufacturing data

import { body, param, query, validationResult } from 'express-validator';
import { manufacturingLogger } from './logger.js';
import { ValidationError } from './errorHandler.js';

/**
 * Barcode format validation patterns for solar panel tracking
 * Format: CRSYYFBPP#####
 * - CRS: Crossroads Solar (company prefix)
 * - YY: Year (2 digits: 25 for 2025)
 * - F: Frame type (1 letter: W=silver, B=black)
 * - B: Backsheet type (1 letter: T=transparent, W=white, B=black)
 * - PP: Panel type (2-3 digits: 36, 40, 60, 72, 144)
 * - #####: Sequential Number (5 digits: 00001-99999)
 */
export const BARCODE_PATTERNS = {
  // Full barcode pattern: CRSYYFBPP[M]##### (variable length based on panel type, optional M modifier)
  FULL: /^CRS\d{2}[WB][TWB](36|40|60|72|144)(M)?[A-Z0-9]{4,6}$/,
  
  // Individual component patterns
  COMPANY_CODE: /^CRS$/,
  YEAR: /^\d{2}$/,
  FRAME_TYPE: /^[WB]$/, // W=silver, B=black
  BACKSHEET: /^[TWB]$/, // T=transparent, W=white, B=black
  PANEL_SIZE: /^(36|40|60|72|144)$/,
  SEQUENCE: /^\d{5}$/ // 00001-99999
};

/**
 * Station validation patterns for dual-line manufacturing
 */
export const STATION_PATTERNS = {
  // Valid station IDs for dual-line setup
  STATION_ID: /^[1-8]$/,
  LINE_NUMBER: /^[12]$/,
  
  // Line 1 stations: 1,2,3,4 (corresponding to 36,40,60,72)
  LINE_1_STATIONS: [1, 2, 3, 4],
  
  // Line 2 stations: 5,6,7,8 (corresponding to 144 specification)
  LINE_2_STATIONS: [5, 6, 7, 8]
};

/**
 * Manufacturing order validation patterns
 */
export const MO_PATTERNS = {
  // Manufacturing order ID format: MO-YYYY-####
  MO_ID: /^MO-\d{4}-\d{4}$/,
  
  // Quantity validation (1-10000 panels per order)
  QUANTITY: /^([1-9]|[1-9]\d{1,3}|10000)$/,
  
  // Priority levels
  PRIORITY: /^(low|medium|high|urgent)$/i
};

/**
 * Validation middleware factory
 */
export const createValidationMiddleware = (validations) => {
  return async (req, res, next) => {
    // Run all validations
    await Promise.all(validations.map(validation => validation.run(req)));

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const validationErrors = errors.array().map(error => ({
        field: error.path || error.param,
        message: error.msg,
        value: error.value,
        location: error.location
      }));

      manufacturingLogger.warn('Validation failed', {
        path: req.path,
        method: req.method,
        errors: validationErrors,
        body: req.body,
        params: req.params,
        query: req.query,
        station: req.station?.id,
        user: req.user?.username,
        category: 'validation'
      });

      throw new ValidationError('Input validation failed', {
        errors: validationErrors,
        path: req.path,
        method: req.method
      });
    }

    next();
  };
};

/**
 * Barcode validation middleware
 */
export const validateBarcode = createValidationMiddleware([
  body('barcode')
    .exists()
    .withMessage('Barcode is required')
    .isString()
    .withMessage('Barcode must be a string')
    .isLength({ min: 13, max: 16 })
    .withMessage('Barcode must be 13-16 characters (CRSYYFBPP[M]#####)')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid barcode format. Expected: CRSYYFBPP[M]##### (CRS=Crossroads Solar, YY=Year, F=Frame type, B=Backsheet type, PP=Panel type, [M]=Optional modifier, #####=4-6 alphanumeric sequence)')
    .custom((value) => {
      // Additional validation for barcode components
      if (value.length < 13 || value.length > 16) return false;
      
      // Extract components using dynamic parsing
      const company = value.substring(0, 3); // CRS
      const year = value.substring(3, 5); // YY
      const frameType = value.substring(5, 6); // F
      const backsheetType = value.substring(6, 7); // B
      
      // Extract variable-length components (panel type + sequence)
      const remainingPart = value.substring(7); // Everything after CRSYYFB
      
      // Find panel type by matching against valid types (longest first)
      let panelType = '';
      let sequence = '';
      let hasModifier = false;
      const validPanelTypesList = ['36', '40', '60', '72', '144'];
      const sortedPanelTypes = validPanelTypesList.sort((a, b) => b.length - a.length);

      for (const validType of sortedPanelTypes) {
        if (remainingPart.startsWith(validType)) {
          panelType = validType;
          let afterPanelType = remainingPart.substring(validType.length);

          // Check for "M" modifier (for special panels)
          if (afterPanelType.startsWith('M')) {
            hasModifier = true;
            sequence = afterPanelType.substring(1); // Skip the "M"
          } else {
            sequence = afterPanelType;
          }
          break;
        }
      }

      // Accept 4-6 character sequences (supports both with and without M modifier)
      if (!panelType || sequence.length < 4 || sequence.length > 6) {
        throw new Error(`Invalid panel type or sequence format: ${remainingPart}. Sequence must be 4-6 characters after optional 'M' modifier.`);
      }
      
      const components = {
        company,
        year,
        frameType,
        backsheetType,
        panelType,
        sequence
      };

      // Validate company code (must be CRS)
      if (components.company !== 'CRS') {
        throw new Error(`Invalid company code. Expected 'CRS', got '${components.company}'`);
      }

      // Validate current year (allow current year ±1)
      const currentYear = new Date().getFullYear() % 100;
      const barcodeYear = parseInt(components.year);
      if (Math.abs(barcodeYear - currentYear) > 1) {
        throw new Error(`Invalid year in barcode. Expected ${currentYear-1}-${currentYear+1}, got ${barcodeYear}`);
      }

      // Validate frame type (W=silver, B=black)
      if (!['W', 'B'].includes(components.frameType)) {
        throw new Error(`Invalid frame type. Expected 'W' or 'B', got '${components.frameType}'`);
      }

      // Validate backsheet type (T=transparent, W=white, B=black)
      if (!['T', 'W', 'B'].includes(components.backsheetType)) {
        throw new Error(`Invalid backsheet type. Expected 'T', 'W', or 'B', got '${components.backsheetType}'`);
      }

      // Validate panel type
      if (!validPanelTypesList.includes(components.panelType)) {
        throw new Error(`Invalid panel type. Expected one of ${validPanelTypesList.join(', ')}, got '${components.panelType}'`);
      }

      // Validate sequence number (not 00000)
      if (components.sequence === '00000') {
        throw new Error('Invalid sequence number in barcode. Cannot be 00000');
      }

      return true;
    })
]);

/**
 * Station validation middleware
 */
export const validateStation = createValidationMiddleware([
  param('stationId')
    .optional()
    .isInt({ min: 1, max: 8 })
    .withMessage('Station ID must be between 1 and 8'),
    
  body('stationId')
    .optional()
    .isInt({ min: 1, max: 8 })
    .withMessage('Station ID must be between 1 and 8'),
    
  query('stationId')
    .optional()
    .isInt({ min: 1, max: 8 })
    .withMessage('Station ID must be between 1 and 8'),
    
  body('lineNumber')
    .optional()
    .isInt({ min: 1, max: 2 })
    .withMessage('Line number must be 1 or 2')
    .custom((value, { req }) => {
      const stationId = req.body.stationId || req.params.stationId;
      if (stationId && value) {
        const station = parseInt(stationId);
        const line = parseInt(value);
        
        // Validate station-line relationship
        if (line === 1 && !STATION_PATTERNS.LINE_1_STATIONS.includes(station)) {
          throw new Error(`Station ${station} is not valid for Line 1. Valid stations: ${STATION_PATTERNS.LINE_1_STATIONS.join(', ')}`);
        }
        if (line === 2 && !STATION_PATTERNS.LINE_2_STATIONS.includes(station)) {
          throw new Error(`Station ${station} is not valid for Line 2. Valid stations: ${STATION_PATTERNS.LINE_2_STATIONS.join(', ')}`);
        }
      }
      return true;
    })
]);

/**
 * Manufacturing order validation middleware
 */
export const validateManufacturingOrder = createValidationMiddleware([
  body('orderId')
    .exists()
    .withMessage('Manufacturing order ID is required')
    .matches(MO_PATTERNS.MO_ID)
    .withMessage('Invalid manufacturing order ID format. Expected: MO-YYYY-####'),
    
  body('quantity')
    .exists()
    .withMessage('Quantity is required')
    .isInt({ min: 1, max: 10000 })
    .withMessage('Quantity must be between 1 and 10,000'),
    
  body('priority')
    .optional()
    .matches(MO_PATTERNS.PRIORITY)
    .withMessage('Priority must be one of: low, medium, high, urgent'),
    
  body('dueDate')
    .optional()
    .isISO8601()
    .withMessage('Due date must be in ISO 8601 format')
    .custom((value) => {
      const dueDate = new Date(value);
      const now = new Date();
      
      if (dueDate <= now) {
        throw new Error('Due date must be in the future');
      }
      
      // Maximum 1 year in future
      const maxDate = new Date();
      maxDate.setFullYear(maxDate.getFullYear() + 1);
      
      if (dueDate > maxDate) {
        throw new Error('Due date cannot be more than 1 year in the future');
      }
      
      return true;
    })
]);

/**
 * Panel inspection validation middleware
 */
export const validateInspection = createValidationMiddleware([
  body('panelBarcode')
    .exists()
    .withMessage('Panel barcode is required')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid panel barcode format'),
    
  body('stationId')
    .exists()
    .withMessage('Station ID is required')
    .isInt({ min: 1, max: 8 })
    .withMessage('Station ID must be between 1 and 8'),
    
  body('inspectionResult')
    .exists()
    .withMessage('Inspection result is required')
    .isIn(['pass', 'fail', 'rework'])
    .withMessage('Inspection result must be: pass, fail, or rework'),
    
  body('criteria')
    .optional()
    .isArray()
    .withMessage('Criteria must be an array')
    .custom((criteria) => {
      if (Array.isArray(criteria)) {
        for (const criterion of criteria) {
          if (!criterion.name || !criterion.result || !['pass', 'fail'].includes(criterion.result)) {
            throw new Error('Each criterion must have name and result (pass/fail)');
          }
        }
      }
      return true;
    }),
    
  body('notes')
    .optional()
    .isString()
    .withMessage('Notes must be a string')
    .isLength({ max: 1000 })
    .withMessage('Notes cannot exceed 1000 characters')
]);

/**
 * Pallet validation middleware
 */
export const validatePallet = createValidationMiddleware([
  body('palletId')
    .exists()
    .withMessage('Pallet ID is required')
    .isString()
    .withMessage('Pallet ID must be a string')
    .isLength({ min: 8, max: 20 })
    .withMessage('Pallet ID must be between 8 and 20 characters'),
    
  body('panelCount')
    .optional()
    .isInt({ min: 1, max: 30 })
    .withMessage('Panel count must be between 1 and 30'),
    
  body('targetCapacity')
    .optional()
    .isInt({ min: 20, max: 30 })
    .withMessage('Target capacity must be between 20 and 30 panels')
]);

/**
 * Pagination validation middleware
 */
export const validatePagination = createValidationMiddleware([
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
    
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
    
  query('sortBy')
    .optional()
    .isString()
    .withMessage('Sort field must be a string'),
    
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be "asc" or "desc"')
]);

/**
 * Date range validation middleware
 */
export const validateDateRange = createValidationMiddleware([
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be in ISO 8601 format'),
    
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be in ISO 8601 format')
    .custom((value, { req }) => {
      if (req.query.startDate && value) {
        const start = new Date(req.query.startDate);
        const end = new Date(value);
        
        if (end <= start) {
          throw new Error('End date must be after start date');
        }
        
        // Maximum 1 year range
        const maxRange = 365 * 24 * 60 * 60 * 1000; // 1 year in milliseconds
        if (end - start > maxRange) {
          throw new Error('Date range cannot exceed 1 year');
        }
      }
      return true;
    })
]);

/**
 * Search validation middleware
 */
export const validateSearch = createValidationMiddleware([
  query('search')
    .optional()
    .isString()
    .withMessage('Search term must be a string')
    .isLength({ min: 2, max: 100 })
    .withMessage('Search term must be between 2 and 100 characters')
    .matches(/^[a-zA-Z0-9\s\-_.]+$/)
    .withMessage('Search term contains invalid characters')
]);

/**
 * User input validation middleware
 */
export const validateUser = createValidationMiddleware([
  body('username')
    .optional()
    .isString()
    .withMessage('Username must be a string')
    .isLength({ min: 3, max: 30 })
    .withMessage('Username must be between 3 and 30 characters')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username can only contain letters, numbers, and underscores'),
    
  body('email')
    .optional()
    .isEmail()
    .withMessage('Invalid email format')
    .normalizeEmail(),
    
  body('role')
    .optional()
    .isIn(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN'])
    .withMessage('Invalid user role'),
    
  body('stationAssignments')
    .optional()
    .isArray()
    .withMessage('Station assignments must be an array')
    .custom((stations) => {
      if (Array.isArray(stations)) {
        for (const station of stations) {
          if (!Number.isInteger(station) || ((station < 1 || station > 8) && station !== 99)) {
            throw new Error('Station assignments must be integers between 1 and 8, or 99 for Pallet Management');
          }
        }
      }
      return true;
    })
]);

/**
 * Panel type validation middleware
 */
export const validatePanelType = createValidationMiddleware([
  body('panelType')
    .exists()
    .withMessage('Panel type is required')
    .isIn(['36', '40', '60', '72', '144'])
    .withMessage('Panel type must be one of: 36, 40, 60, 72, 144')
    .custom((value, { req }) => {
      const panelType = value;
      const lineNumber = req.body.lineNumber || req.query.lineNumber;
      
      if (lineNumber) {
        const line = parseInt(lineNumber);
        if (line === 1 && !['36', '40', '60', '72'].includes(panelType)) {
          throw new Error(`Panel type ${panelType} is not valid for Line 1. Valid types: 36, 40, 60, 72`);
        }
        if (line === 2 && panelType !== '144') {
          throw new Error(`Panel type ${panelType} is not valid for Line 2. Only type 144 is supported`);
        }
      }
      return true;
    })
]);

/**
 * Quality criteria validation middleware
 */
export const validateQualityCriteria = createValidationMiddleware([
  body('criteria')
    .exists()
    .withMessage('Quality criteria are required')
    .isArray({ min: 1 })
    .withMessage('At least one quality criterion is required')
    .custom((criteria) => {
      for (const criterion of criteria) {
        if (!criterion.name || typeof criterion.name !== 'string') {
          throw new Error('Each criterion must have a valid name');
        }
        if (!criterion.required || typeof criterion.required !== 'boolean') {
          throw new Error('Each criterion must specify if it is required');
        }
        if (criterion.threshold && typeof criterion.threshold !== 'number') {
          throw new Error('Criterion threshold must be a number');
        }
        if (criterion.unit && typeof criterion.unit !== 'string') {
          throw new Error('Criterion unit must be a string');
        }
      }
      return true;
    })
]);

/**
 * Manufacturing workflow validation middleware
 */
export const validateWorkflow = createValidationMiddleware([
  body('workflowStep')
    .exists()
    .withMessage('Workflow step is required')
    .isIn(['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'])
    .withMessage('Invalid workflow step'),
    
  body('previousStep')
    .optional()
    .isIn(['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'])
    .withMessage('Invalid previous step'),
    
  body('nextStep')
    .optional()
    .isIn(['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL', 'COMPLETE'])
    .withMessage('Invalid next step')
    .custom((value, { req }) => {
      const currentStep = req.body.workflowStep;
      const previousStep = req.body.previousStep;
      
      // Validate workflow progression
      const workflowOrder = ['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'];
      const currentIndex = workflowOrder.indexOf(currentStep);
      
      if (previousStep) {
        const previousIndex = workflowOrder.indexOf(previousStep);
        if (previousIndex >= currentIndex) {
          throw new Error('Workflow step must progress forward');
        }
      }
      
      return true;
    })
]);

/**
 * Custom validation helpers
 */
export const validationHelpers = {
  /**
   * Validate barcode format and extract components
   */
  parseBarcodeComponents: (barcode) => {
    if (!BARCODE_PATTERNS.FULL.test(barcode)) {
      throw new ValidationError('Invalid barcode format');
    }

    const company = barcode.substring(0, 2); // CR
    const type = barcode.substring(2, 3); // S (Solar)
    const year = barcode.substring(3, 5);
    const framed = barcode.substring(5, 6);
    const backsheet = barcode.substring(6, 7);
    const remaining = barcode.substring(7);

    const validPanelTypesList = ['144', '72', '60', '40', '36'];
    let panelSize = null;
    let sequence = '';

    for (const panelType of validPanelTypesList) {
      if (remaining.startsWith(panelType)) {
        panelSize = panelType;
        sequence = remaining.substring(panelType.length);
        break;
      }
    }

    // Accept 4-6 character sequences (updated to support 5-digit standard)
    if (!panelSize || sequence.length < 4 || sequence.length > 6) {
      throw new ValidationError('Invalid barcode format. Sequence must be 4-6 characters.');
    }

    return {
      company,
      type,
      year,
      framed,
      backsheet,
      panelSize,
      sequence,
      lineNumber: ['36', '40', '60', '72'].includes(panelSize) ? 1 : 2
    };
  },

  /**
   * Validate station-line relationship
   */
  validateStationLine: (stationId, lineNumber) => {
    const station = parseInt(stationId);
    const line = parseInt(lineNumber);
    
    if (line === 1 && !STATION_PATTERNS.LINE_1_STATIONS.includes(station)) {
      throw new ValidationError(`Station ${station} is not valid for Line 1`);
    }
    
    if (line === 2 && !STATION_PATTERNS.LINE_2_STATIONS.includes(station)) {
      throw new ValidationError(`Station ${station} is not valid for Line 2`);
    }
    
    return true;
  }
};

// Station 4 validation schemas
export const validatePerformanceData = [
  body('panelId')
    .notEmpty()
    .withMessage('Panel ID is required')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid panel ID format'),
  body('wattage')
    .isFloat({ min: 10, max: 1000 })
    .withMessage('Wattage must be between 10W and 1000W'),
  body('vmp')
    .isFloat({ min: 5, max: 100 })
    .withMessage('Vmp must be between 5V and 100V'),
  body('imp')
    .isFloat({ min: 0.1, max: 20 })
    .withMessage('Imp must be between 0.1A and 20A'),
  body('timestamp')
    .optional()
    .isISO8601()
    .withMessage('Timestamp must be a valid ISO 8601 date'),
  body('notes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Notes must not exceed 500 characters')
];

export const validateHighPotTest = [
  body('panelId')
    .notEmpty()
    .withMessage('Panel ID is required')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid panel ID format'),
  body('testVoltage')
    .isFloat({ min: 500, max: 2000 })
    .withMessage('Test voltage must be between 500V and 2000V'),
  body('testDuration')
    .isFloat({ min: 1, max: 60 })
    .withMessage('Test duration must be between 1 and 60 seconds'),
  body('result')
    .isIn(['pass', 'fail'])
    .withMessage('Test result must be either pass or fail'),
  body('safetyChecks')
    .isObject()
    .withMessage('Safety checks must be an object'),
  body('safetyChecks.equipmentCalibrated')
    .isBoolean()
    .withMessage('Equipment calibrated status must be boolean'),
  body('safetyChecks.operatorTrained')
    .isBoolean()
    .withMessage('Operator trained status must be boolean'),
  body('notes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Notes must not exceed 500 characters')
];

export const validateELTest = [
  body('panelId')
    .notEmpty()
    .withMessage('Panel ID is required')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid panel ID format'),
  body('imageData')
    .optional()
    .isString()
    .withMessage('Image data must be a string'),
  body('analysisResults')
    .optional()
    .isObject()
    .withMessage('Analysis results must be an object'),
  body('result')
    .isIn(['pass', 'fail'])
    .withMessage('Test result must be either pass or fail'),
  body('notes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Notes must not exceed 500 characters')
];

export const validateQualityInspection = [
  body('panelId')
    .notEmpty()
    .withMessage('Panel ID is required')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid panel ID format'),
  body('inspectionResults')
    .isObject()
    .withMessage('Inspection results must be an object'),
  body('overallScore')
    .isFloat({ min: 0, max: 100 })
    .withMessage('Overall score must be between 0 and 100'),
  body('notes')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Notes must not exceed 500 characters'),
  body('recommendations')
    .optional()
    .isArray()
    .withMessage('Recommendations must be an array')
];

export const validateStickerPrint = [
  body('panelId')
    .notEmpty()
    .withMessage('Panel ID is required')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid panel ID format'),
  body('printerId')
    .notEmpty()
    .withMessage('Printer ID is required'),
  body('templateId')
    .notEmpty()
    .withMessage('Template ID is required'),
  body('printData')
    .isObject()
    .withMessage('Print data must be an object')
];

export const validateWorkflowCompletion = [
  body('panelId')
    .notEmpty()
    .withMessage('Panel ID is required')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid panel ID format'),
  body('workflowData')
    .isObject()
    .withMessage('Workflow data must be an object')
];

export const validateDataValidation = [
  body('panelData')
    .isObject()
    .withMessage('Panel data must be an object'),
  body('panelData.panelId')
    .notEmpty()
    .withMessage('Panel ID is required')
    .matches(BARCODE_PATTERNS.FULL)
    .withMessage('Invalid panel ID format')
];

export const validateEquipmentCalibration = [
  body('equipmentType')
    .notEmpty()
    .withMessage('Equipment type is required')
    .isIn(['high_pot_tester', 'el_test_equipment', 'printer', 'multimeter'])
    .withMessage('Invalid equipment type'),
  body('calibrationData')
    .isObject()
    .withMessage('Calibration data must be an object')
];

export const validateDataExport = [
  body('exportType')
    .notEmpty()
    .withMessage('Export type is required')
    .isIn(['performance_data', 'test_results', 'quality_inspections', 'workflow_completions'])
    .withMessage('Invalid export type'),
  body('format')
    .notEmpty()
    .withMessage('Export format is required')
    .isIn(['csv', 'pdf', 'excel'])
    .withMessage('Invalid export format'),
  body('filters')
    .optional()
    .isObject()
    .withMessage('Filters must be an object')
];

export default {
  createValidationMiddleware,
  validateBarcode,
  validateStation,
  validateManufacturingOrder,
  validateInspection,
  validatePallet,
  validatePagination,
  validateDateRange,
  validateSearch,
  validateUser,
  validatePanelType,
  validateQualityCriteria,
  validateWorkflow,
  // Station 4 validation schemas
  validatePerformanceData,
  validateHighPotTest,
  validateELTest,
  validateQualityInspection,
  validateStickerPrint,
  validateWorkflowCompletion,
  validateDataValidation,
  validateEquipmentCalibration,
  validateDataExport,
  validationHelpers,
  BARCODE_PATTERNS,
  STATION_PATTERNS,
  MO_PATTERNS
};











