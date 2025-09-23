/**
 * Line-Specific Tests Hook
 * Manages state and logic for line-specific test handling
 */

import { useState, useCallback, useEffect } from 'react';
import stationWorkflowService from '../services/stationWorkflowService';

interface TestResult {
  status: 'PASS' | 'FAIL' | 'N/A' | 'PENDING';
  value?: any;
  timestamp?: string;
  reason?: string;
}

interface LineSpecificTest {
  id: string;
  name: string;
  description: string;
  applicableLines: ('LINE_1' | 'LINE_2')[];
  required: boolean;
  weight: number;
  type: 'boolean' | 'number' | 'string';
}

interface UseLineSpecificTestsProps {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  panelId: string;
  onTestChange?: (testId: string, result: TestResult) => void;
  onValidationChange?: (isValid: boolean) => void;
  initialResults?: Record<string, TestResult>;
}

const LINE_SPECIFIC_TESTS: LineSpecificTest[] = [
  {
    id: 'mirror_examination',
    name: 'Mirror Examination',
    description: 'Mirror examination completed (Line 1 only)',
    applicableLines: ['LINE_1'],
    required: true,
    weight: 10,
    type: 'boolean'
  },
  {
    id: 'second_el_test',
    name: 'Second EL Test',
    description: 'Second EL test completed (Line 2 only)',
    applicableLines: ['LINE_2'],
    required: true,
    weight: 15,
    type: 'boolean'
  }
];

export const useLineSpecificTests = ({
  stationId,
  line,
  panelId,
  onTestChange,
  onValidationChange,
  initialResults
}: UseLineSpecificTestsProps) => {
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [isValid, setIsValid] = useState(true);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize test results
  useEffect(() => {
    const initialTestResults: Record<string, TestResult> = {};
    
    LINE_SPECIFIC_TESTS.forEach(test => {
      if (test.applicableLines.includes(line)) {
        initialTestResults[test.id] = initialResults?.[test.id] || {
          status: 'PENDING',
          timestamp: new Date().toISOString()
        };
      } else {
        // N/A tests are automatically set to N/A
        initialTestResults[test.id] = {
          status: 'N/A',
          timestamp: new Date().toISOString(),
          reason: `Not applicable for ${line}`
        };
      }
    });

    setTestResults(initialTestResults);
  }, [line, initialResults]);

  // Validate test results
  const validateResults = useCallback(() => {
    const errors: string[] = [];
    let valid = true;

    LINE_SPECIFIC_TESTS.forEach(test => {
      if (test.applicableLines.includes(line)) {
        const result = testResults[test.id];
        
        if (!result || result.status === 'PENDING') {
          if (test.required) {
            errors.push(`${test.name} is required`);
            valid = false;
          }
        } else if (result.status === 'N/A' && test.required) {
          errors.push(`${test.name} cannot be N/A (required for ${line})`);
          valid = false;
        }
      }
    });

    setValidationErrors(errors);
    setIsValid(valid);
    onValidationChange?.(valid);
  }, [testResults, line, onValidationChange]);

  // Update validation when results change
  useEffect(() => {
    validateResults();
  }, [validateResults]);

  // Handle test result change
  const handleTestChange = useCallback((testId: string, result: TestResult) => {
    setTestResults(prev => ({
      ...prev,
      [testId]: result
    }));
    
    onTestChange?.(testId, result);
  }, [onTestChange]);

  // Get applicable tests for current line
  const getApplicableTests = useCallback(() => {
    return LINE_SPECIFIC_TESTS.filter(test => 
      test.applicableLines.includes(line)
    );
  }, [line]);

  // Get N/A tests for current line
  const getNATests = useCallback(() => {
    return LINE_SPECIFIC_TESTS.filter(test => 
      !test.applicableLines.includes(line)
    );
  }, [line]);

  // Check if test is applicable for current line
  const isTestApplicable = useCallback((testId: string) => {
    const test = LINE_SPECIFIC_TESTS.find(t => t.id === testId);
    return test ? test.applicableLines.includes(line) : false;
  }, [line]);

  // Get test result for a specific test
  const getTestResult = useCallback((testId: string) => {
    return testResults[testId] || { status: 'PENDING' };
  }, [testResults]);

  // Update test result
  const updateTestResult = useCallback((testId: string, result: TestResult) => {
    if (!isTestApplicable(testId)) {
      // Don't allow changes to N/A tests
      return;
    }

    handleTestChange(testId, result);
  }, [isTestApplicable, handleTestChange]);

  // Reset all test results
  const resetTestResults = useCallback(() => {
    const resetResults: Record<string, TestResult> = {};
    
    LINE_SPECIFIC_TESTS.forEach(test => {
      if (test.applicableLines.includes(line)) {
        resetResults[test.id] = {
          status: 'PENDING',
          timestamp: new Date().toISOString()
        };
      } else {
        resetResults[test.id] = {
          status: 'N/A',
          timestamp: new Date().toISOString(),
          reason: `Not applicable for ${line}`
        };
      }
    });

    setTestResults(resetResults);
    setError(null);
  }, [line]);

  // Get completion status
  const getCompletionStatus = useCallback(() => {
    const applicableTests = getApplicableTests();
    const completedTests = applicableTests.filter(test => {
      const result = testResults[test.id];
      return result && (result.status === 'PASS' || result.status === 'FAIL');
    });

    return {
      total: applicableTests.length,
      completed: completedTests.length,
      percentage: applicableTests.length > 0 ? 
        Math.round((completedTests.length / applicableTests.length) * 100) : 100
    };
  }, [testResults, getApplicableTests]);

  // Get validation summary
  const getValidationSummary = useCallback(() => {
    const applicableTests = getApplicableTests();
    const summary = applicableTests.map(test => {
      const result = testResults[test.id];
      return {
        testId: test.id,
        name: test.name,
        status: result?.status || 'PENDING',
        isValid: result ? 
          (result.status === 'PASS' || result.status === 'FAIL' || 
           (result.status === 'N/A' && !test.required)) : 
          !test.required,
        required: test.required
      };
    });

    return {
      isValid: summary.every(s => s.isValid),
      tests: summary,
      errors: validationErrors
    };
  }, [testResults, getApplicableTests, validationErrors]);

  // Save test results to backend
  const saveTestResults = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Here you would call the actual API endpoint
      // For now, we'll simulate the save
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // In a real implementation, you would call:
      // await stationWorkflowService.saveLineSpecificTestResults(stationId, line, panelId, testResults);
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save test results';
      setError(errorMessage);
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [stationId, line, panelId, testResults]);

  // Load test results from backend
  const loadTestResults = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Here you would call the actual API endpoint
      // For now, we'll simulate the load
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // In a real implementation, you would call:
      // const loadedResults = await stationWorkflowService.getLineSpecificTestResults(stationId, line, panelId);
      // setTestResults(loadedResults);
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to load test results';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [stationId, line, panelId]);

  // Clear error
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    // State
    testResults,
    isValid,
    validationErrors,
    isLoading,
    error,
    completionStatus: getCompletionStatus(),
    validationSummary: getValidationSummary(),

    // Test management
    applicableTests: getApplicableTests(),
    naTests: getNATests(),
    isTestApplicable,
    getTestResult,
    updateTestResult,
    resetTestResults,

    // Actions
    saveTestResults,
    loadTestResults,
    clearError,

    // Utilities
    testDefinitions: LINE_SPECIFIC_TESTS
  };
};

export default useLineSpecificTests;
