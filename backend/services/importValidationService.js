// Import Validation Service
// Multi-layer validation for external data imports
// Task 19.4 - Import Validation Service

import { ManufacturingLogger } from '../middleware/logger.js';
import { processBarcodeComplete } from '../utils/barcodeProcessor.js';
import manufacturingOrderService from './manufacturingOrderService.js';
import { PanelService } from './panelService.js';
import { databaseManager } from '../config/index.js';

const logger = new ManufacturingLogger('ImportValidationService');
const panelService = new PanelService();

/**
 * Import Validation Error
 */
export class ImportValidationError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'ImportValidationError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Validation severity levels
 */
export const VALIDATION_SEVERITY = {
  ERROR: 'ERROR',     // Blocks import
  WARNING: 'WARNING', // Import can proceed with caution
  INFO: 'INFO'        // Informational only
};

/**
 * Import Validation Service Class
 * Performs three layers of validation:
 * 1. Format Validation
 * 2. Business Rule Validation
 * 3. Database Constraint Validation
 */
export class ImportValidationService {
  constructor(options = {}) {
    this.moService = manufacturingOrderService;
    this.panelService = panelService;
    this.logger = logger;
    this.strictMode = options.strictMode !== false;
  }

  /**
   * Validate single record (all three layers)
   * @param {Object} record - Mapped record with rowIndex
   * @param {Object} options - Validation options
   * @returns {Promise<Object>} Validation result
   */
  async validateRecord(record, options = {}) {
    const errors = [];
    const warnings = [];
    const info = [];

    try {
      // Layer 1: Format Validation
      const formatResult = this.validateFormat(record.mappedData);
      errors.push(...formatResult.errors);
      warnings.push(...formatResult.warnings);

      // Layer 2: Business Rule Validation
      const businessResult = await this.validateBusinessRules(record.mappedData, options);
      errors.push(...businessResult.errors);
      warnings.push(...businessResult.warnings);
      info.push(...businessResult.info);

      // Layer 3: Database Constraint Validation (if no critical errors)
      if (errors.length === 0 || !this.strictMode) {
        const dbResult = await this.validateDatabaseConstraints(record.mappedData, options);
        errors.push(...dbResult.errors);
        warnings.push(...dbResult.warnings);
      }

      return {
        valid: errors.length === 0,
        rowIndex: record.rowIndex,
        barcode: record.mappedData.barcode,
        errors,
        warnings,
        info
      };

    } catch (error) {
      this.logger.error('Record validation failed', {
        rowIndex: record.rowIndex,
        error: error.message
      });

      return {
        valid: false,
        rowIndex: record.rowIndex,
        barcode: record.mappedData.barcode,
        errors: [{
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'unknown',
          message: `Validation exception: ${error.message}`,
          code: 'VALIDATION_EXCEPTION'
        }],
        warnings: [],
        info: []
      };
    }
  }

  /**
   * Layer 1: Format Validation
   * Validates data structure and types
   * @param {Object} data - Mapped data
   * @returns {Object} Validation result
   */
  validateFormat(data) {
    const errors = [];
    const warnings = [];

    // Check required fields
    if (!data.barcode || data.barcode.trim() === '') {
      errors.push({
        severity: VALIDATION_SEVERITY.ERROR,
        field: 'barcode',
        message: 'Barcode is required',
        code: 'MISSING_BARCODE',
        suggestion: 'Ensure barcode column is mapped correctly'
      });
    }

    // Check data types
    if (data.wattage_pmax !== null && data.wattage_pmax !== undefined) {
      if (typeof data.wattage_pmax !== 'number') {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'wattage_pmax',
          message: `Wattage must be a number, got ${typeof data.wattage_pmax}`,
          code: 'INVALID_TYPE',
          value: data.wattage_pmax
        });
      }
    }

    if (data.vmp !== null && data.vmp !== undefined) {
      if (typeof data.vmp !== 'number') {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'vmp',
          message: `Vmp must be a number, got ${typeof data.vmp}`,
          code: 'INVALID_TYPE',
          value: data.vmp
        });
      }
    }

    if (data.imp !== null && data.imp !== undefined) {
      if (typeof data.imp !== 'number') {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'imp',
          message: `Imp must be a number, got ${typeof data.imp}`,
          code: 'INVALID_TYPE',
          value: data.imp
        });
      }
    }

    return { errors, warnings };
  }

  /**
   * Layer 2: Business Rule Validation
   * Validates against business rules and specifications
   * @param {Object} data - Mapped data
   * @param {Object} options - Validation options
   * @returns {Promise<Object>} Validation result
   */
  async validateBusinessRules(data, options = {}) {
    const errors = [];
    const warnings = [];
    const info = [];

    // Validate barcode format
    if (data.barcode) {
      try {
        const barcodeResult = processBarcodeComplete(data.barcode);
        if (!barcodeResult.success) {
          errors.push({
            severity: VALIDATION_SEVERITY.ERROR,
            field: 'barcode',
            message: barcodeResult.error || 'Invalid barcode format',
            code: 'INVALID_BARCODE_FORMAT',
            value: data.barcode,
            suggestion: 'Barcode must follow CRSYYFBPP##### format'
          });
        } else {
          // Check if panel type in data matches barcode panel type
          if (data.panel_type && barcodeResult.components.panelType) {
            const barcodeType = `TYPE_${barcodeResult.components.panelType}`;
            if (data.panel_type !== barcodeType) {
              warnings.push({
                severity: VALIDATION_SEVERITY.WARNING,
                field: 'panel_type',
                message: `Panel type mismatch: barcode indicates ${barcodeType}, data has ${data.panel_type}`,
                code: 'PANEL_TYPE_MISMATCH',
                suggestion: 'Using panel type from barcode'
              });
            }
          }
          
          info.push({
            severity: VALIDATION_SEVERITY.INFO,
            field: 'barcode',
            message: `Barcode validated: ${barcodeResult.components.panelType} cell, Line ${barcodeResult.lineAssignment.lineNumber}`,
            code: 'BARCODE_INFO'
          });
        }
      } catch (error) {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'barcode',
          message: error.message,
          code: 'BARCODE_VALIDATION_ERROR',
          value: data.barcode
        });
      }
    }

    // Validate MO existence (if moId provided)
    if (options.moId) {
      try {
        const mo = await this.moService.getManufacturingOrderById(options.moId);
        if (!mo) {
          errors.push({
            severity: VALIDATION_SEVERITY.ERROR,
            field: 'mo_id',
            message: `Manufacturing order ${options.moId} not found`,
            code: 'MO_NOT_FOUND',
            value: options.moId
          });
        } else {
          // Validate panel type matches MO
          if (data.panel_type) {
            if (mo.panel_type !== data.panel_type) {
              errors.push({
                severity: VALIDATION_SEVERITY.ERROR,
                field: 'panel_type',
                message: `Panel type ${data.panel_type} does not match MO panel type ${mo.panel_type}`,
                code: 'PANEL_TYPE_MO_MISMATCH',
                suggestion: `This MO is for ${mo.panel_type} panels only`
              });
            }
          }

          // Check if MO is at capacity
          if (mo.completed_quantity >= mo.target_quantity) {
            warnings.push({
              severity: VALIDATION_SEVERITY.WARNING,
              field: 'mo_id',
              message: `MO ${mo.order_number} is at capacity (${mo.completed_quantity}/${mo.target_quantity})`,
              code: 'MO_AT_CAPACITY'
            });
          }
        }
      } catch (error) {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'mo_id',
          message: `Failed to validate MO: ${error.message}`,
          code: 'MO_VALIDATION_ERROR'
        });
      }
    }

    // Validate electrical data ranges
    if (data.wattage_pmax !== null && data.wattage_pmax !== undefined) {
      if (data.wattage_pmax <= 0 || data.wattage_pmax > 1000) {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'wattage_pmax',
          message: `Wattage must be between 0 and 1000W, got ${data.wattage_pmax}`,
          code: 'WATTAGE_OUT_OF_RANGE',
          value: data.wattage_pmax,
          suggestion: 'Check measurement equipment calibration'
        });
      } else if (data.wattage_pmax < 100 || data.wattage_pmax > 700) {
        warnings.push({
          severity: VALIDATION_SEVERITY.WARNING,
          field: 'wattage_pmax',
          message: `Wattage ${data.wattage_pmax}W is outside typical range (100-700W)`,
          code: 'WATTAGE_UNUSUAL',
          suggestion: 'Verify measurement accuracy'
        });
      }
    }

    if (data.vmp !== null && data.vmp !== undefined) {
      if (data.vmp <= 0 || data.vmp > 100) {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'vmp',
          message: `Vmp must be between 0 and 100V, got ${data.vmp}`,
          code: 'VMP_OUT_OF_RANGE',
          value: data.vmp
        });
      }
    }

    if (data.imp !== null && data.imp !== undefined) {
      if (data.imp <= 0 || data.imp > 20) {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'imp',
          message: `Imp must be between 0 and 20A, got ${data.imp}`,
          code: 'IMP_OUT_OF_RANGE',
          value: data.imp
        });
      }
    }

    return { errors, warnings, info };
  }

  /**
   * Layer 3: Database Constraint Validation
   * Validates against database constraints
   * @param {Object} data - Mapped data
   * @param {Object} options - Validation options
   * @returns {Promise<Object>} Validation result
   */
  async validateDatabaseConstraints(data, options = {}) {
    const errors = [];
    const warnings = [];

    // Check barcode uniqueness
    if (data.barcode) {
      try {
        const existingPanel = await this.panelService.findByBarcode(data.barcode);
        
        if (existingPanel) {
          // Panel exists - check if we're updating or duplicating
          if (options.allowUpdates) {
            warnings.push({
              severity: VALIDATION_SEVERITY.WARNING,
              field: 'barcode',
              message: `Panel ${data.barcode} already exists, will be updated`,
              code: 'PANEL_EXISTS_UPDATE',
              existingData: {
                id: existingPanel.id,
                status: existingPanel.status,
                moId: existingPanel.mo_id
              }
            });
          } else {
            errors.push({
              severity: VALIDATION_SEVERITY.ERROR,
              field: 'barcode',
              message: `Panel ${data.barcode} already exists in database`,
              code: 'DUPLICATE_BARCODE',
              value: data.barcode,
              suggestion: 'Use allowUpdates option to update existing panels'
            });
          }
        }
      } catch (error) {
        // If findByBarcode returns null, that's fine
        if (error.code !== 'PANEL_NOT_FOUND') {
          this.logger.error('Barcode uniqueness check failed', {
            barcode: data.barcode,
            error: error.message
          });
        }
      }
    }

    // Validate MO foreign key (if specified in options)
    if (options.moId) {
      try {
        const mo = await this.moService.getManufacturingOrderById(options.moId);
        if (!mo) {
          errors.push({
            severity: VALIDATION_SEVERITY.ERROR,
            field: 'mo_id',
            message: `Manufacturing order ${options.moId} does not exist`,
            code: 'INVALID_MO_FK',
            value: options.moId
          });
        }
      } catch (error) {
        // Already handled in business rules
      }
    }

    return { errors, warnings };
  }

  /**
   * Validate array of records
   * @param {Array} records - Array of mapped records
   * @param {Object} options - Validation options
   * @returns {Promise<Object>} Validation summary
   */
  async validateRecords(records, options = {}) {
    const startTime = Date.now();
    const validationResults = [];
    const summary = {
      totalRecords: records.length,
      validRecords: 0,
      invalidRecords: 0,
      warningRecords: 0,
      errorCount: 0,
      warningCount: 0
    };

    this.logger.info('Starting batch record validation', {
      recordCount: records.length,
      options
    });

    // Validate each record
    for (const record of records) {
      const result = await this.validateRecord(record, options);
      validationResults.push(result);

      if (result.valid) {
        summary.validRecords++;
      } else {
        summary.invalidRecords++;
      }

      if (result.warnings.length > 0) {
        summary.warningRecords++;
      }

      summary.errorCount += result.errors.length;
      summary.warningCount += result.warnings.length;
    }

    const duration = Date.now() - startTime;

    this.logger.info('Batch record validation completed', {
      ...summary,
      duration: `${duration}ms`
    });

    return {
      success: summary.invalidRecords === 0,
      results: validationResults,
      summary: {
        ...summary,
        duration
      }
    };
  }

  /**
   * Validate import file structure
   * @param {Object} fileData - Parsed file data
   * @param {Object} requirements - Required structure
   * @returns {Object} Validation result
   */
  validateFileStructure(fileData, requirements = {}) {
    const errors = [];
    const warnings = [];

    // Check required columns
    const requiredColumns = requirements.requiredColumns || ['barcode'];
    const headers = fileData.headers || [];

    for (const required of requiredColumns) {
      if (!headers.includes(required)) {
        errors.push({
          severity: VALIDATION_SEVERITY.ERROR,
          field: 'headers',
          message: `Missing required column: ${required}`,
          code: 'MISSING_REQUIRED_COLUMN',
          value: required,
          suggestion: 'Check column mapping or file format'
        });
      }
    }

    // Check minimum record count
    const minRecords = requirements.minRecords || 1;
    const recordCount = fileData.records?.length || 0;

    if (recordCount < minRecords) {
      errors.push({
        severity: VALIDATION_SEVERITY.ERROR,
        field: 'records',
        message: `File contains ${recordCount} records, minimum required is ${minRecords}`,
        code: 'INSUFFICIENT_RECORDS',
        value: recordCount
      });
    }

    // Check maximum record count
    const maxRecords = requirements.maxRecords || 10000;
    if (recordCount > maxRecords) {
      errors.push({
        severity: VALIDATION_SEVERITY.ERROR,
        field: 'records',
        message: `File contains ${recordCount} records, maximum allowed is ${maxRecords}`,
        code: 'TOO_MANY_RECORDS',
        value: recordCount,
        suggestion: 'Split file into smaller batches'
      });
    }

    // Check for empty values in critical columns
    if (fileData.records && fileData.records.length > 0) {
      const firstRecord = fileData.records[0];
      const criticalColumns = requirements.criticalColumns || ['barcode', 'wattage_pmax'];

      for (const column of criticalColumns) {
        if (column in firstRecord) {
          const emptyCount = fileData.records.filter(r => !r[column] || r[column] === '').length;
          if (emptyCount > 0) {
            warnings.push({
              severity: VALIDATION_SEVERITY.WARNING,
              field: column,
              message: `${emptyCount} records have empty ${column} values`,
              code: 'EMPTY_VALUES',
              count: emptyCount
            });
          }
        }
      }
    }

    this.logger.info('File structure validation completed', {
      valid: errors.length === 0,
      errorCount: errors.length,
      warningCount: warnings.length
    });

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Validate import batch integrity
   * Checks for consistency across the entire import batch
   * @param {Array} records - Array of mapped records
   * @returns {Object} Validation result
   */
  validateBatchIntegrity(records) {
    const errors = [];
    const warnings = [];
    const info = [];

    // Check for duplicate barcodes within the batch
    const barcodes = records.map(r => r.mappedData.barcode).filter(b => b);
    const duplicates = barcodes.filter((barcode, index) => barcodes.indexOf(barcode) !== index);

    if (duplicates.length > 0) {
      errors.push({
        severity: VALIDATION_SEVERITY.ERROR,
        field: 'barcode',
        message: `Duplicate barcodes found in import: ${[...new Set(duplicates)].join(', ')}`,
        code: 'DUPLICATE_BARCODES_IN_BATCH',
        count: duplicates.length,
        duplicates: [...new Set(duplicates)]
      });
    }

    // Check panel type consistency (if MO is specified)
    const panelTypes = records
      .map(r => r.mappedData.panel_type)
      .filter(pt => pt);
    const uniquePanelTypes = [...new Set(panelTypes)];

    if (uniquePanelTypes.length > 1) {
      warnings.push({
        severity: VALIDATION_SEVERITY.WARNING,
        field: 'panel_type',
        message: `Multiple panel types in import: ${uniquePanelTypes.join(', ')}`,
        code: 'MIXED_PANEL_TYPES',
        panelTypes: uniquePanelTypes,
        suggestion: 'Ensure all panels belong to the same MO'
      });
    }

    // Check for missing electrical data
    const missingWattage = records.filter(r => !r.mappedData.wattage_pmax).length;
    const missingVmp = records.filter(r => !r.mappedData.vmp).length;
    const missingImp = records.filter(r => !r.mappedData.imp).length;

    if (missingWattage > 0 || missingVmp > 0 || missingImp > 0) {
      info.push({
        severity: VALIDATION_SEVERITY.INFO,
        field: 'electrical_data',
        message: `Missing electrical data: ${missingWattage} without wattage, ${missingVmp} without Vmp, ${missingImp} without Imp`,
        code: 'INCOMPLETE_ELECTRICAL_DATA',
        counts: { missingWattage, missingVmp, missingImp }
      });
    }

    this.logger.info('Batch integrity validation completed', {
      totalRecords: records.length,
      duplicates: duplicates.length,
      panelTypes: uniquePanelTypes.length
    });

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      info
    };
  }

  /**
   * Full validation pipeline
   * @param {Array} records - Array of mapped records
   * @param {Object} options - Validation options
   * @returns {Promise<Object>} Complete validation result
   */
  async validateImport(records, options = {}) {
    const startTime = Date.now();

    this.logger.info('Starting full import validation pipeline', {
      recordCount: records.length,
      options
    });

    try {
      // Step 1: Batch integrity check
      const integrityResult = this.validateBatchIntegrity(records);

      // Step 2: Individual record validation
      const recordValidation = await this.validateRecords(records, options);

      // Combine results
      const allErrors = [
        ...integrityResult.errors,
        ...recordValidation.results.flatMap(r => r.errors)
      ];

      const allWarnings = [
        ...integrityResult.warnings,
        ...recordValidation.results.flatMap(r => r.warnings)
      ];

      const duration = Date.now() - startTime;

      const result = {
        success: allErrors.length === 0,
        valid: allErrors.length === 0,
        recordValidation: recordValidation.results,
        batchValidation: integrityResult,
        summary: {
          totalRecords: records.length,
          validRecords: recordValidation.summary.validRecords,
          invalidRecords: recordValidation.summary.invalidRecords,
          warningRecords: recordValidation.summary.warningRecords,
          totalErrors: allErrors.length,
          totalWarnings: allWarnings.length,
          duration
        }
      };

      this.logger.info('Full import validation completed', {
        valid: result.valid,
        ...result.summary
      });

      return result;

    } catch (error) {
      const duration = Date.now() - startTime;

      this.logger.error('Import validation failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      throw new ImportValidationError(
        `Import validation failed: ${error.message}`,
        'VALIDATION_PIPELINE_ERROR',
        {
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Get validation summary for UI display
   * @param {Object} validationResult - Full validation result or record validation result
   * @returns {Object} Formatted summary
   */
  getValidationSummary(validationResult) {
    // Handle both full validation result and record validation result
    const results = validationResult.recordValidation || validationResult.results || [];
    const summary = validationResult.summary || {};

    // Group errors by type
    const errorsByType = {};
    const warningsByType = {};

    for (const result of results) {
      for (const error of result.errors || []) {
        errorsByType[error.code] = (errorsByType[error.code] || 0) + 1;
      }
      for (const warning of result.warnings || []) {
        warningsByType[warning.code] = (warningsByType[warning.code] || 0) + 1;
      }
    }

    return {
      isValid: validationResult.valid,
      canProceed: validationResult.valid || summary.totalErrors === 0,
      summary: {
        total: summary.totalRecords || 0,
        valid: summary.validRecords || 0,
        invalid: summary.invalidRecords || 0,
        withWarnings: summary.warningRecords || 0,
        errors: summary.totalErrors || summary.errorCount || 0,
        warnings: summary.totalWarnings || summary.warningCount || 0
      },
      errorBreakdown: errorsByType,
      warningBreakdown: warningsByType,
      topErrors: this.getTopIssues(results, 'errors', 5),
      topWarnings: this.getTopIssues(results, 'warnings', 5)
    };
  }

  /**
   * Get top issues for display
   * @param {Array} results - Validation results
   * @param {string} type - 'errors' or 'warnings'
   * @param {number} limit - Maximum number to return
   * @returns {Array} Top issues
   */
  getTopIssues(results, type, limit = 5) {
    const issues = results
      .filter(r => r[type].length > 0)
      .slice(0, limit)
      .map(r => ({
        rowIndex: r.rowIndex,
        barcode: r.barcode,
        issues: r[type]
      }));

    return issues;
  }
}

/**
 * Create import validation service instance
 * @param {Object} options - Configuration options
 * @returns {ImportValidationService} Validation service instance
 */
export function createImportValidationService(options = {}) {
  return new ImportValidationService(options);
}

// Export default instance
export default new ImportValidationService();

