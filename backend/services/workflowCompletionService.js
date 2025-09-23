/**
 * Workflow Completion Service
 * Handles workflow completion and data validation operations
 */

import databaseManager from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';
import { ManufacturingError } from '../utils/errorHandling.js';

class WorkflowCompletionService {
  /**
   * Complete workflow with comprehensive validation
   */
  async completeWorkflow(data) {
    const { panelId, workflowData, operatorId, stationId } = data;

    try {
      manufacturingLogger.info(`Completing workflow for panel ${panelId}`, {
        panelId,
        operatorId,
        stationId
      });

      // Run comprehensive validation
      const validationResults = await this.validateWorkflowData(workflowData);

      // Check if workflow can be completed
      const canComplete = this.canCompleteWorkflow(validationResults);

      if (!canComplete) {
        const criticalFailures = validationResults.filter(r => 
          r.severity === 'critical' && r.status === 'invalid'
        );
        throw new ManufacturingError(
          `Cannot complete workflow: ${criticalFailures.map(f => f.message).join(', ')}`
        );
      }

      // Generate completion result
      const completionResult = await this.generateCompletionResult({
        panelId,
        workflowData,
        validationResults,
        operatorId,
        stationId
      });

      // Save workflow completion record
      await this.saveWorkflowCompletion(completionResult);

      // Update panel status
      await this.updatePanelStatus(panelId, 'completed', operatorId);

      // Log completion
      await this.logActivity({
        panelId,
        operatorId,
        action: 'WORKFLOW_COMPLETED',
        details: { completionResult },
        stationId
      });

      return completionResult;

    } catch (error) {
      manufacturingLogger.error('Error completing workflow', {
        error: error.message,
        panelId,
        operatorId,
        stationId
      });
      throw error;
    }
  }

  /**
   * Validate workflow data against all criteria
   */
  async validateWorkflowData(workflowData) {
    try {
      const validationRules = await this.getValidationRules();
      const results = [];

      for (const rule of validationRules) {
        try {
          const result = rule.validator(workflowData);
          results.push(result);
        } catch (error) {
          results.push({
            field: rule.id,
            status: 'invalid',
            message: `Validation error: ${error.message}`,
            severity: 'critical',
            suggestedAction: 'Review data and retry validation'
          });
        }
      }

      return results;

    } catch (error) {
      manufacturingLogger.error('Error validating workflow data', {
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get validation rules
   */
  async getValidationRules() {
    // These would typically be loaded from database or configuration
    return [
      {
        id: 'performance-data-complete',
        name: 'Performance Data Complete',
        description: 'Verify all required performance data is present and valid',
        category: 'performance',
        severity: 'critical',
        validator: (data) => this.validatePerformanceData(data)
      },
      {
        id: 'high-pot-test-complete',
        name: 'High Pot Test Complete',
        description: 'Verify high pot test has been completed successfully',
        category: 'safety',
        severity: 'critical',
        validator: (data) => this.validateHighPotTest(data)
      },
      {
        id: 'el-test-complete-line2',
        name: 'EL Test Complete (Line 2)',
        description: 'Verify EL test is completed for Line 2 panels',
        category: 'quality',
        severity: 'high',
        validator: (data) => this.validateELTest(data)
      },
      {
        id: 'quality-inspection-complete',
        name: 'Quality Inspection Complete',
        description: 'Verify quality inspection has been completed with acceptable score',
        category: 'quality',
        severity: 'critical',
        validator: (data) => this.validateQualityInspection(data)
      },
      {
        id: 'sticker-printed',
        name: 'Sticker Printed',
        description: 'Verify panel sticker has been printed successfully',
        category: 'compliance',
        severity: 'high',
        validator: (data) => this.validateStickerPrint(data)
      },
      {
        id: 'data-integrity-check',
        name: 'Data Integrity Check',
        description: 'Verify all data is consistent and complete',
        category: 'data_integrity',
        severity: 'critical',
        validator: (data) => this.validateDataIntegrity(data)
      }
    ];
  }

  /**
   * Validate performance data
   */
  validatePerformanceData(data) {
    const { performanceData } = data;
    
    if (!performanceData) {
      return {
        field: 'performanceData',
        status: 'invalid',
        message: 'Performance data is missing',
        severity: 'critical',
        suggestedAction: 'Complete performance data entry'
      };
    }

    const { wattage, vmp, imp } = performanceData;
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

  /**
   * Validate high pot test
   */
  validateHighPotTest(data) {
    const highPotTest = data.testResults?.find(test => test.test_name === 'high_pot');
    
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

  /**
   * Validate EL test
   */
  validateELTest(data) {
    if (data.panelType === '144' && data.lineNumber === 2) {
      const elTest = data.testResults?.find(test => test.test_name === 'el_test');
      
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

  /**
   * Validate quality inspection
   */
  validateQualityInspection(data) {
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

    const { overallScore } = qualityInspection;
    if (overallScore < 70) {
      return {
        field: 'qualityInspection',
        status: 'invalid',
        message: 'Quality inspection score is below acceptable threshold',
        severity: 'critical',
        suggestedAction: 'Panel requires rework or quality review'
      };
    }

    if (overallScore < 85) {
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

  /**
   * Validate sticker print
   */
  validateStickerPrint(data) {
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

  /**
   * Validate data integrity
   */
  validateDataIntegrity(data) {
    const issues = [];

    // Check for missing critical data
    if (!data.panelId || !data.panelType) {
      issues.push('Missing panel identification data');
    }

    // Check data consistency
    if (data.performanceData?.wattage && data.panelType) {
      const expectedRange = this.getExpectedWattageRange(data.panelType);
      if (data.performanceData.wattage < expectedRange.min || 
          data.performanceData.wattage > expectedRange.max) {
        issues.push(
          `Wattage ${data.performanceData.wattage}W outside expected range for ${data.panelType}W panel`
        );
      }
    }

    // Check timestamp consistency
    const timestamps = [
      data.performanceData?.timestamp,
      data.testResults?.map(t => t.timestamp),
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

  /**
   * Get expected wattage range for panel type
   */
  getExpectedWattageRange(panelType) {
    const ranges = {
      '36': { min: 30, max: 40 },
      '40': { min: 35, max: 45 },
      '60': { min: 50, max: 70 },
      '72': { min: 60, max: 80 },
      '144': { min: 120, max: 160 }
    };
    return ranges[panelType] || { min: 0, max: 1000 };
  }

  /**
   * Check if workflow can be completed
   */
  canCompleteWorkflow(validationResults) {
    const criticalFailures = validationResults.filter(r => 
      r.severity === 'critical' && r.status === 'invalid'
    );
    return criticalFailures.length === 0;
  }

  /**
   * Generate completion result
   */
  async generateCompletionResult(data) {
    const { panelId, workflowData, validationResults, operatorId, stationId } = data;
    
    const summary = this.getValidationSummary(validationResults);
    const canComplete = this.canCompleteWorkflow(validationResults);
    const hasWarnings = validationResults.some(r => r.status === 'warning');
    
    const completionStatus = !canComplete ? 'failed' : 
                           hasWarnings ? 'completed_with_warnings' : 'completed';

    return {
      workflowId: `workflow-${Date.now()}`,
      panelId,
      stationId,
      completedAt: new Date().toISOString(),
      operatorId,
      totalDuration: 0, // This would be calculated from workflow start time
      overallStatus: completionStatus,
      stepResults: [], // This would be populated with actual workflow steps
      validationSummary: summary,
      dataIntegrity: {
        performanceData: validationResults.find(r => r.field === 'performanceData')?.status === 'valid' || false,
        testResults: validationResults.filter(r => r.field.includes('Test')).every(r => r.status === 'valid'),
        qualityInspection: validationResults.find(r => r.field === 'qualityInspection')?.status === 'valid' || false,
        stickerPrint: validationResults.find(r => r.field === 'stickerPrint')?.status === 'valid' || false,
        auditTrail: validationResults.find(r => r.field === 'dataIntegrity')?.status === 'valid' || false
      },
      recommendations: validationResults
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
        regulatoryCompliant: validationResults.filter(r => r.category === 'compliance').every(r => r.status === 'valid'),
        qualityStandards: validationResults.filter(r => r.category === 'quality').every(r => r.status === 'valid'),
        safetyRequirements: validationResults.filter(r => r.category === 'safety').every(r => r.status === 'valid'),
        documentationComplete: validationResults.filter(r => r.category === 'data_integrity').every(r => r.status === 'valid')
      }
    };
  }

  /**
   * Get validation summary
   */
  getValidationSummary(validationResults) {
    return {
      totalChecks: validationResults.length,
      passed: validationResults.filter(r => r.status === 'valid').length,
      failed: validationResults.filter(r => r.status === 'invalid').length,
      warnings: validationResults.filter(r => r.status === 'warning').length,
      criticalIssues: validationResults.filter(r => r.severity === 'critical' && r.status !== 'valid').length
    };
  }

  /**
   * Save workflow completion record
   */
  async saveWorkflowCompletion(completionResult) {
    try {
      const query = `
        INSERT INTO workflow_completions (
          workflow_id,
          panel_id,
          station_id,
          operator_id,
          completed_at,
          overall_status,
          validation_summary,
          data_integrity,
          compliance_status,
          recommendations,
          next_steps,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
      `;

      await databaseManager.execute(query, [
        completionResult.workflowId,
        completionResult.panelId,
        completionResult.stationId,
        completionResult.operatorId,
        completionResult.completedAt,
        completionResult.overallStatus,
        JSON.stringify(completionResult.validationSummary),
        JSON.stringify(completionResult.dataIntegrity),
        JSON.stringify(completionResult.complianceStatus),
        JSON.stringify(completionResult.recommendations),
        JSON.stringify(completionResult.nextSteps)
      ]);

    } catch (error) {
      manufacturingLogger.error('Error saving workflow completion', {
        error: error.message,
        workflowId: completionResult.workflowId
      });
      throw error;
    }
  }

  /**
   * Update panel status
   */
  async updatePanelStatus(panelId, status, operatorId) {
    try {
      const query = 'UPDATE panels SET status = ?, updated_at = NOW() WHERE barcode = ?';
      await databaseManager.execute(query, [status, panelId]);
      
      manufacturingLogger.info(`Panel status updated to ${status}`, {
        panelId,
        status,
        operatorId
      });

    } catch (error) {
      manufacturingLogger.error('Error updating panel status', {
        error: error.message,
        panelId,
        status,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Log activity
   */
  async logActivity(data) {
    const { panelId, operatorId, action, details, stationId } = data;
    
    try {
      const query = `
        INSERT INTO activity_logs (
          panel_id,
          operator_id,
          action,
          details,
          station_id,
          timestamp
        ) VALUES (?, ?, ?, ?, ?, NOW())
      `;

      await databaseManager.execute(query, [
        panelId,
        operatorId,
        action,
        JSON.stringify(details),
        stationId
      ]);

    } catch (error) {
      manufacturingLogger.error('Error logging activity', {
        error: error.message,
        panelId,
        operatorId,
        action
      });
    }
  }
}

export default new WorkflowCompletionService();
