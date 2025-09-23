/**
 * Workflow Completion Service
 * Handles all workflow completion and data validation operations
 */

import apiClient from './apiClient';

export interface WorkflowStep {
  id: string;
  name: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'skipped' | 'failed';
  required: boolean;
  completedAt?: string;
  operatorId?: string;
  validationResults?: any[];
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

export interface WorkflowMetrics {
  totalWorkflows: number;
  completionRate: number;
  averageDuration: number;
  qualityTrends: {
    period: string;
    completionRate: number[];
    averageQuality: number[];
    criticalIssues: number[];
  };
  operatorPerformance: Array<{
    operatorId: string;
    workflowsCompleted: number;
    averageDuration: number;
    qualityScore: number;
  }>;
}

class WorkflowCompletionService {
  private baseUrl = '/api/v1/workflow-completion';

  /**
   * Validate workflow data
   */
  async validateWorkflowData(panelData: any): Promise<ValidationResult[]> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/validate`, {
        panelData,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error validating workflow data:', error);
      throw new Error('Failed to validate workflow data');
    }
  }

  /**
   * Complete workflow
   */
  async completeWorkflow(result: WorkflowCompletionResult): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/complete`, result);
    } catch (error) {
      console.error('Error completing workflow:', error);
      throw new Error('Failed to complete workflow');
    }
  }

  /**
   * Get validation rules
   */
  async getValidationRules(): Promise<DataValidationRule[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/validation-rules`);
      return response.data;
    } catch (error) {
      console.error('Error fetching validation rules:', error);
      throw new Error('Failed to fetch validation rules');
    }
  }

  /**
   * Update validation rules
   */
  async updateValidationRules(rules: DataValidationRule[]): Promise<void> {
    try {
      await apiClient.put(`${this.baseUrl}/validation-rules`, {
        rules,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error updating validation rules:', error);
      throw new Error('Failed to update validation rules');
    }
  }

  /**
   * Get workflow history
   */
  async getWorkflowHistory(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
    operatorId?: string;
    status?: string;
  }): Promise<WorkflowCompletionResult[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/history`, { params: filters });
      return response.data;
    } catch (error) {
      console.error('Error fetching workflow history:', error);
      throw new Error('Failed to fetch workflow history');
    }
  }

  /**
   * Get workflow metrics
   */
  async getWorkflowMetrics(timeRange: string = '30d'): Promise<WorkflowMetrics> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/metrics?timeRange=${timeRange}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching workflow metrics:', error);
      throw new Error('Failed to fetch workflow metrics');
    }
  }

  /**
   * Get compliance status
   */
  async getComplianceStatus(panelId: string): Promise<{
    regulatoryCompliant: boolean;
    qualityStandards: boolean;
    safetyRequirements: boolean;
    documentationComplete: boolean;
    complianceScore: number;
    issues: string[];
    recommendations: string[];
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/compliance-status/${panelId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching compliance status:', error);
      throw new Error('Failed to fetch compliance status');
    }
  }

  /**
   * Generate completion certificate
   */
  async generateCompletionCertificate(workflowId: string): Promise<Blob> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/generate-certificate`, {
        workflowId,
        timestamp: new Date().toISOString()
      }, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error('Error generating completion certificate:', error);
      throw new Error('Failed to generate completion certificate');
    }
  }

  /**
   * Export workflow data
   */
  async exportWorkflowData(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
    format: 'csv' | 'pdf' | 'excel';
  }): Promise<Blob> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/export`, filters, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error('Error exporting workflow data:', error);
      throw new Error('Failed to export workflow data');
    }
  }

  /**
   * Get workflow statistics
   */
  async getWorkflowStatistics(timeRange: string = '24h'): Promise<{
    totalWorkflows: number;
    completionRate: number;
    averageDuration: number;
    qualityDistribution: Record<string, number>;
    commonIssues: Array<{
      issue: string;
      frequency: number;
      percentage: number;
    }>;
    trends: {
      daily: Array<{ date: string; completions: number; quality: number }>;
      weekly: Array<{ week: string; completions: number; quality: number }>;
    };
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/statistics?timeRange=${timeRange}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching workflow statistics:', error);
      throw new Error('Failed to fetch workflow statistics');
    }
  }

  /**
   * Get operator performance
   */
  async getOperatorPerformance(operatorId: string, timeRange: string = '30d'): Promise<{
    totalWorkflows: number;
    completionRate: number;
    averageDuration: number;
    qualityScore: number;
    improvement: number;
    strengths: string[];
    areasForImprovement: string[];
    trends: Array<{
      date: string;
      completions: number;
      quality: number;
      duration: number;
    }>;
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/operator-performance/${operatorId}?timeRange=${timeRange}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching operator performance:', error);
      throw new Error('Failed to fetch operator performance');
    }
  }

  /**
   * Get quality trends
   */
  async getQualityTrends(panelType: string, timeRange: string = '90d'): Promise<{
    overallTrend: 'improving' | 'declining' | 'stable';
    trendPercentage: number;
    categoryTrends: Record<string, {
      trend: 'improving' | 'declining' | 'stable';
      percentage: number;
    }>;
    recommendations: string[];
    benchmarkComparison: {
      industryAverage: number;
      companyAverage: number;
      performance: 'above' | 'below' | 'at';
    };
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/quality-trends/${panelType}?timeRange=${timeRange}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching quality trends:', error);
      throw new Error('Failed to fetch quality trends');
    }
  }

  /**
   * Archive workflow data
   */
  async archiveWorkflowData(workflowId: string, operatorId: string): Promise<{
    archiveId: string;
    status: string;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/archive`, {
        workflowId,
        operatorId,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error archiving workflow data:', error);
      throw new Error('Failed to archive workflow data');
    }
  }

  /**
   * Get archived workflows
   */
  async getArchivedWorkflows(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
  }): Promise<Array<{
    workflowId: string;
    panelId: string;
    archivedAt: string;
    archiveId: string;
    size: number;
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/archived`, { params: filters });
      return response.data;
    } catch (error) {
      console.error('Error fetching archived workflows:', error);
      throw new Error('Failed to fetch archived workflows');
    }
  }

  /**
   * Restore archived workflow
   */
  async restoreArchivedWorkflow(archiveId: string, operatorId: string): Promise<{
    workflowId: string;
    status: string;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/restore`, {
        archiveId,
        operatorId,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error restoring archived workflow:', error);
      throw new Error('Failed to restore archived workflow');
    }
  }

  /**
   * Get workflow alerts
   */
  async getWorkflowAlerts(): Promise<Array<{
    id: string;
    type: 'completion_rate' | 'quality_decline' | 'duration_increase' | 'validation_failure';
    severity: 'low' | 'medium' | 'high' | 'critical';
    message: string;
    timestamp: string;
    acknowledged: boolean;
    actionRequired: boolean;
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/alerts`);
      return response.data;
    } catch (error) {
      console.error('Error fetching workflow alerts:', error);
      throw new Error('Failed to fetch workflow alerts');
    }
  }

  /**
   * Acknowledge workflow alert
   */
  async acknowledgeWorkflowAlert(alertId: string, operatorId: string): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/alerts/${alertId}/acknowledge`, {
        operatorId,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error acknowledging workflow alert:', error);
      throw new Error('Failed to acknowledge workflow alert');
    }
  }

  /**
   * Get workflow templates
   */
  async getWorkflowTemplates(): Promise<Array<{
    id: string;
    name: string;
    panelType: string;
    version: string;
    steps: WorkflowStep[];
    validationRules: string[];
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/templates`);
      return response.data;
    } catch (error) {
      console.error('Error fetching workflow templates:', error);
      throw new Error('Failed to fetch workflow templates');
    }
  }

  /**
   * Create workflow template
   */
  async createWorkflowTemplate(template: {
    name: string;
    panelType: string;
    steps: WorkflowStep[];
    validationRules: string[];
  }): Promise<{ templateId: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/templates`, {
        ...template,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error creating workflow template:', error);
      throw new Error('Failed to create workflow template');
    }
  }

  /**
   * Update workflow template
   */
  async updateWorkflowTemplate(templateId: string, updates: any): Promise<void> {
    try {
      await apiClient.put(`${this.baseUrl}/templates/${templateId}`, {
        ...updates,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error updating workflow template:', error);
      throw new Error('Failed to update workflow template');
    }
  }

  /**
   * Get workflow reports
   */
  async getWorkflowReports(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
    reportType: 'summary' | 'detailed' | 'trend' | 'compliance';
  }): Promise<Blob> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/reports`, filters, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error('Error fetching workflow reports:', error);
      throw new Error('Failed to fetch workflow reports');
    }
  }

  /**
   * Validate data integrity
   */
  async validateDataIntegrity(panelData: any): Promise<{
    valid: boolean;
    issues: string[];
    recommendations: string[];
    integrityScore: number;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/validate-integrity`, {
        panelData,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error validating data integrity:', error);
      throw new Error('Failed to validate data integrity');
    }
  }

  /**
   * Get compliance checklist
   */
  async getComplianceChecklist(panelType: string): Promise<Array<{
    id: string;
    requirement: string;
    category: 'regulatory' | 'quality' | 'safety' | 'documentation';
    required: boolean;
    status: 'compliant' | 'non_compliant' | 'not_applicable';
    evidence: string[];
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/compliance-checklist/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching compliance checklist:', error);
      throw new Error('Failed to fetch compliance checklist');
    }
  }
}

export default new WorkflowCompletionService();
