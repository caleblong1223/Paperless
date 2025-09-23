/**
 * EL Test Service
 * Handles all electroluminescence testing operations and image analysis
 */

import apiClient from './apiClient';

export interface ELTestConfig {
  testType: 'electroluminescence';
  duration: number;
  voltage: number;
  current: number;
  imageCapture: {
    resolution: string;
    format: string;
    compression: number;
  };
  analysisCriteria: {
    minBrightness: number;
    maxDarkSpots: number;
    maxCrackLength: number;
    cellUniformity: number;
  };
}

export interface ELTestResult {
  testId: string;
  panelId: string;
  lineNumber: number;
  result: 'pass' | 'fail' | 'error';
  timestamp: string;
  operatorId: string;
  testImage: string;
  analysisResults: {
    overallScore: number;
    brightnessScore: number;
    uniformityScore: number;
    defectCount: number;
    defects: Array<{
      type: 'crack' | 'dark_spot' | 'hot_spot' | 'discoloration';
      severity: 'low' | 'medium' | 'high';
      location: { x: number; y: number };
      size: number;
      description: string;
    }>;
    recommendations: string[];
  };
  equipmentId: string;
  calibrationStatus: boolean;
}

export interface ELTestEquipment {
  id: string;
  name: string;
  status: 'ready' | 'busy' | 'error' | 'maintenance';
  cameraStatus: 'ready' | 'error' | 'calibration_required';
  lastCalibration: string;
  nextCalibration: string;
  specifications: {
    maxResolution: string;
    supportedFormats: string[];
    voltageRange: { min: number; max: number };
    currentRange: { min: number; max: number };
  };
}

export interface ImageAnalysisRequest {
  imageData: string;
  panelType: string;
  analysisCriteria: ELTestConfig['analysisCriteria'];
  operatorId: string;
}

export interface DefectDetection {
  type: 'crack' | 'dark_spot' | 'hot_spot' | 'discoloration';
  confidence: number;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  severity: 'low' | 'medium' | 'high';
  description: string;
}

class ELTestService {
  private baseUrl = '/api/v1/el-test';

  /**
   * Get EL test equipment status
   */
  async getEquipmentStatus(): Promise<ELTestEquipment> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/equipment-status`);
      return response.data;
    } catch (error) {
      console.error('Error fetching equipment status:', error);
      throw new Error('Failed to fetch equipment status');
    }
  }

  /**
   * Get test configuration for panel type
   */
  async getTestConfig(panelType: string): Promise<ELTestConfig> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/test-config/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching test config:', error);
      throw new Error('Failed to fetch test configuration');
    }
  }

  /**
   * Validate line number for EL test
   */
  async validateLineForELTest(lineNumber: number): Promise<{ valid: boolean; reason?: string }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/validate-line/${lineNumber}`);
      return response.data;
    } catch (error) {
      console.error('Error validating line:', error);
      throw new Error('Failed to validate line number');
    }
  }

  /**
   * Start EL test session
   */
  async startTestSession(config: {
    panelId: string;
    panelType: string;
    lineNumber: number;
    operatorId: string;
    equipmentId: string;
  }): Promise<{ sessionId: string; status: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/start-session`, {
        ...config,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error starting test session:', error);
      throw new Error('Failed to start test session');
    }
  }

  /**
   * Capture EL image
   */
  async captureImage(config: {
    sessionId: string;
    voltage: number;
    current: number;
    duration: number;
    resolution: string;
    operatorId: string;
  }): Promise<{ imageId: string; imageData: string; metadata: any }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/capture-image`, {
        ...config,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error capturing image:', error);
      throw new Error('Failed to capture EL image');
    }
  }

  /**
   * Analyze captured image
   */
  async analyzeImage(request: ImageAnalysisRequest): Promise<{
    analysisId: string;
    results: ELTestResult['analysisResults'];
    processingTime: number;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/analyze-image`, {
        ...request,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error analyzing image:', error);
      throw new Error('Failed to analyze image');
    }
  }

  /**
   * Get analysis progress
   */
  async getAnalysisProgress(analysisId: string): Promise<{
    progress: number;
    status: 'processing' | 'completed' | 'error';
    estimatedTimeRemaining?: number;
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/analysis-progress/${analysisId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching analysis progress:', error);
      throw new Error('Failed to fetch analysis progress');
    }
  }

  /**
   * Complete test and save results
   */
  async completeTest(result: ELTestResult): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/complete-test`, result);
    } catch (error) {
      console.error('Error completing test:', error);
      throw new Error('Failed to complete test');
    }
  }

  /**
   * Get test history for panel
   */
  async getTestHistory(panelId: string): Promise<ELTestResult[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/test-history/${panelId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching test history:', error);
      throw new Error('Failed to fetch test history');
    }
  }

  /**
   * Get test statistics
   */
  async getTestStatistics(timeRange: string = '24h'): Promise<{
    totalTests: number;
    passRate: number;
    averageScore: number;
    commonDefects: Record<string, number>;
    lineStatistics: Record<number, {
      testCount: number;
      passRate: number;
      averageScore: number;
    }>;
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/statistics?timeRange=${timeRange}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching test statistics:', error);
      throw new Error('Failed to fetch test statistics');
    }
  }

  /**
   * Export test results
   */
  async exportTestResults(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
    lineNumber?: number;
    result?: string;
  }): Promise<Blob> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/export-results`, filters, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error('Error exporting test results:', error);
      throw new Error('Failed to export test results');
    }
  }

  /**
   * Get defect detection models
   */
  async getDefectDetectionModels(): Promise<Array<{
    id: string;
    name: string;
    version: string;
    accuracy: number;
    supportedDefects: string[];
    lastUpdated: string;
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/defect-models`);
      return response.data;
    } catch (error) {
      console.error('Error fetching defect models:', error);
      throw new Error('Failed to fetch defect models');
    }
  }

  /**
   * Update defect detection model
   */
  async updateDefectModel(modelId: string, trainingData: any): Promise<{
    modelId: string;
    status: 'training' | 'completed' | 'error';
    estimatedCompletion: string;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/update-model`, {
        modelId,
        trainingData,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error updating defect model:', error);
      throw new Error('Failed to update defect model');
    }
  }

  /**
   * Get camera calibration status
   */
  async getCameraCalibration(equipmentId: string): Promise<{
    isCalibrated: boolean;
    calibrationDate: string;
    nextCalibrationDate: string;
    calibrationData: any;
    accuracy: number;
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/camera-calibration/${equipmentId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching camera calibration:', error);
      throw new Error('Failed to fetch camera calibration');
    }
  }

  /**
   * Request camera calibration
   */
  async requestCameraCalibration(equipmentId: string, operatorId: string): Promise<{
    calibrationId: string;
    estimatedDate: string;
    instructions: string[];
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/request-calibration`, {
        equipmentId,
        operatorId,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error requesting calibration:', error);
      throw new Error('Failed to request calibration');
    }
  }

  /**
   * Get image processing settings
   */
  async getImageProcessingSettings(): Promise<{
    brightnessAdjustment: number;
    contrastAdjustment: number;
    noiseReduction: boolean;
    sharpening: number;
    colorCorrection: boolean;
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/image-settings`);
      return response.data;
    } catch (error) {
      console.error('Error fetching image settings:', error);
      throw new Error('Failed to fetch image settings');
    }
  }

  /**
   * Update image processing settings
   */
  async updateImageProcessingSettings(settings: any): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/update-image-settings`, {
        settings,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error updating image settings:', error);
      throw new Error('Failed to update image settings');
    }
  }

  /**
   * Get test quality metrics
   */
  async getQualityMetrics(panelType: string): Promise<{
    benchmarkScores: {
      overall: number;
      brightness: number;
      uniformity: number;
      defectTolerance: number;
    };
    historicalAverages: {
      overall: number;
      brightness: number;
      uniformity: number;
      defectCount: number;
    };
    trends: {
      period: string;
      overall: number[];
      brightness: number[];
      uniformity: number[];
    };
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/quality-metrics/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching quality metrics:', error);
      throw new Error('Failed to fetch quality metrics');
    }
  }

  /**
   * Report equipment issue
   */
  async reportEquipmentIssue(issue: {
    equipmentId: string;
    operatorId: string;
    issueType: 'camera' | 'lighting' | 'analysis' | 'other';
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    testImages?: string[];
  }): Promise<{ issueId: string; estimatedResolution: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/report-issue`, {
        ...issue,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error reporting equipment issue:', error);
      throw new Error('Failed to report equipment issue');
    }
  }

  /**
   * Get maintenance schedule
   */
  async getMaintenanceSchedule(equipmentId: string): Promise<Array<{
    id: string;
    type: 'cleaning' | 'calibration' | 'inspection' | 'repair';
    scheduledDate: string;
    description: string;
    status: 'scheduled' | 'completed' | 'overdue';
    estimatedDuration: number;
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/maintenance-schedule/${equipmentId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching maintenance schedule:', error);
      throw new Error('Failed to fetch maintenance schedule');
    }
  }

  /**
   * Validate test conditions
   */
  async validateTestConditions(config: {
    panelId: string;
    panelType: string;
    lineNumber: number;
    operatorId: string;
  }): Promise<{
    valid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/validate-conditions`, {
        ...config,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error validating test conditions:', error);
      throw new Error('Failed to validate test conditions');
    }
  }
}

export default new ELTestService();
