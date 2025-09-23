/**
 * High Pot Test Service
 * Handles all high voltage testing operations and equipment management
 */

import apiClient from './apiClient';

export interface HighPotTestConfig {
  voltage: number;
  duration: number;
  currentLimit: number;
  rampTime: number;
  safetyChecks: string[];
}

export interface HighPotTestResult {
  testId: string;
  voltage: number;
  current: number;
  duration: number;
  result: 'pass' | 'fail' | 'error';
  timestamp: string;
  operatorId: string;
  equipmentId: string;
  safetyChecks: boolean[];
  errorMessage?: string;
}

export interface EquipmentStatus {
  id: string;
  name: string;
  status: 'ready' | 'busy' | 'error' | 'calibration_required';
  lastCalibration: string;
  nextCalibration: string;
  voltageRange: { min: number; max: number };
  currentRange: { min: number; max: number };
  calibrationStatus: {
    isCalibrated: boolean;
    calibrationDate: string;
    nextCalibrationDate: string;
    calibrationCertificate: string;
  };
}

export interface SafetyCheck {
  id: string;
  description: string;
  required: boolean;
  completed: boolean;
  operatorId?: string;
  timestamp?: string;
}

export interface OperatorTraining {
  operatorId: string;
  trainingCompleted: boolean;
  certificationDate: string;
  expirationDate: string;
  certificationNumber: string;
}

class HighPotTestService {
  private baseUrl = '/api/v1/high-pot-test';

  /**
   * Get equipment status
   */
  async getEquipmentStatus(): Promise<EquipmentStatus> {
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
  async getTestConfig(panelType: string): Promise<HighPotTestConfig> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/test-config/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching test config:', error);
      throw new Error('Failed to fetch test configuration');
    }
  }

  /**
   * Validate operator training
   */
  async validateOperatorTraining(operatorId: string): Promise<OperatorTraining> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/operator-training/${operatorId}`);
      return response.data;
    } catch (error) {
      console.error('Error validating operator training:', error);
      throw new Error('Failed to validate operator training');
    }
  }

  /**
   * Start high pot test
   */
  async startTest(config: {
    panelId: string;
    panelType: string;
    operatorId: string;
    equipmentId: string;
    testConfig: HighPotTestConfig;
    safetyChecks: SafetyCheck[];
  }): Promise<{ testId: string; status: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/start-test`, {
        ...config,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error starting test:', error);
      throw new Error('Failed to start high pot test');
    }
  }

  /**
   * Stop high pot test (emergency stop)
   */
  async stopTest(testId: string, operatorId: string): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/stop-test`, {
        testId,
        operatorId,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error stopping test:', error);
      throw new Error('Failed to stop test');
    }
  }

  /**
   * Get test progress
   */
  async getTestProgress(testId: string): Promise<{
    progress: number;
    voltage: number;
    current: number;
    phase: 'ramp' | 'test' | 'complete';
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/test-progress/${testId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching test progress:', error);
      throw new Error('Failed to fetch test progress');
    }
  }

  /**
   * Complete test and get results
   */
  async completeTest(testId: string): Promise<HighPotTestResult> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/complete-test`, {
        testId,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error completing test:', error);
      throw new Error('Failed to complete test');
    }
  }

  /**
   * Save test result
   */
  async saveTestResult(result: HighPotTestResult): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/save-result`, result);
    } catch (error) {
      console.error('Error saving test result:', error);
      throw new Error('Failed to save test result');
    }
  }

  /**
   * Request equipment calibration
   */
  async requestCalibration(equipmentId: string, operatorId: string): Promise<{
    requestId: string;
    estimatedDate: string;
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
   * Get calibration history
   */
  async getCalibrationHistory(equipmentId: string): Promise<Array<{
    id: string;
    date: string;
    technician: string;
    results: any;
    certificate: string;
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/calibration-history/${equipmentId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching calibration history:', error);
      throw new Error('Failed to fetch calibration history');
    }
  }

  /**
   * Get safety check requirements
   */
  async getSafetyCheckRequirements(panelType: string): Promise<SafetyCheck[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/safety-checks/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching safety checks:', error);
      throw new Error('Failed to fetch safety check requirements');
    }
  }

  /**
   * Validate safety checks
   */
  async validateSafetyChecks(checks: SafetyCheck[]): Promise<{ valid: boolean; errors: string[] }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/validate-safety-checks`, {
        checks,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error validating safety checks:', error);
      throw new Error('Failed to validate safety checks');
    }
  }

  /**
   * Get test history for panel
   */
  async getTestHistory(panelId: string): Promise<HighPotTestResult[]> {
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
    averageVoltage: number;
    averageCurrent: number;
    failureReasons: Record<string, number>;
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
   * Get equipment maintenance schedule
   */
  async getMaintenanceSchedule(equipmentId: string): Promise<Array<{
    id: string;
    type: 'calibration' | 'maintenance' | 'repair';
    scheduledDate: string;
    description: string;
    status: 'scheduled' | 'completed' | 'overdue';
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
   * Report equipment issue
   */
  async reportEquipmentIssue(issue: {
    equipmentId: string;
    operatorId: string;
    issueType: 'malfunction' | 'safety' | 'calibration' | 'other';
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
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
}

export default new HighPotTestService();
