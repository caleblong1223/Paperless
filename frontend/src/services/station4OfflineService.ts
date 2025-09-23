/**
 * Station 4 Offline Service
 * Handles offline operations and data synchronization for Station 4
 */

import { logger } from '../utils/logger';

export interface OfflineOperation {
  id: string;
  type: 'performance_data' | 'high_pot_test' | 'el_test' | 'quality_inspection' | 'sticker_print' | 'workflow_completion';
  data: any;
  timestamp: string;
  panelId: string;
  operatorId: string;
  retryCount: number;
  status: 'pending' | 'syncing' | 'completed' | 'failed';
}

export interface OfflineStorage {
  operations: OfflineOperation[];
  panelData: Record<string, any>;
  lastSyncTime: string | null;
  isOnline: boolean;
}

class Station4OfflineService {
  private storageKey = 'station4_offline_storage';
  private maxRetries = 3;
  private syncInterval: number | null = null;

  /**
   * Initialize offline service
   */
  async initialize(): Promise<void> {
    try {
      // Check if we're online
      const isOnline = navigator.onLine;
      
      // Start sync interval if online
      if (isOnline) {
        this.startSyncInterval();
      }

      // Listen for online/offline events
      window.addEventListener('online', this.handleOnline.bind(this));
      window.addEventListener('offline', this.handleOffline.bind(this));

      logger.info('Station 4 Offline Service initialized', { isOnline });
    } catch (error) {
      logger.error('Error initializing Station 4 Offline Service', { error: error.message });
    }
  }

  /**
   * Queue operation for offline processing
   */
  async queueOperation(operation: Omit<OfflineOperation, 'id' | 'timestamp' | 'retryCount' | 'status'>): Promise<string> {
    try {
      const offlineOp: OfflineOperation = {
        ...operation,
        id: `op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date().toISOString(),
        retryCount: 0,
        status: 'pending'
      };

      const storage = await this.getStorage();
      storage.operations.push(offlineOp);
      await this.saveStorage(storage);

      logger.info('Operation queued for offline processing', {
        operationId: offlineOp.id,
        type: offlineOp.type,
        panelId: offlineOp.panelId
      });

      // Try to sync immediately if online
      if (navigator.onLine) {
        await this.syncPendingOperations();
      }

      return offlineOp.id;
    } catch (error) {
      logger.error('Error queueing operation', { error: error.message, operation });
      throw error;
    }
  }

  /**
   * Store panel data offline
   */
  async storePanelData(panelId: string, data: any): Promise<void> {
    try {
      const storage = await this.getStorage();
      storage.panelData[panelId] = {
        ...data,
        storedAt: new Date().toISOString()
      };
      await this.saveStorage(storage);

      logger.info('Panel data stored offline', { panelId });
    } catch (error) {
      logger.error('Error storing panel data offline', { error: error.message, panelId });
      throw error;
    }
  }

  /**
   * Get panel data from offline storage
   */
  async getPanelData(panelId: string): Promise<any | null> {
    try {
      const storage = await this.getStorage();
      return storage.panelData[panelId] || null;
    } catch (error) {
      logger.error('Error getting panel data from offline storage', { error: error.message, panelId });
      return null;
    }
  }

  /**
   * Get pending operations
   */
  async getPendingOperations(): Promise<OfflineOperation[]> {
    try {
      const storage = await this.getStorage();
      return storage.operations.filter(op => op.status === 'pending');
    } catch (error) {
      logger.error('Error getting pending operations', { error: error.message });
      return [];
    }
  }

  /**
   * Get offline status
   */
  async getOfflineStatus(): Promise<{
    isOnline: boolean;
    lastSyncTime: string | null;
    pendingOperations: number;
    storageSize: number;
  }> {
    try {
      const storage = await this.getStorage();
      const pendingOps = storage.operations.filter(op => op.status === 'pending');
      
      return {
        isOnline: navigator.onLine,
        lastSyncTime: storage.lastSyncTime,
        pendingOperations: pendingOps.length,
        storageSize: JSON.stringify(storage).length
      };
    } catch (error) {
      logger.error('Error getting offline status', { error: error.message });
      return {
        isOnline: false,
        lastSyncTime: null,
        pendingOperations: 0,
        storageSize: 0
      };
    }
  }

  /**
   * Sync pending operations
   */
  async syncPendingOperations(): Promise<{ synced: number; failed: number }> {
    try {
      const storage = await this.getStorage();
      const pendingOps = storage.operations.filter(op => op.status === 'pending');
      
      let synced = 0;
      let failed = 0;

      for (const operation of pendingOps) {
        try {
          await this.syncOperation(operation);
          operation.status = 'completed';
          synced++;
          
          logger.info('Operation synced successfully', {
            operationId: operation.id,
            type: operation.type
          });
        } catch (error) {
          operation.retryCount++;
          
          if (operation.retryCount >= this.maxRetries) {
            operation.status = 'failed';
            failed++;
            
            logger.error('Operation failed after max retries', {
              operationId: operation.id,
              type: operation.type,
              retryCount: operation.retryCount
            });
          } else {
            logger.warn('Operation sync failed, will retry', {
              operationId: operation.id,
              type: operation.type,
              retryCount: operation.retryCount
            });
          }
        }
      }

      // Update last sync time
      storage.lastSyncTime = new Date().toISOString();
      
      // Remove completed operations
      storage.operations = storage.operations.filter(op => op.status !== 'completed');
      
      await this.saveStorage(storage);

      logger.info('Pending operations sync completed', { synced, failed });
      return { synced, failed };
    } catch (error) {
      logger.error('Error syncing pending operations', { error: error.message });
      throw error;
    }
  }

  /**
   * Clear completed operations
   */
  async clearCompletedOperations(): Promise<void> {
    try {
      const storage = await this.getStorage();
      storage.operations = storage.operations.filter(op => op.status !== 'completed');
      await this.saveStorage(storage);

      logger.info('Completed operations cleared');
    } catch (error) {
      logger.error('Error clearing completed operations', { error: error.message });
      throw error;
    }
  }

  /**
   * Clear all offline data
   */
  async clearAllData(): Promise<void> {
    try {
      const emptyStorage: OfflineStorage = {
        operations: [],
        panelData: {},
        lastSyncTime: null,
        isOnline: navigator.onLine
      };
      
      await this.saveStorage(emptyStorage);
      logger.info('All offline data cleared');
    } catch (error) {
      logger.error('Error clearing all offline data', { error: error.message });
      throw error;
    }
  }

  /**
   * Get storage size in bytes
   */
  async getStorageSize(): Promise<number> {
    try {
      const storage = await this.getStorage();
      return JSON.stringify(storage).length;
    } catch (error) {
      logger.error('Error getting storage size', { error: error.message });
      return 0;
    }
  }

  // Private methods

  /**
   * Get offline storage
   */
  private async getStorage(): Promise<OfflineStorage> {
    try {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) {
        return JSON.parse(stored);
      }
      
      return {
        operations: [],
        panelData: {},
        lastSyncTime: null,
        isOnline: navigator.onLine
      };
    } catch (error) {
      logger.error('Error getting offline storage', { error: error.message });
      return {
        operations: [],
        panelData: {},
        lastSyncTime: null,
        isOnline: navigator.onLine
      };
    }
  }

  /**
   * Save offline storage
   */
  private async saveStorage(storage: OfflineStorage): Promise<void> {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(storage));
    } catch (error) {
      logger.error('Error saving offline storage', { error: error.message });
      throw error;
    }
  }

  /**
   * Sync individual operation
   */
  private async syncOperation(operation: OfflineOperation): Promise<void> {
    // This would integrate with the actual API service
    // For now, we'll simulate the API call
    const delay = Math.random() * 1000 + 500; // 500-1500ms delay
    await new Promise(resolve => setTimeout(resolve, delay));
    
    // Simulate occasional failures
    if (Math.random() < 0.1) { // 10% failure rate
      throw new Error('Simulated API failure');
    }
  }

  /**
   * Start sync interval
   */
  private startSyncInterval(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    
    // Sync every 30 seconds
    this.syncInterval = window.setInterval(async () => {
      if (navigator.onLine) {
        await this.syncPendingOperations();
      }
    }, 30000);
  }

  /**
   * Stop sync interval
   */
  private stopSyncInterval(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  /**
   * Handle online event
   */
  private async handleOnline(): Promise<void> {
    logger.info('Connection restored - starting sync');
    
    try {
      this.startSyncInterval();
      await this.syncPendingOperations();
    } catch (error) {
      logger.error('Error during online sync', { error: error.message });
    }
  }

  /**
   * Handle offline event
   */
  private handleOffline(): void {
    logger.warn('Connection lost - operating in offline mode');
    this.stopSyncInterval();
  }

  /**
   * Cleanup
   */
  destroy(): void {
    this.stopSyncInterval();
    window.removeEventListener('online', this.handleOnline.bind(this));
    window.removeEventListener('offline', this.handleOffline.bind(this));
  }
}

export default new Station4OfflineService();
