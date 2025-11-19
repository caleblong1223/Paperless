/**
 * Line-Specific Test Handler Component
 * Handles N/A tests for line-specific criteria with visual greying out and proper validation
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Eye, 
  Zap, 
  CheckCircle, 
  XCircle, 
  AlertTriangle,
  Info
} from 'lucide-react';
// import stationWorkflowService from '../services/stationWorkflowService'; // Not currently used

interface LineSpecificTestHandlerProps {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  panelId: string;
  onTestChange: (testId: string, result: TestResult) => void;
  onValidationChange: (isValid: boolean) => void;
  initialResults?: Record<string, TestResult>;
  disabled?: boolean;
  className?: string;
}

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
  IconComponent: React.ComponentType<{ className?: string }>;
  applicableLines: ('LINE_1' | 'LINE_2')[];
  required: boolean;
  weight: number;
  type: 'boolean' | 'number' | 'string';
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
  };
}

const LINE_SPECIFIC_TESTS: LineSpecificTest[] = [
  {
    id: 'mirror_examination',
    name: 'Mirror Examination',
    description: 'Mirror examination completed (Line 1 only)',
    IconComponent: Eye,
    applicableLines: ['LINE_1'],
    required: true,
    weight: 10,
    type: 'boolean'
  },
  {
    id: 'second_el_test',
    name: 'Second EL Test',
    description: 'Second EL test completed (Line 2 only)',
    IconComponent: Zap,
    applicableLines: ['LINE_2'],
    required: true,
    weight: 15,
    type: 'boolean'
  }
];

const TestCard: React.FC<{
  test: LineSpecificTest;
  line: 'LINE_1' | 'LINE_2';
  result: TestResult;
  onResultChange: (result: TestResult) => void;
  disabled?: boolean;
}> = ({ test, line, result, onResultChange, disabled = false }) => {
  const isApplicable = test.applicableLines.includes(line);
  const isNATest = !isApplicable;

  const handleStatusChange = (status: TestResult['status']) => {
    if (disabled || isNATest) return;

    const newResult: TestResult = {
      status,
      timestamp: new Date().toISOString(),
      value: status === 'PASS' ? true : status === 'FAIL' ? false : undefined
    };

    onResultChange(newResult);
  };

  const getStatusIcon = () => {
    if (isNATest) {
      return <Info className="h-5 w-5 text-gray-400" />;
    }

    switch (result.status) {
      case 'PASS':
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case 'FAIL':
        return <XCircle className="h-5 w-5 text-red-500" />;
      case 'N/A':
        return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
      default:
        return <div className="h-5 w-5 rounded-full border-2 border-gray-300" />;
    }
  };

  const getStatusColor = () => {
    if (isNATest) return 'bg-gray-100 border-gray-200';
    
    switch (result.status) {
      case 'PASS':
        return 'bg-green-50 border-green-200';
      case 'FAIL':
        return 'bg-red-50 border-red-200';
      case 'N/A':
        return 'bg-yellow-50 border-yellow-200';
      default:
        return 'bg-white border-gray-200';
    }
  };

  return (
    <div className={`
      p-4 border rounded-lg transition-all duration-200
      ${getStatusColor()}
      ${isNATest ? 'opacity-60' : ''}
      ${disabled ? 'cursor-not-allowed' : 'hover:shadow-md'}
    `}>
      <div className="flex items-start space-x-3">
        <div className="flex-shrink-0">
          <test.IconComponent className="h-5 w-5" />
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className={`
              text-sm font-medium
              ${isNATest ? 'text-gray-500' : 'text-gray-900'}
            `}>
              {test.name}
            </h3>
            {getStatusIcon()}
          </div>
          
          <p className={`
            text-xs mt-1
            ${isNATest ? 'text-gray-400' : 'text-gray-600'}
          `}>
            {test.description}
          </p>

          {isNATest && (
            <div className="mt-2 px-2 py-1 bg-gray-200 text-gray-600 text-xs rounded">
              Not applicable for {line}
            </div>
          )}

          {!isNATest && !disabled && (
            <div className="mt-3 flex space-x-2">
              <button
                onClick={() => handleStatusChange('PASS')}
                className={`
                  px-3 py-1 text-xs font-medium rounded
                  ${result.status === 'PASS' 
                    ? 'bg-green-600 text-white' 
                    : 'bg-green-100 text-green-700 hover:bg-green-200'
                  }
                `}
              >
                Pass
              </button>
              
              <button
                onClick={() => handleStatusChange('FAIL')}
                className={`
                  px-3 py-1 text-xs font-medium rounded
                  ${result.status === 'FAIL' 
                    ? 'bg-red-600 text-white' 
                    : 'bg-red-100 text-red-700 hover:bg-red-200'
                  }
                `}
              >
                Fail
              </button>
              
              <button
                onClick={() => handleStatusChange('N/A')}
                className={`
                  px-3 py-1 text-xs font-medium rounded
                  ${result.status === 'N/A' 
                    ? 'bg-yellow-600 text-white' 
                    : 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                  }
                `}
              >
                N/A
              </button>
            </div>
          )}

          {result.timestamp && !isNATest && (
            <div className="mt-2 text-xs text-gray-500">
              {new Date(result.timestamp).toLocaleTimeString()}
            </div>
          )}

          {result.reason && !isNATest && (
            <div className="mt-2 text-xs text-gray-600">
              Reason: {result.reason}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const LineSpecificTestHandler: React.FC<LineSpecificTestHandlerProps> = ({
  stationId,
  line,
  panelId,
  onTestChange,
  onValidationChange,
  initialResults,
  disabled = false,
  className = ''
}) => {
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({});
  const [isValid, setIsValid] = useState(true);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const memoizedInitialResults = React.useMemo(() => initialResults || {}, [initialResults]);

  // Initialize test results
  useEffect(() => {
    const initialTestResults: Record<string, TestResult> = {};
    
    LINE_SPECIFIC_TESTS.forEach(test => {
      if (test.applicableLines.includes(line)) {
        initialTestResults[test.id] = memoizedInitialResults[test.id] || {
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
  }, [line, memoizedInitialResults]);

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
    onValidationChange(valid);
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
    
    onTestChange(testId, result);
  }, [onTestChange]);

  // Get applicable tests for current line
  const applicableTests = LINE_SPECIFIC_TESTS.filter(test => 
    test.applicableLines.includes(line)
  );

  // Get N/A tests for current line
  const naTests = LINE_SPECIFIC_TESTS.filter(test => 
    !test.applicableLines.includes(line)
  );

  return (
    <div className={`line-specific-test-handler ${className}`}>
      {/* Header */}
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-gray-900">
          Line-Specific Tests
        </h2>
        <p className="text-sm text-gray-600">
          Tests specific to {line} - {line === 'LINE_1' ? 'Mirror examination required' : 'Second EL test required'}
        </p>
      </div>

      {/* Validation Status */}
      {!isValid && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="h-4 w-4 text-red-500" />
            <span className="text-sm font-medium text-red-800">
              Validation Errors
            </span>
          </div>
          <ul className="mt-2 text-sm text-red-700">
            {validationErrors.map((error, index) => (
              <li key={index}>• {error}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Applicable Tests */}
      {applicableTests.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-medium text-gray-700 mb-3">
            Required Tests for {line}
          </h3>
          <div className="space-y-3">
            {applicableTests.map(test => (
              <TestCard
                key={test.id}
                test={test}
                line={line}
                result={testResults[test.id] || { status: 'PENDING' }}
                onResultChange={(result) => handleTestChange(test.id, result)}
                disabled={disabled}
              />
            ))}
          </div>
        </div>
      )}

      {/* N/A Tests */}
      {naTests.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-medium text-gray-500 mb-3">
            Not Applicable for {line}
          </h3>
          <div className="space-y-3">
            {naTests.map(test => (
              <TestCard
                key={test.id}
                test={test}
                line={line}
                result={testResults[test.id] || { status: 'N/A' }}
                onResultChange={() => {}} // N/A tests can't be changed
                disabled={true}
              />
            ))}
          </div>
        </div>
      )}

      {/* Summary */}
      <div className="mt-6 p-4 bg-gray-50 rounded-lg">
        <h3 className="text-sm font-medium text-gray-700 mb-2">Test Summary</h3>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-600">Applicable Tests:</span>
            <span className="ml-2 font-medium">{applicableTests.length}</span>
          </div>
          <div>
            <span className="text-gray-600">Completed:</span>
            <span className="ml-2 font-medium">
              {applicableTests.filter(test => 
                testResults[test.id]?.status === 'PASS' || 
                testResults[test.id]?.status === 'FAIL'
              ).length}
            </span>
          </div>
          <div>
            <span className="text-gray-600">N/A Tests:</span>
            <span className="ml-2 font-medium">{naTests.length}</span>
          </div>
          <div>
            <span className="text-gray-600">Status:</span>
            <span className={`ml-2 font-medium ${isValid ? 'text-green-600' : 'text-red-600'}`}>
              {isValid ? 'Valid' : 'Invalid'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LineSpecificTestHandler;
