/**
 * useSecureStorage Hook
 * 
 * React hook for secure data storage with encryption, access control,
 * and real-time updates.
 */

import { useState, useEffect, useCallback } from 'react';
import { secureStorageService, SecureRecord, AccessControlRule, StorageMetrics } from '../services/secureStorageService';

export interface UseSecureStorageOptions {
  userId: string;
  defaultAccessLevel?: SecureRecord['accessLevel'];
  enableRealTimeUpdates?: boolean;
  autoRefreshInterval?: number;
}

export interface SecureStorageActions {
  storeData: <T>(
    data: T,
    accessLevel?: SecureRecord['accessLevel'],
    metadata?: Record<string, any>,
    tags?: string[],
    expiresAt?: Date
  ) => Promise<string>;
  getData: <T>(id: string, accessLevel?: SecureRecord['accessLevel']) => Promise<SecureRecord<T> | null>;
  updateData: <T>(
    id: string,
    data: T,
    metadata?: Record<string, any>
  ) => Promise<void>;
  deleteData: (id: string) => Promise<void>;
  searchData: (
    query: Record<string, any>,
    accessLevel?: SecureRecord['accessLevel']
  ) => Promise<SecureRecord[]>;
  addAccessRule: (rule: Omit<AccessControlRule, 'id' | 'createdAt'>) => string;
  removeAccessRule: (resourceId: string, ruleId: string) => boolean;
  generateBackup: () => Promise<string>;
  cleanupExpired: () => Promise<number>;
  refreshMetrics: () => Promise<void>;
}

export const useSecureStorage = (options: UseSecureStorageOptions) => {
  const {
    userId,
    defaultAccessLevel = 'internal',
    enableRealTimeUpdates = true,
    autoRefreshInterval = 30000 // 30 seconds
  } = options;

  const [isInitialized, setIsInitialized] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<StorageMetrics | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Initialize service
  useEffect(() => {
    const initialize = async () => {
      try {
        setIsLoading(true);
        setError(null);
        await secureStorageService.initialize();
        setIsInitialized(true);
        await refreshMetrics();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to initialize secure storage');
      } finally {
        setIsLoading(false);
      }
    };

    initialize();
  }, []);

  // Auto-refresh metrics
  useEffect(() => {
    if (!isInitialized || !enableRealTimeUpdates) return;

    const interval = setInterval(async () => {
      try {
        await refreshMetrics();
      } catch (err) {
        console.error('Failed to refresh metrics:', err);
      }
    }, autoRefreshInterval);

    return () => clearInterval(interval);
  }, [isInitialized, enableRealTimeUpdates, autoRefreshInterval]);

  // Refresh metrics
  const refreshMetrics = useCallback(async () => {
    try {
      const currentMetrics = secureStorageService.getStorageMetrics();
      setMetrics(currentMetrics);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Failed to refresh metrics:', err);
    }
  }, []);

  // Store data
  const storeData = useCallback(async <T>(
    data: T,
    accessLevel: SecureRecord['accessLevel'] = defaultAccessLevel,
    metadata: Record<string, any> = {},
    tags: string[] = [],
    expiresAt?: Date
  ): Promise<string> => {
    try {
      setIsLoading(true);
      setError(null);
      
      const id = await secureStorageService.storeSecureData(
        data,
        accessLevel,
        userId,
        metadata,
        tags,
        expiresAt
      );

      await refreshMetrics();
      return id;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to store data';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [userId, defaultAccessLevel, refreshMetrics]);

  // Get data
  const getData = useCallback(async <T>(
    id: string,
    accessLevel: SecureRecord['accessLevel'] = defaultAccessLevel
  ): Promise<SecureRecord<T> | null> => {
    try {
      setError(null);
      return await secureStorageService.getSecureData<T>(id, userId, accessLevel);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to get data';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, [userId, defaultAccessLevel]);

  // Update data
  const updateData = useCallback(async <T>(
    id: string,
    data: T,
    metadata: Record<string, any> = {}
  ): Promise<void> => {
    try {
      setIsLoading(true);
      setError(null);
      
      await secureStorageService.updateSecureData(id, data, userId, metadata);
      await refreshMetrics();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update data';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [userId, refreshMetrics]);

  // Delete data
  const deleteData = useCallback(async (id: string): Promise<void> => {
    try {
      setIsLoading(true);
      setError(null);
      
      await secureStorageService.deleteSecureData(id, userId);
      await refreshMetrics();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to delete data';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [userId, refreshMetrics]);

  // Search data
  const searchData = useCallback(async (
    query: Record<string, any>,
    accessLevel: SecureRecord['accessLevel'] = defaultAccessLevel
  ): Promise<SecureRecord[]> => {
    try {
      setError(null);
      return await secureStorageService.searchSecureData(query, userId, accessLevel);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to search data';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, [userId, defaultAccessLevel]);

  // Add access rule
  const addAccessRule = useCallback((rule: Omit<AccessControlRule, 'id' | 'createdAt'>): string => {
    try {
      setError(null);
      return secureStorageService.addAccessControlRule(rule);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to add access rule';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, []);

  // Remove access rule
  const removeAccessRule = useCallback((resourceId: string, ruleId: string): boolean => {
    try {
      setError(null);
      return secureStorageService.removeAccessControlRule(resourceId, ruleId);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to remove access rule';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  }, []);

  // Generate backup
  const generateBackup = useCallback(async (): Promise<string> => {
    try {
      setIsLoading(true);
      setError(null);
      
      const backup = await secureStorageService.generateSecureBackup();
      return backup;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate backup';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Cleanup expired data
  const cleanupExpired = useCallback(async (): Promise<number> => {
    try {
      setIsLoading(true);
      setError(null);
      
      const deletedCount = await secureStorageService.cleanupExpiredData();
      await refreshMetrics();
      return deletedCount;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to cleanup expired data';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, [refreshMetrics]);

  const actions: SecureStorageActions = {
    storeData,
    getData,
    updateData,
    deleteData,
    searchData,
    addAccessRule,
    removeAccessRule,
    generateBackup,
    cleanupExpired,
    refreshMetrics
  };

  return {
    // State
    isInitialized,
    isLoading,
    error,
    metrics,
    lastUpdated,
    
    // Actions
    ...actions
  };
};

export default useSecureStorage;
