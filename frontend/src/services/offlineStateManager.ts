/**
 * Offline State Manager
 * 
 * Manages application state during offline operations with real-time feedback.
 * Provides offline indicators, queue status, manual sync controls, and graceful degradation.
 */

import type { NetworkStatus, SyncStats, InspectionData } from '../types/offline';
import { networkService } from './networkService';
import { backgroundSyncService } from './BackgroundSyncService';
import { offlineDB } from './offlineDatabase';
import { conflictResolutionService } from './conflictResolutionService';

export interface OfflineState {
  isOnline: boolean;
  networkStatus: NetworkStatus;
  syncStats: SyncStats;
  queueStatus: {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    conflicts: number;
  };
  lastSyncTime: Date | null;
  nextSyncTime: Date | null;
  isSyncing: boolean;
  syncProgress: number;
  errors: OfflineError[];
  warnings: OfflineWarning[];
  degradedFeatures: string[];
  optimisticUpdates: OptimisticUpdate[];
}

export interface OfflineError {
  id: string;
  type: 'sync' | 'validation' | 'network' | 'storage' | 'conflict' | 'initialization' | 'rollback' | 'state_refresh';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  details?: any;
  timestamp: Date;
  resolved: boolean;
  resolvedAt?: Date;
  action?: string;
}

export interface OfflineWarning {
  id: string;
  type: 'storage' | 'performance' | 'sync' | 'network';
  message: string;
  details?: any;
  timestamp: Date;
  dismissed: boolean;
  dismissedAt?: Date;
}

export interface OptimisticUpdate {
  id: string;
  type: 'create' | 'update' | 'delete';
  tableName: string;
  recordId: string;
  data: any;
  originalData?: any;
  timestamp: Date;
  status: 'pending' | 'syncing' | 'completed' | 'failed' | 'rolled_back';
  error?: string;
}

export interface OfflineStateConfig {
  enableOptimisticUpdates: boolean;
  enableGracefulDegradation: boolean;
  maxErrors: number;
  maxWarnings: number;
  errorRetentionDays: number;
  warningRetentionDays: number;
  syncProgressUpdateInterval: number;
  stateUpdateInterval: number;
}

export class OfflineStateManager {
  private state: OfflineState;
  private config: OfflineStateConfig;
  private listeners: Set<(state: OfflineState) => void> = new Set();
  private updateInterval: NodeJS.Timeout | null = null;
  private syncProgressInterval: NodeJS.Timeout | null = null;
  private isInitialized = false;

  constructor(config: Partial<OfflineStateConfig> = {}) {
    this.config = {
      enableOptimisticUpdates: true,
      enableGracefulDegradation: true,
      maxErrors: 100,
      maxWarnings: 50,
      errorRetentionDays: 7,
      warningRetentionDays: 3,
      syncProgressUpdateInterval: 1000,
      stateUpdateInterval: 5000,
      ...config
    };

    this.state = this.createInitialState();
  }

  /**
   * Initialize the offline state manager
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Initialize network monitoring
      networkService.addListener(this.handleNetworkChange.bind(this));
      
      // Initialize sync monitoring
      // Note: backgroundSyncService doesn't have addListener method yet
      // await backgroundSyncService.addListener(this.handleSyncChange.bind(this));
      
      // Start periodic state updates
      this.startStateUpdates();
      
      // Load initial state
      await this.refreshState();
      
      this.isInitialized = true;
    } catch (error) {
      this.addError('initialization', 'critical', 'Failed to initialize offline state manager', error);
    }
  }

  /**
   * Get current offline state
   */
  getState(): OfflineState {
    return { ...this.state };
  }

  /**
   * Subscribe to state changes
   */
  subscribe(listener: (state: OfflineState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Force sync all pending operations
   */
  async forceSync(): Promise<void> {
    try {
      this.state.isSyncing = true;
      this.state.syncProgress = 0;
      this.notifyListeners();

      await backgroundSyncService.forceSync();
      
      this.state.isSyncing = false;
      this.state.syncProgress = 100;
      this.state.lastSyncTime = new Date();
      this.notifyListeners();

      // Clear progress after a delay
      setTimeout(() => {
        this.state.syncProgress = 0;
        this.notifyListeners();
      }, 2000);
    } catch (error) {
      this.state.isSyncing = false;
      this.state.syncProgress = 0;
      this.addError('sync', 'high', 'Force sync failed', error);
      this.notifyListeners();
    }
  }

  /**
   * Add an optimistic update
   */
  addOptimisticUpdate(
    type: 'create' | 'update' | 'delete',
    tableName: string,
    recordId: string,
    data: any,
    originalData?: any
  ): string {
    if (!this.config.enableOptimisticUpdates) return '';

    const update: OptimisticUpdate = {
      id: crypto.randomUUID(),
      type,
      tableName,
      recordId,
      data,
      originalData,
      timestamp: new Date(),
      status: 'pending'
    };

    this.state.optimisticUpdates.push(update);
    this.notifyListeners();

    return update.id;
  }

  /**
   * Update optimistic update status
   */
  updateOptimisticUpdate(
    id: string,
    status: OptimisticUpdate['status'],
    error?: string
  ): void {
    const update = this.state.optimisticUpdates.find(u => u.id === id);
    if (update) {
      update.status = status;
      if (error) update.error = error;
      this.notifyListeners();
    }
  }

  /**
   * Rollback optimistic update
   */
  async rollbackOptimisticUpdate(id: string): Promise<void> {
    const update = this.state.optimisticUpdates.find(u => u.id === id);
    if (!update || update.status === 'rolled_back') return;

    try {
      // Rollback the operation
      if (update.type === 'create') {
        await offlineDB.deleteInspection(update.recordId);
      } else if (update.type === 'update' && update.originalData) {
        await offlineDB.updateInspection(update.recordId, update.originalData);
      } else if (update.type === 'delete' && update.originalData) {
        await offlineDB.addInspection(update.originalData);
      }

      update.status = 'rolled_back';
      this.notifyListeners();
    } catch (error) {
      this.addError('rollback', 'high', 'Failed to rollback optimistic update', error);
    }
  }

  /**
   * Add error to state
   */
  addError(
    type: OfflineError['type'],
    severity: OfflineError['severity'],
    message: string,
    details?: any,
    action?: string
  ): void {
    const error: OfflineError = {
      id: crypto.randomUUID(),
      type,
      severity,
      message,
      details,
      timestamp: new Date(),
      resolved: false,
      action
    };

    this.state.errors.push(error);
    
    // Limit error count
    if (this.state.errors.length > this.config.maxErrors) {
      this.state.errors = this.state.errors.slice(-this.config.maxErrors);
    }

    this.notifyListeners();
  }

  /**
   * Add warning to state
   */
  addWarning(
    type: OfflineWarning['type'],
    message: string,
    details?: any
  ): void {
    const warning: OfflineWarning = {
      id: crypto.randomUUID(),
      type,
      message,
      details,
      timestamp: new Date(),
      dismissed: false
    };

    this.state.warnings.push(warning);
    
    // Limit warning count
    if (this.state.warnings.length > this.config.maxWarnings) {
      this.state.warnings = this.state.warnings.slice(-this.config.maxWarnings);
    }

    this.notifyListeners();
  }

  /**
   * Resolve error
   */
  resolveError(id: string): void {
    const error = this.state.errors.find(e => e.id === id);
    if (error) {
      error.resolved = true;
      error.resolvedAt = new Date();
      this.notifyListeners();
    }
  }

  /**
   * Dismiss warning
   */
  dismissWarning(id: string): void {
    const warning = this.state.warnings.find(w => w.id === id);
    if (warning) {
      warning.dismissed = true;
      warning.dismissedAt = new Date();
      this.notifyListeners();
    }
  }

  /**
   * Clear resolved errors and dismissed warnings
   */
  clearResolvedItems(): void {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.config.errorRetentionDays);

    this.state.errors = this.state.errors.filter(
      e => !e.resolved || e.timestamp > cutoffDate
    );

    const warningCutoffDate = new Date();
    warningCutoffDate.setDate(warningCutoffDate.getDate() - this.config.warningRetentionDays);

    this.state.warnings = this.state.warnings.filter(
      w => !w.dismissed || w.timestamp > warningCutoffDate
    );

    this.notifyListeners();
  }

  /**
   * Get degraded features based on current state
   */
  getDegradedFeatures(): string[] {
    const features: string[] = [];

    if (!this.state.isOnline) {
      features.push('real-time-sync', 'live-updates', 'cloud-backup');
    }

    if (this.state.networkStatus.quality === 'poor') {
      features.push('high-bandwidth-features', 'media-upload');
    }

    if (this.state.queueStatus.failed > 5) {
      features.push('auto-sync', 'background-processing');
    }

    if (this.state.errors.some(e => e.type === 'storage' && e.severity === 'high')) {
      features.push('data-export', 'bulk-operations');
    }

    return features;
  }

  /**
   * Get user-friendly status message
   */
  getStatusMessage(): string {
    if (!this.state.isOnline) {
      return 'You are currently offline. Some features may be limited.';
    }

    if (this.state.isSyncing) {
      return `Syncing data... ${this.state.syncProgress}% complete`;
    }

    if (this.state.queueStatus.pending > 0) {
      return `${this.state.queueStatus.pending} operations pending sync`;
    }

    if (this.state.errors.some(e => !e.resolved && e.severity === 'critical')) {
      return 'Critical errors detected. Please check the error log.';
    }

    if (this.state.warnings.some(w => !w.dismissed)) {
      return 'Warnings detected. Check the status panel for details.';
    }

    return 'All systems operational';
  }

  /**
   * Get sync health score (0-100)
   */
  getSyncHealthScore(): number {
    let score = 100;

    // Deduct for errors
    this.state.errors.forEach(error => {
      if (!error.resolved) {
        switch (error.severity) {
          case 'critical': score -= 30; break;
          case 'high': score -= 20; break;
          case 'medium': score -= 10; break;
          case 'low': score -= 5; break;
        }
      }
    });

    // Deduct for failed operations
    const totalOps = this.state.queueStatus.pending + this.state.queueStatus.completed + this.state.queueStatus.failed;
    if (totalOps > 0) {
      const failureRate = this.state.queueStatus.failed / totalOps;
      score -= failureRate * 40;
    }

    // Deduct for offline time
    if (!this.state.isOnline) {
      score -= 20;
    }

    return Math.max(0, Math.min(100, score));
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<OfflineStateConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
    }

    if (this.syncProgressInterval) {
      clearInterval(this.syncProgressInterval);
      this.syncProgressInterval = null;
    }

    this.listeners.clear();
    this.isInitialized = false;
  }

  /**
   * Create initial state
   */
  private createInitialState(): OfflineState {
    return {
      isOnline: navigator.onLine,
      networkStatus: {
        online: navigator.onLine,
        connectionType: 'unknown',
        effectiveType: 'unknown',
        downlink: 0,
        rtt: 0,
        quality: navigator.onLine ? 'good' : 'offline',
        lastChecked: new Date()
      },
      syncStats: {
        totalOperations: 0,
        completedOperations: 0,
        failedOperations: 0,
        pendingOperations: 0,
        conflictOperations: 0,
        averageSyncTime: 0,
        lastSyncTime: null,
        successRate: 100,
        errorRate: 0
      },
      queueStatus: {
        pending: 0,
        processing: 0,
        completed: 0,
        failed: 0,
        conflicts: 0
      },
      lastSyncTime: null,
      nextSyncTime: null,
      isSyncing: false,
      syncProgress: 0,
      errors: [],
      warnings: [],
      degradedFeatures: [],
      optimisticUpdates: []
    };
  }

  /**
   * Refresh state from services
   */
  private async refreshState(): Promise<void> {
    try {
      // Update network status
      const networkStatus = await networkService.getStatus();
      this.state.networkStatus = {
        online: networkStatus.isOnline,
        connectionType: networkStatus.connectionType,
        effectiveType: networkStatus.effectiveType,
        downlink: networkStatus.downlink,
        rtt: networkStatus.rtt,
        quality: networkStatus.effectiveType === '4g' ? 'excellent' : 
                networkStatus.effectiveType === '3g' ? 'good' :
                networkStatus.effectiveType === '2g' ? 'fair' : 'poor',
        lastChecked: networkStatus.lastChecked
      };
      this.state.isOnline = this.state.networkStatus.online;

      // Update sync stats
      const syncProgress = await backgroundSyncService.getSyncProgress();
      this.state.syncStats = {
        totalOperations: syncProgress.total,
        completedOperations: syncProgress.completed,
        failedOperations: syncProgress.failed,
        pendingOperations: syncProgress.pending,
        conflictOperations: syncProgress.conflicts,
        averageSyncTime: 0, // Not available in SyncProgress
        lastSyncTime: null, // Not available in SyncProgress
        successRate: syncProgress.total > 0 ? (syncProgress.completed / syncProgress.total) * 100 : 100,
        errorRate: syncProgress.total > 0 ? (syncProgress.failed / syncProgress.total) * 100 : 0
      };

      // Update queue status
      const pendingOps = await offlineDB.getPendingSyncOperations();
      this.state.queueStatus = {
        pending: pendingOps.length,
        processing: this.state.isSyncing ? 1 : 0,
        completed: this.state.syncStats.completedOperations,
        failed: this.state.syncStats.failedOperations,
        conflicts: this.state.syncStats.conflictOperations
      };

      // Update degraded features
      this.state.degradedFeatures = this.getDegradedFeatures();

      this.notifyListeners();
    } catch (error) {
      this.addError('state_refresh', 'medium', 'Failed to refresh state', error);
    }
  }

  /**
   * Start periodic state updates
   */
  private startStateUpdates(): void {
    this.updateInterval = setInterval(() => {
      this.refreshState();
    }, this.config.stateUpdateInterval);

    this.syncProgressInterval = setInterval(() => {
      if (this.state.isSyncing) {
        // Update sync progress (simplified - in real implementation, get from sync service)
        this.state.syncProgress = Math.min(100, this.state.syncProgress + 10);
        this.notifyListeners();
      }
    }, this.config.syncProgressUpdateInterval);
  }

  /**
   * Handle network changes
   */
  private handleNetworkChange(status: any): void {
    this.state.networkStatus = {
      online: status.online,
      connectionType: status.connectionType,
      effectiveType: status.effectiveType,
      downlink: status.downlink,
      rtt: status.rtt,
      quality: status.quality,
      lastChecked: status.lastChecked
    };
    this.state.isOnline = status.online;
    this.state.degradedFeatures = this.getDegradedFeatures();
    this.notifyListeners();
  }

  /**
   * Handle sync changes
   */
  private handleSyncChange(stats: any): void {
    this.state.syncStats = {
      totalOperations: stats.total || 0,
      completedOperations: stats.completed || 0,
      failedOperations: stats.failed || 0,
      pendingOperations: stats.pending || 0,
      conflictOperations: stats.conflicts || 0,
      averageSyncTime: 0, // Not available
      lastSyncTime: null, // Not available
      successRate: (stats.total || 0) > 0 ? ((stats.completed || 0) / (stats.total || 0)) * 100 : 100,
      errorRate: (stats.total || 0) > 0 ? ((stats.failed || 0) / (stats.total || 0)) * 100 : 0
    };
    this.state.queueStatus = {
      pending: stats.pending || 0,
      processing: this.state.isSyncing ? 1 : 0,
      completed: stats.completed || 0,
      failed: stats.failed || 0,
      conflicts: stats.conflicts || 0
    };
    this.notifyListeners();
  }

  /**
   * Notify all listeners of state changes
   */
  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      try {
        listener(this.getState());
      } catch (error) {
        console.error('Error in state listener:', error);
      }
    });
  }
}

// Export singleton instance
export const offlineStateManager = new OfflineStateManager();
