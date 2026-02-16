/**
 * Line-Specific Test Service
 * Handles N/A logic for line-specific tests in criteria validation
 */

import { WorkflowError } from '../middleware/errorHandler.js';

// Line-specific test definitions
export const LINE_SPECIFIC_TESTS = {
  MIRROR_EXAMINATION: {
    id: 'mirror_examination',
    name: 'Mirror Examination',
    description: 'Mirror examination completed (Line 1 only)',
    applicableLines: ['LINE_1'],
    required: true,
    weight: 10,
    type: 'boolean'
  },
  SECOND_EL_TEST: {
    id: 'second_el_test',
    name: 'Second EL Test',
    description: 'Second EL test completed (Line 2 only)',
    applicableLines: ['LINE_2'],
    required: true,
    weight: 15,
    type: 'boolean'
  }
};

/**
 * Line-Specific Test Service Class
 */
export class LineSpecificTestService {
  constructor() {
    this.initialized = false;
  }

  /**
   * Initialize the service
   */
  async initialize() {
    this.initialized = true;
  }

  /**
   * Check if a test is applicable for a given line
   * @param {string} testId - Test identifier
   * @param {string} line - Line identifier
   * @returns {boolean} True if test is applicable
   */
  isTestApplicable(testId, line) {
    if (!this.initialized) {
      throw new WorkflowError('LineSpecificTestService not initialized', null, 'CHECK_APPLICABLE', 'NOT_INITIALIZED');
    }

    const test = Object.values(LINE_SPECIFIC_TESTS).find(t => t.id === testId);
    if (!test) {
      return false;
    }

    return test.applicableLines.includes(line);
  }

  /**
   * Get applicable tests for a line
   * @param {string} line - Line identifier
   * @returns {Array} Array of applicable test definitions
   */
  getApplicableTests(line) {
    if (!this.initialized) {
      throw new WorkflowError('LineSpecificTestService not initialized', null, 'GET_APPLICABLE', 'NOT_INITIALIZED');
    }

    if (!['LINE_1', 'LINE_2'].includes(line)) {
      throw new WorkflowError('Invalid line identifier', null, 'GET_APPLICABLE', 'INVALID_LINE', { line });
    }

    return Object.values(LINE_SPECIFIC_TESTS).filter(test => 
      test.applicableLines.includes(line)
    );
  }

  /**
   * Get N/A tests for a line
   * @param {string} line - Line identifier
   * @returns {Array} Array of N/A test definitions
   */
  getNATests(line) {
    if (!this.initialized) {
      throw new WorkflowError('LineSpecificTestService not initialized', null, 'GET_NA', 'NOT_INITIALIZED');
    }

    if (!['LINE_1', 'LINE_2'].includes(line)) {
      throw new WorkflowError('Invalid line identifier', null, 'GET_NA', 'INVALID_LINE', { line });
    }

    return Object.values(LINE_SPECIFIC_TESTS).filter(test => 
      !test.applicableLines.includes(line)
    );
  }

  /**
   * Process criteria data for line-specific tests
   * @param {string} line - Line identifier
   * @param {Object} criteriaData - Raw criteria data
   * @returns {Object} Processed criteria data with N/A handling
   */
  processCriteriaData(line, criteriaData) {
    if (!this.initialized) {
      throw new WorkflowError('LineSpecificTestService not initialized', null, 'PROCESS_CRITERIA', 'NOT_INITIALIZED');
    }

    const processedData = { ...criteriaData };
    const naTests = this.getNATests(line);

    // Set N/A tests to null (not applicable)
    naTests.forEach(test => {
      processedData[test.id] = null;
    });

    return processedData;
  }

  /**
   * Validate line-specific test results
   * @param {string} line - Line identifier
   * @param {Object} testResults - Test results
   * @returns {Object} Validation result
   */
  validateLineSpecificTests(line, testResults) {
    if (!this.initialized) {
      throw new WorkflowError('LineSpecificTestService not initialized', null, 'VALIDATE', 'NOT_INITIALIZED');
    }

    const applicableTests = this.getApplicableTests(line);
    const validationResult = {
      isValid: true,
      errors: [],
      warnings: [],
      applicableTests: [],
      naTests: []
    };

    // Validate applicable tests
    applicableTests.forEach(test => {
      const result = testResults[test.id];
      
      if (!result || result === null) {
        if (test.required) {
          validationResult.errors.push(`${test.name} is required for ${line}`);
          validationResult.isValid = false;
        } else {
          validationResult.warnings.push(`${test.name} is optional for ${line}`);
        }
      } else if (typeof result !== 'boolean' && test.type === 'boolean') {
        validationResult.errors.push(`${test.name} must be a boolean value`);
        validationResult.isValid = false;
      } else if (result === false && test.required) {
        validationResult.errors.push(`${test.name} failed (required for ${line})`);
        validationResult.isValid = false;
      }

      validationResult.applicableTests.push({
        testId: test.id,
        name: test.name,
        result: result,
        isValid: result !== null && (result === true || !test.required)
      });
    });

    // Mark N/A tests
    const naTests = this.getNATests(line);
    naTests.forEach(test => {
      validationResult.naTests.push({
        testId: test.id,
        name: test.name,
        reason: `Not applicable for ${line}`
      });
    });

    return validationResult;
  }

  /**
   * Get test configuration for a line
   * @param {string} line - Line identifier
   * @returns {Object} Test configuration
   */
  getTestConfiguration(line) {
    if (!this.initialized) {
      throw new WorkflowError('LineSpecificTestService not initialized', null, 'GET_CONFIG', 'NOT_INITIALIZED');
    }

    if (!['LINE_1', 'LINE_2'].includes(line)) {
      throw new WorkflowError('Invalid line identifier', null, 'GET_CONFIG', 'INVALID_LINE', { line });
    }

    return {
      line,
      applicableTests: this.getApplicableTests(line),
      naTests: this.getNATests(line),
      allTests: Object.values(LINE_SPECIFIC_TESTS)
    };
  }

  /**
   * Calculate test completion percentage
   * @param {string} line - Line identifier
   * @param {Object} testResults - Test results
   * @returns {Object} Completion statistics
   */
  calculateCompletion(line, testResults) {
    if (!this.initialized) {
      throw new WorkflowError('LineSpecificTestService not initialized', null, 'CALCULATE', 'NOT_INITIALIZED');
    }

    const applicableTests = this.getApplicableTests(line);
    const completedTests = applicableTests.filter(test => {
      const result = testResults[test.id];
      return result !== null && result !== undefined;
    });

    return {
      total: applicableTests.length,
      completed: completedTests.length,
      percentage: applicableTests.length > 0 ? 
        Math.round((completedTests.length / applicableTests.length) * 100) : 100,
      required: applicableTests.filter(t => t.required).length,
      completedRequired: applicableTests.filter(test => {
        const result = testResults[test.id];
        return test.required && result === true;
      }).length
    };
  }

  /**
   * Get service status
   * @returns {Object} Service status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      testCount: Object.keys(LINE_SPECIFIC_TESTS).length,
      timestamp: new Date()
    };
  }
}

// Create and export singleton instance
const lineSpecificTestService = new LineSpecificTestService();
export default lineSpecificTestService;
