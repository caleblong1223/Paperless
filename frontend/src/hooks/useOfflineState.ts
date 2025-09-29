/**
 * useOfflineState Hook
 * 
 * React hook for managing offline state with real-time updates.
 * Provides offline status, sync controls, and error management.
 */

import { useState, useEffect, useCallback } from 'react';
import type { OfflineState, OfflineError, OfflineWarning, OptimisticUpdate } from '../types/offline';
import { offlineStateManager } from '../services/offlineStateManager';

export interface OfflineStateActions {
  forceSync: () => Promise<void>;
  addOptimisticUpdate: (
    type: 'create' | 'update' | 'delete',
    tableName: string,
    recordId: string,
    data: any,
    originalData?: any
  ) => string;
  updateOptimisticUpdate: (
    id: string,
    status: OptimisticUpdate['status'],
    error?: string
  ) => void;
  rollbackOptimisticUpdate: (id: string) => Promise<void>;
  resolveError: (id: string) => void;
  dismissWarning: (id: string) => void;
  clearResolvedItems: () => void;
  refreshState: () => Promise<void>;
}

export const useOfflineState = (): OfflineState & OfflineStateActions => {
  const [state, setState] = useState<OfflineState>(offlineStateManager.getState());

  // Subscribe to state changes
  useEffect(() => {
    const unsubscribe = offlineStateManager.subscribe(setState);
    return unsubscribe;
  }, []);

  // Initialize offline state manager
  useEffect(() => {
    offlineStateManager.initialize();
  }, []);

  // Force sync all pending operations
  const forceSync = useCallback(async (): Promise<void> => {
    await offlineStateManager.forceSync();
  }, []);

  // Add optimistic update
  const addOptimisticUpdate = useCallback((
    type: 'create' | 'update' | 'delete',
    tableName: string,
    recordId: string,
    data: any,
    originalData?: any
  ): string => {
    return offlineStateManager.addOptimisticUpdate(type, tableName, recordId, data, originalData);
  }, []);

  // Update optimistic update status
  const updateOptimisticUpdate = useCallback((
    id: string,
    status: OptimisticUpdate['status'],
    error?: string
  ): void => {
    offlineStateManager.updateOptimisticUpdate(id, status, error);
  }, []);

  // Rollback optimistic update
  const rollbackOptimisticUpdate = useCallback(async (id: string): Promise<void> => {
    await offlineStateManager.rollbackOptimisticUpdate(id);
  }, []);

  // Resolve error
  const resolveError = useCallback((id: string): void => {
    offlineStateManager.resolveError(id);
  }, []);

  // Dismiss warning
  const dismissWarning = useCallback((id: string): void => {
    offlineStateManager.dismissWarning(id);
  }, []);

  // Clear resolved items
  const clearResolvedItems = useCallback((): void => {
    offlineStateManager.clearResolvedItems();
  }, []);

  // Refresh state
  const refreshState = useCallback(async (): Promise<void> => {
    await offlineStateManager.refreshState();
  }, []);

  return {
    // State
    ...state,
    
    // Actions
    forceSync,
    addOptimisticUpdate,
    updateOptimisticUpdate,
    rollbackOptimisticUpdate,
    resolveError,
    dismissWarning,
    clearResolvedItems,
    refreshState
  };
};

export default useOfflineState;
