/**
 * Station-Specific Criteria Validation Engine
 * Implements pass/fail criteria validation for each station type with line-specific differences
 */

import { WorkflowError } from '../middleware/errorHandler.js';

// Station-specific criteria definitions
export const STATION_CRITERIA = {
  STATION_1: {
    name: 'Assembly & EL',
    criteria: {
      // Common criteria for both lines
      solderJoints: {
        id: 'solder_joints',
        label: 'Solder Joints',
        description: 'All solder joints are properly formed and secure',
        type: 'boolean',
        required: true,
        weight: 20
      },
      stringSpacing: {
        id: 'string_spacing',
        label: 'String Spacing',
        description: 'String spacing is uniform and within tolerance',
        type: 'boolean',
        required: true,
        weight: 15
      },
      polarity: {
        id: 'polarity',
        label: 'Polarity Check',
        description: 'Polarity is correct and verified',
        type: 'boolean',
        required: true,
        weight: 25
      },
      nubsTrimmed: {
        id: 'nubs_trimmed',
        label: 'Nubs Trimmed',
        description: 'All nubs are properly trimmed',
        type: 'boolean',
        required: true,
        weight: 10
      },
      insulation: {
        id: 'insulation',
        label: 'Insulation Check',
        description: 'Insulation is intact and properly applied',
        type: 'boolean',
        required: true,
        weight: 15
      },
      elTest: {
        id: 'el_test',
        label: 'EL Test',
        description: 'Electroluminescence test passed',
        type: 'boolean',
        required: true,
        weight: 15
      }
    },
    lineSpecific: {
      LINE_1: {
        mirrorExamination: {
          id: 'mirror_examination',
          label: 'Mirror Examination',
          description: 'Mirror examination completed (Line 1 only)',
          type: 'boolean',
          required: true,
          weight: 10
        }
      },
      LINE_2: {
        // No additional criteria for Line 2
      }
    }
  },
  STATION_2: {
    name: 'Framing',
    criteria: {
      panelTrimmed: {
        id: 'panel_trimmed',
        label: 'Panel Trimmed',
        description: 'Panel is properly trimmed to specifications',
        type: 'boolean',
        required: true,
        weight: 25
      },
      panelCleaned: {
        id: 'panel_cleaned',
        label: 'Panel Cleaned',
        description: 'Panel surface is clean and free of debris',
        type: 'boolean',
        required: true,
        weight: 15
      },
      barcodeVerified: {
        id: 'barcode_verified',
        label: 'Barcode Verified',
        description: 'Barcode is readable and matches panel',
        type: 'boolean',
        required: true,
        weight: 20
      },
      noVisibleFlaws: {
        id: 'no_visible_flaws',
        label: 'No Visible Flaws',
        description: 'No visible flaws or defects on panel surface',
        type: 'boolean',
        required: true,
        weight: 40
      }
    },
    lineSpecific: {
      LINE_1: {},
      LINE_2: {}
    }
  },
  STATION_3: {
    name: 'Junction Box',
    criteria: {
      pottingGelApplied: {
        id: 'potting_gel_applied',
        label: 'Potting Gel Applied',
        description: 'Potting gel is properly applied to junction box area with correct coverage and thickness',
        type: 'boolean',
        required: true,
        weight: 20
      },
      jboxSoldered: {
        id: 'jbox_soldered',
        label: 'J-Box Soldered',
        description: 'Junction box connections are properly soldered with good joint integrity',
        type: 'boolean',
        required: true,
        weight: 25
      },
      jboxCapped: {
        id: 'jbox_capped',
        label: 'J-Box Capped',
        description: 'Junction box is properly capped and sealed',
        type: 'boolean',
        required: true,
        weight: 15
      },
      elTested: {
        id: 'el_tested',
        label: 'EL Tested',
        description: 'Electroluminescence test completed with no defects detected',
        type: 'boolean',
        required: true,
        weight: 20
      },
      barcodeVerified: {
        id: 'barcode_verified',
        label: 'Barcode Verified',
        description: 'Barcode is readable and positioned correctly',
        type: 'boolean',
        required: true,
        weight: 10
      },
      evaBacksheetAlignment: {
        id: 'eva_backsheet_alignment',
        label: 'EVA and Backsheet Alignment',
        description: 'EVA and backsheet alignment is correct and within tolerance',
        type: 'boolean',
        required: true,
        weight: 10
      }
    },
    lineSpecific: {
      LINE_1: {
        // No additional criteria for Line 1
      },
      LINE_2: {
        // No additional criteria for Line 2
      }
    }
  },
  STATION_4: {
    name: 'Performance & Final',
    criteria: {
      wattageVerification: {
        id: 'wattage_verification',
        label: 'Wattage Verification',
        description: 'Wattage meets specifications',
        type: 'number',
        required: true,
        weight: 25,
        minValue: 0,
        maxValue: 1000,
        unit: 'W'
      },
      highPotTest: {
        id: 'high_pot_test',
        label: 'High Pot Test',
        description: 'High potential test passed',
        type: 'boolean',
        required: true,
        weight: 20
      },
      stickerApplied: {
        id: 'sticker_applied',
        label: 'Sticker Applied',
        description: 'Quality sticker is properly applied',
        type: 'boolean',
        required: true,
        weight: 10
      },
      labeling: {
        id: 'labeling',
        label: 'Labeling',
        description: 'All required labels are present and correct',
        type: 'boolean',
        required: true,
        weight: 10
      },
      cellIntegrity: {
        id: 'cell_integrity',
        label: 'Cell Integrity',
        description: 'All cells are intact and functioning',
        type: 'boolean',
        required: true,
        weight: 15
      },
      frameInspection: {
        id: 'frame_inspection',
        label: 'Frame Inspection',
        description: 'Frame is properly aligned and secure',
        type: 'boolean',
        required: true,
        weight: 10
      },
      continuity: {
        id: 'continuity',
        label: 'Continuity',
        description: 'Electrical continuity is verified',
        type: 'boolean',
        required: true,
        weight: 15
      },
      glassClean: {
        id: 'glass_clean',
        label: 'Glass Clean',
        description: 'Glass surface is clean and clear',
        type: 'boolean',
        required: true,
        weight: 10
      },
      spacing: {
        id: 'spacing',
        label: 'Spacing',
        description: 'Component spacing is within tolerance',
        type: 'boolean',
        required: true,
        weight: 10
      },
      insulation: {
        id: 'insulation',
        label: 'Insulation',
        description: 'Insulation is properly applied and intact',
        type: 'boolean',
        required: true,
        weight: 10
      },
      lamination: {
        id: 'lamination',
        label: 'Lamination',
        description: 'Lamination is complete and uniform',
        type: 'boolean',
        required: true,
        weight: 10
      }
    },
    lineSpecific: {
      LINE_1: {},
      LINE_2: {}
    }
  }
};

// Validation result types
export const VALIDATION_RESULTS = {
  PASS: 'PASS',
  FAIL: 'FAIL',
  WARNING: 'WARNING',
  ERROR: 'ERROR'
};

/**
 * Station Criteria Validation Engine Class
 */
export class StationCriteriaValidationEngine {
  constructor() {
    this.initialized = false;
  }

  /**
   * Initialize the validation engine
   */
  async initialize() {
    this.initialized = true;
  }

  /**
   * Validate criteria for a specific station and line
   * @param {string} stationId - Station identifier (STATION_1, STATION_2, etc.)
   * @param {string} line - Line identifier (LINE_1 or LINE_2)
   * @param {Object} criteriaData - Criteria values to validate
   * @returns {Object} Validation result
   */
  validateStationCriteria(stationId, line, criteriaData) {
    if (!this.initialized) {
      throw new WorkflowError('StationCriteriaValidationEngine not initialized', null, 'VALIDATE', 'NOT_INITIALIZED');
    }

    const stationConfig = STATION_CRITERIA[stationId];
    if (!stationConfig) {
      throw new WorkflowError('Invalid station ID', null, 'VALIDATE', 'INVALID_STATION', { stationId });
    }

    if (!['LINE_1', 'LINE_2'].includes(line)) {
      throw new WorkflowError('Invalid line identifier', null, 'VALIDATE', 'INVALID_LINE', { line });
    }

    const validationResult = {
      stationId,
      line,
      overallResult: VALIDATION_RESULTS.PASS,
      score: 0,
      maxScore: 0,
      criteria: {},
      lineSpecificCriteria: {},
      errors: [],
      warnings: [],
      timestamp: new Date().toISOString()
    };

    // Validate common criteria
    const commonCriteria = stationConfig.criteria;
    for (const [key, config] of Object.entries(commonCriteria)) {
      const result = this.validateCriterion(key, config, criteriaData[key]);
      validationResult.criteria[key] = result;
      validationResult.maxScore += config.weight;
      
      if (result.passed) {
        validationResult.score += config.weight;
      } else if (config.required) {
        validationResult.errors.push(`${config.label}: ${result.message}`);
        validationResult.overallResult = VALIDATION_RESULTS.FAIL;
      } else {
        validationResult.warnings.push(`${config.label}: ${result.message}`);
        if (validationResult.overallResult === VALIDATION_RESULTS.PASS) {
          validationResult.overallResult = VALIDATION_RESULTS.WARNING;
        }
      }
    }

    // Validate line-specific criteria
    const lineSpecificConfig = stationConfig.lineSpecific[line] || {};
    for (const [key, config] of Object.entries(lineSpecificConfig)) {
      const result = this.validateCriterion(key, config, criteriaData[key]);
      validationResult.lineSpecificCriteria[key] = result;
      validationResult.maxScore += config.weight;
      
      if (result.passed) {
        validationResult.score += config.weight;
      } else if (config.required) {
        validationResult.errors.push(`${config.label}: ${result.message}`);
        validationResult.overallResult = VALIDATION_RESULTS.FAIL;
      } else {
        validationResult.warnings.push(`${config.label}: ${result.message}`);
        if (validationResult.overallResult === VALIDATION_RESULTS.PASS) {
          validationResult.overallResult = VALIDATION_RESULTS.WARNING;
        }
      }
    }

    // Calculate percentage score
    validationResult.percentageScore = validationResult.maxScore > 0 
      ? Math.round((validationResult.score / validationResult.maxScore) * 100)
      : 0;

    return validationResult;
  }

  /**
   * Validate a single criterion
   * @param {string} key - Criterion key
   * @param {Object} config - Criterion configuration
   * @param {any} value - Value to validate
   * @returns {Object} Validation result for the criterion
   */
  validateCriterion(key, config, value) {
    const result = {
      key,
      label: config.label,
      passed: false,
      message: '',
      value,
      expectedType: config.type,
      weight: config.weight
    };

    // Check if value is provided
    if (value === undefined || value === null) {
      result.message = 'Value not provided';
      return result;
    }

    // Type-specific validation
    switch (config.type) {
      case 'boolean':
        if (typeof value !== 'boolean') {
          result.message = 'Expected boolean value';
          return result;
        }
        result.passed = value === true;
        result.message = value ? 'Passed' : 'Failed';
        break;

      case 'number':
        if (typeof value !== 'number' || isNaN(value)) {
          result.message = 'Expected numeric value';
          return result;
        }
        
        if (config.minValue !== undefined && value < config.minValue) {
          result.message = `Value ${value} is below minimum ${config.minValue}`;
          return result;
        }
        
        if (config.maxValue !== undefined && value > config.maxValue) {
          result.message = `Value ${value} is above maximum ${config.maxValue}`;
          return result;
        }
        
        result.passed = true;
        result.message = `Value ${value} is within acceptable range`;
        break;

      case 'string':
        if (typeof value !== 'string') {
          result.message = 'Expected string value';
          return result;
        }
        
        if (config.required && value.trim() === '') {
          result.message = 'String value cannot be empty';
          return result;
        }
        
        result.passed = true;
        result.message = 'String value is valid';
        break;

      default:
        result.message = 'Unknown criterion type';
        return result;
    }

    return result;
  }

  /**
   * Get criteria configuration for a station and line
   * @param {string} stationId - Station identifier
   * @param {string} line - Line identifier
   * @returns {Object} Criteria configuration
   */
  getStationCriteriaConfig(stationId, line) {
    if (!this.initialized) {
      throw new WorkflowError('StationCriteriaValidationEngine not initialized', null, 'GET_CONFIG', 'NOT_INITIALIZED');
    }

    const stationConfig = STATION_CRITERIA[stationId];
    if (!stationConfig) {
      throw new WorkflowError('Invalid station ID', null, 'GET_CONFIG', 'INVALID_STATION', { stationId });
    }

    if (!['LINE_1', 'LINE_2'].includes(line)) {
      throw new WorkflowError('Invalid line identifier', null, 'GET_CONFIG', 'INVALID_LINE', { line });
    }

    return {
      stationId,
      line,
      stationName: stationConfig.name,
      commonCriteria: stationConfig.criteria,
      lineSpecificCriteria: stationConfig.lineSpecific[line] || {},
      allCriteria: {
        ...stationConfig.criteria,
        ...(stationConfig.lineSpecific[line] || {})
      }
    };
  }

  /**
   * Get all station criteria configurations
   * @returns {Object} All station criteria configurations
   */
  getAllStationCriteriaConfigs() {
    if (!this.initialized) {
      throw new WorkflowError('StationCriteriaValidationEngine not initialized', null, 'GET_ALL_CONFIGS', 'NOT_INITIALIZED');
    }

    const configs = {};
    
    for (const [stationId, stationConfig] of Object.entries(STATION_CRITERIA)) {
      configs[stationId] = {
        stationId,
        stationName: stationConfig.name,
        commonCriteria: stationConfig.criteria,
        lineSpecificCriteria: stationConfig.lineSpecific
      };
    }

    return configs;
  }

  /**
   * Validate multiple criteria at once (batch validation)
   * @param {Array} validationRequests - Array of validation requests
   * @returns {Array} Array of validation results
   */
  validateBatchCriteria(validationRequests) {
    if (!this.initialized) {
      throw new WorkflowError('StationCriteriaValidationEngine not initialized', null, 'VALIDATE_BATCH', 'NOT_INITIALIZED');
    }

    const results = [];
    
    for (const request of validationRequests) {
      try {
        const result = this.validateStationCriteria(
          request.stationId,
          request.line,
          request.criteriaData
        );
        results.push(result);
      } catch (error) {
        results.push({
          stationId: request.stationId,
          line: request.line,
          overallResult: VALIDATION_RESULTS.ERROR,
          error: error.message,
          timestamp: new Date().toISOString()
        });
      }
    }

    return results;
  }

  /**
   * Get validation statistics
   * @param {Array} validationResults - Array of validation results
   * @returns {Object} Validation statistics
   */
  getValidationStatistics(validationResults) {
    const stats = {
      total: validationResults.length,
      passed: 0,
      failed: 0,
      warnings: 0,
      errors: 0,
      averageScore: 0,
      totalScore: 0,
      maxPossibleScore: 0
    };

    for (const result of validationResults) {
      switch (result.overallResult) {
        case VALIDATION_RESULTS.PASS:
          stats.passed++;
          break;
        case VALIDATION_RESULTS.FAIL:
          stats.failed++;
          break;
        case VALIDATION_RESULTS.WARNING:
          stats.warnings++;
          break;
        case VALIDATION_RESULTS.ERROR:
          stats.errors++;
          break;
      }

      if (result.score !== undefined && result.maxScore !== undefined) {
        stats.totalScore += result.score;
        stats.maxPossibleScore += result.maxScore;
      }
    }

    stats.averageScore = stats.maxPossibleScore > 0 
      ? Math.round((stats.totalScore / stats.maxPossibleScore) * 100)
      : 0;

    return stats;
  }

  /**
   * Get service status
   * @returns {Object} Service status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      stationCount: Object.keys(STATION_CRITERIA).length,
      timestamp: new Date()
    };
  }
}

// Create and export singleton instance
const stationCriteriaValidationEngine = new StationCriteriaValidationEngine();
export default stationCriteriaValidationEngine;
