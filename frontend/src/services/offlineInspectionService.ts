/**
 * Offline Inspection Queue Service
 * Queues inspection submissions when offline and syncs when connection restores
 */

export interface QueuedInspection {
  id: string;
  stationId: number;
  panelId: string;
  panelBarcode: string;
  result: 'PASS' | 'FAIL';
  criteria: any[];
  notes?: string;
  wattage?: number;
  line?: 'LINE_1' | 'LINE_2';
  timestamp: string;
  syncStatus: 'pending' | 'syncing' | 'synced' | 'failed';
  retryCount: number;
  lastAttempt?: string;
  errorMessage?: string;
  needsSequenceVerification?: boolean; // Flag to indicate sequence needs verification
  previousStationId?: number; // Track which previous station needs verification
}

export interface SyncResult {
  synced: number;
  failed: number;
  pending: number;
}

class OfflineInspectionService {
  private readonly STORAGE_KEY = 'offlineInspectionQueue';
  private readonly MAX_RETRIES = 3;
  private readonly SYNC_INTERVAL = 30000; // 30 seconds
  private isOnline: boolean = navigator.onLine;
  private syncInterval: NodeJS.Timeout | null = null;
  private listeners: Set<(status: SyncResult) => void> = new Set();

  constructor() {
    this.setupNetworkListeners();
    this.startAutoSync();
  }

  /**
   * Setup online/offline event listeners
   */
  private setupNetworkListeners(): void {
    window.addEventListener('online', () => {
      console.log('[OfflineInspection] Network online - triggering sync');
      this.isOnline = true;
      this.syncPendingInspections();
    });

    window.addEventListener('offline', () => {
      console.log('[OfflineInspection] Network offline - queuing enabled');
      this.isOnline = false;
    });
  }

  /**
   * Start auto-sync interval
   */
  private startAutoSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    
    this.syncInterval = setInterval(async () => {
      if (this.isOnline) {
        await this.syncPendingInspections();
      }
    }, this.SYNC_INTERVAL);
  }

  /**
   * Check if currently online
   */
  public checkOnline(): boolean {
    this.isOnline = navigator.onLine;
    return this.isOnline;
  }

  /**
   * Queue an inspection for later sync
   */
  public async queueInspection(inspection: Omit<QueuedInspection, 'id' | 'syncStatus' | 'retryCount'>): Promise<QueuedInspection> {
    const queuedInspection: QueuedInspection = {
      ...inspection,
      id: `insp_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      syncStatus: 'pending',
      retryCount: 0,
      needsSequenceVerification: inspection.needsSequenceVerification || false,
      previousStationId: inspection.previousStationId,
    };

    const queue = this.getQueue();
    queue.push(queuedInspection);
    this.saveQueue(queue);

    console.log('[OfflineInspection] Inspection queued:', queuedInspection.id, {
      needsSequenceVerification: queuedInspection.needsSequenceVerification,
      previousStationId: queuedInspection.previousStationId
    });
    this.notifyListeners();

    return queuedInspection;
  }

  /**
   * Submit inspection - queues if offline or server unavailable
   */
  public async submitInspection(
    stationId: number,
    panelId: string,
    panelBarcode: string,
    result: 'PASS' | 'FAIL',
    criteria: any[],
    notes?: string,
    wattage?: number,
    needsSequenceVerification?: boolean,
    previousStationId?: number,
    line?: 'LINE_1' | 'LINE_2'
  ): Promise<{ success: boolean; queued: boolean; inspection?: QueuedInspection }> {
    this.checkOnline();

    const inspectionData = {
      stationId,
      panelId,
      panelBarcode,
      result,
      criteria,
      notes,
      wattage,
      line,
      timestamp: new Date().toISOString(),
      needsSequenceVerification: needsSequenceVerification || false,
      previousStationId: previousStationId,
    };

    // If browser thinks we're online, try to submit directly
    if (this.isOnline) {
      try {
        const response = await this.submitToServer(inspectionData);
        if (response.success) {
          return { success: true, queued: false };
        }
      } catch (error: any) {
        // Server error (500, network failure, etc.) - queue for later
        console.warn('[OfflineInspection] Server unavailable, queuing inspection:', error.message);
        // Fall through to queue
      }
    }

    // Queue the inspection for later sync (offline or server error)
    const queuedInspection = await this.queueInspection(inspectionData);
    return { success: true, queued: true, inspection: queuedInspection };
  }

  /**
   * Submit inspection to server
   */
  private async submitToServer(inspection: Omit<QueuedInspection, 'id' | 'syncStatus' | 'retryCount'>): Promise<{ success: boolean }> {
    const token = this.getAuthToken();
    
    const response = await fetch(`/api/v1/stations/${inspection.stationId}/inspect`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        'X-Requires-Sequence-Verification': inspection.needsSequenceVerification ? 'true' : 'false',
      },
      body: JSON.stringify({
        panelId: inspection.panelId,
        result: inspection.result,
        criteria: inspection.criteria,
        notes: inspection.notes,
        wattage: inspection.wattage,
        line: inspection.line,
        timestamp: inspection.timestamp,
        needsSequenceVerification: inspection.needsSequenceVerification,
        previousStationId: inspection.previousStationId,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || errorData.message || `Server error: ${response.status}`);
    }

    return { success: true };
  }

  /**
   * Sync all pending inspections
   */
  public async syncPendingInspections(): Promise<SyncResult> {
    if (!this.isOnline) {
      console.log('[OfflineInspection] Cannot sync - offline');
      return this.getStatus();
    }

    const queue = this.getQueue();
    const recovered = this.recoverLegacyStation3LineSelectionFailures(queue);
    if (recovered > 0) {
      this.saveQueue(queue);
      console.log(`[OfflineInspection] Recovered ${recovered} legacy Station 3 queue item(s) for retry`);
    }
    const pendingInspections = queue.filter(i => i.syncStatus === 'pending' || i.syncStatus === 'failed');

    if (pendingInspections.length === 0) {
      return this.getStatus();
    }

    console.log(`[OfflineInspection] Syncing ${pendingInspections.length} pending inspections`);

    let synced = 0;
    let failed = 0;

    for (const inspection of pendingInspections) {
      if (inspection.retryCount >= this.MAX_RETRIES) {
        console.warn(`[OfflineInspection] Max retries reached for ${inspection.id}`);
        failed++;
        continue;
      }

      inspection.syncStatus = 'syncing';
      inspection.lastAttempt = new Date().toISOString();
      this.saveQueue(queue);

      try {
        await this.submitToServer(inspection);
        inspection.syncStatus = 'synced';
        synced++;
        
        if (inspection.needsSequenceVerification) {
          console.log(`[OfflineInspection] Synced with deferred verification: ${inspection.id} - sequence verification will be handled by supervisor`);
        } else {
          console.log(`[OfflineInspection] Synced: ${inspection.id}`);
        }
      } catch (error: any) {
        // Check if error is due to sequence validation (even with deferred verification)
        const isSequenceError = error.message?.includes('previous station') || 
                                error.message?.includes('MISSING_PREVIOUS') ||
                                error.message?.includes('sequence');
        
        if (isSequenceError && inspection.needsSequenceVerification) {
          // Sequence verification failed - still mark as failed but with specific message
          inspection.syncStatus = 'failed';
          inspection.retryCount++;
          inspection.errorMessage = `Sequence verification needed: ${error.message}`;
          failed++;
          console.warn(`[OfflineInspection] Sequence verification needed for ${inspection.id}: ${error.message}`);
        } else {
          // Other errors - standard failure handling
          inspection.syncStatus = 'failed';
          inspection.retryCount++;
          inspection.errorMessage = error.message;
          failed++;
          console.error(`[OfflineInspection] Failed to sync ${inspection.id}:`, error.message);
        }
      }

      this.saveQueue(queue);
    }

    // Clean up synced inspections older than 1 hour
    this.cleanupSyncedInspections();
    this.notifyListeners();

    return { synced, failed, pending: queue.filter(i => i.syncStatus === 'pending').length };
  }

  /**
   * Recover legacy Station 3 failed queue items that were missing line selection.
   * These can be safely retried after backend fallback handling was added.
   */
  private recoverLegacyStation3LineSelectionFailures(queue: QueuedInspection[]): number {
    let recovered = 0;

    for (const inspection of queue) {
      if (inspection.stationId !== 3) {
        continue;
      }

      const missingLine = !inspection.line;
      const wasLineSelectionFailure =
        typeof inspection.errorMessage === 'string' &&
        inspection.errorMessage.includes('LINE_SELECTION_REQUIRED');
      const reachedMaxRetries = inspection.retryCount >= this.MAX_RETRIES;

      if (inspection.syncStatus === 'failed' && reachedMaxRetries && (missingLine || wasLineSelectionFailure)) {
        inspection.syncStatus = 'pending';
        inspection.retryCount = 0;
        inspection.errorMessage = undefined;
        inspection.lastAttempt = undefined;
        recovered++;
      }
    }

    return recovered;
  }

  /**
   * Get current queue status
   */
  public getStatus(): SyncResult {
    const queue = this.getQueue();
    return {
      synced: queue.filter(i => i.syncStatus === 'synced').length,
      failed: queue.filter(i => i.syncStatus === 'failed').length,
      pending: queue.filter(i => i.syncStatus === 'pending' || i.syncStatus === 'syncing').length,
    };
  }

  /**
   * Get all pending inspections
   */
  public getPendingInspections(): QueuedInspection[] {
    return this.getQueue().filter(i => i.syncStatus === 'pending' || i.syncStatus === 'syncing');
  }

  /**
   * Get failed inspections
   */
  public getFailedInspections(): QueuedInspection[] {
    return this.getQueue().filter(i => i.syncStatus === 'failed');
  }

  /**
   * Retry a specific failed inspection
   */
  public async retryInspection(inspectionId: string): Promise<boolean> {
    const queue = this.getQueue();
    const inspection = queue.find(i => i.id === inspectionId);
    
    if (!inspection) {
      return false;
    }

    inspection.syncStatus = 'pending';
    inspection.retryCount = 0;
    inspection.errorMessage = undefined;
    this.saveQueue(queue);

    await this.syncPendingInspections();
    return true;
  }

  /**
   * Remove a queued inspection
   */
  public removeInspection(inspectionId: string): void {
    const queue = this.getQueue().filter(i => i.id !== inspectionId);
    this.saveQueue(queue);
    this.notifyListeners();
  }

  /**
   * Clear all synced inspections
   */
  private cleanupSyncedInspections(): void {
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    const queue = this.getQueue().filter(i => {
      if (i.syncStatus !== 'synced') return true;
      const timestamp = new Date(i.timestamp).getTime();
      return timestamp > oneHourAgo;
    });
    this.saveQueue(queue);
  }

  /**
   * Subscribe to status changes
   */
  public subscribe(callback: (status: SyncResult) => void): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  /**
   * Notify all listeners of status change
   */
  private notifyListeners(): void {
    const status = this.getStatus();
    this.listeners.forEach(callback => callback(status));
  }

  /**
   * Get queue from localStorage
   */
  private getQueue(): QueuedInspection[] {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  /**
   * Save queue to localStorage
   */
  private saveQueue(queue: QueuedInspection[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(queue));
  }

  /**
   * Get auth token
   */
  private getAuthToken(): string | null {
    try {
      const tokens = localStorage.getItem('auth_tokens');
      if (tokens) {
        const parsed = JSON.parse(tokens);
        return parsed.accessToken;
      }
    } catch {
      // Ignore
    }
    return null;
  }
}

// Export singleton instance
export const offlineInspectionService = new OfflineInspectionService();
