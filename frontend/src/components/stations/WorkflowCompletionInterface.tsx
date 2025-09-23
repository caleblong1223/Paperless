/**
 * Workflow Completion Interface Component
 * Comprehensive workflow completion and data validation system
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  DocumentCheckIcon,
  ShieldCheckIcon,
  ClockIcon,
  ChartBarIcon,
  EyeIcon,
  ArrowPathIcon,
  ClipboardDocumentListIcon
} from '@heroicons/react/24/outline';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { LoadingSpinner } from '../ui/LoadingSpinner';

export interface WorkflowStep {
  id: string;
  name: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'skipped' | 'failed';
  required: boolean;
  completedAt?: string;
  operatorId?: string;
  validationResults?: ValidationResult[];
  data?: any;
}

export interface ValidationResult {
  field: string;
  status: 'valid' | 'invalid' | 'warning';
  message: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  suggestedAction?: string;
}

export interface WorkflowCompletionResult {
  workflowId: string;
  panelId: string;
  stationId: number;
  completedAt: string;
  operatorId: string;
  totalDuration: number;
  overallStatus: 'completed' | 'completed_with_warnings' | 'failed';
  stepResults: WorkflowStep[];
  validationSummary: {
    totalChecks: number;
    passed: number;
    failed: number;
    warnings: number;
    criticalIssues: number;
  };
  dataIntegrity: {
    performanceData: boolean;
    testResults: boolean;
    qualityInspection: boolean;
    stickerPrint: boolean;
    auditTrail: boolean;
  };
  recommendations: string[];
  nextSteps: string[];
  complianceStatus: {
    regulatoryCompliant: boolean;
    qualityStandards: boolean;
    safetyRequirements: boolean;
    documentationComplete: boolean;
  };
}

export interface DataValidationRule {
  id: string;
  name: string;
  description: string;
  category: 'performance' | 'quality' | 'safety' | 'compliance' | 'data_integrity';
  severity: 'low' | 'medium' | 'high' | 'critical';
  validator: (data: any) => ValidationResult;
}

interface WorkflowCompletionInterfaceProps {
  panelId: string;
  panelData: any;
  workflowSteps: WorkflowStep[];
  onWorkflowComplete: (result: WorkflowCompletionResult) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  className?: string;
}

// Default validation rules
const getValidationRules = (): DataValidationRule[] => [
  {
    id: 'performance-data-complete',
    name: 'Performance Data Complete',
    description: 'Verify all required performance data is present and valid',
    category: 'performance',
    severity: 'critical',
    validator: (data) => {
      const { wattage, vmp, imp } = data.performanceData || {};
      if (!wattage || !vmp || !imp) {
        return {
          field: 'performanceData',
          status: 'invalid',
          message: 'Missing required performance data (wattage, vmp, or imp)',
          severity: 'critical',
          suggestedAction: 'Complete performance data entry'
        };
      }
      if (wattage <= 0 || vmp <= 0 || imp <= 0) {
        return {
          field: 'performanceData',
          status: 'invalid',
          message: 'Performance data contains invalid values (must be positive)',
          severity: 'critical',
          suggestedAction: 'Verify and correct performance data'
        };
      }
      return {
        field: 'performanceData',
        status: 'valid',
        message: 'Performance data is complete and valid',
        severity: 'low'
      };
    }
  },
  {
    id: 'high-pot-test-complete',
    name: 'High Pot Test Complete',
    description: 'Verify high pot test has been completed successfully',
    category: 'safety',
    severity: 'critical',
    validator: (data) => {
      const highPotTest = data.testResults?.find((test: any) => test.testName === 'high_pot');
      if (!highPotTest) {
        return {
          field: 'highPotTest',
          status: 'invalid',
          message: 'High pot test has not been completed',
          severity: 'critical',
          suggestedAction: 'Complete high pot test before finishing workflow'
        };
      }
      if (highPotTest.result !== 'pass') {
        return {
          field: 'highPotTest',
          status: 'invalid',
          message: 'High pot test failed - panel cannot proceed',
          severity: 'critical',
          suggestedAction: 'Panel requires rework or disposal'
        };
      }
      return {
        field: 'highPotTest',
        status: 'valid',
        message: 'High pot test passed successfully',
        severity: 'low'
      };
    }
  },
  {
    id: 'el-test-complete-line2',
    name: 'EL Test Complete (Line 2)',
    description: 'Verify EL test is completed for Line 2 panels',
    category: 'quality',
    severity: 'high',
    validator: (data) => {
      if (data.panelType === '144' && data.lineNumber === 2) {
        const elTest = data.testResults?.find((test: any) => test.testName === 'el_test');
        if (!elTest) {
          return {
            field: 'elTest',
            status: 'invalid',
            message: 'EL test is required for Line 2 panels but not completed',
            severity: 'high',
            suggestedAction: 'Complete EL test for Line 2 panel'
          };
        }
        if (elTest.result !== 'pass') {
          return {
            field: 'elTest',
            status: 'invalid',
            message: 'EL test failed for Line 2 panel',
            severity: 'high',
            suggestedAction: 'Review EL test results and determine next steps'
          };
        }
      }
      return {
        field: 'elTest',
        status: 'valid',
        message: 'EL test requirements satisfied',
        severity: 'low'
      };
    }
  },
  {
    id: 'quality-inspection-complete',
    name: 'Quality Inspection Complete',
    description: 'Verify quality inspection has been completed with acceptable score',
    category: 'quality',
    severity: 'critical',
    validator: (data) => {
      const qualityInspection = data.qualityInspection;
      if (!qualityInspection) {
        return {
          field: 'qualityInspection',
          status: 'invalid',
          message: 'Quality inspection has not been completed',
          severity: 'critical',
          suggestedAction: 'Complete quality inspection before finishing workflow'
        };
      }
      if (qualityInspection.overallScore < 70) {
        return {
          field: 'qualityInspection',
          status: 'invalid',
          message: 'Quality inspection score is below acceptable threshold',
          severity: 'critical',
          suggestedAction: 'Panel requires rework or quality review'
        };
      }
      if (qualityInspection.overallScore < 85) {
        return {
          field: 'qualityInspection',
          status: 'warning',
          message: 'Quality inspection score is below optimal threshold',
          severity: 'medium',
          suggestedAction: 'Monitor panel performance closely'
        };
      }
      return {
        field: 'qualityInspection',
        status: 'valid',
        message: 'Quality inspection meets standards',
        severity: 'low'
      };
    }
  },
  {
    id: 'sticker-printed',
    name: 'Sticker Printed',
    description: 'Verify panel sticker has been printed successfully',
    category: 'compliance',
    severity: 'high',
    validator: (data) => {
      const stickerPrint = data.stickerPrint;
      if (!stickerPrint) {
        return {
          field: 'stickerPrint',
          status: 'invalid',
          message: 'Panel sticker has not been printed',
          severity: 'high',
          suggestedAction: 'Print panel sticker before completing workflow'
        };
      }
      if (stickerPrint.status !== 'success') {
        return {
          field: 'stickerPrint',
          status: 'invalid',
          message: 'Panel sticker printing failed',
          severity: 'high',
          suggestedAction: 'Retry sticker printing'
        };
      }
      if (stickerPrint.verificationResult?.barcodeReadable !== true) {
        return {
          field: 'stickerPrint',
          status: 'warning',
          message: 'Sticker barcode may not be readable',
          severity: 'medium',
          suggestedAction: 'Verify sticker quality and reprint if necessary'
        };
      }
      return {
        field: 'stickerPrint',
        status: 'valid',
        message: 'Panel sticker printed successfully',
        severity: 'low'
      };
    }
  },
  {
    id: 'data-integrity-check',
    name: 'Data Integrity Check',
    description: 'Verify all data is consistent and complete',
    category: 'data_integrity',
    severity: 'critical',
    validator: (data) => {
      const issues: string[] = [];
      
      // Check for missing critical data
      if (!data.panelId || !data.panelType) {
        issues.push('Missing panel identification data');
      }
      
      // Check data consistency
      if (data.performanceData?.wattage && data.panelType) {
        const expectedRange = getExpectedWattageRange(data.panelType);
        if (data.performanceData.wattage < expectedRange.min || data.performanceData.wattage > expectedRange.max) {
          issues.push(`Wattage ${data.performanceData.wattage}W outside expected range for ${data.panelType}W panel`);
        }
      }
      
      // Check timestamp consistency
      const timestamps = [
        data.performanceData?.timestamp,
        data.testResults?.map((t: any) => t.timestamp),
        data.qualityInspection?.timestamp,
        data.stickerPrint?.timestamp
      ].flat().filter(Boolean);
      
      if (timestamps.length > 0) {
        const sortedTimestamps = timestamps.sort();
        const firstTimestamp = new Date(sortedTimestamps[0]);
        const lastTimestamp = new Date(sortedTimestamps[sortedTimestamps.length - 1]);
        const duration = lastTimestamp.getTime() - firstTimestamp.getTime();
        
        if (duration > 8 * 60 * 60 * 1000) { // 8 hours
          issues.push('Workflow duration exceeds expected time frame');
        }
      }
      
      if (issues.length > 0) {
        return {
          field: 'dataIntegrity',
          status: 'invalid',
          message: `Data integrity issues: ${issues.join(', ')}`,
          severity: 'critical',
          suggestedAction: 'Review and correct data inconsistencies'
        };
      }
      
      return {
        field: 'dataIntegrity',
        status: 'valid',
        message: 'Data integrity check passed',
        severity: 'low'
      };
    }
  }
];

// Helper function to get expected wattage range
const getExpectedWattageRange = (panelType: string): { min: number; max: number } => {
  const ranges: Record<string, { min: number; max: number }> = {
    '36': { min: 30, max: 40 },
    '40': { min: 35, max: 45 },
    '60': { min: 50, max: 70 },
    '72': { min: 60, max: 80 },
    '144': { min: 120, max: 160 }
  };
  return ranges[panelType] || { min: 0, max: 1000 };
};

export default function WorkflowCompletionInterface({
  panelId,
  panelData,
  workflowSteps,
  onWorkflowComplete,
  onCancel,
  isLoading = false,
  className = ''
}: WorkflowCompletionInterfaceProps) {
  const [validationRules] = useState<DataValidationRule[]>(() => getValidationRules());
  const [validationResults, setValidationResults] = useState<ValidationResult[]>([]);
  const [workflowStartTime] = useState<Date>(new Date());
  const [showValidationDetails, setShowValidationDetails] = useState(false);
  const [showCompletionSummary, setShowCompletionSummary] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Run validation
  const runValidation = useCallback(() => {
    const results: ValidationResult[] = [];
    
    validationRules.forEach(rule => {
      try {
        const result = rule.validator(panelData);
        results.push(result);
      } catch (error) {
        results.push({
          field: rule.id,
          status: 'invalid',
          message: `Validation error: ${(error as Error).message}`,
          severity: 'critical',
          suggestedAction: 'Review data and retry validation'
        });
      }
    });
    
    setValidationResults(results);
    return results;
  }, [validationRules, panelData]);

  // Calculate validation summary
  const getValidationSummary = useCallback((results: ValidationResult[]) => {
    const summary = {
      totalChecks: results.length,
      passed: results.filter(r => r.status === 'valid').length,
      failed: results.filter(r => r.status === 'invalid').length,
      warnings: results.filter(r => r.status === 'warning').length,
      criticalIssues: results.filter(r => r.severity === 'critical' && r.status !== 'valid').length
    };
    return summary;
  }, []);

  // Check if workflow can be completed
  const canCompleteWorkflow = useCallback((results: ValidationResult[]) => {
    const criticalFailures = results.filter(r => r.severity === 'critical' && r.status === 'invalid');
    return criticalFailures.length === 0;
  }, []);

  // Generate completion result
  const generateCompletionResult = useCallback((results: ValidationResult[]): WorkflowCompletionResult => {
    const summary = getValidationSummary(results);
    const canComplete = canCompleteWorkflow(results);
    const hasWarnings = results.some(r => r.status === 'warning');
    
    const completionStatus = !canComplete ? 'failed' : 
                           hasWarnings ? 'completed_with_warnings' : 'completed';
    
    const duration = Date.now() - workflowStartTime.getTime();
    
    return {
      workflowId: `workflow-${Date.now()}`,
      panelId,
      stationId: 4,
      completedAt: new Date().toISOString(),
      operatorId: panelData?.operatorId || 'unknown',
      totalDuration: Math.floor(duration / 1000),
      overallStatus: completionStatus,
      stepResults: workflowSteps,
      validationSummary: summary,
      dataIntegrity: {
        performanceData: results.find(r => r.field === 'performanceData')?.status === 'valid' || false,
        testResults: results.filter(r => r.field.includes('Test')).every(r => r.status === 'valid'),
        qualityInspection: results.find(r => r.field === 'qualityInspection')?.status === 'valid' || false,
        stickerPrint: results.find(r => r.field === 'stickerPrint')?.status === 'valid' || false,
        auditTrail: results.find(r => r.field === 'dataIntegrity')?.status === 'valid' || false
      },
      recommendations: results
        .filter(r => r.status !== 'valid')
        .map(r => r.suggestedAction || 'Review and correct the issue')
        .filter(Boolean),
      nextSteps: canComplete ? [
        'Panel is ready for final packaging',
        'Update manufacturing order status',
        'Generate completion certificate',
        'Archive workflow data'
      ] : [
        'Address critical validation failures',
        'Review failed test results',
        'Determine rework requirements',
        'Update panel status accordingly'
      ],
      complianceStatus: {
        regulatoryCompliant: results.filter(r => r.category === 'compliance').every(r => r.status === 'valid'),
        qualityStandards: results.filter(r => r.category === 'quality').every(r => r.status === 'valid'),
        safetyRequirements: results.filter(r => r.category === 'safety').every(r => r.status === 'valid'),
        documentationComplete: results.filter(r => r.category === 'data_integrity').every(r => r.status === 'valid')
      }
    };
  }, [panelId, workflowSteps, panelData, workflowStartTime, getValidationSummary, canCompleteWorkflow]);

  // Complete workflow
  const completeWorkflow = useCallback(async () => {
    const results = runValidation();
    const completionResult = generateCompletionResult(results);
    
    try {
      await onWorkflowComplete(completionResult);
    } catch (error) {
      console.error('Error completing workflow:', error);
      setErrorMessage('Failed to complete workflow');
    }
  }, [runValidation, generateCompletionResult, onWorkflowComplete]);

  // Run validation on mount
  useEffect(() => {
    runValidation();
  }, [runValidation]);

  const summary = getValidationSummary(validationResults);
  const canComplete = canCompleteWorkflow(validationResults);

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="text-center">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Workflow Completion</h2>
        <p className="text-sm text-gray-600">Panel ID: {panelId} | Station 4 Final Validation</p>
      </div>

      {/* Workflow Steps Summary */}
      <Card className="p-4">
        <h3 className="text-lg font-medium text-gray-900 mb-3">Workflow Steps</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {workflowSteps.map((step) => (
            <div key={step.id} className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
              <div className={`w-4 h-4 rounded-full ${
                step.status === 'completed' ? 'bg-green-500' :
                step.status === 'failed' ? 'bg-red-500' :
                step.status === 'skipped' ? 'bg-gray-400' :
                'bg-yellow-500'
              }`} />
              <div className="flex-1">
                <p className="text-sm font-medium text-gray-900">{step.name}</p>
                <p className="text-xs text-gray-600 capitalize">{step.status.replace('_', ' ')}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Validation Summary */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-medium text-gray-900">Validation Summary</h3>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowValidationDetails(true)}
          >
            <EyeIcon className="h-4 w-4 mr-1" />
            View Details
          </Button>
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">{summary.totalChecks}</div>
            <div className="text-sm text-gray-600">Total Checks</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-600">{summary.passed}</div>
            <div className="text-sm text-gray-600">Passed</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-red-600">{summary.failed}</div>
            <div className="text-sm text-gray-600">Failed</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-yellow-600">{summary.warnings}</div>
            <div className="text-sm text-gray-600">Warnings</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-red-600">{summary.criticalIssues}</div>
            <div className="text-sm text-gray-600">Critical</div>
          </div>
        </div>

        {/* Overall Status */}
        <div className="mt-4 p-3 rounded-lg ${
          canComplete ? 
            (summary.warnings > 0 ? 'bg-yellow-50 border border-yellow-200' : 'bg-green-50 border border-green-200') :
            'bg-red-50 border border-red-200'
        }">
          <div className="flex items-center space-x-2">
            {canComplete ? (
              summary.warnings > 0 ? (
                <ExclamationTriangleIcon className="h-5 w-5 text-yellow-600" />
              ) : (
                <CheckCircleIcon className="h-5 w-5 text-green-600" />
              )
            ) : (
              <XCircleIcon className="h-5 w-5 text-red-600" />
            )}
            <span className={`font-medium ${
              canComplete ? 
                (summary.warnings > 0 ? 'text-yellow-800' : 'text-green-800') :
                'text-red-800'
            }`}>
              {canComplete ? 
                (summary.warnings > 0 ? 'Ready to Complete (with warnings)' : 'Ready to Complete') :
                'Cannot Complete - Critical Issues Found'
              }
            </span>
          </div>
        </div>
      </Card>

      {/* Data Integrity Status */}
      <Card className="p-4">
        <h3 className="text-lg font-medium text-gray-900 mb-3">Data Integrity Status</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.entries({
            'Performance Data': 'performanceData',
            'Test Results': 'testResults',
            'Quality Inspection': 'qualityInspection',
            'Sticker Print': 'stickerPrint',
            'Audit Trail': 'auditTrail'
          }).map(([label, field]) => {
            const result = validationResults.find(r => r.field === field);
            const isValid = result?.status === 'valid';
            return (
              <div key={field} className="flex items-center space-x-3">
                <div className={`w-3 h-3 rounded-full ${isValid ? 'bg-green-500' : 'bg-red-500'}`} />
                <span className="text-sm text-gray-700">{label}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Recommendations */}
      {validationResults.some(r => r.status !== 'valid') && (
        <Card className="p-4">
          <h3 className="text-lg font-medium text-gray-900 mb-3">Recommendations</h3>
          <div className="space-y-2">
            {validationResults
              .filter(r => r.status !== 'valid')
              .map((result, index) => (
                <div key={index} className="flex items-start space-x-2">
                  <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${
                    result.severity === 'critical' ? 'bg-red-500' :
                    result.severity === 'high' ? 'bg-orange-500' :
                    result.severity === 'medium' ? 'bg-yellow-500' :
                    'bg-blue-500'
                  }`} />
                  <div className="flex-1">
                    <p className="text-sm text-gray-700">{result.message}</p>
                    {result.suggestedAction && (
                      <p className="text-xs text-gray-500 mt-1">
                        <strong>Action:</strong> {result.suggestedAction}
                      </p>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </Card>
      )}

      {/* Error Display */}
      {errorMessage && (
        <Card className="p-4 bg-red-50 border-red-200">
          <div className="flex items-center space-x-2">
            <ExclamationTriangleIcon className="h-5 w-5 text-red-600" />
            <span className="text-red-800">{errorMessage}</span>
          </div>
        </Card>
      )}

      {/* Action Buttons */}
      <div className="flex justify-end space-x-3">
        <Button variant="outline" onClick={onCancel} disabled={isLoading}>
          Cancel
        </Button>
        
        <Button
          onClick={() => setShowCompletionSummary(true)}
          disabled={isLoading}
          className="min-w-[120px]"
        >
          <ClipboardDocumentListIcon className="h-4 w-4 mr-1" />
          Review Summary
        </Button>
        
        <Button
          onClick={completeWorkflow}
          disabled={!canComplete || isLoading}
          className="min-w-[120px]"
        >
          {isLoading ? <LoadingSpinner size="sm" /> : 'Complete Workflow'}
        </Button>
      </div>

      {/* Validation Details Modal */}
      <Modal
        isOpen={showValidationDetails}
        onClose={() => setShowValidationDetails(false)}
        title="Validation Details"
        size="lg"
      >
        <div className="space-y-4">
          {validationResults.map((result, index) => (
            <div key={index} className="p-3 border rounded-lg">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h4 className="font-medium text-gray-900">{result.field}</h4>
                  <p className="text-sm text-gray-600 mt-1">{result.message}</p>
                  {result.suggestedAction && (
                    <p className="text-xs text-gray-500 mt-2">
                      <strong>Suggested Action:</strong> {result.suggestedAction}
                    </p>
                  )}
                </div>
                <div className="flex items-center space-x-2 ml-4">
                  <div className={`w-3 h-3 rounded-full ${
                    result.status === 'valid' ? 'bg-green-500' :
                    result.status === 'invalid' ? 'bg-red-500' :
                    'bg-yellow-500'
                  }`} />
                  <span className="text-xs font-medium capitalize">
                    {result.severity}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Completion Summary Modal */}
      <Modal
        isOpen={showCompletionSummary}
        onClose={() => setShowCompletionSummary(false)}
        title="Workflow Completion Summary"
        size="xl"
      >
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Validation Summary</h4>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span>Total Checks:</span>
                  <span className="font-mono">{summary.totalChecks}</span>
                </div>
                <div className="flex justify-between">
                  <span>Passed:</span>
                  <span className="font-mono text-green-600">{summary.passed}</span>
                </div>
                <div className="flex justify-between">
                  <span>Failed:</span>
                  <span className="font-mono text-red-600">{summary.failed}</span>
                </div>
                <div className="flex justify-between">
                  <span>Warnings:</span>
                  <span className="font-mono text-yellow-600">{summary.warnings}</span>
                </div>
              </div>
            </div>
            
            <div>
              <h4 className="font-medium text-gray-900 mb-2">Compliance Status</h4>
              <div className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <span>Regulatory:</span>
                  <span className={validationResults.filter(r => r.category === 'compliance').every(r => r.status === 'valid') ? 'text-green-600' : 'text-red-600'}>✓</span>
                </div>
                <div className="flex justify-between">
                  <span>Quality:</span>
                  <span className={validationResults.filter(r => r.category === 'quality').every(r => r.status === 'valid') ? 'text-green-600' : 'text-red-600'}>✓</span>
                </div>
                <div className="flex justify-between">
                  <span>Safety:</span>
                  <span className={validationResults.filter(r => r.category === 'safety').every(r => r.status === 'valid') ? 'text-green-600' : 'text-red-600'}>✓</span>
                </div>
                <div className="flex justify-between">
                  <span>Documentation:</span>
                  <span className={validationResults.filter(r => r.category === 'data_integrity').every(r => r.status === 'valid') ? 'text-green-600' : 'text-red-600'}>✓</span>
                </div>
              </div>
            </div>
          </div>
          
          <div>
            <h4 className="font-medium text-gray-900 mb-2">Next Steps</h4>
            <ul className="list-disc list-inside space-y-1 text-sm text-gray-700">
              {generateCompletionResult(validationResults).nextSteps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ul>
          </div>
        </div>
      </Modal>
    </div>
  );
}
