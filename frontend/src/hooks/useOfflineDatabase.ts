/**
 * React Hook for Offline Database Operations
 * 
 * Provides a React-friendly interface for offline database operations
 * with real-time updates and error handling.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { offlineDB, InspectionData, SyncQueue, ConflictRecord } from '../services/offlineDatabase';
import { storageManager, StorageStatus } from '../services/storageManager';

export interface UseOfflineDatabaseReturn {
  // Data operations
  inspections: InspectionData[];
  syncQueue: SyncQueue[];
  conflicts: ConflictRecord[];
  storageStatus: StorageStatus | null;
  
  // Loading states
  isLoading: boolean;
  isSyncing: boolean;
  error: string | null;
  
  // Actions
  addInspection: (inspection: Omit<InspectionData, 'id' | 'createdAt' | 'updatedAt' | 'checksum' | 'version'>) => Promise<string>;
  updateInspection: (id: string, updates: Partial<InspectionData>) => Promise<void>;
  deleteInspection: (id: string) => Promise<void>;
  getInspectionsByStation: (stationId: number, limit?: number) => Promise<InspectionData[]>;
  
  // Sync operations
  getPendingSyncOperations: () => Promise<SyncQueue[]>;
  retryFailedSync: (syncId: string) => Promise<void>;
  clearCompletedSync: () => Promise<void>;
  
  // Storage management
  performCleanup: (options?: { force?: boolean; keepRecentDays?: number; archiveOldData?: boolean }) => Promise<void>;
  getStorageUsage: () => Promise<{ size: number; inspections: number; syncQueue: number; conflicts: number }>;
  
  // Refresh data
  refreshData: () => Promise<void>;
}

export function useOfflineDatabase(): UseOfflineDatabaseReturn {
  const [inspections, setInspections] = useState<InspectionData[]>([]);
  const [syncQueue, setSyncQueue] = useState<SyncQueue[]>([]);
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const refreshTimeoutRef = useRef<number | null>(null);
  const isMountedRef = useRef<boolean>(false);

  // Load initial data
  useEffect(() => {
    isMountedRef.current = true;

    // Defer initial load to idle time to avoid blocking paint
    const idle = (cb: () => void) => {
      if (typeof (window as any).requestIdleCallback === 'function') {
        (window as any).requestIdleCallback(cb);
      } else {
        setTimeout(cb, 0);
      }
    };
    idle(() => {
      if (isMountedRef.current) loadInitialData();
    });
    
    // Set up periodic refresh, pause when tab is hidden
    const tick = async () => {
      if (document.visibilityState === 'visible') {
        await refreshData();
      }
    };
    const refreshInterval = setInterval(tick, 30000); // Refresh every 30 seconds

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        // Trigger a refresh when returning to tab
        void refreshData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      isMountedRef.current = false;
      clearInterval(refreshInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (refreshTimeoutRef.current) {
        clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, [refreshData]);

  const loadInitialData = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Load all data in parallel
      const [inspectionsData, syncQueueData, conflictsData, storageStatusData] = await Promise.all([
        offlineDB.inspections.orderBy('timestamp').reverse().toArray(),
        offlineDB.syncQueue.orderBy('timestamp').reverse().toArray(),
        offlineDB.conflicts.orderBy('createdAt').reverse().toArray(),
        storageManager.getStorageStatus()
      ]);

      // Cap array sizes to reduce memory in heavy datasets
      setInspections(inspectionsData.slice(0, 500));
      setSyncQueue(syncQueueData.slice(0, 1000));
      setConflicts(conflictsData.slice(0, 500));
      setStorageStatus(storageStatusData);

    } catch (err) {
      console.error('Failed to load initial data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  };

  const refreshData = useCallback(async () => {
    try {
      setError(null);

      // Load updated data
      const [inspectionsData, syncQueueData, conflictsData, storageStatusData] = await Promise.all([
        offlineDB.inspections.orderBy('timestamp').reverse().toArray(),
        offlineDB.syncQueue.orderBy('timestamp').reverse().toArray(),
        offlineDB.conflicts.orderBy('createdAt').reverse().toArray(),
        storageManager.getStorageStatus()
      ]);

      setInspections(inspectionsData.slice(0, 500));
      setSyncQueue(syncQueueData.slice(0, 1000));
      setConflicts(conflictsData.slice(0, 500));
      setStorageStatus(storageStatusData);

    } catch (err) {
      console.error('Failed to refresh data:', err);
      setError(err instanceof Error ? err.message : 'Failed to refresh data');
    }
  }, []);

  const addInspection = useCallback(async (
    inspection: Omit<InspectionData, 'id' | 'createdAt' | 'updatedAt' | 'checksum' | 'version'>
  ): Promise<string> => {
    try {
      setError(null);
      const id = await offlineDB.addInspection(inspection);
      await refreshData(); // Refresh to show new inspection
      return id;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to add inspection';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, [refreshData]);

  const updateInspection = useCallback(async (id: string, updates: Partial<InspectionData>): Promise<void> => {
    try {
      setError(null);
      await offlineDB.updateInspection(id, updates);
      await refreshData(); // Refresh to show updated inspection
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update inspection';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, [refreshData]);

  const deleteInspection = useCallback(async (id: string): Promise<void> => {
    try {
      setError(null);
      await offlineDB.deleteInspection(id);
      await refreshData(); // Refresh to remove deleted inspection
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete inspection';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, [refreshData]);

  const getInspectionsByStation = useCallback(async (stationId: number, limit: number = 100): Promise<InspectionData[]> => {
    try {
      setError(null);
      return await offlineDB.getInspectionsByStation(stationId, limit);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to get inspections by station';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, []);

  const getPendingSyncOperations = useCallback(async (): Promise<SyncQueue[]> => {
    try {
      setError(null);
      return await offlineDB.getPendingSyncOperations();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to get pending sync operations';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, []);

  const retryFailedSync = useCallback(async (syncId: string): Promise<void> => {
    try {
      setError(null);
      setIsSyncing(true);
      
      // Update sync operation status to pending
      await offlineDB.syncQueue.update(syncId, { 
        status: 'pending',
        retryCount: 0,
        lastAttempt: new Date()
      });
      
      await refreshData(); // Refresh to show updated status
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to retry sync';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsSyncing(false);
    }
  }, [refreshData]);

  const clearCompletedSync = useCallback(async (): Promise<void> => {
    try {
      setError(null);
      setIsSyncing(true);
      
      // Delete completed sync operations
      await offlineDB.syncQueue
        .where('status')
        .equals('completed')
        .delete();
      
      await refreshData(); // Refresh to show updated queue
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to clear completed sync';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsSyncing(false);
    }
  }, [refreshData]);

  const performCleanup = useCallback(async (options?: { 
    force?: boolean; 
    keepRecentDays?: number; 
    archiveOldData?: boolean 
  }): Promise<void> => {
    try {
      setError(null);
      setIsSyncing(true);
      
      await storageManager.performCleanup(options);
      await refreshData(); // Refresh to show cleanup results
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to perform cleanup';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsSyncing(false);
    }
  }, [refreshData]);

  const getStorageUsage = useCallback(async (): Promise<{ 
    size: number; 
    inspections: number; 
    syncQueue: number; 
    conflicts: number 
  }> => {
    try {
      setError(null);
      return await storageManager.getStorageUsagePercentage();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to get storage usage';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, []);

  return {
    // Data
    inspections,
    syncQueue,
    conflicts,
    storageStatus,
    
    // Loading states
    isLoading,
    isSyncing,
    error,
    
    // Actions
    addInspection,
    updateInspection,
    deleteInspection,
    getInspectionsByStation,
    
    // Sync operations
    getPendingSyncOperations,
    retryFailedSync,
    clearCompletedSync,
    
    // Storage management
    performCleanup,
    getStorageUsage,
    
    // Refresh
    refreshData
  };
}

// Types are already exported above with the interface
