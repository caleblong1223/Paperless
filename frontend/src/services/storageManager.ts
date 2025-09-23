/**
 * Storage Manager for Offline Data Storage
 * 
 * Manages storage limits, cleanup, and optimization for the offline database.
 */

import { offlineDB, StorageMetrics } from './offlineDatabase';

export interface StorageLimits {
  maxInspections: number;
  maxStorageSize: number; // in bytes
  maxSyncQueueSize: number;
  maxAuditLogDays: number;
  maxConflictRecords: number;
}

export interface StorageStatus {
  currentSize: number;
  inspectionCount: number;
  syncQueueSize: number;
  conflictCount: number;
  auditLogCount: number;
  isNearLimit: boolean;
  isOverLimit: boolean;
  lastCleanup: Date;
  recommendedActions: string[];
}

export class StorageManager {
  private limits: StorageLimits = {
    maxInspections: 800, // Manufacturing requirement
    maxStorageSize: 100 * 1024 * 1024, // 100MB
    maxSyncQueueSize: 1000,
    maxAuditLogDays: 90, // Compliance requirement
    maxConflictRecords: 100
  };

  private cleanupInterval: number | null = null;
  private isCleanupRunning = false;

  constructor() {
    this.startPeriodicCleanup();
  }

  /**
   * Get current storage status
   */
  async getStorageStatus(): Promise<StorageStatus> {
    const metrics = await offlineDB.getStorageMetrics();
    const inspectionCount = await offlineDB.inspections.count();
    const syncQueueSize = await offlineDB.syncQueue.count();
    const conflictCount = await offlineDB.conflicts.count();
    const auditLogCount = await offlineDB.auditLogs.count();

    const currentSize = metrics.totalSize;
    const isNearLimit = this.isNearStorageLimit(currentSize, inspectionCount, syncQueueSize);
    const isOverLimit = this.isOverStorageLimit(currentSize, inspectionCount, syncQueueSize);

    const recommendedActions = this.getRecommendedActions(
      currentSize,
      inspectionCount,
      syncQueueSize,
      conflictCount,
      auditLogCount
    );

    return {
      currentSize,
      inspectionCount,
      syncQueueSize,
      conflictCount,
      auditLogCount,
      isNearLimit,
      isOverLimit,
      lastCleanup: metrics.lastCleanup,
      recommendedActions
    };
  }

  /**
   * Check if storage is near limits
   */
  private isNearStorageLimit(size: number, inspections: number, syncQueue: number): boolean {
    return (
      size > this.limits.maxStorageSize * 0.8 ||
      inspections > this.limits.maxInspections * 0.8 ||
      syncQueue > this.limits.maxSyncQueueSize * 0.8
    );
  }

  /**
   * Check if storage is over limits
   */
  private isOverStorageLimit(size: number, inspections: number, syncQueue: number): boolean {
    return (
      size > this.limits.maxStorageSize ||
      inspections > this.limits.maxInspections ||
      syncQueue > this.limits.maxSyncQueueSize
    );
  }

  /**
   * Get recommended actions based on storage status
   */
  private getRecommendedActions(
    size: number,
    inspections: number,
    syncQueue: number,
    conflicts: number,
    auditLogs: number
  ): string[] {
    const actions: string[] = [];

    if (size > this.limits.maxStorageSize * 0.9) {
      actions.push('Run immediate cleanup to free storage space');
    }

    if (inspections > this.limits.maxInspections * 0.9) {
      actions.push('Archive old inspection data');
    }

    if (syncQueue > this.limits.maxSyncQueueSize * 0.9) {
      actions.push('Process pending sync operations');
    }

    if (conflicts > this.limits.maxConflictRecords * 0.9) {
      actions.push('Resolve pending conflicts');
    }

    if (auditLogs > 10000) {
      actions.push('Archive old audit logs');
    }

    if (actions.length === 0) {
      actions.push('Storage is within normal limits');
    }

    return actions;
  }

  /**
   * Perform comprehensive cleanup
   */
  async performCleanup(options: {
    force?: boolean;
    keepRecentDays?: number;
    archiveOldData?: boolean;
  } = {}): Promise<{
    cleaned: number;
    freedSpace: number;
    errors: string[];
  }> {
    if (this.isCleanupRunning && !options.force) {
      throw new Error('Cleanup is already running');
    }

    this.isCleanupRunning = true;
    const errors: string[] = [];
    let totalCleaned = 0;
    let freedSpace = 0;

    try {
      // Get initial metrics
      const initialMetrics = await offlineDB.getStorageMetrics();
      const initialSize = initialMetrics.totalSize;

      // Clean up old sync operations
      try {
        const cleanedSync = await this.cleanupOldSyncOperations();
        totalCleaned += cleanedSync;
      } catch (error) {
        errors.push(`Failed to clean sync operations: ${error}`);
      }

      // Clean up resolved conflicts
      try {
        const cleanedConflicts = await this.cleanupResolvedConflicts();
        totalCleaned += cleanedConflicts;
      } catch (error) {
        errors.push(`Failed to clean conflicts: ${error}`);
      }

      // Clean up old audit logs
      try {
        const cleanedAuditLogs = await this.cleanupOldAuditLogs(options.keepRecentDays);
        totalCleaned += cleanedAuditLogs;
      } catch (error) {
        errors.push(`Failed to clean audit logs: ${error}`);
      }

      // Archive old inspection data if requested
      if (options.archiveOldData) {
        try {
          const archivedInspections = await this.archiveOldInspections();
          totalCleaned += archivedInspections;
        } catch (error) {
          errors.push(`Failed to archive inspections: ${error}`);
        }
      }

      // Get final metrics
      const finalMetrics = await offlineDB.getStorageMetrics();
      freedSpace = initialSize - finalMetrics.totalSize;

      // Optimize database
      await offlineDB.optimizeDatabase();

    } catch (error) {
      errors.push(`Cleanup failed: ${error}`);
    } finally {
      this.isCleanupRunning = false;
    }

    return {
      cleaned: totalCleaned,
      freedSpace,
      errors
    };
  }

  /**
   * Clean up old completed sync operations
   */
  private async cleanupOldSyncOperations(): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 7); // Keep 7 days

    const oldOperations = await offlineDB.syncQueue
      .where('status')
      .equals('completed')
      .and(operation => operation.timestamp < cutoffDate)
      .toArray();

    const count = oldOperations.length;
    await offlineDB.syncQueue.bulkDelete(oldOperations.map(op => op.id));
    
    return count;
  }

  /**
   * Clean up resolved conflicts
   */
  private async cleanupResolvedConflicts(): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30); // Keep 30 days

    const resolvedConflicts = await offlineDB.conflicts
      .where('resolution')
      .anyOf(['local', 'remote', 'merge'])
      .and(conflict => conflict.resolvedAt && conflict.resolvedAt < cutoffDate)
      .toArray();

    const count = resolvedConflicts.length;
    await offlineDB.conflicts.bulkDelete(resolvedConflicts.map(conflict => conflict.id));
    
    return count;
  }

  /**
   * Clean up old audit logs
   */
  private async cleanupOldAuditLogs(keepDays: number = this.limits.maxAuditLogDays): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - keepDays);

    const oldLogs = await offlineDB.auditLogs
      .where('timestamp')
      .below(cutoffDate)
      .toArray();

    const count = oldLogs.length;
    await offlineDB.auditLogs.bulkDelete(oldLogs.map(log => log.id));
    
    return count;
  }

  /**
   * Archive old inspection data
   */
  private async archiveOldInspections(): Promise<number> {
    // Get inspections older than 30 days that are synced
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30);

    const oldInspections = await offlineDB.inspections
      .where('syncStatus')
      .equals('synced')
      .and(inspection => inspection.timestamp < cutoffDate)
      .toArray();

    // For now, we'll just delete them
    // In production, you might want to export them to a file first
    const count = oldInspections.length;
    await offlineDB.inspections.bulkDelete(oldInspections.map(inspection => inspection.id));
    
    return count;
  }

  /**
   * Start periodic cleanup
   */
  private startPeriodicCleanup(): void {
    // Run cleanup every 6 hours
    this.cleanupInterval = window.setInterval(async () => {
      try {
        const status = await this.getStorageStatus();
        if (status.isNearLimit) {
          await this.performCleanup();
        }
      } catch (error) {
        console.error('Periodic cleanup failed:', error);
      }
    }, 6 * 60 * 60 * 1000); // 6 hours
  }

  /**
   * Stop periodic cleanup
   */
  stopPeriodicCleanup(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Get storage limits
   */
  getLimits(): StorageLimits {
    return { ...this.limits };
  }

  /**
   * Update storage limits
   */
  updateLimits(newLimits: Partial<StorageLimits>): void {
    this.limits = { ...this.limits, ...newLimits };
  }

  /**
   * Get storage usage percentage
   */
  async getStorageUsagePercentage(): Promise<{
    size: number;
    inspections: number;
    syncQueue: number;
    conflicts: number;
  }> {
    const status = await this.getStorageStatus();
    
    return {
      size: (status.currentSize / this.limits.maxStorageSize) * 100,
      inspections: (status.inspectionCount / this.limits.maxInspections) * 100,
      syncQueue: (status.syncQueueSize / this.limits.maxSyncQueueSize) * 100,
      conflicts: (status.conflictCount / this.limits.maxConflictRecords) * 100
    };
  }

  /**
   * Check if cleanup is needed
   */
  async isCleanupNeeded(): Promise<boolean> {
    const status = await this.getStorageStatus();
    return status.isNearLimit || status.isOverLimit;
  }

  /**
   * Get cleanup recommendations
   */
  async getCleanupRecommendations(): Promise<{
    priority: 'low' | 'medium' | 'high' | 'critical';
    actions: string[];
    estimatedSpaceToFree: number;
  }> {
    const status = await this.getStorageStatus();
    const usage = await this.getStorageUsagePercentage();
    
    let priority: 'low' | 'medium' | 'high' | 'critical' = 'low';
    const actions: string[] = [];
    let estimatedSpaceToFree = 0;

    if (status.isOverLimit) {
      priority = 'critical';
      actions.push('Immediate cleanup required');
      estimatedSpaceToFree = status.currentSize - this.limits.maxStorageSize;
    } else if (status.isNearLimit) {
      priority = 'high';
      actions.push('Cleanup recommended soon');
      estimatedSpaceToFree = status.currentSize - (this.limits.maxStorageSize * 0.8);
    } else if (usage.size > 50) {
      priority = 'medium';
      actions.push('Consider cleanup in near future');
    }

    // Add specific recommendations based on usage
    if (usage.inspections > 80) {
      actions.push('Archive old inspection data');
    }
    if (usage.syncQueue > 80) {
      actions.push('Process pending sync operations');
    }
    if (usage.conflicts > 80) {
      actions.push('Resolve pending conflicts');
    }

    return {
      priority,
      actions,
      estimatedSpaceToFree
    };
  }
}

// Create and export singleton instance
export const storageManager = new StorageManager();

// Types are already exported above with the interfaces
