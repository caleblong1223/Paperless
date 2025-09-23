/**
 * React Hook for Background Sync Service
 * 
 * Provides React integration for background synchronization with real-time updates.
 */

import { useState, useEffect, useCallback } from 'react';
import { backgroundSyncService } from '../services/BackgroundSyncService';
import type { SyncProgress, SyncStats, SyncConfig } from '../services/BackgroundSyncService';

export interface UseBackgroundSyncReturn {
  // Sync state
  isRunning: boolean;
  isOnline: boolean;
  progress: SyncProgress;
  stats: SyncStats;
  
  // Actions
  start: () => Promise<void>;
  stop: () => void;
  forceSync: () => Promise<void>;
  updateConfig: (config: Partial<SyncConfig>) => void;
  
  // Error handling
  error: string | null;
  isLoading: boolean;
}

export function useBackgroundSync(): UseBackgroundSyncReturn {
  const [isRunning, setIsRunning] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [progress, setProgress] = useState<SyncProgress>(() => ({
    total: 0,
    completed: 0,
    failed: 0,
    pending: 0,
    conflicts: 0,
    percentage: 0
  }));
  const [stats, setStats] = useState<SyncStats>(() => ({
    totalOperations: 0,
    successfulOperations: 0,
    failedOperations: 0,
    conflictOperations: 0,
    averageSyncTime: 0,
    syncSuccessRate: 0
  }));
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Initialize service
  useEffect(() => {
    initializeService();
    
    return () => {
      // Cleanup on unmount
      backgroundSyncService.stop();
    };
  }, []);

  // Listen to network status changes
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Listen to sync progress changes
  useEffect(() => {
    const unsubscribeProgress = backgroundSyncService.addProgressListener((newProgress) => {
      setProgress(newProgress);
    });

    const unsubscribeStats = backgroundSyncService.addStatsListener((newStats) => {
      setStats(newStats);
    });

    return () => {
      unsubscribeProgress();
      unsubscribeStats();
    };
  }, []);

  // Initialize the service
  const initializeService = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Check if service is already running
      const running = backgroundSyncService.isServiceRunning();
      setIsRunning(running);

      // Get initial stats
      const initialStats = backgroundSyncService.getSyncStats();
      setStats(initialStats);

      // Get initial progress
      const initialProgress = backgroundSyncService.getSyncProgress();
      setProgress(initialProgress);

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to initialize background sync';
      setError(errorMessage);
      console.error('Background sync initialization failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Start the service
  const start = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      await backgroundSyncService.start();
      setIsRunning(true);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to start background sync';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Stop the service
  const stop = useCallback(() => {
    try {
      backgroundSyncService.stop();
      setIsRunning(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to stop background sync';
      setError(errorMessage);
      console.error('Failed to stop background sync:', err);
    }
  }, []);

  // Force sync
  const forceSync = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const newProgress = await backgroundSyncService.forceSync();
      setProgress(newProgress);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to force sync';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Update configuration
  const updateConfig = useCallback((newConfig: Partial<SyncConfig>) => {
    try {
      backgroundSyncService.updateConfig(newConfig);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update configuration';
      setError(errorMessage);
      console.error('Failed to update sync config:', err);
    }
  }, []);

  return {
    // State
    isRunning,
    isOnline,
    progress,
    stats,
    
    // Actions
    start,
    stop,
    forceSync,
    updateConfig,
    
    // Error handling
    error,
    isLoading
  };
}

// Export types
export type { UseBackgroundSyncReturn };