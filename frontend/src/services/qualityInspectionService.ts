/**
 * Quality Inspection Service
 * Handles all quality inspection operations and scoring systems
 */

import apiClient from './apiClient';

export interface QualityCriteria {
  id: string;
  name: string;
  description: string;
  weight: number;
  category: 'visual' | 'structural' | 'electrical' | 'safety';
  required: boolean;
  options: Array<{
    value: string;
    label: string;
    score: number;
    description: string;
  }>;
}

export interface QualityInspectionResult {
  inspectionId: string;
  panelId: string;
  operatorId: string;
  timestamp: string;
  overallScore: number;
  categoryScores: {
    visual: number;
    structural: number;
    electrical: number;
    safety: number;
  };
  criteriaResults: Array<{
    criteriaId: string;
    selectedOption: string;
    score: number;
    notes: string;
    images?: string[];
  }>;
  finalAssessment: 'pass' | 'fail' | 'conditional';
  recommendations: string[];
  inspectorNotes: string;
  nextInspectionDate?: string;
}

export interface InspectionTemplate {
  id: string;
  name: string;
  panelType: string;
  version: string;
  criteria: QualityCriteria[];
  passThreshold: number;
  conditionalThreshold: number;
}

export interface QualityMetrics {
  averageScore: number;
  passRate: number;
  commonIssues: Array<{
    criteria: string;
    frequency: number;
    averageScore: number;
  }>;
  trends: {
    period: string;
    scores: number[];
    passRates: number[];
  };
}

export interface InspectionHistory {
  inspectionId: string;
  timestamp: string;
  inspector: string;
  score: number;
  assessment: string;
  issues: string[];
}

class QualityInspectionService {
  private baseUrl = '/api/v1/quality-inspection';

  /**
   * Get inspection templates
   */
  async getInspectionTemplates(): Promise<InspectionTemplate[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/templates`);
      return response.data;
    } catch (error) {
      console.error('Error fetching inspection templates:', error);
      throw new Error('Failed to fetch inspection templates');
    }
  }

  /**
   * Get inspection template for panel type
   */
  async getInspectionTemplate(panelType: string): Promise<InspectionTemplate> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/templates/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching inspection template:', error);
      throw new Error('Failed to fetch inspection template');
    }
  }

  /**
   * Start new inspection
   */
  async startInspection(config: {
    panelId: string;
    panelType: string;
    operatorId: string;
    templateId: string;
  }): Promise<{ inspectionId: string; status: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/start-inspection`, {
        ...config,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error starting inspection:', error);
      throw new Error('Failed to start inspection');
    }
  }

  /**
   * Save inspection criteria result
   */
  async saveCriteriaResult(inspectionId: string, criteriaResult: {
    criteriaId: string;
    selectedOption: string;
    notes: string;
    images: string[];
  }): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/save-criteria-result`, {
        inspectionId,
        ...criteriaResult,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error saving criteria result:', error);
      throw new Error('Failed to save criteria result');
    }
  }

  /**
   * Complete inspection
   */
  async completeInspection(result: QualityInspectionResult): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/complete-inspection`, result);
    } catch (error) {
      console.error('Error completing inspection:', error);
      throw new Error('Failed to complete inspection');
    }
  }

  /**
   * Get inspection history for panel
   */
  async getInspectionHistory(panelId: string): Promise<InspectionHistory[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/history/${panelId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching inspection history:', error);
      throw new Error('Failed to fetch inspection history');
    }
  }

  /**
   * Get quality metrics
   */
  async getQualityMetrics(filters: {
    panelType?: string;
    timeRange?: string;
    operatorId?: string;
  }): Promise<QualityMetrics> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/metrics`, { params: filters });
      return response.data;
    } catch (error) {
      console.error('Error fetching quality metrics:', error);
      throw new Error('Failed to fetch quality metrics');
    }
  }

  /**
   * Get inspection statistics
   */
  async getInspectionStatistics(timeRange: string = '24h'): Promise<{
    totalInspections: number;
    passRate: number;
    averageScore: number;
    categoryBreakdown: Record<string, number>;
    commonIssues: Array<{
      criteria: string;
      count: number;
      percentage: number;
    }>;
    trends: {
      daily: Array<{ date: string; score: number; count: number }>;
      weekly: Array<{ week: string; score: number; count: number }>;
      monthly: Array<{ month: string; score: number; count: number }>;
    };
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/statistics?timeRange=${timeRange}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching inspection statistics:', error);
      throw new Error('Failed to fetch inspection statistics');
    }
  }

  /**
   * Export inspection results
   */
  async exportInspectionResults(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
    assessment?: string;
    operatorId?: string;
  }): Promise<Blob> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/export-results`, filters, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error('Error exporting inspection results:', error);
      throw new Error('Failed to export inspection results');
    }
  }

  /**
   * Get inspector performance metrics
   */
  async getInspectorPerformance(operatorId: string, timeRange: string = '30d'): Promise<{
    totalInspections: number;
    averageScore: number;
    passRate: number;
    consistency: number;
    improvement: number;
    strengths: string[];
    areasForImprovement: string[];
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/inspector-performance/${operatorId}?timeRange=${timeRange}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching inspector performance:', error);
      throw new Error('Failed to fetch inspector performance');
    }
  }

  /**
   * Update inspection template
   */
  async updateInspectionTemplate(templateId: string, updates: Partial<InspectionTemplate>): Promise<void> {
    try {
      await apiClient.put(`${this.baseUrl}/templates/${templateId}`, {
        ...updates,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error updating inspection template:', error);
      throw new Error('Failed to update inspection template');
    }
  }

  /**
   * Create new inspection template
   */
  async createInspectionTemplate(template: Omit<InspectionTemplate, 'id'>): Promise<{ templateId: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/templates`, {
        ...template,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error creating inspection template:', error);
      throw new Error('Failed to create inspection template');
    }
  }

  /**
   * Get quality trends analysis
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
   * Get defect analysis
   */
  async getDefectAnalysis(filters: {
    panelType?: string;
    timeRange?: string;
    severity?: 'low' | 'medium' | 'high';
  }): Promise<{
    totalDefects: number;
    defectBreakdown: Record<string, {
      count: number;
      percentage: number;
      averageScore: number;
    }>;
    severityDistribution: Record<string, number>;
    rootCauseAnalysis: Array<{
      cause: string;
      frequency: number;
      impact: number;
      recommendations: string[];
    }>;
    preventiveMeasures: string[];
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/defect-analysis`, { params: filters });
      return response.data;
    } catch (error) {
      console.error('Error fetching defect analysis:', error);
      throw new Error('Failed to fetch defect analysis');
    }
  }

  /**
   * Get quality alerts
   */
  async getQualityAlerts(): Promise<Array<{
    id: string;
    type: 'score_threshold' | 'trend_alert' | 'defect_spike' | 'template_update';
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
      console.error('Error fetching quality alerts:', error);
      throw new Error('Failed to fetch quality alerts');
    }
  }

  /**
   * Acknowledge quality alert
   */
  async acknowledgeAlert(alertId: string, operatorId: string): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/alerts/${alertId}/acknowledge`, {
        operatorId,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error acknowledging alert:', error);
      throw new Error('Failed to acknowledge alert');
    }
  }

  /**
   * Get inspection checklist
   */
  async getInspectionChecklist(panelType: string): Promise<Array<{
    id: string;
    step: string;
    description: string;
    required: boolean;
    estimatedTime: number;
    category: string;
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/checklist/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching inspection checklist:', error);
      throw new Error('Failed to fetch inspection checklist');
    }
  }

  /**
   * Validate inspection completeness
   */
  async validateInspectionCompleteness(inspectionId: string): Promise<{
    complete: boolean;
    missingCriteria: string[];
    warnings: string[];
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/validate/${inspectionId}`);
      return response.data;
    } catch (error) {
      console.error('Error validating inspection:', error);
      throw new Error('Failed to validate inspection');
    }
  }

  /**
   * Get quality benchmarks
   */
  async getQualityBenchmarks(panelType: string): Promise<{
    industryStandards: {
      passThreshold: number;
      conditionalThreshold: number;
      averageScore: number;
    };
    companyBenchmarks: {
      passThreshold: number;
      conditionalThreshold: number;
      averageScore: number;
      targetScore: number;
    };
    performanceRating: 'excellent' | 'good' | 'average' | 'below_average' | 'poor';
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/benchmarks/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching quality benchmarks:', error);
      throw new Error('Failed to fetch quality benchmarks');
    }
  }

  /**
   * Schedule follow-up inspection
   */
  async scheduleFollowUpInspection(panelId: string, inspectionDate: string, reason: string): Promise<{
    followUpId: string;
    status: string;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/schedule-followup`, {
        panelId,
        inspectionDate,
        reason,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error scheduling follow-up inspection:', error);
      throw new Error('Failed to schedule follow-up inspection');
    }
  }

  /**
   * Get inspection reports
   */
  async getInspectionReports(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
    reportType: 'summary' | 'detailed' | 'trend';
  }): Promise<Blob> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/reports`, filters, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error('Error fetching inspection reports:', error);
      throw new Error('Failed to fetch inspection reports');
    }
  }
}

export default new QualityInspectionService();
