/**
 * useConflictResolution Hook
 * 
 * React hook for managing conflict resolution state and operations.
 * Provides real-time conflict monitoring and resolution capabilities.
 */

import { useState, useEffect, useCallback } from 'react';
import type { ConflictRecord, ConflictResolutionStrategy, InspectionData } from '../types/offline';
import { conflictResolutionService, ConflictResolutionResult, ConflictDetectionResult } from '../services/conflictResolutionService';

export interface ConflictResolutionState {
  conflicts: ConflictRecord[];
  unresolvedConflicts: ConflictRecord[];
  isResolving: boolean;
  resolutionStats: {
    totalConflicts: number;
    resolvedConflicts: number;
    manualInterventions: number;
    resolutionStrategies: Record<string, number>;
    averageResolutionTime: number;
  };
  lastSyncTime: Date | null;
  error: string | null;
}

export interface ConflictResolutionActions {
  detectConflicts: (localData: InspectionData, serverData: InspectionData, operation: 'create' | 'update' | 'delete') => Promise<ConflictDetectionResult>;
  resolveConflicts: (conflicts: ConflictRecord[], strategy?: ConflictResolutionStrategy) => Promise<ConflictResolutionResult[]>;
  resolveConflict: (conflictId: string, strategy: ConflictResolutionStrategy, notes?: string) => Promise<ConflictResolutionResult>;
  bulkResolveConflicts: (strategy: ConflictResolutionStrategy) => Promise<ConflictResolutionResult[]>;
  clearResolvedConflicts: () => void;
  refreshConflicts: () => void;
  updateConfig: (config: Partial<{ defaultStrategy: ConflictResolutionStrategy; enableAutomaticResolution: boolean }>) => void;
}

export const useConflictResolution = (): ConflictResolutionState & ConflictResolutionActions => {
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const [isResolving, setIsResolving] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Get unresolved conflicts
  const unresolvedConflicts = conflicts.filter(conflict => !conflict.resolved);

  // Get resolution statistics
  const resolutionStats = conflictResolutionService.getConflictStats();

  // Detect conflicts between local and server data
  const detectConflicts = useCallback(async (
    localData: InspectionData,
    serverData: InspectionData,
    operation: 'create' | 'update' | 'delete'
  ): Promise<ConflictDetectionResult> => {
    try {
      setError(null);
      const result = await conflictResolutionService.detectConflicts(
        localData,
        serverData,
        operation
      );

      // Add new conflicts to the list
      if (result.hasConflicts) {
        setConflicts(prev => {
          const existingIds = new Set(prev.map(c => c.id));
          const newConflicts = result.conflicts.filter(c => !existingIds.has(c.id));
          return [...prev, ...newConflicts];
        });
      }

      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to detect conflicts';
      setError(errorMessage);
      throw err;
    }
  }, []);

  // Resolve multiple conflicts
  const resolveConflicts = useCallback(async (
    conflictsToResolve: ConflictRecord[],
    strategy: ConflictResolutionStrategy = 'timestamp'
  ): Promise<ConflictResolutionResult[]> => {
    try {
      setIsResolving(true);
      setError(null);

      const results = await conflictResolutionService.resolveConflicts(
        conflictsToResolve,
        strategy
      );

      // Update conflicts with resolution results
      setConflicts(prev => prev.map(conflict => {
        const result = results.find(r => r.resolution.id === conflict.id);
        if (result) {
          return {
            ...conflict,
            resolved: result.resolved,
            resolvedAt: result.resolution.resolvedAt,
            resolutionStrategy: result.resolution.resolutionStrategy,
            resolutionNotes: result.resolution.resolutionNotes
          };
        }
        return conflict;
      }));

      setLastSyncTime(new Date());
      return results;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to resolve conflicts';
      setError(errorMessage);
      throw err;
    } finally {
      setIsResolving(false);
    }
  }, []);

  // Resolve a single conflict
  const resolveConflict = useCallback(async (
    conflictId: string,
    strategy: ConflictResolutionStrategy,
    notes?: string
  ): Promise<ConflictResolutionResult> => {
    const conflict = conflicts.find(c => c.id === conflictId);
    if (!conflict) {
      throw new Error('Conflict not found');
    }

    const results = await resolveConflicts([conflict], strategy);
    return results[0];
  }, [conflicts, resolveConflicts]);

  // Bulk resolve all unresolved conflicts
  const bulkResolveConflicts = useCallback(async (
    strategy: ConflictResolutionStrategy
  ): Promise<ConflictResolutionResult[]> => {
    return resolveConflicts(unresolvedConflicts, strategy);
  }, [unresolvedConflicts, resolveConflicts]);

  // Clear resolved conflicts from the list
  const clearResolvedConflicts = useCallback(() => {
    setConflicts(prev => prev.filter(conflict => !conflict.resolved));
  }, []);

  // Refresh conflicts from the service
  const refreshConflicts = useCallback(() => {
    try {
      const manualConflicts = conflictResolutionService.getManualConflicts();
      setConflicts(manualConflicts);
      setError(null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to refresh conflicts';
      setError(errorMessage);
    }
  }, []);

  // Update conflict resolution configuration
  const updateConfig = useCallback((config: Partial<{ defaultStrategy: ConflictResolutionStrategy; enableAutomaticResolution: boolean }>) => {
    conflictResolutionService.updateConfig(config);
  }, []);

  // Auto-refresh conflicts periodically
  useEffect(() => {
    const interval = setInterval(refreshConflicts, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, [refreshConflicts]);

  // Initial load of conflicts
  useEffect(() => {
    refreshConflicts();
  }, [refreshConflicts]);

  return {
    // State
    conflicts,
    unresolvedConflicts,
    isResolving,
    resolutionStats,
    lastSyncTime,
    error,
    
    // Actions
    detectConflicts,
    resolveConflicts,
    resolveConflict,
    bulkResolveConflicts,
    clearResolvedConflicts,
    refreshConflicts,
    updateConfig
  };
};

export default useConflictResolution;
