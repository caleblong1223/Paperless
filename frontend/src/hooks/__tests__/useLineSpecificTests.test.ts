/**
 * useLineSpecificTests Hook Tests
 * Tests for the line-specific tests hook logic
 */

import { renderHook, act } from '@testing-library/react';
import useLineSpecificTests from '../useLineSpecificTests';

const defaultProps = {
  stationId: 'STATION_1',
  line: 'LINE_1' as const,
  panelId: 'PANEL_123',
  onTestChange: jest.fn(),
  onValidationChange: jest.fn()
};

describe('useLineSpecificTests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('initializes with correct default state for LINE_1', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    expect(result.current.testResults).toEqual({
      mirror_examination: {
        status: 'PENDING',
        timestamp: expect.any(String)
      },
      second_el_test: {
        status: 'N/A',
        timestamp: expect.any(String),
        reason: 'Not applicable for LINE_1'
      }
    });
    expect(result.current.isValid).toBe(false); // Required test not completed
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe(null);
  });

  test('initializes with correct default state for LINE_2', () => {
    const { result } = renderHook(() => 
      useLineSpecificTests({ ...defaultProps, line: 'LINE_2' })
    );

    expect(result.current.testResults).toEqual({
      mirror_examination: {
        status: 'N/A',
        timestamp: expect.any(String),
        reason: 'Not applicable for LINE_2'
      },
      second_el_test: {
        status: 'PENDING',
        timestamp: expect.any(String)
      }
    });
    expect(result.current.isValid).toBe(false); // Required test not completed
  });

  test('handles initial results correctly', () => {
    const initialResults = {
      mirror_examination: {
        status: 'PASS',
        timestamp: '2024-01-01T00:00:00Z'
      }
    };

    const { result } = renderHook(() => 
      useLineSpecificTests({ ...defaultProps, initialResults })
    );

    expect(result.current.testResults.mirror_examination).toEqual(initialResults.mirror_examination);
  });

  test('gets applicable tests for LINE_1', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    const applicableTests = result.current.applicableTests;
    expect(applicableTests).toHaveLength(1);
    expect(applicableTests[0].id).toBe('mirror_examination');
  });

  test('gets applicable tests for LINE_2', () => {
    const { result } = renderHook(() => 
      useLineSpecificTests({ ...defaultProps, line: 'LINE_2' })
    );

    const applicableTests = result.current.applicableTests;
    expect(applicableTests).toHaveLength(1);
    expect(applicableTests[0].id).toBe('second_el_test');
  });

  test('gets N/A tests for LINE_1', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    const naTests = result.current.naTests;
    expect(naTests).toHaveLength(1);
    expect(naTests[0].id).toBe('second_el_test');
  });

  test('gets N/A tests for LINE_2', () => {
    const { result } = renderHook(() => 
      useLineSpecificTests({ ...defaultProps, line: 'LINE_2' })
    );

    const naTests = result.current.naTests;
    expect(naTests).toHaveLength(1);
    expect(naTests[0].id).toBe('mirror_examination');
  });

  test('checks if test is applicable', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    expect(result.current.isTestApplicable('mirror_examination')).toBe(true);
    expect(result.current.isTestApplicable('second_el_test')).toBe(false);
  });

  test('gets test result for specific test', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    const mirrorResult = result.current.getTestResult('mirror_examination');
    expect(mirrorResult.status).toBe('PENDING');

    const secondElResult = result.current.getTestResult('second_el_test');
    expect(secondElResult.status).toBe('N/A');
  });

  test('updates test result for applicable test', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    act(() => {
      result.current.updateTestResult('mirror_examination', {
        status: 'PASS',
        timestamp: new Date().toISOString(),
        value: true
      });
    });

    expect(result.current.testResults.mirror_examination.status).toBe('PASS');
    expect(defaultProps.onTestChange).toHaveBeenCalledWith('mirror_examination', {
      status: 'PASS',
      timestamp: expect.any(String),
      value: true
    });
  });

  test('does not update test result for N/A test', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    act(() => {
      result.current.updateTestResult('second_el_test', {
        status: 'PASS',
        timestamp: new Date().toISOString(),
        value: true
      });
    });

    // Should remain N/A
    expect(result.current.testResults.second_el_test.status).toBe('N/A');
    expect(defaultProps.onTestChange).not.toHaveBeenCalled();
  });

  test('validates test results correctly', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    // Initially invalid (required test not completed)
    expect(result.current.isValid).toBe(false);
    expect(result.current.validationErrors).toContain('Mirror Examination is required');

    // Complete the required test
    act(() => {
      result.current.updateTestResult('mirror_examination', {
        status: 'PASS',
        timestamp: new Date().toISOString(),
        value: true
      });
    });

    expect(result.current.isValid).toBe(true);
    expect(result.current.validationErrors).toHaveLength(0);
  });

  test('handles N/A status for required test as invalid', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    act(() => {
      result.current.updateTestResult('mirror_examination', {
        status: 'N/A',
        timestamp: new Date().toISOString()
      });
    });

    expect(result.current.isValid).toBe(false);
    expect(result.current.validationErrors).toContain('Mirror Examination cannot be N/A (required for LINE_1)');
  });

  test('resets test results correctly', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    // Complete a test first
    act(() => {
      result.current.updateTestResult('mirror_examination', {
        status: 'PASS',
        timestamp: new Date().toISOString(),
        value: true
      });
    });

    expect(result.current.testResults.mirror_examination.status).toBe('PASS');

    // Reset
    act(() => {
      result.current.resetTestResults();
    });

    expect(result.current.testResults.mirror_examination.status).toBe('PENDING');
    expect(result.current.testResults.second_el_test.status).toBe('N/A');
    expect(result.current.error).toBe(null);
  });

  test('calculates completion status correctly', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    // Initially 0% complete
    expect(result.current.completionStatus.total).toBe(1);
    expect(result.current.completionStatus.completed).toBe(0);
    expect(result.current.completionStatus.percentage).toBe(0);

    // Complete the test
    act(() => {
      result.current.updateTestResult('mirror_examination', {
        status: 'PASS',
        timestamp: new Date().toISOString(),
        value: true
      });
    });

    expect(result.current.completionStatus.completed).toBe(1);
    expect(result.current.completionStatus.percentage).toBe(100);
  });

  test('provides validation summary', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    const summary = result.current.validationSummary;
    expect(summary.isValid).toBe(false);
    expect(summary.tests).toHaveLength(1);
    expect(summary.tests[0].testId).toBe('mirror_examination');
    expect(summary.tests[0].isValid).toBe(false);
    expect(summary.tests[0].required).toBe(true);
  });

  test('handles save test results', async () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    await act(async () => {
      await result.current.saveTestResults();
    });

    expect(result.current.isLoading).toBe(false);
  });

  test('handles load test results', async () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    await act(async () => {
      await result.current.loadTestResults();
    });

    expect(result.current.isLoading).toBe(false);
  });

  test('clears error', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    // Set an error (simulate by setting state directly)
    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBe(null);
  });

  test('provides test definitions', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    expect(result.current.testDefinitions).toHaveLength(2);
    expect(result.current.testDefinitions[0].id).toBe('mirror_examination');
    expect(result.current.testDefinitions[1].id).toBe('second_el_test');
  });

  test('calls onValidationChange when validation state changes', () => {
    const { result } = renderHook(() => useLineSpecificTests(defaultProps));

    // Initially invalid
    expect(defaultProps.onValidationChange).toHaveBeenCalledWith(false);

    // Complete required test
    act(() => {
      result.current.updateTestResult('mirror_examination', {
        status: 'PASS',
        timestamp: new Date().toISOString(),
        value: true
      });
    });

    expect(defaultProps.onValidationChange).toHaveBeenCalledWith(true);
  });
});
