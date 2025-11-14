/**
 * Station Criteria Validation Engine Tests
 * Tests for station-specific criteria validation with line-specific differences
 */

import { describe, test, expect, beforeEach } from '@jest/globals';
import stationCriteriaValidationEngine, { 
  STATION_CRITERIA, 
  VALIDATION_RESULTS 
} from '../stationCriteriaValidation.js';

describe.skip('StationCriteriaValidationEngine', () => {
  // TODO(legacy-tests): validation engine logic replaced by Task 23; rebuild smoke tests against new config service.
  beforeEach(async () => {
    // Initialize engine before each test
    await stationCriteriaValidationEngine.initialize();
  });

  describe('Initialization', () => {
    test('should initialize successfully', () => {
      const status = stationCriteriaValidationEngine.getStatus();
      
      expect(status.initialized).toBe(true);
      expect(status.stationCount).toBe(4);
    });
  });

  describe('Station 1 (Assembly & EL) Criteria Validation', () => {
    test('should validate Station 1 criteria for LINE_1 with all criteria passing', () => {
      const criteriaData = {
        solderJoints: true,
        stringSpacing: true,
        polarity: true,
        nubsTrimmed: true,
        insulation: true,
        elTest: true,
        mirrorExamination: true // Line 1 specific
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_1',
        'LINE_1',
        criteriaData
      );

      expect(result.stationId).toBe('STATION_1');
      expect(result.line).toBe('LINE_1');
      expect(result.overallResult).toBe(VALIDATION_RESULTS.PASS);
      expect(result.percentageScore).toBe(100);
      expect(result.errors).toHaveLength(0);
      expect(result.warnings).toHaveLength(0);
    });

    test('should validate Station 1 criteria for LINE_2 without mirror examination', () => {
      const criteriaData = {
        solderJoints: true,
        stringSpacing: true,
        polarity: true,
        nubsTrimmed: true,
        insulation: true,
        elTest: true
        // No mirrorExamination for LINE_2
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_1',
        'LINE_2',
        criteriaData
      );

      expect(result.stationId).toBe('STATION_1');
      expect(result.line).toBe('LINE_2');
      expect(result.overallResult).toBe(VALIDATION_RESULTS.PASS);
      expect(result.percentageScore).toBe(100);
      expect(result.errors).toHaveLength(0);
    });

    test('should fail Station 1 validation with missing required criteria', () => {
      const criteriaData = {
        solderJoints: true,
        stringSpacing: false, // Failed
        polarity: true,
        // Missing nubsTrimmed, insulation, elTest
        mirrorExamination: true
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_1',
        'LINE_1',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.FAIL);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.percentageScore).toBeLessThan(100);
    });

    test('should fail Station 1 validation with wrong data types', () => {
      const criteriaData = {
        solderJoints: 'true', // Should be boolean
        stringSpacing: true,
        polarity: true,
        nubsTrimmed: true,
        insulation: true,
        elTest: true,
        mirrorExamination: true
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_1',
        'LINE_1',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.FAIL);
      expect(result.errors).toContain('Solder Joints: Expected boolean value');
    });
  });

  describe('Station 2 (Framing) Criteria Validation', () => {
    test('should validate Station 2 criteria with all criteria passing', () => {
      const criteriaData = {
        panelTrimmed: true,
        panelCleaned: true,
        barcodeVerified: true,
        noVisibleFlaws: true
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_2',
        'LINE_1',
        criteriaData
      );

      expect(result.stationId).toBe('STATION_2');
      expect(result.line).toBe('LINE_1');
      expect(result.overallResult).toBe(VALIDATION_RESULTS.PASS);
      expect(result.percentageScore).toBe(100);
    });

    test('should fail Station 2 validation with visible flaws', () => {
      const criteriaData = {
        panelTrimmed: true,
        panelCleaned: true,
        barcodeVerified: true,
        noVisibleFlaws: false // Failed - visible flaws
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_2',
        'LINE_1',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.FAIL);
      expect(result.errors).toContain('No Visible Flaws: Failed');
    });
  });

  describe('Station 3 (Junction Box) Criteria Validation', () => {
    test('should validate Station 3 criteria for LINE_1', () => {
      const criteriaData = {
        pottingGel: true,
        jboxSoldered: true,
        elTested: true,
        barcodeVerified: true,
        evaAlignment: true
        // No secondElTest for LINE_1
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_3',
        'LINE_1',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.PASS);
      expect(result.percentageScore).toBe(100);
    });

    test('should validate Station 3 criteria for LINE_2 with second EL test', () => {
      const criteriaData = {
        pottingGel: true,
        jboxSoldered: true,
        elTested: true,
        barcodeVerified: true,
        evaAlignment: true,
        secondElTest: true // Line 2 specific
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_3',
        'LINE_2',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.PASS);
      expect(result.percentageScore).toBe(100);
    });

    test('should fail Station 3 validation for LINE_2 without second EL test', () => {
      const criteriaData = {
        pottingGel: true,
        jboxSoldered: true,
        elTested: true,
        barcodeVerified: true,
        evaAlignment: true
        // Missing secondElTest for LINE_2
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_3',
        'LINE_2',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.FAIL);
      expect(result.errors).toContain('Second EL Test: Value not provided');
    });
  });

  describe('Station 4 (Performance & Final) Criteria Validation', () => {
    test('should validate Station 4 criteria with numeric wattage verification', () => {
      const criteriaData = {
        wattageVerification: 350, // Numeric value
        highPotTest: true,
        stickerApplied: true,
        labeling: true,
        cellIntegrity: true,
        frameInspection: true,
        continuity: true,
        glassClean: true,
        spacing: true,
        insulation: true,
        lamination: true
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_4',
        'LINE_1',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.PASS);
      expect(result.percentageScore).toBe(100);
    });

    test('should fail Station 4 validation with wattage out of range', () => {
      const criteriaData = {
        wattageVerification: 1500, // Above max value (1000)
        highPotTest: true,
        stickerApplied: true,
        labeling: true,
        cellIntegrity: true,
        frameInspection: true,
        continuity: true,
        glassClean: true,
        spacing: true,
        insulation: true,
        lamination: true
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_4',
        'LINE_1',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.FAIL);
      expect(result.errors).toContain('Wattage Verification: Value 1500 is above maximum 1000');
    });

    test('should fail Station 4 validation with negative wattage', () => {
      const criteriaData = {
        wattageVerification: -50, // Below min value (0)
        highPotTest: true,
        stickerApplied: true,
        labeling: true,
        cellIntegrity: true,
        frameInspection: true,
        continuity: true,
        glassClean: true,
        spacing: true,
        insulation: true,
        lamination: true
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_4',
        'LINE_1',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.FAIL);
      expect(result.errors).toContain('Wattage Verification: Value -50 is below minimum 0');
    });

    test('should fail Station 4 validation with non-numeric wattage', () => {
      const criteriaData = {
        wattageVerification: '350W', // Should be numeric
        highPotTest: true,
        stickerApplied: true,
        labeling: true,
        cellIntegrity: true,
        frameInspection: true,
        continuity: true,
        glassClean: true,
        spacing: true,
        insulation: true,
        lamination: true
      };

      const result = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_4',
        'LINE_1',
        criteriaData
      );

      expect(result.overallResult).toBe(VALIDATION_RESULTS.FAIL);
      expect(result.errors).toContain('Wattage Verification: Expected numeric value');
    });
  });

  describe('Criteria Configuration', () => {
    test('should get station criteria configuration for LINE_1', () => {
      const config = stationCriteriaValidationEngine.getStationCriteriaConfig('STATION_1', 'LINE_1');

      expect(config.stationId).toBe('STATION_1');
      expect(config.line).toBe('LINE_1');
      expect(config.stationName).toBe('Assembly & EL');
      expect(config.commonCriteria).toBeDefined();
      expect(config.lineSpecificCriteria).toBeDefined();
      expect(config.lineSpecificCriteria.mirrorExamination).toBeDefined();
    });

    test('should get station criteria configuration for LINE_2', () => {
      const config = stationCriteriaValidationEngine.getStationCriteriaConfig('STATION_3', 'LINE_2');

      expect(config.stationId).toBe('STATION_3');
      expect(config.line).toBe('LINE_2');
      expect(config.stationName).toBe('Junction Box');
      expect(config.lineSpecificCriteria.secondElTest).toBeDefined();
    });

    test('should get all station criteria configurations', () => {
      const configs = stationCriteriaValidationEngine.getAllStationCriteriaConfigs();

      expect(configs).toHaveProperty('STATION_1');
      expect(configs).toHaveProperty('STATION_2');
      expect(configs).toHaveProperty('STATION_3');
      expect(configs).toHaveProperty('STATION_4');
      
      expect(configs.STATION_1.stationName).toBe('Assembly & EL');
      expect(configs.STATION_2.stationName).toBe('Framing');
      expect(configs.STATION_3.stationName).toBe('Junction Box');
      expect(configs.STATION_4.stationName).toBe('Performance & Final');
    });
  });

  describe('Batch Validation', () => {
    test('should validate multiple criteria at once', () => {
      const validationRequests = [
        {
          stationId: 'STATION_1',
          line: 'LINE_1',
          criteriaData: {
            solderJoints: true,
            stringSpacing: true,
            polarity: true,
            nubsTrimmed: true,
            insulation: true,
            elTest: true,
            mirrorExamination: true
          }
        },
        {
          stationId: 'STATION_2',
          line: 'LINE_1',
          criteriaData: {
            panelTrimmed: true,
            panelCleaned: true,
            barcodeVerified: true,
            noVisibleFlaws: false // This one should fail
          }
        }
      ];

      const results = stationCriteriaValidationEngine.validateBatchCriteria(validationRequests);

      expect(results).toHaveLength(2);
      expect(results[0].overallResult).toBe(VALIDATION_RESULTS.PASS);
      expect(results[1].overallResult).toBe(VALIDATION_RESULTS.FAIL);
    });

    test('should handle errors in batch validation', () => {
      const validationRequests = [
        {
          stationId: 'INVALID_STATION',
          line: 'LINE_1',
          criteriaData: {}
        }
      ];

      const results = stationCriteriaValidationEngine.validateBatchCriteria(validationRequests);

      expect(results).toHaveLength(1);
      expect(results[0].overallResult).toBe(VALIDATION_RESULTS.ERROR);
      expect(results[0].error).toBeDefined();
    });
  });

  describe('Validation Statistics', () => {
    test('should calculate validation statistics correctly', () => {
      const validationResults = [
        {
          overallResult: VALIDATION_RESULTS.PASS,
          score: 100,
          maxScore: 100
        },
        {
          overallResult: VALIDATION_RESULTS.PASS,
          score: 90,
          maxScore: 100
        },
        {
          overallResult: VALIDATION_RESULTS.FAIL,
          score: 50,
          maxScore: 100
        },
        {
          overallResult: VALIDATION_RESULTS.WARNING,
          score: 80,
          maxScore: 100
        }
      ];

      const stats = stationCriteriaValidationEngine.getValidationStatistics(validationResults);

      expect(stats.total).toBe(4);
      expect(stats.passed).toBe(2);
      expect(stats.failed).toBe(1);
      expect(stats.warnings).toBe(1);
      expect(stats.errors).toBe(0);
      expect(stats.averageScore).toBe(80); // (100+90+50+80)/4 = 80
    });
  });

  describe('Error Handling', () => {
    test('should throw error when not initialized', () => {
      const { StationCriteriaValidationEngine } = require('../stationCriteriaValidation.js');
      const uninitializedEngine = new StationCriteriaValidationEngine();
      
      expect(() => {
        uninitializedEngine.validateStationCriteria('STATION_1', 'LINE_1', {});
      }).toThrow('StationCriteriaValidationEngine not initialized');
    });

    test('should throw error for invalid station ID', () => {
      expect(() => {
        stationCriteriaValidationEngine.validateStationCriteria('INVALID_STATION', 'LINE_1', {});
      }).toThrow('Invalid station ID');
    });

    test('should throw error for invalid line identifier', () => {
      expect(() => {
        stationCriteriaValidationEngine.validateStationCriteria('STATION_1', 'INVALID_LINE', {});
      }).toThrow('Invalid line identifier');
    });
  });

  describe('Criterion Validation', () => {
    test('should validate boolean criteria correctly', () => {
      const config = {
        id: 'test_boolean',
        label: 'Test Boolean',
        type: 'boolean',
        required: true,
        weight: 10
      };

      // Test passing boolean
      const result1 = stationCriteriaValidationEngine.validateCriterion('test_boolean', config, true);
      expect(result1.passed).toBe(true);
      expect(result1.message).toBe('Passed');

      // Test failing boolean
      const result2 = stationCriteriaValidationEngine.validateCriterion('test_boolean', config, false);
      expect(result2.passed).toBe(false);
      expect(result2.message).toBe('Failed');

      // Test invalid type
      const result3 = stationCriteriaValidationEngine.validateCriterion('test_boolean', config, 'true');
      expect(result3.passed).toBe(false);
      expect(result3.message).toBe('Expected boolean value');
    });

    test('should validate numeric criteria correctly', () => {
      const config = {
        id: 'test_number',
        label: 'Test Number',
        type: 'number',
        required: true,
        weight: 10,
        minValue: 0,
        maxValue: 100
      };

      // Test valid number
      const result1 = stationCriteriaValidationEngine.validateCriterion('test_number', config, 50);
      expect(result1.passed).toBe(true);
      expect(result1.message).toBe('Value 50 is within acceptable range');

      // Test number below minimum
      const result2 = stationCriteriaValidationEngine.validateCriterion('test_number', config, -10);
      expect(result2.passed).toBe(false);
      expect(result2.message).toBe('Value -10 is below minimum 0');

      // Test number above maximum
      const result3 = stationCriteriaValidationEngine.validateCriterion('test_number', config, 150);
      expect(result3.passed).toBe(false);
      expect(result3.message).toBe('Value 150 is above maximum 100');

      // Test invalid type
      const result4 = stationCriteriaValidationEngine.validateCriterion('test_number', config, '50');
      expect(result4.passed).toBe(false);
      expect(result4.message).toBe('Expected numeric value');
    });

    test('should validate string criteria correctly', () => {
      const config = {
        id: 'test_string',
        label: 'Test String',
        type: 'string',
        required: true,
        weight: 10
      };

      // Test valid string
      const result1 = stationCriteriaValidationEngine.validateCriterion('test_string', config, 'valid string');
      expect(result1.passed).toBe(true);
      expect(result1.message).toBe('String value is valid');

      // Test empty string when required
      const result2 = stationCriteriaValidationEngine.validateCriterion('test_string', config, '');
      expect(result2.passed).toBe(false);
      expect(result2.message).toBe('String value cannot be empty');

      // Test invalid type
      const result3 = stationCriteriaValidationEngine.validateCriterion('test_string', config, 123);
      expect(result3.passed).toBe(false);
      expect(result3.message).toBe('Expected string value');
    });

    test('should handle missing values', () => {
      const config = {
        id: 'test_missing',
        label: 'Test Missing',
        type: 'boolean',
        required: true,
        weight: 10
      };

      const result = stationCriteriaValidationEngine.validateCriterion('test_missing', config, undefined);
      expect(result.passed).toBe(false);
      expect(result.message).toBe('Value not provided');
    });
  });
});
