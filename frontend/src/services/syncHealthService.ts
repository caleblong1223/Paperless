import { backgroundSyncService } from './BackgroundSyncService';
import { networkService } from './networkService';
import { offlineStateManager } from './offlineStateManager';
import { conflictResolutionService } from './conflictResolutionService';

export interface SyncHealthMetrics {
  // Overall Health
  healthScore: number; // 0-100
  status: 'healthy' | 'degraded' | 'critical' | 'unknown';
  lastUpdated: Date;
  
  // Sync Performance
  syncSuccessRate: number; // 0-1
  averageSyncDuration: number; // milliseconds
  totalSyncs: number;
  successfulSyncs: number;
  failedSyncs: number;
  lastSyncDuration: number; // milliseconds
  thresholdBreaches: number;
  slaThreshold: number; // milliseconds
  slaBreached: boolean;
  
  // Data Throughput
  dataThroughput: number; // MB/s
  totalDataSynced: number; // MB
  averageDataPerSync: number; // MB
  
  // Error Metrics
  errorRate: number; // 0-1
  errorCount: number;
  errorTypes: Record<string, number>;
  lastError?: {
    message: string;
    timestamp: Date;
    type: string;
  };
  
  // Conflict Metrics
  conflictRate: number; // 0-1
  totalConflicts: number;
  resolvedConflicts: number;
  unresolvedConflicts: number;
  conflictResolutionSuccessRate: number; // 0-1
  
  // Network Metrics
  networkQuality: 'excellent' | 'good' | 'fair' | 'poor' | 'offline' | 'unknown';
  averageNetworkLatency: number; // milliseconds
  networkUtilization: number; // 0-1
  
  // Queue Metrics
  queueLength: number;
  averageQueueProcessingTime: number; // milliseconds
  oldestPendingItem?: Date;
  
  // Storage Metrics
  storageUsage: number; // MB
  storageLimit: number; // MB
  storageUtilization: number; // 0-1
  
  // Timestamps
  lastSuccessfulSync?: Date;
  lastSyncAttempt?: Date;
  nextScheduledSync?: Date;
}

export interface SyncHealthAlert {
  id: string;
  type: 'error' | 'warning' | 'info';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  timestamp: Date;
  resolved: boolean;
  resolvedAt?: Date;
  metadata?: Record<string, any>;
}

export interface SyncHealthConfig {
  healthCheckInterval: number; // milliseconds
  alertThresholds: {
    errorRate: number; // 0-1
    conflictRate: number; // 0-1
    syncDuration: number; // milliseconds
    storageUtilization: number; // 0-1
    healthScore: number; // 0-100
  };
  retentionPeriod: number; // days
  enableAlerts: boolean;
  alertCooldown: number; // milliseconds
}

export class SyncHealthService {
  private config: SyncHealthConfig;
  private metrics: SyncHealthMetrics;
  private alerts: SyncHealthAlert[] = [];
  private healthCheckInterval?: NodeJS.Timeout;
  private listeners: Set<(metrics: SyncHealthMetrics) => void> = new Set();
  private alertListeners: Set<(alert: SyncHealthAlert) => void> = new Set();
  private historicalData: Array<{ timestamp: Date; metrics: Partial<SyncHealthMetrics> }> = [];

  constructor(config?: Partial<SyncHealthConfig>) {
    this.config = {
      healthCheckInterval: 30000, // 30 seconds
      alertThresholds: {
        errorRate: 0.1, // 10%
        conflictRate: 0.05, // 5%
        syncDuration: 30000, // 30 seconds
        storageUtilization: 0.8, // 80%
        healthScore: 70 // 70/100
      },
      retentionPeriod: 30, // 30 days
      enableAlerts: true,
      alertCooldown: 300000, // 5 minutes
      ...config
    };

    this.metrics = this.initializeMetrics();
  }

  async initialize(): Promise<void> {
    try {
      // Start health monitoring
      this.startHealthMonitoring();
      
      // Load historical data
      await this.loadHistoricalData();
      
      // Perform initial health check
      await this.performHealthCheck();
      
      console.log('SyncHealthService initialized successfully');
    } catch (error) {
      console.error('Failed to initialize SyncHealthService:', error);
      throw error;
    }
  }

  private initializeMetrics(): SyncHealthMetrics {
    return {
      healthScore: 100,
      status: 'unknown',
      lastUpdated: new Date(),
      syncSuccessRate: 1,
      averageSyncDuration: 0,
      totalSyncs: 0,
      successfulSyncs: 0,
      failedSyncs: 0,
      lastSyncDuration: 0,
      thresholdBreaches: 0,
      slaThreshold: this.config.alertThresholds.syncDuration,
      slaBreached: false,
      dataThroughput: 0,
      totalDataSynced: 0,
      averageDataPerSync: 0,
      errorRate: 0,
      errorCount: 0,
      errorTypes: {},
      conflictRate: 0,
      totalConflicts: 0,
      resolvedConflicts: 0,
      unresolvedConflicts: 0,
      conflictResolutionSuccessRate: 1,
      networkQuality: 'unknown',
      averageNetworkLatency: 0,
      networkUtilization: 0,
      queueLength: 0,
      averageQueueProcessingTime: 0,
      storageUsage: 0,
      storageLimit: 100, // 100MB default
      storageUtilization: 0,
    };
  }

  private startHealthMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    this.healthCheckInterval = setInterval(async () => {
      try {
        await this.performHealthCheck();
      } catch (error) {
        console.error('Health check failed:', error);
      }
    }, this.config.healthCheckInterval);
  }

  private async performHealthCheck(): Promise<void> {
    try {
      // Gather data from all services
      const syncStats = backgroundSyncService.getSyncProgress();
      const networkStatus = networkService.getStatus();
      const offlineState = offlineStateManager.getState();
      const conflictStats = conflictResolutionService.getConflictStats();

      // Calculate metrics
      const newMetrics = await this.calculateMetrics({
        syncStats,
        networkStatus,
        offlineState,
        conflictStats
      });

      // Update metrics
      this.metrics = { ...this.metrics, ...newMetrics, lastUpdated: new Date() };

      // Store historical data
      this.storeHistoricalData();

      // Check for alerts
      if (this.config.enableAlerts) {
        await this.checkAlerts();
      }

      // Notify listeners
      this.notifyListeners();

    } catch (error) {
      console.error('Health check failed:', error);
      this.addError('Health check failed', error as Error);
    }
  }

  private async calculateMetrics(data: {
    syncStats: any;
    networkStatus: any;
    offlineState: any;
    conflictStats: any;
  }): Promise<Partial<SyncHealthMetrics>> {
    const { syncStats, networkStatus, offlineState, conflictStats } = data;

    const totalSyncs = typeof syncStats.total === 'number' ? syncStats.total : this.metrics.totalSyncs;
    const successfulSyncs = typeof syncStats.completed === 'number' ? syncStats.completed : this.metrics.successfulSyncs;
    const failedSyncs = typeof syncStats.failed === 'number'
      ? syncStats.failed
      : Math.max(0, totalSyncs - successfulSyncs);
    const syncSuccessRate = totalSyncs > 0 ? successfulSyncs / totalSyncs : 1;

    const averageSyncDuration = typeof syncStats.averageDuration === 'number'
      ? syncStats.averageDuration
      : this.metrics.averageSyncDuration;
    const lastSyncDuration = typeof syncStats.lastDuration === 'number'
      ? syncStats.lastDuration
      : this.metrics.lastSyncDuration;
    const thresholdBreaches = typeof syncStats.thresholdBreaches === 'number'
      ? syncStats.thresholdBreaches
      : this.metrics.thresholdBreaches;
    const slaThreshold = typeof syncStats.slaThreshold === 'number'
      ? syncStats.slaThreshold
      : this.config.alertThresholds.syncDuration;
    const slaBreached = typeof syncStats.slaBreached === 'boolean'
      ? syncStats.slaBreached
      : lastSyncDuration > slaThreshold;

    const errorCount = failedSyncs;
    const errorRate = totalSyncs > 0 ? errorCount / totalSyncs : 0;

    // Calculate conflict metrics
    const totalConflicts = conflictStats.totalConflicts || 0;
    const resolvedConflicts = conflictStats.resolvedConflicts || 0;
    const conflictRate = totalSyncs > 0 ? totalConflicts / totalSyncs : 0;
    const conflictResolutionSuccessRate = totalConflicts > 0 ? resolvedConflicts / totalConflicts : 1;

    // Calculate data throughput
    const dataThroughput = this.calculateDataThroughput({
      averageDuration: averageSyncDuration,
      totalDataSize: syncStats.totalDataSize
    });

    // Calculate network quality
    const networkQuality = this.calculateNetworkQuality(networkStatus);

    // Calculate storage utilization
    const storageUsage = this.calculateStorageUsage();
    const storageUtilization = this.metrics.storageLimit > 0 ? storageUsage / this.metrics.storageLimit : 0;

    const queueLength = typeof syncStats.pending === 'number'
      ? syncStats.pending
      : this.metrics.queueLength;
    const averageQueueProcessingTime = typeof syncStats.averageProcessingTime === 'number'
      ? syncStats.averageProcessingTime
      : this.metrics.averageQueueProcessingTime;

    const lastSuccessfulSync = syncStats.lastSuccessfulSync
      ? new Date(syncStats.lastSuccessfulSync)
      : this.metrics.lastSuccessfulSync;
    const lastSyncAttempt = syncStats.lastSyncAttempt
      ? new Date(syncStats.lastSyncAttempt)
      : this.metrics.lastSyncAttempt;

    // Calculate overall health score
    const healthScore = this.calculateHealthScore({
      syncSuccessRate,
      errorRate,
      conflictRate,
      networkQuality,
      storageUtilization,
      offlineState
    });

    return {
      syncSuccessRate,
      averageSyncDuration,
      totalSyncs,
      successfulSyncs,
      failedSyncs,
      lastSyncDuration,
      thresholdBreaches,
      slaThreshold,
      slaBreached,
      dataThroughput,
      errorRate,
      errorCount,
      conflictRate,
      totalConflicts,
      resolvedConflicts,
      unresolvedConflicts: totalConflicts - resolvedConflicts,
      conflictResolutionSuccessRate,
      networkQuality,
      averageNetworkLatency: networkStatus.latency || 0,
      networkUtilization: networkStatus.utilization || 0,
      queueLength,
      averageQueueProcessingTime,
      storageUsage,
      storageUtilization,
      lastSuccessfulSync,
      lastSyncAttempt,
      healthScore,
      status: this.getHealthStatus(healthScore)
    };
  }

  private calculateDataThroughput(syncStats: any): number {
    // Calculate MB/s based on recent sync data
    const dataSize = syncStats.totalDataSize || 0; // bytes
    const duration = syncStats.averageDuration || 1000; // milliseconds
    return duration > 0 ? (dataSize / (1024 * 1024)) / (duration / 1000) : 0;
  }

  private calculateNetworkQuality(networkStatus: any): 'excellent' | 'good' | 'fair' | 'poor' | 'offline' {
    if (!networkStatus.isOnline) return 'offline';
    
    const latency = networkStatus.latency || 0;
    const effectiveType = networkStatus.effectiveType || 'unknown';
    
    if (latency < 100 && effectiveType === '4g') return 'excellent';
    if (latency < 200 && (effectiveType === '4g' || effectiveType === '3g')) return 'good';
    if (latency < 500) return 'fair';
    return 'poor';
  }

  private calculateStorageUsage(): number {
    // This would integrate with the storage manager
    // For now, return a placeholder
    return 0;
  }

  private calculateHealthScore(factors: {
    syncSuccessRate: number;
    errorRate: number;
    conflictRate: number;
    networkQuality: string;
    storageUtilization: number;
    offlineState: any;
  }): number {
    let score = 100;

    // Reduce score based on error rate
    score -= factors.errorRate * 30;

    // Reduce score based on conflict rate
    score -= factors.conflictRate * 20;

    // Reduce score based on sync success rate
    score -= (1 - factors.syncSuccessRate) * 25;

    // Reduce score based on network quality
    switch (factors.networkQuality) {
      case 'offline': score -= 50; break;
      case 'poor': score -= 30; break;
      case 'fair': score -= 15; break;
      case 'good': score -= 5; break;
      case 'excellent': break;
    }

    // Reduce score based on storage utilization
    if (factors.storageUtilization > 0.9) score -= 20;
    else if (factors.storageUtilization > 0.8) score -= 10;

    // Reduce score if offline
    if (!factors.offlineState.isOnline) score -= 20;

    return Math.max(0, Math.min(100, score));
  }

  private getHealthStatus(healthScore: number): 'healthy' | 'degraded' | 'critical' | 'unknown' {
    if (healthScore >= 90) return 'healthy';
    if (healthScore >= 70) return 'degraded';
    if (healthScore >= 30) return 'critical';
    return 'unknown';
  }

  private async checkAlerts(): Promise<void> {
    const thresholds = this.config.alertThresholds;
    const now = new Date();

    // Check error rate threshold
    if (this.metrics.errorRate > thresholds.errorRate) {
      await this.createAlert({
        type: 'error',
        severity: 'high',
        title: 'High Error Rate',
        message: `Sync error rate is ${(this.metrics.errorRate * 100).toFixed(1)}%, exceeding threshold of ${(thresholds.errorRate * 100).toFixed(1)}%`,
        metadata: { errorRate: this.metrics.errorRate, threshold: thresholds.errorRate }
      });
    }

    // Check conflict rate threshold
    if (this.metrics.conflictRate > thresholds.conflictRate) {
      await this.createAlert({
        type: 'warning',
        severity: 'medium',
        title: 'High Conflict Rate',
        message: `Sync conflict rate is ${(this.metrics.conflictRate * 100).toFixed(1)}%, exceeding threshold of ${(thresholds.conflictRate * 100).toFixed(1)}%`,
        metadata: { conflictRate: this.metrics.conflictRate, threshold: thresholds.conflictRate }
      });
    }

    // Check direct SLA breach on last sync
    if (this.metrics.slaBreached) {
      await this.createAlert({
        type: 'warning',
        severity: 'high',
        title: 'Sync SLA Breach',
        message: `Last sync duration was ${(this.metrics.lastSyncDuration / 1000).toFixed(1)}s (SLA ${(this.metrics.slaThreshold / 1000).toFixed(1)}s).`,
        metadata: {
          lastSyncDuration: this.metrics.lastSyncDuration,
          slaThreshold: this.metrics.slaThreshold,
          thresholdBreaches: this.metrics.thresholdBreaches
        }
      });
    }

    // Surface cumulative breaches for visibility
    if (!this.metrics.slaBreached && this.metrics.thresholdBreaches > 0) {
      await this.createAlert({
        type: 'info',
        severity: 'medium',
        title: 'Sync SLA Warning',
        message: `Sync SLA has been exceeded ${this.metrics.thresholdBreaches} time(s).`,
        metadata: {
          thresholdBreaches: this.metrics.thresholdBreaches,
          slaThreshold: this.metrics.slaThreshold
        }
      });
    }

    // Check sync duration threshold
    if (this.metrics.averageSyncDuration > thresholds.syncDuration) {
      await this.createAlert({
        type: 'warning',
        severity: 'medium',
        title: 'Slow Sync Performance',
        message: `Average sync duration is ${(this.metrics.averageSyncDuration / 1000).toFixed(1)}s, exceeding threshold of ${(thresholds.syncDuration / 1000).toFixed(1)}s`,
        metadata: { duration: this.metrics.averageSyncDuration, threshold: thresholds.syncDuration }
      });
    }

    // Check storage utilization threshold
    if (this.metrics.storageUtilization > thresholds.storageUtilization) {
      await this.createAlert({
        type: 'warning',
        severity: 'high',
        title: 'High Storage Usage',
        message: `Storage utilization is ${(this.metrics.storageUtilization * 100).toFixed(1)}%, exceeding threshold of ${(thresholds.storageUtilization * 100).toFixed(1)}%`,
        metadata: { utilization: this.metrics.storageUtilization, threshold: thresholds.storageUtilization }
      });
    }

    // Check health score threshold
    if (this.metrics.healthScore < thresholds.healthScore) {
      await this.createAlert({
        type: 'error',
        severity: 'critical',
        title: 'Poor Sync Health',
        message: `Sync health score is ${this.metrics.healthScore.toFixed(1)}/100, below threshold of ${thresholds.healthScore}`,
        metadata: { healthScore: this.metrics.healthScore, threshold: thresholds.healthScore }
      });
    }
  }

  private async createAlert(alertData: Omit<SyncHealthAlert, 'id' | 'timestamp' | 'resolved'>): Promise<void> {
    const alert: SyncHealthAlert = {
      ...alertData,
      id: crypto.randomUUID(),
      timestamp: new Date(),
      resolved: false
    };

    // Check for duplicate alerts within cooldown period
    const recentAlert = this.alerts.find(a => 
      a.title === alert.title && 
      !a.resolved && 
      (Date.now() - a.timestamp.getTime()) < this.config.alertCooldown
    );

    if (recentAlert) {
      return; // Skip duplicate alert
    }

    this.alerts.push(alert);
    this.notifyAlertListeners(alert);
  }

  private addError(message: string, error: Error): void {
    this.metrics.errorCount++;
    this.metrics.errorTypes[error.name] = (this.metrics.errorTypes[error.name] || 0) + 1;
    this.metrics.lastError = {
      message,
      timestamp: new Date(),
      type: error.name
    };
  }

  private storeHistoricalData(): void {
    const dataPoint = {
      timestamp: new Date(),
      metrics: {
        healthScore: this.metrics.healthScore,
        syncSuccessRate: this.metrics.syncSuccessRate,
        errorRate: this.metrics.errorRate,
        conflictRate: this.metrics.conflictRate,
        dataThroughput: this.metrics.dataThroughput,
        storageUtilization: this.metrics.storageUtilization
      }
    };

    this.historicalData.push(dataPoint);

    // Clean up old data
    const cutoffDate = new Date(Date.now() - this.config.retentionPeriod * 24 * 60 * 60 * 1000);
    this.historicalData = this.historicalData.filter(d => d.timestamp > cutoffDate);
  }

  private async loadHistoricalData(): Promise<void> {
    // This would load from persistent storage
    // For now, initialize with empty array
    this.historicalData = [];
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      try {
        listener(this.metrics);
      } catch (error) {
        console.error('Error notifying health listener:', error);
      }
    });
  }

  private notifyAlertListeners(alert: SyncHealthAlert): void {
    this.alertListeners.forEach(listener => {
      try {
        listener(alert);
      } catch (error) {
        console.error('Error notifying alert listener:', error);
      }
    });
  }

  // Public API methods
  getMetrics(): SyncHealthMetrics {
    return { ...this.metrics };
  }

  getAlerts(): SyncHealthAlert[] {
    return [...this.alerts];
  }

  getActiveAlerts(): SyncHealthAlert[] {
    return this.alerts.filter(alert => !alert.resolved);
  }

  async resolveAlert(alertId: string): Promise<void> {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.resolved = true;
      alert.resolvedAt = new Date();
    }
  }

  getHistoricalData(days: number = 7): Array<{ timestamp: Date; metrics: Partial<SyncHealthMetrics> }> {
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return this.historicalData.filter(d => d.timestamp > cutoffDate);
  }

  subscribe(listener: (metrics: SyncHealthMetrics) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  subscribeToAlerts(listener: (alert: SyncHealthAlert) => void): () => void {
    this.alertListeners.add(listener);
    return () => this.alertListeners.delete(listener);
  }

  updateConfig(newConfig: Partial<SyncHealthConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  async forceHealthCheck(): Promise<void> {
    await this.performHealthCheck();
  }

  cleanup(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = undefined;
    }
    this.listeners.clear();
    this.alertListeners.clear();
  }
}

// Export singleton instance
export const syncHealthService = new SyncHealthService();
