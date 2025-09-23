import { SyncQueueStore } from '../database/stores/syncQueueStore';

export interface SyncHealthMetrics {
  totalItems: number;
  pendingItems: number;
  failedItems: number;
  syncedItems: number;
  averageSyncTime: number;
  failureRate: number;
  oldestPendingItem: Date | null;
  syncFrequency: number;
  storageUsage: number;
  healthScore: number;
  healthStatus: 'good' | 'warning' | 'critical';
  alerts: SyncHealthAlert[];
}

export interface SyncHealthAlert {
  id: string;
  type: 'error' | 'warning' | 'info';
  title: string;
  message: string;
  timestamp: Date;
  resolved: boolean;
  actionRequired?: string;
}

export interface SyncHealthThresholds {
  maxFailureRate: number;
  maxPendingItems: number;
  maxAverageSyncTime: number;
  maxStorageUsage: number;
  minSyncFrequency: number;
  maxOldestPendingAge: number; // in hours
}

export class SyncHealthMonitor {
  private static instance: SyncHealthMonitor;
  private thresholds: SyncHealthThresholds;
  private alertCallbacks: ((alert: SyncHealthAlert) => void)[] = [];
  private metricsHistory: SyncHealthMetrics[] = [];
  private monitoringInterval: NodeJS.Timeout | null = null;
  private isMonitoring = false;

  private constructor() {
    this.thresholds = {
      maxFailureRate: 0.1, // 10%
      maxPendingItems: 50,
      maxAverageSyncTime: 30000, // 30 seconds
      maxStorageUsage: 50 * 1024 * 1024, // 50MB
      minSyncFrequency: 0.1, // 0.1 syncs per minute
      maxOldestPendingAge: 24 // 24 hours
    };
  }

  static getInstance(): SyncHealthMonitor {
    if (!SyncHealthMonitor.instance) {
      SyncHealthMonitor.instance = new SyncHealthMonitor();
    }
    return SyncHealthMonitor.instance;
  }

  /**
   * Start monitoring sync health
   */
  startMonitoring(intervalMs: number = 60000): void {
    if (this.isMonitoring) {
      return;
    }

    this.isMonitoring = true;
    this.monitoringInterval = setInterval(async () => {
      try {
        const metrics = await this.calculateHealthMetrics();
        this.metricsHistory.push(metrics);
        
        // Keep only last 100 metrics
        if (this.metricsHistory.length > 100) {
          this.metricsHistory = this.metricsHistory.slice(-100);
        }

        // Check for alerts
        const alerts = this.checkForAlerts(metrics);
        alerts.forEach(alert => {
          this.alertCallbacks.forEach(callback => callback(alert));
        });
      } catch (error) {
        console.error('Error monitoring sync health:', error);
      }
    }, intervalMs);
  }

  /**
   * Stop monitoring sync health
   */
  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
    this.isMonitoring = false;
  }

  /**
   * Calculate current sync health metrics
   */
  async calculateHealthMetrics(): Promise<SyncHealthMetrics> {
    try {
      // Get all queue items
      const allItems = await SyncQueueStore.getAll();
      const now = new Date();

      // Calculate basic metrics
      const totalItems = allItems.length;
      const pendingItems = allItems.filter(item => item.status === 'pending').length;
      const failedItems = allItems.filter(item => item.status === 'failed').length;
      const syncedItems = allItems.filter(item => item.status === 'synced').length;

      // Calculate failure rate
      const failureRate = totalItems > 0 ? failedItems / totalItems : 0;

      // Calculate average sync time (simplified - would need actual sync timestamps)
      const averageSyncTime = this.calculateAverageSyncTime(allItems);

      // Find oldest pending item
      const oldestPendingItem = this.findOldestPendingItem(allItems);

      // Calculate sync frequency (simplified)
      const syncFrequency = this.calculateSyncFrequency();

      // Calculate storage usage
      const storageUsage = this.calculateStorageUsage();

      // Calculate health score (0-100)
      const healthScore = this.calculateHealthScore({
        totalItems,
        pendingItems,
        failedItems,
        syncedItems,
        averageSyncTime,
        failureRate,
        oldestPendingItem,
        syncFrequency,
        storageUsage
      });

      // Determine health status
      const healthStatus = this.determineHealthStatus(healthScore, {
        failureRate,
        pendingItems,
        averageSyncTime,
        storageUsage,
        oldestPendingItem
      });

      // Generate alerts
      const alerts = this.generateAlerts({
        totalItems,
        pendingItems,
        failedItems,
        syncedItems,
        averageSyncTime,
        failureRate,
        oldestPendingItem,
        syncFrequency,
        storageUsage,
        healthScore,
        healthStatus
      });

      return {
        totalItems,
        pendingItems,
        failedItems,
        syncedItems,
        averageSyncTime,
        failureRate,
        oldestPendingItem,
        syncFrequency,
        storageUsage,
        healthScore,
        healthStatus,
        alerts
      };
    } catch (error) {
      console.error('Error calculating sync health metrics:', error);
      throw error;
    }
  }

  /**
   * Subscribe to health alerts
   */
  onAlert(callback: (alert: SyncHealthAlert) => void): () => void {
    this.alertCallbacks.push(callback);
    return () => {
      const index = this.alertCallbacks.indexOf(callback);
      if (index > -1) {
        this.alertCallbacks.splice(index, 1);
      }
    };
  }

  /**
   * Get health metrics history
   */
  getMetricsHistory(): SyncHealthMetrics[] {
    return [...this.metricsHistory];
  }

  /**
   * Get current thresholds
   */
  getThresholds(): SyncHealthThresholds {
    return { ...this.thresholds };
  }

  /**
   * Update thresholds
   */
  updateThresholds(newThresholds: Partial<SyncHealthThresholds>): void {
    this.thresholds = { ...this.thresholds, ...newThresholds };
  }

  /**
   * Calculate average sync time
   */
  private calculateAverageSyncTime(items: any[]): number {
    // This is a simplified calculation
    // In a real implementation, you'd track actual sync start/end times
    const syncedItems = items.filter(item => item.status === 'synced');
    if (syncedItems.length === 0) return 0;

    // Estimate based on retry count and creation time
    return syncedItems.reduce((sum, item) => {
      const age = Date.now() - new Date(item.createdAt).getTime();
      return sum + (age / (item.retryCount + 1));
    }, 0) / syncedItems.length;
  }

  /**
   * Find oldest pending item
   */
  private findOldestPendingItem(items: any[]): Date | null {
    const pendingItems = items.filter(item => item.status === 'pending');
    if (pendingItems.length === 0) return null;

    const oldest = pendingItems.reduce((oldest, item) => {
      const itemDate = new Date(item.createdAt);
      return itemDate < oldest ? itemDate : oldest;
    }, new Date());

    return oldest;
  }

  /**
   * Calculate sync frequency
   */
  private calculateSyncFrequency(): number {
    // This is a simplified calculation
    // In a real implementation, you'd track actual sync events
    const recentMetrics = this.metricsHistory.slice(-10); // Last 10 measurements
    if (recentMetrics.length < 2) return 0;

    const timeSpan = Date.now() - new Date(recentMetrics[0].timestamp || 0).getTime();
    const syncCount = recentMetrics.reduce((sum, metric) => sum + metric.syncedItems, 0);
    
    return syncCount / (timeSpan / 60000); // syncs per minute
  }

  /**
   * Calculate storage usage
   */
  private calculateStorageUsage(): number {
    try {
      // Estimate storage usage based on queue items
      const queueData = localStorage.getItem('syncQueue');
      if (!queueData) return 0;

      return new Blob([queueData]).size;
    } catch (error) {
      console.error('Error calculating storage usage:', error);
      return 0;
    }
  }

  /**
   * Calculate health score (0-100)
   */
  private calculateHealthScore(metrics: Partial<SyncHealthMetrics>): number {
    let score = 100;

    // Deduct points for failures
    if (metrics.failureRate) {
      score -= metrics.failureRate * 50; // Up to 50 points for failures
    }

    // Deduct points for pending items
    if (metrics.pendingItems) {
      const pendingPenalty = Math.min(metrics.pendingItems / this.thresholds.maxPendingItems * 20, 20);
      score -= pendingPenalty;
    }

    // Deduct points for slow sync times
    if (metrics.averageSyncTime) {
      const syncTimePenalty = Math.min(metrics.averageSyncTime / this.thresholds.maxAverageSyncTime * 15, 15);
      score -= syncTimePenalty;
    }

    // Deduct points for old pending items
    if (metrics.oldestPendingItem) {
      const ageHours = (Date.now() - metrics.oldestPendingItem.getTime()) / (1000 * 60 * 60);
      const agePenalty = Math.min(ageHours / this.thresholds.maxOldestPendingAge * 10, 10);
      score -= agePenalty;
    }

    return Math.max(0, Math.min(100, score));
  }

  /**
   * Determine health status
   */
  private determineHealthStatus(healthScore: number, metrics: any): 'good' | 'warning' | 'critical' {
    if (healthScore >= 80) return 'good';
    if (healthScore >= 60) return 'warning';
    return 'critical';
  }

  /**
   * Check for alerts
   */
  private checkForAlerts(metrics: SyncHealthMetrics): SyncHealthAlert[] {
    const alerts: SyncHealthAlert[] = [];

    // High failure rate alert
    if (metrics.failureRate > this.thresholds.maxFailureRate) {
      alerts.push({
        id: `high-failure-rate-${Date.now()}`,
        type: 'error',
        title: 'High Failure Rate',
        message: `Sync failure rate is ${(metrics.failureRate * 100).toFixed(1)}%, exceeding threshold of ${(this.thresholds.maxFailureRate * 100).toFixed(1)}%`,
        timestamp: new Date(),
        resolved: false,
        actionRequired: 'Review failed items and retry or investigate root cause'
      });
    }

    // Too many pending items
    if (metrics.pendingItems > this.thresholds.maxPendingItems) {
      alerts.push({
        id: `too-many-pending-${Date.now()}`,
        type: 'warning',
        title: 'Too Many Pending Items',
        message: `${metrics.pendingItems} items are pending sync, exceeding threshold of ${this.thresholds.maxPendingItems}`,
        timestamp: new Date(),
        resolved: false,
        actionRequired: 'Trigger manual sync or investigate sync issues'
      });
    }

    // Slow sync times
    if (metrics.averageSyncTime > this.thresholds.maxAverageSyncTime) {
      alerts.push({
        id: `slow-sync-${Date.now()}`,
        type: 'warning',
        title: 'Slow Sync Performance',
        message: `Average sync time is ${(metrics.averageSyncTime / 1000).toFixed(1)}s, exceeding threshold of ${(this.thresholds.maxAverageSyncTime / 1000).toFixed(1)}s`,
        timestamp: new Date(),
        resolved: false,
        actionRequired: 'Check network connectivity and server performance'
      });
    }

    // Old pending items
    if (metrics.oldestPendingItem) {
      const ageHours = (Date.now() - metrics.oldestPendingItem.getTime()) / (1000 * 60 * 60);
      if (ageHours > this.thresholds.maxOldestPendingAge) {
        alerts.push({
          id: `old-pending-items-${Date.now()}`,
          type: 'error',
          title: 'Old Pending Items',
          message: `Oldest pending item is ${ageHours.toFixed(1)} hours old, exceeding threshold of ${this.thresholds.maxOldestPendingAge} hours`,
          timestamp: new Date(),
          resolved: false,
          actionRequired: 'Review and retry old pending items'
        });
      }
    }

    // Low sync frequency
    if (metrics.syncFrequency < this.thresholds.minSyncFrequency) {
      alerts.push({
        id: `low-sync-frequency-${Date.now()}`,
        type: 'info',
        title: 'Low Sync Activity',
        message: `Sync frequency is ${metrics.syncFrequency.toFixed(2)} syncs/min, below threshold of ${this.thresholds.minSyncFrequency}`,
        timestamp: new Date(),
        resolved: false,
        actionRequired: 'Check if sync is working properly'
      });
    }

    return alerts;
  }

  /**
   * Generate alerts based on metrics
   */
  private generateAlerts(metrics: SyncHealthMetrics): SyncHealthAlert[] {
    return this.checkForAlerts(metrics);
  }
}

export default SyncHealthMonitor;
