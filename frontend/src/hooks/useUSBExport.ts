/**
 * USB Export Custom Hook
 * React hook for USB export operations
 */

import { useState, useEffect, useCallback } from 'react';
import usbExportService from '../services/usbExportService';
import type { 
  USBDevice, 
  ExportOptions, 
  ExportResult,
  ExportHistoryItem 
} from '../services/usbExportService';

export interface UseUSBExportReturn {
  // State
  devices: USBDevice[];
  exportHistory: ExportHistoryItem[];
  isLoading: boolean;
  isDetecting: boolean;
  isExporting: boolean;
  error: string | null;
  success: string | null;

  // Actions
  detectDevices: () => Promise<void>;
  exportToUSB: (options: ExportOptions) => Promise<ExportResult>;
  loadExportHistory: () => Promise<void>;
  deleteExport: (fileName: string) => Promise<void>;
  cleanupOldExports: (maxAge?: number) => Promise<void>;
  clearMessages: () => void;

  // Utilities
  formatFileSize: (bytes: number) => string;
  formatDate: (dateString: string) => string;
  validateOptions: (options: Partial<ExportOptions>) => { valid: boolean; errors: string[] };
  getDefaultDateRange: () => { from: string; to: string };
  estimateFileSize: (exportType: string, recordCount: number, format: string) => number;
}

export function useUSBExport(): UseUSBExportReturn {
  // State
  const [devices, setDevices] = useState<USBDevice[]>([]);
  const [exportHistory, setExportHistory] = useState<ExportHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Detect USB devices
  const detectDevices = useCallback(async () => {
    try {
      setIsDetecting(true);
      setError(null);
      
      const detectedDevices = await usbExportService.detectDevices();
      setDevices(detectedDevices);
      
      if (detectedDevices.length === 0) {
        setError('No USB devices detected. Please connect a USB device and try again.');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to detect USB devices';
      setError(errorMessage);
      console.error('Failed to detect USB devices:', err);
    } finally {
      setIsDetecting(false);
    }
  }, []);

  // Export data to USB
  const exportToUSB = useCallback(async (options: ExportOptions): Promise<ExportResult> => {
    try {
      setIsExporting(true);
      setError(null);
      setSuccess(null);

      // Validate options
      const validation = usbExportService.validateExportOptions(options);
      if (!validation.valid) {
        throw new Error(`Invalid export options: ${validation.errors.join(', ')}`);
      }

      const result = await usbExportService.exportToUSB(options);
      
      setSuccess(`Data exported successfully to ${result.fileName}`);
      
      // Refresh export history
      await loadExportHistory();
      
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Export failed';
      setError(errorMessage);
      console.error('Export failed:', err);
      throw err;
    } finally {
      setIsExporting(false);
    }
  }, []);

  // Load export history
  const loadExportHistory = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const history = await usbExportService.getExportHistory();
      setExportHistory(history.exports);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load export history';
      setError(errorMessage);
      console.error('Failed to load export history:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Delete export file
  const deleteExport = useCallback(async (fileName: string) => {
    try {
      setError(null);
      
      await usbExportService.deleteExport(fileName);
      
      setSuccess(`Export file ${fileName} deleted successfully`);
      
      // Refresh export history
      await loadExportHistory();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete export';
      setError(errorMessage);
      console.error('Failed to delete export:', err);
    }
  }, [loadExportHistory]);

  // Clean up old exports
  const cleanupOldExports = useCallback(async (maxAge?: number) => {
    try {
      setError(null);
      
      await usbExportService.cleanupOldExports(maxAge);
      
      setSuccess('Old export files cleaned up successfully');
      
      // Refresh export history
      await loadExportHistory();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to cleanup exports';
      setError(errorMessage);
      console.error('Failed to cleanup exports:', err);
    }
  }, [loadExportHistory]);

  // Clear messages
  const clearMessages = useCallback(() => {
    setError(null);
    setSuccess(null);
  }, []);

  // Utility functions
  const formatFileSize = useCallback((bytes: number) => {
    return usbExportService.formatFileSize(bytes);
  }, []);

  const formatDate = useCallback((dateString: string) => {
    return usbExportService.formatDate(dateString);
  }, []);

  const validateOptions = useCallback((options: Partial<ExportOptions>) => {
    return usbExportService.validateExportOptions(options);
  }, []);

  const getDefaultDateRange = useCallback(() => {
    return usbExportService.getDefaultDateRange();
  }, []);

  const estimateFileSize = useCallback((exportType: string, recordCount: number, format: string) => {
    return usbExportService.estimateFileSize(exportType, recordCount, format);
  }, []);

  // Load initial data
  useEffect(() => {
    detectDevices();
    loadExportHistory();
  }, [detectDevices, loadExportHistory]);

  // Auto-refresh devices every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      detectDevices();
    }, 30000);

    return () => clearInterval(interval);
  }, [detectDevices]);

  // Clear error after 10 seconds
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 10000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Clear success after 5 seconds
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  return {
    // State
    devices,
    exportHistory,
    isLoading,
    isDetecting,
    isExporting,
    error,
    success,

    // Actions
    detectDevices,
    exportToUSB,
    loadExportHistory,
    deleteExport,
    cleanupOldExports,
    clearMessages,

    // Utilities
    formatFileSize,
    formatDate,
    validateOptions,
    getDefaultDateRange,
    estimateFileSize
  };
}
