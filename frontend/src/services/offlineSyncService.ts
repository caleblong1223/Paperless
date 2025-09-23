/**
 * Enhanced Offline Sync Service
 * Comprehensive offline scanning sync with error handling, conflict resolution, and batch processing
 */

export interface OfflineScanData {
  id: string;
  barcode: string;
  timestamp: number;
  stationId?: number;
  panelType?: string;
  powerRating?: string;
  encryptedData: string;
  synced: boolean;
  retryCount: number;
  lastSyncAttempt?: number;
  syncError?: string;
}

export interface SyncStatus {
  total: number;
  synced: number;
  pending: number;
  failed: number;
  retrying: number;
  lastSyncTime?: number;
  isOnline: boolean;
  syncInProgress: boolean;
}

export interface SyncResult {
  synced: number;
  failed: number;
  conflicts: number;
  retries: number;
  errors: Array<{
    scanId: string;
    error: string;
    retryable: boolean;
  }>;
}

export interface SyncOptions {
  batchSize: number;
  maxRetries: number;
  retryDelay: number;
  conflictResolution: 'latest' | 'manual' | 'skip';
  forceSync: boolean;
}

class OfflineSyncService {
  private readonly STORAGE_KEY = 'offlineScans';
  private readonly SYNC_STATUS_KEY = 'syncStatus';
  private readonly MAX_BATCH_SIZE = 10;
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY = 5000; // 5 seconds
  private readonly SYNC_INTERVAL = 30000; // 30 seconds

  private syncInterval: NodeJS.Timeout | null = null;
  private isOnline: boolean = navigator.onLine;

  constructor() {
    this.setupOnlineOfflineListeners();
    this.startAutoSync();
  }

  /**
   * Setup online/offline event listeners
   */
  private setupOnlineOfflineListeners(): void {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.triggerSync();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.stopAutoSync();
    });
  }

  /**
   * Start automatic sync process
   */
  public startAutoSync(): void {
    if (this.syncInterval) return;

    this.syncInterval = setInterval(async () => {
      if (this.isOnline) {
        await this.syncOfflineScans();
      }
    }, this.SYNC_INTERVAL);
  }

  /**
   * Stop automatic sync process
   */
  public stopAutoSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  /**
   * Get offline scan status
   */
  public async getSyncStatus(): Promise<SyncStatus> {
    try {
      const scans = await this.getAllOfflineScans();
      const now = Date.now();
      
      const status: SyncStatus = {
        total: scans.length,
        synced: scans.filter(scan => scan.synced).length,
        pending: scans.filter(scan => !scan.synced && scan.retryCount < this.MAX_RETRIES).length,
        failed: scans.filter(scan => !scan.synced && scan.retryCount >= this.MAX_RETRIES).length,
        retrying: scans.filter(scan => !scan.synced && scan.retryCount > 0 && scan.retryCount < this.MAX_RETRIES).length,
        isOnline: this.isOnline,
        syncInProgress: false
      };

      // Check if any scan needs retry
      const needsRetry = scans.some(scan => 
        !scan.synced && 
        scan.retryCount < this.MAX_RETRIES && 
        (!scan.lastSyncAttempt || (now - scan.lastSyncAttempt) > this.RETRY_DELAY)
      );

      if (needsRetry && this.isOnline) {
        status.syncInProgress = true;
      }

      // Store status for UI updates
      localStorage.setItem(this.SYNC_STATUS_KEY, JSON.stringify(status));

      return status;
    } catch (error) {
      console.error('Failed to get sync status:', error);
      throw error;
    }
  }

  /**
   * Store offline scan data
   */
  public async storeOfflineScan(scanData: Omit<OfflineScanData, 'id' | 'encryptedData' | 'synced' | 'retryCount'>, encryptedData: string): Promise<void> {
    try {
      const scan: OfflineScanData = {
        ...scanData,
        id: this.generateScanId(),
        encryptedData,
        synced: false,
        retryCount: 0,
        timestamp: scanData.timestamp || Date.now()
      };

      const scans = await this.getAllOfflineScans();
      scans.push(scan);
      
      await this.saveOfflineScans(scans);
      console.log('Offline scan stored:', scan.id);
    } catch (error) {
      console.error('Failed to store offline scan:', error);
      throw error;
    }
  }

  /**
   * Sync offline scans with backend
   */
  public async syncOfflineScans(options?: Partial<SyncOptions>): Promise<SyncResult> {
    if (!this.isOnline) {
      throw new Error('Cannot sync while offline');
    }

    const syncOptions: SyncOptions = {
      batchSize: options?.batchSize || this.MAX_BATCH_SIZE,
      maxRetries: options?.maxRetries || this.MAX_RETRIES,
      retryDelay: options?.retryDelay || this.RETRY_DELAY,
      conflictResolution: options?.conflictResolution || 'latest',
      forceSync: options?.forceSync || false,
      ...options
    };

    const result: SyncResult = {
      synced: 0,
      failed: 0,
      conflicts: 0,
      retries: 0,
      errors: []
    };

    try {
      // Update sync status to in-progress
      const status = await this.getSyncStatus();
      status.syncInProgress = true;
      localStorage.setItem(this.SYNC_STATUS_KEY, JSON.stringify(status));

      const scans = await this.getAllOfflineScans();
      const unscannedScans = scans.filter(scan => !scan.synced);

      if (unscannedScans.length === 0) {
        console.log('No offline scans to sync');
        return result;
      }

      // Process scans in batches
      const batches = this.createBatches(unscannedScans, syncOptions.batchSize);
      
      for (const batch of batches) {
        const batchResult = await this.syncBatch(batch, syncOptions);
        
        result.synced += batchResult.synced;
        result.failed += batchResult.failed;
        result.conflicts += batchResult.conflicts;
        result.retries += batchResult.retries;
        result.errors.push(...batchResult.errors);
      }

      // Clean up synced scans
      await this.cleanupSyncedScans();

      console.log('Sync completed:', result);
      return result;

    } catch (error) {
      console.error('Sync failed:', error);
      result.errors.push({
        scanId: 'batch',
        error: error instanceof Error ? error.message : 'Unknown error',
        retryable: true
      });
      throw error;
    } finally {
      // Update sync status
      const status = await this.getSyncStatus();
      status.syncInProgress = false;
      localStorage.setItem(this.SYNC_STATUS_KEY, JSON.stringify(status));
    }
  }

  /**
   * Sync a batch of scans
   */
  private async syncBatch(batch: OfflineScanData[], options: SyncOptions): Promise<SyncResult> {
    const result: SyncResult = {
      synced: 0,
      failed: 0,
      conflicts: 0,
      retries: 0,
      errors: []
    };

    for (const scan of batch) {
      try {
        // Check if scan should be retried
        if (scan.retryCount >= options.maxRetries) {
          result.failed++;
          result.errors.push({
            scanId: scan.id,
            error: 'Max retries exceeded',
            retryable: false
          });
          continue;
        }

        // Check retry delay
        if (scan.lastSyncAttempt && (Date.now() - scan.lastSyncAttempt) < options.retryDelay) {
          continue; // Skip for now, will retry later
        }

        // Attempt to sync the scan
        const syncSuccess = await this.syncIndividualScan(scan, options);
        
        if (syncSuccess) {
          scan.synced = true;
          scan.retryCount = 0;
          scan.lastSyncAttempt = undefined;
          scan.syncError = undefined;
          result.synced++;
        } else {
          scan.retryCount++;
          scan.lastSyncAttempt = Date.now();
          result.retries++;
        }

        // Update scan in storage
        await this.updateOfflineScan(scan);

      } catch (error) {
        console.error(`Failed to sync scan ${scan.id}:`, error);
        
        scan.retryCount++;
        scan.lastSyncAttempt = Date.now();
        scan.syncError = error instanceof Error ? error.message : 'Unknown error';
        
        result.errors.push({
          scanId: scan.id,
          error: scan.syncError,
          retryable: scan.retryCount < options.maxRetries
        });

        if (scan.retryCount >= options.maxRetries) {
          result.failed++;
        } else {
          result.retries++;
        }

        await this.updateOfflineScan(scan);
      }
    }

    return result;
  }

  /**
   * Sync individual scan with backend
   */
  private async syncIndividualScan(scan: OfflineScanData, options: SyncOptions): Promise<boolean> {
    try {
      // Decrypt scan data
      const scanData = await this.decryptScanData(scan.encryptedData);
      
      // Send to backend
      const response = await fetch('/api/v1/barcode/process-offline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          scanId: scan.id,
          scanData,
          timestamp: scan.timestamp,
          stationId: scan.stationId
        }),
      });

      if (!response.ok) {
        if (response.status === 409) {
          // Conflict - handle based on resolution strategy
          return await this.handleSyncConflict(scan, options);
        }
        
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return true;
    } catch (error) {
      console.error(`Sync failed for scan ${scan.id}:`, error);
      throw error;
    }
  }

  /**
   * Handle sync conflicts
   */
  private async handleSyncConflict(scan: OfflineScanData, options: SyncOptions): Promise<boolean> {
    switch (options.conflictResolution) {
      case 'latest':
        // Keep the latest version (scan is already latest)
        return await this.forceSyncScan(scan);
      
      case 'skip':
        // Skip conflicting scans
        scan.synced = true;
        scan.syncError = 'Skipped due to conflict';
        return true;
      
      case 'manual':
        // Mark for manual review
        scan.syncError = 'Conflicts require manual review';
        throw new Error('Sync conflict requires manual review');
      
      default:
        throw new Error('Unknown conflict resolution strategy');
    }
  }

  /**
   * Force sync a scan (overwrite conflicts)
   */
  private async forceSyncScan(scan: OfflineScanData): Promise<boolean> {
    try {
      const scanData = await this.decryptScanData(scan.encryptedData);
      
      const response = await fetch('/api/v1/barcode/process-offline', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Force-Sync': 'true'
        },
        body: JSON.stringify({
          scanId: scan.id,
          scanData,
          timestamp: scan.timestamp,
          stationId: scan.stationId,
          force: true
        }),
      });

      return response.ok;
    } catch (error) {
      console.error(`Force sync failed for scan ${scan.id}:`, error);
      return false;
    }
  }

  /**
   * Trigger immediate sync
   */
  public async triggerSync(): Promise<void> {
    if (this.isOnline) {
      await this.syncOfflineScans();
    }
  }

  /**
   * Clean up successfully synced scans
   */
  private async cleanupSyncedScans(): Promise<void> {
    try {
      const scans = await this.getAllOfflineScans();
      const activeScans = scans.filter(scan => !scan.synced);
      
      if (activeScans.length !== scans.length) {
        await this.saveOfflineScans(activeScans);
        console.log(`Cleaned up ${scans.length - activeScans.length} synced scans`);
      }
    } catch (error) {
      console.error('Failed to clean up synced scans:', error);
    }
  }

  /**
   * Get all offline scans
   */
  private async getAllOfflineScans(): Promise<OfflineScanData[]> {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('Failed to get offline scans:', error);
      return [];
    }
  }

  /**
   * Save offline scans
   */
  private async saveOfflineScans(scans: OfflineScanData[]): Promise<void> {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(scans));
  }

  /**
   * Update individual offline scan
   */
  private async updateOfflineScan(updatedScan: OfflineScanData): Promise<void> {
    const scans = await this.getAllOfflineScans();
    const index = scans.findIndex(scan => scan.id === updatedScan.id);
    
    if (index !== -1) {
      scans[index] = updatedScan;
      await this.saveOfflineScans(scans);
    }
  }

  /**
   * Create batches from array
   */
  private createBatches<T>(array: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < array.length; i += batchSize) {
      batches.push(array.slice(i, i + batchSize));
    }
    return batches;
  }

  /**
   * Decrypt scan data (placeholder - would integrate with actual encryption service)
   */
  private async decryptScanData(encryptedData: string): Promise<any> {
    // This would integrate with the actual encryption service
    // For now, return the data as-is
    try {
      return JSON.parse(encryptedData);
    } catch {
      return encryptedData;
    }
  }

  /**
   * Generate unique scan ID
   */
  private generateScanId(): string {
    return `scan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get scans that need retry
   */
  public async getRetryableScans(): Promise<OfflineScanData[]> {
    const scans = await this.getAllOfflineScans();
    const now = Date.now();
    
    return scans.filter(scan => 
      !scan.synced && 
      scan.retryCount < this.MAX_RETRIES && 
      (!scan.lastSyncAttempt || (now - scan.lastSyncAttempt) > this.RETRY_DELAY)
    );
  }

  /**
   * Clear all offline scans (use with caution)
   */
  public async clearAllOfflineScans(): Promise<void> {
    localStorage.removeItem(this.STORAGE_KEY);
    localStorage.removeItem(this.SYNC_STATUS_KEY);
    console.log('All offline scans cleared');
  }

  /**
   * Export offline scans for debugging
   */
  public async exportOfflineScans(): Promise<OfflineScanData[]> {
    return await this.getAllOfflineScans();
  }
}

// Export singleton instance
export const offlineSyncService = new OfflineSyncService();
