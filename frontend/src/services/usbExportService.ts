/**
 * USB Export Service (Frontend)
 * Service for handling USB export operations from the frontend
 */

export interface USBDevice {
  path: string;
  name: string;
  totalSpace: number;
  freeSpace: number;
  mountPoint: string;
  available: boolean;
}

export interface ExportFormat {
  id: string;
  name: string;
  description: string;
  extension: string;
  mimeType: string;
  supportsCompression: boolean;
}

export interface ExportType {
  id: string;
  name: string;
  description: string;
}

export interface ExportOptions {
  devicePath: string;
  exportType: string;
  format: string;
  dateRange?: {
    from: string;
    to: string;
  };
  includeMetadata?: boolean;
  compression?: boolean;
}

export interface ExportResult {
  success: boolean;
  filePath: string;
  fileName: string;
  fileSize: number;
  recordCount: number;
  exportType: string;
  format: string;
  timestamp: string;
}

export interface ExportHistoryItem {
  fileName: string;
  filePath: string;
  fileSize: number;
  created: string;
  modified: string;
}

class USBExportService {
  private baseUrl = '/api/v1/usb-export';
  
  private getAuthHeaders() {
    const token = localStorage.getItem('token');
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
  }

  /**
   * Detect available USB devices
   */
  async detectDevices(): Promise<USBDevice[]> {
    const response = await fetch(`${this.baseUrl}/devices`, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to detect USB devices: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data.devices;
  }

  /**
   * Get supported export formats and types
   */
  async getExportOptions(): Promise<{
    formats: { [key: string]: ExportFormat };
    types: { [key: string]: ExportType };
  }> {
    const response = await fetch(`${this.baseUrl}/formats`, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to get export options: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Export data to USB device
   */
  async exportToUSB(options: ExportOptions): Promise<ExportResult> {
    const response = await fetch(`${this.baseUrl}/export`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(options)
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to export to USB: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Preview export data
   */
  async previewExport(exportType: string, dateRange?: { from: string; to: string }): Promise<{
    type: string;
    recordCount: number;
    sampleData: any[];
    metadata: any;
  }> {
    const response = await fetch(`${this.baseUrl}/preview`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({ exportType, dateRange })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to preview export: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Get export history
   */
  async getExportHistory(limit = 50, offset = 0): Promise<{
    exports: ExportHistoryItem[];
    pagination: {
      total: number;
      limit: number;
      offset: number;
      hasMore: boolean;
    };
  }> {
    const params = new URLSearchParams();
    params.append('limit', limit.toString());
    params.append('offset', offset.toString());

    const response = await fetch(`${this.baseUrl}/history?${params.toString()}`, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to get export history: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Delete export file
   */
  async deleteExport(fileName: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/history/${fileName}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to delete export: ${response.statusText}`);
    }
  }

  /**
   * Clean up old exports
   */
  async cleanupOldExports(maxAge?: number): Promise<void> {
    const response = await fetch(`${this.baseUrl}/cleanup`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({ maxAge })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to cleanup exports: ${response.statusText}`);
    }
  }

  /**
   * Get service health status
   */
  async getHealthStatus(): Promise<{
    healthy: boolean;
    serviceStatus: string;
    availableDevices: number;
    exportHistory: number;
    supportedFormats: string[];
    supportedTypes: string[];
  }> {
    const response = await fetch(`${this.baseUrl}/health`, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to get health status: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Format file size for display
   */
  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Format date for display
   */
  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Validate export options
   */
  validateExportOptions(options: Partial<ExportOptions>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!options.devicePath) {
      errors.push('Device path is required');
    }

    if (!options.exportType) {
      errors.push('Export type is required');
    }

    if (!options.format) {
      errors.push('Export format is required');
    }

    if (options.dateRange) {
      if (options.dateRange.from && options.dateRange.to) {
        const fromDate = new Date(options.dateRange.from);
        const toDate = new Date(options.dateRange.to);
        
        if (fromDate > toDate) {
          errors.push('From date must be before to date');
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Get default date range (last 7 days)
   */
  getDefaultDateRange(): { from: string; to: string } {
    const today = new Date();
    const lastWeek = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    return {
      from: lastWeek.toISOString().split('T')[0],
      to: today.toISOString().split('T')[0]
    };
  }

  /**
   * Get export type icon
   */
  getExportTypeIcon(typeId: string): string {
    const iconMap: { [key: string]: string } = {
      panels: 'device-phone-mobile',
      operations: 'clock',
      inspections: 'check-circle',
      sync_queue: 'cloud-arrow-up',
      station_stats: 'chart-bar',
      all_data: 'information-circle'
    };
    
    return iconMap[typeId] || 'document-text';
  }

  /**
   * Get format icon
   */
  getFormatIcon(formatId: string): string {
    const iconMap: { [key: string]: string } = {
      csv: 'table-cells',
      json: 'code-bracket',
      sql: 'database',
      xlsx: 'document-text'
    };
    
    return iconMap[formatId] || 'document-text';
  }

  /**
   * Estimate export file size
   */
  estimateFileSize(exportType: string, recordCount: number, format: string): number {
    // Rough estimates based on typical data sizes
    const baseSizes: { [key: string]: number } = {
      panels: 200,      // bytes per panel record
      operations: 150,   // bytes per operation record
      inspections: 300,  // bytes per inspection record
      station_stats: 1000, // bytes for stats data
      sync_queue: 200,   // bytes per sync record
      all_data: 1000    // bytes per combined record
    };

    const formatMultipliers: { [key: string]: number } = {
      csv: 1.0,
      json: 1.5,
      sql: 1.2,
      xlsx: 1.3
    };

    const baseSize = baseSizes[exportType] || 200;
    const multiplier = formatMultipliers[format] || 1.0;
    
    return Math.round(baseSize * recordCount * multiplier);
  }
}

// Create singleton instance
const usbExportService = new USBExportService();

export default usbExportService;
