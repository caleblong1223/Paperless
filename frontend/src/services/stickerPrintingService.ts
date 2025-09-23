/**
 * Sticker Printing Service
 * Handles all sticker printing operations with Zebra ZT410 integration
 */

import apiClient from './apiClient';

export interface StickerTemplate {
  id: string;
  name: string;
  panelType: string;
  version: string;
  layout: {
    width: number;
    height: number;
    orientation: 'portrait' | 'landscape';
  };
  elements: Array<{
    id: string;
    type: 'text' | 'barcode' | 'qr_code' | 'image' | 'line' | 'rectangle';
    position: { x: number; y: number };
    size: { width: number; height: number };
    properties: any;
  }>;
}

export interface PrintJob {
  jobId: string;
  panelId: string;
  templateId: string;
  status: 'pending' | 'printing' | 'completed' | 'failed' | 'cancelled';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
  retryCount: number;
  maxRetries: number;
  printData: {
    panelInfo: {
      barcode: string;
      panelType: string;
      wattage: number;
      vmp: number;
      imp: number;
      testResults: any;
      qualityScore: number;
      inspectionDate: string;
      operatorId: string;
    };
    customFields?: Record<string, string>;
  };
}

export interface PrinterStatus {
  id: string;
  name: string;
  model: string;
  ipAddress: string;
  status: 'online' | 'offline' | 'error' | 'maintenance' | 'paper_out' | 'ribbon_out';
  lastSeen: string;
  printQueue: {
    pending: number;
    printing: number;
    completed: number;
    failed: number;
  };
  supplies: {
    paperLevel: 'high' | 'medium' | 'low' | 'empty';
    ribbonLevel: 'high' | 'medium' | 'low' | 'empty';
    estimatedRemaining: string;
  };
  capabilities: {
    maxWidth: number;
    maxHeight: number;
    supportedFormats: string[];
    barcodeTypes: string[];
  };
}

export interface PrintResult {
  jobId: string;
  status: 'success' | 'failed' | 'partial';
  printTime: number;
  qualityScore: number;
  verificationResult: {
    barcodeReadable: boolean;
    textLegible: boolean;
    alignment: 'good' | 'acceptable' | 'poor';
    overallQuality: 'excellent' | 'good' | 'acceptable' | 'poor';
  };
  errorDetails?: string;
  reprintRequired: boolean;
}

export interface BarcodeConfig {
  type: 'CODE128' | 'QR_CODE' | 'DATAMATRIX' | 'PDF417' | 'CODE39';
  data: string;
  size: { width: number; height: number };
  errorCorrection?: 'L' | 'M' | 'Q' | 'H';
}

export interface PrintQualityMetrics {
  jobId: string;
  printTime: number;
  qualityScore: number;
  barcodeReadability: number;
  textClarity: number;
  alignment: number;
  overallRating: 'excellent' | 'good' | 'acceptable' | 'poor';
  issues: string[];
  recommendations: string[];
}

class StickerPrintingService {
  private baseUrl = '/api/v1/sticker-printing';

  /**
   * Get printer status
   */
  async getPrinterStatus(): Promise<PrinterStatus> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/printer-status`);
      return response.data;
    } catch (error) {
      console.error('Error fetching printer status:', error);
      throw new Error('Failed to fetch printer status');
    }
  }

  /**
   * Get all available printers
   */
  async getAvailablePrinters(): Promise<PrinterStatus[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/printers`);
      return response.data;
    } catch (error) {
      console.error('Error fetching available printers:', error);
      throw new Error('Failed to fetch available printers');
    }
  }

  /**
   * Get sticker templates
   */
  async getStickerTemplates(): Promise<StickerTemplate[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/templates`);
      return response.data;
    } catch (error) {
      console.error('Error fetching sticker templates:', error);
      throw new Error('Failed to fetch sticker templates');
    }
  }

  /**
   * Get sticker template for panel type
   */
  async getStickerTemplate(panelType: string): Promise<StickerTemplate> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/templates/${panelType}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching sticker template:', error);
      throw new Error('Failed to fetch sticker template');
    }
  }

  /**
   * Create new sticker template
   */
  async createStickerTemplate(template: Omit<StickerTemplate, 'id'>): Promise<{ templateId: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/templates`, {
        ...template,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error creating sticker template:', error);
      throw new Error('Failed to create sticker template');
    }
  }

  /**
   * Update sticker template
   */
  async updateStickerTemplate(templateId: string, updates: Partial<StickerTemplate>): Promise<void> {
    try {
      await apiClient.put(`${this.baseUrl}/templates/${templateId}`, {
        ...updates,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error updating sticker template:', error);
      throw new Error('Failed to update sticker template');
    }
  }

  /**
   * Submit print job
   */
  async submitPrintJob(printJob: PrintJob): Promise<{ jobId: string; status: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/submit-job`, {
        ...printJob,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error submitting print job:', error);
      throw new Error('Failed to submit print job');
    }
  }

  /**
   * Get print job status
   */
  async getPrintJobStatus(jobId: string): Promise<{
    status: string;
    progress: number;
    estimatedCompletion: string;
    errorMessage?: string;
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/job-status/${jobId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching print job status:', error);
      throw new Error('Failed to fetch print job status');
    }
  }

  /**
   * Cancel print job
   */
  async cancelPrintJob(jobId: string, operatorId: string): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/cancel-job`, {
        jobId,
        operatorId,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error cancelling print job:', error);
      throw new Error('Failed to cancel print job');
    }
  }

  /**
   * Retry print job
   */
  async retryPrintJob(jobId: string, operatorId: string): Promise<{ newJobId: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/retry-job`, {
        jobId,
        operatorId,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error retrying print job:', error);
      throw new Error('Failed to retry print job');
    }
  }

  /**
   * Get print queue
   */
  async getPrintQueue(): Promise<PrintJob[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/print-queue`);
      return response.data;
    } catch (error) {
      console.error('Error fetching print queue:', error);
      throw new Error('Failed to fetch print queue');
    }
  }

  /**
   * Clear print queue
   */
  async clearPrintQueue(operatorId: string): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/clear-queue`, {
        operatorId,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error clearing print queue:', error);
      throw new Error('Failed to clear print queue');
    }
  }

  /**
   * Get print history
   */
  async getPrintHistory(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
    status?: string;
    operatorId?: string;
  }): Promise<PrintJob[]> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/print-history`, { params: filters });
      return response.data;
    } catch (error) {
      console.error('Error fetching print history:', error);
      throw new Error('Failed to fetch print history');
    }
  }

  /**
   * Generate barcode
   */
  async generateBarcode(config: BarcodeConfig): Promise<{ barcodeData: string; imageData: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/generate-barcode`, {
        ...config,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error generating barcode:', error);
      throw new Error('Failed to generate barcode');
    }
  }

  /**
   * Validate barcode
   */
  async validateBarcode(barcodeData: string): Promise<{
    valid: boolean;
    readable: boolean;
    format: string;
    data: string;
    quality: number;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/validate-barcode`, {
        barcodeData,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error validating barcode:', error);
      throw new Error('Failed to validate barcode');
    }
  }

  /**
   * Get print quality metrics
   */
  async getPrintQualityMetrics(jobId: string): Promise<PrintQualityMetrics> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/quality-metrics/${jobId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching print quality metrics:', error);
      throw new Error('Failed to fetch print quality metrics');
    }
  }

  /**
   * Analyze print quality
   */
  async analyzePrintQuality(imageData: string): Promise<{
    overallQuality: number;
    barcodeReadability: number;
    textClarity: number;
    alignment: number;
    issues: string[];
    recommendations: string[];
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/analyze-quality`, {
        imageData,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error analyzing print quality:', error);
      throw new Error('Failed to analyze print quality');
    }
  }

  /**
   * Get printer maintenance schedule
   */
  async getMaintenanceSchedule(printerId: string): Promise<Array<{
    id: string;
    type: 'cleaning' | 'calibration' | 'inspection' | 'repair' | 'supply_replacement';
    scheduledDate: string;
    description: string;
    status: 'scheduled' | 'completed' | 'overdue';
    estimatedDuration: number;
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/maintenance-schedule/${printerId}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching maintenance schedule:', error);
      throw new Error('Failed to fetch maintenance schedule');
    }
  }

  /**
   * Report printer issue
   */
  async reportPrinterIssue(issue: {
    printerId: string;
    operatorId: string;
    issueType: 'paper_jam' | 'ribbon_issue' | 'connectivity' | 'quality' | 'other';
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    images?: string[];
  }): Promise<{ issueId: string; estimatedResolution: string }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/report-issue`, {
        ...issue,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error reporting printer issue:', error);
      throw new Error('Failed to report printer issue');
    }
  }

  /**
   * Get print statistics
   */
  async getPrintStatistics(timeRange: string = '24h'): Promise<{
    totalPrints: number;
    successRate: number;
    averagePrintTime: number;
    qualityMetrics: {
      averageQuality: number;
      barcodeReadability: number;
      textClarity: number;
    };
    commonIssues: Array<{
      issue: string;
      frequency: number;
      percentage: number;
    }>;
    trends: {
      daily: Array<{ date: string; prints: number; successRate: number }>;
      weekly: Array<{ week: string; prints: number; successRate: number }>;
    };
  }> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/statistics?timeRange=${timeRange}`);
      return response.data;
    } catch (error) {
      console.error('Error fetching print statistics:', error);
      throw new Error('Failed to fetch print statistics');
    }
  }

  /**
   * Export print data
   */
  async exportPrintData(filters: {
    dateFrom?: string;
    dateTo?: string;
    panelType?: string;
    format: 'csv' | 'pdf' | 'excel';
  }): Promise<Blob> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/export-data`, filters, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error('Error exporting print data:', error);
      throw new Error('Failed to export print data');
    }
  }

  /**
   * Test printer connection
   */
  async testPrinterConnection(printerId: string): Promise<{
    connected: boolean;
    responseTime: number;
    status: string;
    errorMessage?: string;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/test-connection`, {
        printerId,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error testing printer connection:', error);
      throw new Error('Failed to test printer connection');
    }
  }

  /**
   * Calibrate printer
   */
  async calibratePrinter(printerId: string, operatorId: string): Promise<{
    calibrationId: string;
    status: string;
    estimatedCompletion: string;
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/calibrate`, {
        printerId,
        operatorId,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error calibrating printer:', error);
      throw new Error('Failed to calibrate printer');
    }
  }

  /**
   * Get printer alerts
   */
  async getPrinterAlerts(): Promise<Array<{
    id: string;
    type: 'supply_low' | 'maintenance_due' | 'error' | 'offline';
    severity: 'low' | 'medium' | 'high' | 'critical';
    message: string;
    timestamp: string;
    acknowledged: boolean;
    printerId: string;
  }>> {
    try {
      const response = await apiClient.get(`${this.baseUrl}/alerts`);
      return response.data;
    } catch (error) {
      console.error('Error fetching printer alerts:', error);
      throw new Error('Failed to fetch printer alerts');
    }
  }

  /**
   * Acknowledge printer alert
   */
  async acknowledgePrinterAlert(alertId: string, operatorId: string): Promise<void> {
    try {
      await apiClient.post(`${this.baseUrl}/alerts/${alertId}/acknowledge`, {
        operatorId,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error acknowledging printer alert:', error);
      throw new Error('Failed to acknowledge printer alert');
    }
  }

  /**
   * Preview sticker
   */
  async previewSticker(templateId: string, data: any): Promise<{
    previewData: string;
    dimensions: { width: number; height: number };
    elements: any[];
  }> {
    try {
      const response = await apiClient.post(`${this.baseUrl}/preview`, {
        templateId,
        data,
        timestamp: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      console.error('Error generating sticker preview:', error);
      throw new Error('Failed to generate sticker preview');
    }
  }
}

export default new StickerPrintingService();
