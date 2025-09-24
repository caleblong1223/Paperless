/**
 * useStation4 Custom Hook
 * Manages state and operations for Station 4 - Performance & Final Inspection
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import station4Service from '../services/station4Service';
import workflowCompletionService from '../services/workflowCompletionService';
import station4OfflineService from '../services/station4OfflineService';
const logger = {
  info: (...args: any[]) => console.log('[Station4]', ...args),
  warn: (...args: any[]) => console.warn('[Station4]', ...args),
  error: (...args: any[]) => console.error('[Station4]', ...args),
};

export interface PanelData {
  id: string;
  barcode: string;
  panelType: string;
  lineNumber: number;
  manufacturingOrderId?: string;
  status: string;
  createdAt: string;
  orderNumber?: string;
  priority?: string;
}

export interface PerformanceData {
  id?: string;
  panelId: string;
  wattage: number;
  vmp: number;
  imp: number;
  timestamp: string;
  notes?: string;
  operatorId: string;
  stationId: number;
}

export interface TestResult {
  id?: string;
  panelId: string;
  stationId: number;
  testName: string;
  result: 'pass' | 'fail';
  testParameters: any;
  timestamp: string;
  operatorId: string;
  notes?: string;
}

export interface QualityInspection {
  id?: string;
  panelId: string;
  stationId: number;
  inspectionType: string;
  score: number;
  details: any;
  timestamp: string;
  operatorId: string;
  notes?: string;
}

export interface PrintJob {
  id?: string;
  panelId: string;
  stationId: number;
  printerId: string;
  templateId: string;
  printData: any;
  status: 'pending' | 'completed' | 'failed';
  createdAt: string;
  completedAt?: string;
  operatorId: string;
}

export interface WorkflowStatus {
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
}

export interface Station4Data {
  panel: PanelData | null;
  performanceData: PerformanceData | null;
  testResults: TestResult[];
  qualityInspections: QualityInspection[];
  printJob: PrintJob | null;
  workflowStatus: WorkflowStatus;
}

export interface Station4State {
  // Data
  data: Station4Data;
  
  // Loading states
  isLoadingPanel: boolean;
  isSavingPerformance: boolean;
  isRunningTest: boolean;
  isSavingQuality: boolean;
  isPrinting: boolean;
  isCompletingWorkflow: boolean;
  
  // Error states
  error: string | null;
  
  // UI states
  isOffline: boolean;
  lastSyncTime: string | null;
}

export interface Station4Actions {
  // Data operations
  loadCurrentPanel: (panelId: string) => Promise<void>;
  savePerformanceData: (data: PerformanceData) => Promise<void>;
  performHighPotTest: (data: any) => Promise<void>;
  performELTest: (data: any) => Promise<void>;
  saveQualityInspection: (data: QualityInspection) => Promise<void>;
  printSticker: (data: any) => Promise<void>;
  completeWorkflow: (data: any) => Promise<void>;
  
  // Utility operations
  validateData: (data: any) => Promise<any>;
  getWorkflowStatus: (panelId: string) => Promise<WorkflowStatus>;
  clearError: () => void;
  retryOperation: () => Promise<void>;
  
  // Offline operations
  syncOfflineData: () => Promise<void>;
  getOfflineStatus: () => Promise<any>;
}

export type UseStation4Return = Station4State & Station4Actions;

const initialState: Station4State = {
  data: {
    panel: null,
    performanceData: null,
    testResults: [],
    qualityInspections: [],
    printJob: null,
    workflowStatus: {
      steps: {
        performanceData: false,
        highPotTest: false,
        elTest: false,
        qualityInspection: false,
        stickerPrint: false
      },
      completedSteps: 0,
      totalSteps: 5,
      completionPercentage: 0,
      canComplete: false,
      status: 'in_progress'
    }
  },
  isLoadingPanel: false,
  isSavingPerformance: false,
  isRunningTest: false,
  isSavingQuality: false,
  isPrinting: false,
  isCompletingWorkflow: false,
  error: null,
  isOffline: false,
  lastSyncTime: null
};

export function useStation4(stationId: number): UseStation4Return {
  const { user } = useAuth();
  const [state, setState] = useState<Station4State>(initialState);
  const retryCountRef = useRef(0);
  const maxRetries = 3;

  // Update loading state
  const setLoading = useCallback((key: keyof Station4State, value: boolean) => {
    setState(prev => ({ ...prev, [key]: value }));
  }, []);

  // Update error state
  const setError = useCallback((error: string | null) => {
    setState(prev => ({ ...prev, error }));
  }, []);

  // Clear error
  const clearError = useCallback(() => {
    setError(null);
    retryCountRef.current = 0;
  }, [setError]);

  // Handle API errors with retry logic
  const handleApiError = useCallback(async (error: any, operation: () => Promise<void>) => {
    logger.error('Station 4 API Error', { error: error.message, retryCount: retryCountRef.current });
    
    if (retryCountRef.current < maxRetries) {
      retryCountRef.current++;
      logger.info(`Retrying operation (attempt ${retryCountRef.current}/${maxRetries})`);
      
      // Wait before retry (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, Math.pow(2, retryCountRef.current) * 1000));
      
      try {
        await operation();
        retryCountRef.current = 0; // Reset on success
      } catch (retryError) {
        await handleApiError(retryError, operation);
      }
    } else {
      setError(error.message || 'An unexpected error occurred');
      retryCountRef.current = 0;
    }
  }, [setError]);

  // Load current panel data
  const loadCurrentPanel = useCallback(async (panelId: string) => {
    if (!panelId || !user?.id) return;

    setLoading('isLoadingPanel', true);
    clearError();

    try {
      const panelData = await station4Service.getPanelData(panelId, user.id);
      
      setState(prev => ({
        ...prev,
        data: {
          ...prev.data,
          panel: panelData.panel,
          performanceData: panelData.performanceData,
          testResults: panelData.testResults || [],
          qualityInspections: panelData.qualityInspections || [],
          printJob: panelData.printJob,
          workflowStatus: panelData.workflowStatus
        },
        lastSyncTime: new Date().toISOString()
      }));

      logger.info('Panel data loaded successfully', { panelId, stationId });
    } catch (error) {
      await handleApiError(error, () => loadCurrentPanel(panelId));
    } finally {
      setLoading('isLoadingPanel', false);
    }
  }, [user?.id, stationId, setLoading, clearError, handleApiError]);

  // Save performance data
  const savePerformanceData = useCallback(async (data: PerformanceData) => {
    if (!user?.id) return;

    setLoading('isSavingPerformance', true);
    clearError();

    try {
      const result = await station4Service.savePerformanceData({
        ...data,
        operatorId: user.id
      });

      setState(prev => ({
        ...prev,
        data: {
          ...prev.data,
          performanceData: result
        }
      }));

      // Reload panel data to get updated workflow status
      if (prev.data.panel?.barcode) {
        await loadCurrentPanel(prev.data.panel.barcode);
      }

      logger.info('Performance data saved successfully', { panelId: data.panelId });
    } catch (error) {
      await handleApiError(error, () => savePerformanceData(data));
    } finally {
      setLoading('isSavingPerformance', false);
    }
  }, [user?.id, loadCurrentPanel, setLoading, clearError, handleApiError]);

  // Perform high pot test
  const performHighPotTest = useCallback(async (data: any) => {
    if (!user?.id) return;

    setLoading('isRunningTest', true);
    clearError();

    try {
      const result = await station4Service.performHighPotTest({
        ...data,
        operatorId: user.id
      });

      setState(prev => ({
        ...prev,
        data: {
          ...prev.data,
          testResults: [...prev.data.testResults, result]
        }
      }));

      // Reload panel data to get updated workflow status
      if (prev.data.panel?.barcode) {
        await loadCurrentPanel(prev.data.panel.barcode);
      }

      logger.info('High pot test completed successfully', { panelId: data.panelId });
    } catch (error) {
      await handleApiError(error, () => performHighPotTest(data));
    } finally {
      setLoading('isRunningTest', false);
    }
  }, [user?.id, loadCurrentPanel, setLoading, clearError, handleApiError]);

  // Perform EL test
  const performELTest = useCallback(async (data: any) => {
    if (!user?.id) return;

    setLoading('isRunningTest', true);
    clearError();

    try {
      const result = await station4Service.performELTest({
        ...data,
        operatorId: user.id
      });

      setState(prev => ({
        ...prev,
        data: {
          ...prev.data,
          testResults: [...prev.data.testResults, result]
        }
      }));

      // Reload panel data to get updated workflow status
      if (prev.data.panel?.barcode) {
        await loadCurrentPanel(prev.data.panel.barcode);
      }

      logger.info('EL test completed successfully', { panelId: data.panelId });
    } catch (error) {
      await handleApiError(error, () => performELTest(data));
    } finally {
      setLoading('isRunningTest', false);
    }
  }, [user?.id, loadCurrentPanel, setLoading, clearError, handleApiError]);

  // Save quality inspection
  const saveQualityInspection = useCallback(async (data: QualityInspection) => {
    if (!user?.id) return;

    setLoading('isSavingQuality', true);
    clearError();

    try {
      const result = await station4Service.saveQualityInspection({
        ...data,
        operatorId: user.id
      });

      setState(prev => ({
        ...prev,
        data: {
          ...prev.data,
          qualityInspections: [...prev.data.qualityInspections, result]
        }
      }));

      // Reload panel data to get updated workflow status
      if (prev.data.panel?.barcode) {
        await loadCurrentPanel(prev.data.panel.barcode);
      }

      logger.info('Quality inspection saved successfully', { panelId: data.panelId });
    } catch (error) {
      await handleApiError(error, () => saveQualityInspection(data));
    } finally {
      setLoading('isSavingQuality', false);
    }
  }, [user?.id, loadCurrentPanel, setLoading, clearError, handleApiError]);

  // Print sticker
  const printSticker = useCallback(async (data: any) => {
    if (!user?.id) return;

    setLoading('isPrinting', true);
    clearError();

    try {
      const result = await station4Service.printSticker({
        ...data,
        operatorId: user.id
      });

      setState(prev => ({
        ...prev,
        data: {
          ...prev.data,
          printJob: result
        }
      }));

      // Reload panel data to get updated workflow status
      if (prev.data.panel?.barcode) {
        await loadCurrentPanel(prev.data.panel.barcode);
      }

      logger.info('Sticker printed successfully', { panelId: data.panelId });
    } catch (error) {
      await handleApiError(error, () => printSticker(data));
    } finally {
      setLoading('isPrinting', false);
    }
  }, [user?.id, loadCurrentPanel, setLoading, clearError, handleApiError]);

  // Complete workflow
  const completeWorkflow = useCallback(async (data: any) => {
    if (!user?.id) return;

    setLoading('isCompletingWorkflow', true);
    clearError();

    try {
      const result = await workflowCompletionService.completeWorkflow({
        ...data,
        operatorId: user.id,
        stationId
      });

      logger.info('Workflow completed successfully', { 
        panelId: data.panelId,
        workflowId: result.workflowId 
      });

      // Reload panel data to get updated status
      if (prev.data.panel?.barcode) {
        await loadCurrentPanel(prev.data.panel.barcode);
      }

      return result;
    } catch (error) {
      await handleApiError(error, () => completeWorkflow(data));
      throw error;
    } finally {
      setLoading('isCompletingWorkflow', false);
    }
  }, [user?.id, stationId, loadCurrentPanel, setLoading, clearError, handleApiError]);

  // Validate data
  const validateData = useCallback(async (data: any) => {
    try {
      return await workflowCompletionService.validateData(data);
    } catch (error) {
      logger.error('Data validation error', { error: error.message });
      throw error;
    }
  }, []);

  // Get workflow status
  const getWorkflowStatus = useCallback(async (panelId: string) => {
    try {
      return await station4Service.getWorkflowStatus(panelId);
    } catch (error) {
      logger.error('Error getting workflow status', { error: error.message, panelId });
      throw error;
    }
  }, []);

  // Retry last failed operation
  const retryOperation = useCallback(async () => {
    clearError();
    // This would need to be implemented based on the last failed operation
    // For now, we'll just clear the error and let the user retry manually
  }, [clearError]);

  // Sync offline data
  const syncOfflineData = useCallback(async () => {
    try {
      const result = await station4OfflineService.syncPendingOperations();
      
      setState(prev => ({
        ...prev,
        lastSyncTime: new Date().toISOString(),
        isOffline: !navigator.onLine
      }));
      
      logger.info('Offline data synced successfully', { 
        synced: result.synced, 
        failed: result.failed 
      });
      
      if (result.failed > 0) {
        setError(`${result.failed} operations failed to sync`);
      }
    } catch (error) {
      logger.error('Error syncing offline data', { error: error.message });
      setError('Failed to sync offline data');
    }
  }, [setError]);

  // Get offline status
  const getOfflineStatus = useCallback(async () => {
    try {
      return await station4OfflineService.getOfflineStatus();
    } catch (error) {
      logger.error('Error getting offline status', { error: error.message });
      return {
        isOnline: false,
        lastSyncTime: null,
        pendingOperations: 0,
        storageSize: 0
      };
    }
  }, []);

  // Initialize offline service and check online/offline status
  useEffect(() => {
    const initializeOfflineService = async () => {
      try {
        await station4OfflineService.initialize();
      } catch (error) {
        logger.error('Error initializing offline service', { error: error.message });
      }
    };

    initializeOfflineService();

    const handleOnline = () => {
      setState(prev => ({ ...prev, isOffline: false }));
      logger.info('Connection restored');
    };

    const handleOffline = () => {
      setState(prev => ({ ...prev, isOffline: true }));
      logger.warn('Connection lost - operating in offline mode');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Set initial status
    setState(prev => ({ ...prev, isOffline: !navigator.onLine }));

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      station4OfflineService.destroy();
    };
  }, []);

  return {
    // State
    ...state,
    
    // Actions
    loadCurrentPanel,
    savePerformanceData,
    performHighPotTest,
    performELTest,
    saveQualityInspection,
    printSticker,
    completeWorkflow,
    validateData,
    getWorkflowStatus,
    clearError,
    retryOperation,
    syncOfflineData,
    getOfflineStatus
  };
}

export default useStation4;