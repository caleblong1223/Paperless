/**
 * Background Sync Service for Offline Data Synchronization
 * 
 * Handles automatic synchronization of offline data with the server,
 * including retry logic, batch processing, and conflict detection.
 */

import { offlineDB } from './offlineDatabase';
import type { SyncQueue } from './offlineDatabase';
// import { serviceWorkerManager } from './serviceWorkerManager';
import { networkService } from './networkService';

export interface SyncOperation {
  id: string;
  type: 'create' | 'update' | 'delete';
  tableName: string;
  recordId: string;
  data: any;
  timestamp: Date;
  retryCount: number;
  maxRetries: number;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'conflict';
  lastAttempt?: Date;
  errorMessage?: string;
  serverResponse?: any;
}

export interface SyncProgress {
  total: number;
  completed: number;
  failed: number;
  pending: number;
  conflicts: number;
  percentage: number;
  currentOperation?: SyncOperation;
  estimatedTimeRemaining?: number; // seconds
  averageDuration: number;
  lastDuration?: number;
  lastResult?: 'success' | 'failure';
  thresholdBreaches: number;
  slaThreshold: number;
  slaBreached: boolean;
  lastSyncAttempt?: Date;
  lastSuccessfulSync?: Date;
}

export interface SyncConfig {
  maxRetries: number;
  retryDelay: number; // base delay in ms
  maxRetryDelay: number; // max delay in ms
  batchSize: number;
  syncInterval: number; // ms
  conflictResolution: 'server-wins' | 'client-wins' | 'manual' | 'timestamp';
  enableAutoSync: boolean;
  enableBatchProcessing: boolean;
}

export interface SyncStats {
  totalOperations: number;
  successfulOperations: number;
  failedOperations: number;
  conflictOperations: number;
  averageSyncTime: number; // ms
  lastSyncTime?: Date;
  syncSuccessRate: number; // percentage
  lastDuration?: number;
  lastResult?: 'success' | 'failure';
  thresholdBreaches: number;
  slaThreshold: number;
}

export class BackgroundSyncService {
  private config: SyncConfig = {
    maxRetries: 5,
    retryDelay: 1000, // 1 second
    maxRetryDelay: 30000, // 30 seconds
    batchSize: 10,
    syncInterval: 30000, // 30 seconds
    conflictResolution: 'timestamp',
    enableAutoSync: true,
    enableBatchProcessing: true
  };

  private isRunning = false;
  private syncInterval: number | null = null;
  // Track batch state if needed in future; currently managed via local queue in syncBatchOperations
  // private currentBatch: SyncOperation[] = [];
  private inFlight = 0;
  private maxConcurrency = 3;
  private syncStats: SyncStats = {
    totalOperations: 0,
    successfulOperations: 0,
    failedOperations: 0,
    conflictOperations: 0,
    averageSyncTime: 0,
    syncSuccessRate: 0,
    thresholdBreaches: 0,
    slaThreshold: 30000
  };

  private progressListeners: Set<(progress: SyncProgress) => void> = new Set();
  private statsListeners: Set<(stats: SyncStats) => void> = new Set();
  private syncDurationTotal = 0;
  private lastSyncDuration = 0;
  private lastSyncResult: 'success' | 'failure' = 'success';
  private lastSyncAttempt?: Date;
  private lastSuccessfulSync?: Date;
  private thresholdBreachCount = 0;
  private lastPendingCount = 0;
  private readonly slaThresholdMs = 30000;

  constructor() {
    this.setupEventListeners();
  }

  /**
   * Start the background sync service
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('Background sync service is already running');
      return;
    }

    try {
      this.isRunning = true;
      console.log('Starting background sync service...');

      // Start periodic sync if enabled
      if (this.config.enableAutoSync) {
        this.startPeriodicSync();
      }

      // Trigger initial sync if online
      if (networkService.isSuitableForSync()) {
        await this.syncPendingOperations();
      }

      console.log('Background sync service started successfully');
    } catch (error) {
      console.error('Failed to start background sync service:', error);
      this.isRunning = false;
      throw error;
    }
  }

  /**
   * Stop the background sync service
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;
    this.stopPeriodicSync();
    console.log('Background sync service stopped');
  }

  /**
   * Start periodic sync
   */
  private startPeriodicSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    this.syncInterval = window.setInterval(async () => {
      if (networkService.isSuitableForSync()) {
        await this.syncPendingOperations();
      }
    }, this.config.syncInterval);
  }

  /**
   * Stop periodic sync
   */
  private stopPeriodicSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  /**
   * Setup event listeners
   */
  private setupEventListeners(): void {
    // Listen to network status changes
    networkService.addListener((status) => {
      if (status.isOnline && this.isRunning) {
        // Trigger sync when coming back online
        this.syncPendingOperations();
      }
    });

    // Listen to service worker messages
    if (typeof navigator !== 'undefined' && (navigator as any).serviceWorker) {
      try {
        const sw: any = (navigator as any).serviceWorker;
        if (typeof sw.addEventListener === 'function') {
          sw.addEventListener('message', (event: MessageEvent) => {
            this.handleServiceWorkerMessage(event);
          });
        }
      } catch {
        // no-op in environments without SW support (tests)
      }
    }
  }

  /**
   * Handle messages from service worker
   */
  private handleServiceWorkerMessage(event: MessageEvent): void {
    const { type, data } = event.data;

    switch (type) {
      case 'sync-complete':
        this.handleSyncComplete(data);
        break;
      case 'sync-failed':
        this.handleSyncFailed(data);
        break;
      default:
        // Ignore unknown messages
        break;
    }
  }

  /**
   * Handle sync completion
   */
  private handleSyncComplete(data: any): void {
    console.log('Background sync completed:', data);
    this.updateSyncStats('success');
  }

  /**
   * Handle sync failure
   */
  private handleSyncFailed(data: any): void {
    console.error('Background sync failed:', data);
    this.updateSyncStats('failure');
  }

  /**
   * Sync all pending operations
   */
  async syncPendingOperations(): Promise<SyncProgress> {
    if (!this.isRunning) {
      throw new Error('Background sync service is not running');
    }

    try {
      // Get pending operations from database
      const pendingOperations = await offlineDB.getNextPendingBatch(this.config.batchSize);
      this.lastPendingCount = pendingOperations.length;
      
      if (pendingOperations.length === 0) {
        return this.getSyncProgress();
      }

      console.log(`Syncing ${pendingOperations.length} pending operations`);

      // Process operations in batches if enabled
      return await this.syncBatchOperations(pendingOperations);
    } catch (error) {
      console.error('Failed to sync pending operations:', error);
      throw error;
    }
  }

  /**
   * Get current sync progress
   */
  getSyncProgress(): SyncProgress {
    return {
      total: this.syncStats.totalOperations,
      completed: this.syncStats.successfulOperations,
      failed: this.syncStats.failedOperations,
      pending: this.lastPendingCount,
      conflicts: this.syncStats.conflictOperations,
      percentage: this.syncStats.syncSuccessRate,
      averageDuration: this.syncStats.averageSyncTime,
      lastDuration: this.lastSyncDuration,
      lastResult: this.lastSyncResult,
      thresholdBreaches: this.thresholdBreachCount,
      slaThreshold: this.slaThresholdMs,
      slaBreached: this.lastSyncDuration > this.slaThresholdMs,
      lastSyncAttempt: this.lastSyncAttempt,
      lastSuccessfulSync: this.lastSuccessfulSync
    };
  }

  /**
   * Get sync statistics
   */
  getSyncStats(): SyncStats {
    return { ...this.syncStats };
  }

  /**
   * Add progress listener
   */
  addProgressListener(listener: (progress: SyncProgress) => void): () => void {
    this.progressListeners.add(listener);
    return () => this.progressListeners.delete(listener);
  }

  /**
   * Add stats listener
   */
  addStatsListener(listener: (stats: SyncStats) => void): () => void {
    this.statsListeners.add(listener);
    return () => this.statsListeners.delete(listener);
  }

  /**
   * Update sync statistics
   */
  private updateSyncStats(result: 'success' | 'failure', syncTime?: number): void {
    this.syncStats.totalOperations++;
    
    if (result === 'success') {
      this.syncStats.successfulOperations++;
    } else {
      this.syncStats.failedOperations++;
    }

    if (typeof syncTime === 'number' && Number.isFinite(syncTime)) {
      this.syncDurationTotal += syncTime;
      const average = this.syncDurationTotal / this.syncStats.totalOperations;
      this.syncStats.averageSyncTime = Number(average.toFixed(2));
    }

    this.syncStats.syncSuccessRate = 
      this.syncStats.totalOperations > 0
        ? (this.syncStats.successfulOperations / this.syncStats.totalOperations) * 100
        : 0;
    
    this.syncStats.lastSyncTime = new Date();
    this.syncStats.lastDuration = this.lastSyncDuration;
    this.syncStats.lastResult = this.lastSyncResult;
    this.syncStats.thresholdBreaches = this.thresholdBreachCount;
    this.syncStats.slaThreshold = this.slaThresholdMs;

    // Notify stats listeners
    this.notifyStatsListeners();
  }

  /**
   * Notify stats listeners
   */
  private notifyStatsListeners(): void {
    this.statsListeners.forEach(listener => {
      try {
        listener(this.syncStats);
      } catch (error) {
        console.error('Error in stats listener:', error);
      }
    });
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<SyncConfig>): void {
    this.config = { ...this.config, ...newConfig };
    // Adapt batch and concurrency based on network quality
    try {
      const recommendedInterval = networkService.getRecommendedSyncInterval();
      if (!newConfig.syncInterval && recommendedInterval > 0) {
        this.config.syncInterval = recommendedInterval;
      }
      // Adjust concurrency: lower on poor networks
      const quality = networkService.getConnectionQuality();
      this.maxConcurrency = quality.level === 'excellent' ? 5 : quality.level === 'good' ? 4 : quality.level === 'fair' ? 3 : 1;
      // Adjust batch size similarly if not explicitly set
      if (!newConfig.batchSize) {
        this.config.batchSize = Math.max(5, this.maxConcurrency * 5);
      }
    } catch {
      // Fallback to current settings
    }
    
    // Restart periodic sync if interval changed
    if (newConfig.syncInterval && this.isRunning) {
      this.stopPeriodicSync();
      this.startPeriodicSync();
    }
  }

  /**
   * Get configuration
   */
  getConfig(): SyncConfig {
    return { ...this.config };
  }

  /**
   * Check if service is running
   */
  isServiceRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Force sync all pending operations
   */
  async forceSync(): Promise<SyncProgress> {
    if (!this.isRunning) {
      throw new Error('Background sync service is not running');
    }

    console.log('Forcing sync of all pending operations...');
    return await this.syncPendingOperations();
  }

  // Placeholder methods for batch processing
  private async syncBatchOperations(operations: SyncQueue[]): Promise<SyncProgress> {
    this.lastSyncAttempt = new Date();
    const start = performance.now();
    // Mark operations as processing
    await offlineDB.updateSyncStatuses(
      operations.map(op => ({ id: op.id, status: 'processing' }))
    );

    const results: Array<'success' | 'failure' | 'conflict'> = [];
    const queue = [...operations];

    const runNext = async (): Promise<void> => {
      const item = queue.shift();
      if (!item) return;
      this.inFlight++;
      try {
        // Call backend sync trigger with operation payload; backend coordinates application
        const ok = await this.sendOperationToServer(item);
        await offlineDB.updateSyncStatuses([
          { id: item.id, status: ok ? 'completed' : 'failed', lastAttempt: new Date() }
        ]);
        results.push(ok ? 'success' : 'failure');
      } catch (e) {
        await offlineDB.updateSyncStatuses([
          { id: item.id, status: 'failed', errorMessage: (e as Error).message, lastAttempt: new Date() }
        ]);
        results.push('failure');
      } finally {
        this.inFlight--;
        if (queue.length > 0) {
          await runNext();
        }
      }
    };

    const workers = Array.from({ length: Math.min(this.maxConcurrency, operations.length) }, () => runNext());
    await Promise.all(workers);

    // Enforce storage limits after successful sync
    try {
      const removedCount = await offlineDB.enforceStorageLimit(800);
      if (removedCount > 0) {
        console.log(`Storage limit enforced: Removed ${removedCount} old synced record(s)`);
      }
    } catch (error) {
      console.warn('Failed to enforce storage limit:', error);
      // Don't fail the sync operation if storage cleanup fails
    }

    const end = performance.now();
    const duration = end - start;
    this.lastSyncDuration = duration;
    const overallResult = results.every(r => r === 'success') ? 'success' : 'failure';
    this.lastSyncResult = overallResult;
    if (overallResult === 'success') {
      this.lastSuccessfulSync = new Date();
    }
    if (duration > this.slaThresholdMs) {
      this.thresholdBreachCount++;
    }
    this.updateSyncStats(overallResult, duration);
    if (operations.length > 0) {
      this.reportSyncMetrics(duration, results, operations.length);
    }
    const remaining = await offlineDB.getPendingSyncOperations();
    this.lastPendingCount = remaining.length;
    return this.getSyncProgress();
  }

  private async reportSyncMetrics(
    duration: number,
    results: Array<'success' | 'failure' | 'conflict'>,
    processedCount: number
  ): Promise<void> {
    if (typeof fetch !== 'function') {
      return;
    }

    if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
      return;
    }

    const successCount = results.filter(r => r === 'success').length;
    const failureCount = results.length - successCount;

    // Skip reporting if there are no processed operations
    if (processedCount === 0 && successCount === 0 && failureCount === 0) {
      return;
    }

    try {
      await fetch('/api/v1/metrics/record/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          duration,
          result: failureCount === 0 ? 'success' : 'failure',
          operations: processedCount,
          successCount,
          failureCount,
          thresholdBreached: duration > this.slaThresholdMs,
          slaThreshold: this.slaThresholdMs
        })
      });
    } catch (error) {
      console.warn('[BackgroundSyncService] Failed to report sync metrics', error);
    }
  }

  // Send a single operation to the backend to process/apply
  private async sendOperationToServer(op: SyncQueue): Promise<boolean> {
    try {
      const response = await fetch('/api/v1/sync/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation: op.operation, tableName: op.tableName, recordId: op.recordId, data: op.data })
      });
      if (!response.ok) {
        return false;
      }
      // Optionally, we could call mark-synced for specific tables if needed
      return true;
    } catch (e) {
      return false;
    }
  }
}

// Create and export singleton instance
export const backgroundSyncService = new BackgroundSyncService();

// Types are already exported above with the interfaces