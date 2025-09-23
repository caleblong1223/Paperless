/**
 * Station 4 Service
 * Frontend service for Station 4 API integration
 */

import apiClient from './apiClient';
import { logger } from '../utils/logger';

export interface PanelData {
  panel: {
    id: string;
    barcode: string;
    panel_type: string;
    line_number: number;
    manufacturing_order_id?: string;
    status: string;
    created_at: string;
    order_number?: string;
    priority?: string;
  };
  performanceData: {
    id: string;
    wattage: number;
    vmp: number;
    imp: number;
    timestamp: string;
    notes?: string;
    operator_id: string;
    station_id: number;
  } | null;
  testResults: Array<{
    id: string;
    test_name: string;
    result: 'pass' | 'fail';
    test_parameters: any;
    timestamp: string;
    operator_id: string;
    notes?: string;
  }>;
  qualityInspections: Array<{
    id: string;
    inspection_type: string;
    score: number;
    details: any;
    timestamp: string;
    operator_id: string;
    notes?: string;
  }>;
  printJob: {
    id: string;
    status: 'pending' | 'completed' | 'failed';
    printer_id: string;
    template_id: string;
    created_at: string;
    completed_at?: string;
  } | null;
  workflowStatus: {
    steps: {
      performanceData: boolean;
      highPotTest: boolean;
      elTest: boolean;
      qualityInspection: boolean;
      stickerPrint: boolean;
    };
    completedSteps: number;
    totalSteps: number;
    completionPercentage: number;
    canComplete: boolean;
    status: 'in_progress' | 'ready_to_complete' | 'completed';
  };
  timestamp: string;
}

export interface PerformanceDataRequest {
  panelId: string;
  wattage: number;
  vmp: number;
  imp: number;
  timestamp?: string;
  notes?: string;
  operatorId: string;
}

export interface HighPotTestRequest {
  panelId: string;
  testVoltage: number;
  testDuration: number;
  result: 'pass' | 'fail';
  safetyChecks: {
    equipmentCalibrated: boolean;
    operatorTrained: boolean;
  };
  notes?: string;
  operatorId: string;
}

export interface ELTestRequest {
  panelId: string;
  imageData?: string;
  analysisResults?: any;
  result: 'pass' | 'fail';
  notes?: string;
  operatorId: string;
}

export interface QualityInspectionRequest {
  panelId: string;
  inspectionResults: any;
  overallScore: number;
  notes?: string;
  recommendations?: string[];
  operatorId: string;
}

export interface StickerPrintRequest {
  panelId: string;
  printerId: string;
  templateId: string;
  printData: any;
  operatorId: string;
}

export interface WorkflowCompletionRequest {
  panelId: string;
  workflowData: any;
  operatorId: string;
  stationId: number;
}

export interface ValidationResult {
  field: string;
  status: 'valid' | 'invalid' | 'warning';
  message: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  suggestedAction?: string;
}

export interface EquipmentStatus {
  equipmentType: string;
  status: 'online' | 'offline' | 'error' | 'maintenance';
  lastCalibration: string;
  nextCalibration: string;
  health: number;
  details: any;
}

export interface QualityMetrics {
  totalInspections: number;
  averageScore: number;
  minScore: number;
  maxScore: number;
  highQualityRate: number;
  lowQualityRate: number;
  timeRange: string;
  timestamp: string;
}

export interface PerformanceAnalytics {
  completionRate: number;
  averageProcessingTime: number;
  totalPanels: number;
  completedPanels: number;
  testRates: Array<{
    testName: string;
    totalTests: number;
    passedTests: number;
    passRate: number;
  }>;
  timeRange: string;
  timestamp: string;
}

class Station4Service {
  private baseUrl = '/api/v1/station4';

  /**
   * Get panel data for Station 4 processing
   */
  async getPanelData(panelId: string, operatorId: string): Promise<PanelData> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/panel/${panelId}`, {
        headers: {
          'X-Operator-ID': operatorId
        }
      });
      
      logger.info('Panel data retrieved', { panelId, operatorId });
      return response.data;
    } catch (error) {
      logger.error('Error getting panel data', { error: error.message, panelId, operatorId });
      throw new Error('Failed to retrieve panel data');
    }
  }

  /**
   * Save performance data entry
   */
  async savePerformanceData(data: PerformanceDataRequest): Promise<any> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/performance-data`, data);
      
      logger.info('Performance data saved', { 
        panelId: data.panelId, 
        wattage: data.wattage,
        operatorId: data.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error saving performance data', { 
        error: error.message, 
        panelId: data.panelId,
        operatorId: data.operatorId 
      });
      throw new Error('Failed to save performance data');
    }
  }

  /**
   * Perform high pot test
   */
  async performHighPotTest(data: HighPotTestRequest): Promise<any> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/high-pot-test`, data);
      
      logger.info('High pot test completed', { 
        panelId: data.panelId, 
        result: data.result,
        operatorId: data.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error performing high pot test', { 
        error: error.message, 
        panelId: data.panelId,
        operatorId: data.operatorId 
      });
      throw new Error('Failed to perform high pot test');
    }
  }

  /**
   * Perform second EL test (Line 2 only)
   */
  async performELTest(data: ELTestRequest): Promise<any> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/el-test`, data);
      
      logger.info('EL test completed', { 
        panelId: data.panelId, 
        result: data.result,
        operatorId: data.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error performing EL test', { 
        error: error.message, 
        panelId: data.panelId,
        operatorId: data.operatorId 
      });
      throw new Error('Failed to perform EL test');
    }
  }

  /**
   * Save quality inspection results
   */
  async saveQualityInspection(data: QualityInspectionRequest): Promise<any> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/quality-inspection`, data);
      
      logger.info('Quality inspection saved', { 
        panelId: data.panelId, 
        overallScore: data.overallScore,
        operatorId: data.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error saving quality inspection', { 
        error: error.message, 
        panelId: data.panelId,
        operatorId: data.operatorId 
      });
      throw new Error('Failed to save quality inspection');
    }
  }

  /**
   * Print panel sticker
   */
  async printSticker(data: StickerPrintRequest): Promise<any> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/print-sticker`, data);
      
      logger.info('Sticker printed', { 
        panelId: data.panelId, 
        printerId: data.printerId,
        operatorId: data.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error printing sticker', { 
        error: error.message, 
        panelId: data.panelId,
        operatorId: data.operatorId 
      });
      throw new Error('Failed to print sticker');
    }
  }

  /**
   * Complete Station 4 workflow with validation
   */
  async completeWorkflow(data: WorkflowCompletionRequest): Promise<any> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/complete-workflow`, data);
      
      logger.info('Workflow completed', { 
        panelId: data.panelId,
        operatorId: data.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error completing workflow', { 
        error: error.message, 
        panelId: data.panelId,
        operatorId: data.operatorId 
      });
      throw new Error('Failed to complete workflow');
    }
  }

  /**
   * Get validation rules for Station 4
   */
  async getValidationRules(): Promise<any[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/validation-rules`);
      
      logger.info('Validation rules retrieved');
      return response.data;
    } catch (error) {
      logger.error('Error getting validation rules', { error: error.message });
      throw new Error('Failed to retrieve validation rules');
    }
  }

  /**
   * Validate panel data against Station 4 criteria
   */
  async validateData(panelData: any): Promise<ValidationResult[]> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/validate-data`, {
        panelData
      });
      
      logger.info('Data validation completed', { panelId: panelData.panelId });
      return response.data;
    } catch (error) {
      logger.error('Error validating data', { error: error.message });
      throw new Error('Failed to validate data');
    }
  }

  /**
   * Get workflow completion status for panel
   */
  async getWorkflowStatus(panelId: string): Promise<any> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/workflow-status/${panelId}`);
      
      logger.info('Workflow status retrieved', { panelId });
      return response.data;
    } catch (error) {
      logger.error('Error getting workflow status', { error: error.message, panelId });
      throw new Error('Failed to retrieve workflow status');
    }
  }

  /**
   * Get equipment status for Station 4
   */
  async getEquipmentStatus(): Promise<EquipmentStatus[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/equipment-status`);
      
      logger.info('Equipment status retrieved');
      return response.data;
    } catch (error) {
      logger.error('Error getting equipment status', { error: error.message });
      throw new Error('Failed to retrieve equipment status');
    }
  }

  /**
   * Calibrate Station 4 equipment
   */
  async calibrateEquipment(data: {
    equipmentType: string;
    calibrationData: any;
    operatorId: string;
  }): Promise<any> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/calibrate-equipment`, data);
      
      logger.info('Equipment calibrated', { 
        equipmentType: data.equipmentType,
        operatorId: data.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error calibrating equipment', { 
        error: error.message, 
        equipmentType: data.equipmentType,
        operatorId: data.operatorId 
      });
      throw new Error('Failed to calibrate equipment');
    }
  }

  /**
   * Get quality metrics for Station 4
   */
  async getQualityMetrics(timeRange: string = '24h'): Promise<QualityMetrics> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/quality-metrics`, {
        params: { timeRange }
      });
      
      logger.info('Quality metrics retrieved', { timeRange });
      return response.data;
    } catch (error) {
      logger.error('Error getting quality metrics', { error: error.message, timeRange });
      throw new Error('Failed to retrieve quality metrics');
    }
  }

  /**
   * Get performance analytics for Station 4
   */
  async getPerformanceAnalytics(timeRange: string = '24h'): Promise<PerformanceAnalytics> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/performance-analytics`, {
        params: { timeRange }
      });
      
      logger.info('Performance analytics retrieved', { timeRange });
      return response.data;
    } catch (error) {
      logger.error('Error getting performance analytics', { error: error.message, timeRange });
      throw new Error('Failed to retrieve performance analytics');
    }
  }

  /**
   * Export Station 4 data
   */
  async exportData(data: {
    exportType: string;
    filters: any;
    format: string;
    operatorId: string;
  }): Promise<Blob> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/export-data`, data, {
        responseType: 'blob'
      });
      
      logger.info('Data exported', { 
        exportType: data.exportType,
        format: data.format,
        operatorId: data.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error exporting data', { 
        error: error.message, 
        exportType: data.exportType,
        operatorId: data.operatorId 
      });
      throw new Error('Failed to export data');
    }
  }

  /**
   * Generate Station 4 reports
   */
  async generateReports(params: {
    reportType: string;
    filters: any;
    operatorId: string;
  }): Promise<Blob> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/reports`, {
        params,
        responseType: 'blob'
      });
      
      logger.info('Reports generated', { 
        reportType: params.reportType,
        operatorId: params.operatorId 
      });
      
      return response.data;
    } catch (error) {
      logger.error('Error generating reports', { 
        error: error.message, 
        reportType: params.reportType,
        operatorId: params.operatorId 
      });
      throw new Error('Failed to generate reports');
    }
  }

  /**
   * Check if service is available (health check)
   */
  async healthCheck(): Promise<boolean> {
    try {
      await apiClient.get(`${this.baseUrl}/health`);
      return true;
    } catch (error) {
      logger.error('Station 4 service health check failed', { error: error.message });
      return false;
    }
  }

  /**
   * Get service status and capabilities
   */
  async getServiceStatus(): Promise<{
    status: 'online' | 'offline' | 'degraded';
    capabilities: string[];
    version: string;
    lastUpdate: string;
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/status`);
      return response.data;
    } catch (error) {
      logger.error('Error getting service status', { error: error.message });
      return {
        status: 'offline',
        capabilities: [],
        version: 'unknown',
        lastUpdate: new Date().toISOString()
      };
    }
  }
}

export default new Station4Service();