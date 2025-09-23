/**
 * Station 3 Custom Hook
 * React hook for Station 3 junction box operations
 */

import { useState, useEffect, useCallback } from 'react';
import station3Service, { 
  Station3Panel, 
  Station3Stats, 
  Station3SyncStatus,
  Station3Config 
} from '../services/station3Service';
import { useNetworkStatus } from './useNetworkStatus';
import { useAuth } from '../contexts/AuthContext';

export interface UseStation3Return {
  // State
  currentPanel: Station3Panel | null;
  stationConfig: Station3Config | null;
  stationStats: Station3Stats | null;
  syncStatus: Station3SyncStatus | null;
  isLoading: boolean;
  isProcessing: boolean;
  error: string | null;
  lastAction: string | null;

  // Actions
  scanBarcode: (barcode: string, line?: number) => Promise<void>;
  recordOperation: (operationType: string, result: 'pass' | 'fail', data?: any) => Promise<void>;
  submitInspection: (criteria: any, result: 'pass' | 'fail', notes?: string) => Promise<void>;
  loadCurrentPanel: () => Promise<void>;
  loadStationStats: () => Promise<void>;
  loadSyncStatus: () => Promise<void>;
  refreshData: () => Promise<void>;

  // Utilities
  validateBarcode: (barcode: string) => { valid: boolean; error?: string };
  extractPanelInfo: (barcode: string) => any;
  getOperationTypes: () => any[];
}

export function useStation3(stationId: number = 3): UseStation3Return {
  const { user } = useAuth();
  const { isOnline } = useNetworkStatus();
  
  // State
  const [currentPanel, setCurrentPanel] = useState<Station3Panel | null>(null);
  const [stationConfig, setStationConfig] = useState<Station3Config | null>(null);
  const [stationStats, setStationStats] = useState<Station3Stats | null>(null);
  const [syncStatus, setSyncStatus] = useState<Station3SyncStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);

  // Load current panel from queue
  const loadCurrentPanel = useCallback(async () => {
    try {
      setError(null);
      const queueData = await station3Service.getQueue('pending', 1);
      
      if (queueData.panels && queueData.panels.length > 0) {
        setCurrentPanel(queueData.panels[0]);
      } else {
        setCurrentPanel(null);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load current panel';
      setError(errorMessage);
      console.error('Failed to load current panel:', err);
    }
  }, []);

  // Load station configuration
  const loadStationConfig = useCallback(async () => {
    try {
      const config = await station3Service.getConfig();
      setStationConfig(config);
    } catch (err) {
      console.error('Failed to load station config:', err);
    }
  }, []);

  // Load station statistics
  const loadStationStats = useCallback(async () => {
    try {
      const stats = await station3Service.getStatistics('today', 1);
      setStationStats(stats);
    } catch (err) {
      console.error('Failed to load station stats:', err);
    }
  }, []);

  // Load sync status
  const loadSyncStatus = useCallback(async () => {
    try {
      const sync = await station3Service.getSyncStatus();
      setSyncStatus(sync);
    } catch (err) {
      console.error('Failed to load sync status:', err);
    }
  }, []);

  // Scan barcode and initialize panel
  const scanBarcode = useCallback(async (barcode: string, line?: number) => {
    if (!barcode.trim()) {
      setError('Barcode is required');
      return;
    }

    const validation = station3Service.validateBarcode(barcode);
    if (!validation.valid) {
      setError(validation.error || 'Invalid barcode format');
      return;
    }

    try {
      setIsProcessing(true);
      setError(null);
      
      const result = await station3Service.scanBarcode(barcode, line);
      setCurrentPanel(result.panel);
      setLastAction(`Panel scanned: ${result.panel.barcode}`);
      
      // Load updated stats
      await loadStationStats();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to scan barcode';
      setError(errorMessage);
      console.error('Failed to scan barcode:', err);
    } finally {
      setIsProcessing(false);
    }
  }, [loadStationStats]);

  // Record Station 3 operation
  const recordOperation = useCallback(async (
    operationType: string, 
    result: 'pass' | 'fail', 
    data?: any
  ) => {
    if (!currentPanel) {
      setError('No current panel to record operation for');
      return;
    }

    try {
      setIsProcessing(true);
      setError(null);
      
      const operationResult = await station3Service.recordOperation(
        currentPanel.id,
        operationType,
        result,
        data,
        user?.id
      );

      setLastAction(`Operation recorded: ${operationType} - ${operationResult.result.toUpperCase()}`);

      // Update current panel with new operation
      setCurrentPanel(prev => prev ? {
        ...prev,
        operations: [...prev.operations, {
          id: operationResult.operationId,
          panelId: prev.id,
          operationType,
          result: operationResult.result as 'pass' | 'fail',
          operationData: data,
          timestamp: new Date().toISOString(),
          operatorId: user?.id || 'system'
        }],
        currentStep: prev.currentStep + 1
      } : null);

      // Load updated stats
      await loadStationStats();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to record operation';
      setError(errorMessage);
      console.error('Failed to record operation:', err);
    } finally {
      setIsProcessing(false);
    }
  }, [currentPanel, user, loadStationStats]);

  // Submit complete inspection
  const submitInspection = useCallback(async (
    criteria: any, 
    result: 'pass' | 'fail', 
    notes?: string
  ) => {
    if (!currentPanel) {
      setError('No current panel to submit inspection for');
      return;
    }

    try {
      setIsProcessing(true);
      setError(null);
      
      const inspectionResult = await station3Service.submitInspection(
        currentPanel.id,
        criteria,
        result,
        notes,
        currentPanel.lineNumber
      );

      setLastAction(
        `Inspection completed: ${inspectionResult.result.toUpperCase()} - ${inspectionResult.nextStation}`
      );

      // Clear current panel
      setCurrentPanel(null);
      
      // Load next panel and updated stats
      await Promise.all([
        loadCurrentPanel(),
        loadStationStats(),
        loadSyncStatus()
      ]);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to submit inspection';
      setError(errorMessage);
      console.error('Failed to submit inspection:', err);
    } finally {
      setIsProcessing(false);
    }
  }, [currentPanel, loadCurrentPanel, loadStationStats, loadSyncStatus]);

  // Refresh all data
  const refreshData = useCallback(async () => {
    setIsLoading(true);
    try {
      await Promise.all([
        loadCurrentPanel(),
        loadStationConfig(),
        loadStationStats(),
        loadSyncStatus()
      ]);
    } catch (err) {
      console.error('Failed to refresh data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [loadCurrentPanel, loadStationConfig, loadStationStats, loadSyncStatus]);

  // Utility functions
  const validateBarcode = useCallback((barcode: string) => {
    return station3Service.validateBarcode(barcode);
  }, []);

  const extractPanelInfo = useCallback((barcode: string) => {
    return station3Service.extractPanelInfo(barcode);
  }, []);

  const getOperationTypes = useCallback(() => {
    return station3Service.getOperationTypes();
  }, []);

  // Load initial data
  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Auto-refresh data every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      loadCurrentPanel();
      loadStationStats();
      loadSyncStatus();
    }, 30000);

    return () => clearInterval(interval);
  }, [loadCurrentPanel, loadStationStats, loadSyncStatus]);

  // Clear error after 5 seconds
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Clear last action after 10 seconds
  useEffect(() => {
    if (lastAction) {
      const timer = setTimeout(() => setLastAction(null), 10000);
      return () => clearTimeout(timer);
    }
  }, [lastAction]);

  return {
    // State
    currentPanel,
    stationConfig,
    stationStats,
    syncStatus,
    isLoading,
    isProcessing,
    error,
    lastAction,

    // Actions
    scanBarcode,
    recordOperation,
    submitInspection,
    loadCurrentPanel,
    loadStationStats,
    loadSyncStatus,
    refreshData,

    // Utilities
    validateBarcode,
    extractPanelInfo,
    getOperationTypes
  };
}
