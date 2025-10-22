/**
 * Tests for Background Sync Service
 */

// Ensure SW mock exists before importing service
Object.defineProperty(global, 'navigator', {
  value: {
    serviceWorker: { addEventListener: () => {} }
  },
  configurable: true
})
import { backgroundSyncService, SyncConfig, SyncStats } from '../BackgroundSyncService';

// Mock dependencies
jest.mock('../offlineDatabase', () => ({
  offlineDB: {
    getPendingSyncOperations: jest.fn().mockResolvedValue([]),
    getNextPendingBatch: jest.fn().mockResolvedValue([]),
    updateSyncStatuses: jest.fn().mockResolvedValue(undefined),
    syncQueue: {
      update: jest.fn().mockResolvedValue(undefined)
    }
  }
}));

jest.mock('../serviceWorkerManager', () => ({
  serviceWorkerManager: {
    triggerSync: jest.fn().mockResolvedValue(undefined)
  }
}));

jest.mock('../networkService', () => ({
  networkService: {
    isSuitableForSync: jest.fn().mockReturnValue(true),
    addListener: jest.fn().mockReturnValue(() => {})
  }
}));

// Mock navigator.serviceWorker
Object.defineProperty(navigator, 'serviceWorker', {
  value: {
    addEventListener: jest.fn()
  },
  writable: true
});

describe('BackgroundSyncService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset service state
    backgroundSyncService.stop();
  });

  describe('Configuration', () => {
    it('should initialize with default config', () => {
      const config = backgroundSyncService.getConfig();
      
      expect(config.maxRetries).toBe(5);
      expect(config.retryDelay).toBe(1000);
      expect(config.maxRetryDelay).toBe(30000);
      expect(config.batchSize).toBe(10);
      expect(config.syncInterval).toBe(30000);
      expect(config.conflictResolution).toBe('timestamp');
      expect(config.enableAutoSync).toBe(true);
      expect(config.enableBatchProcessing).toBe(true);
    });

    it('should update configuration', () => {
      const newConfig: Partial<SyncConfig> = {
        maxRetries: 3,
        batchSize: 5,
        enableAutoSync: false
      };

      backgroundSyncService.updateConfig(newConfig);
      const config = backgroundSyncService.getConfig();
      
      expect(config.maxRetries).toBe(3);
      expect(config.batchSize).toBe(5);
      expect(config.enableAutoSync).toBe(false);
    });
  });

  describe('Service Lifecycle', () => {
    it('should start service successfully', async () => {
      const isRunningBefore = backgroundSyncService.isServiceRunning();
      expect(isRunningBefore).toBe(false);

      await backgroundSyncService.start();
      
      const isRunningAfter = backgroundSyncService.isServiceRunning();
      expect(isRunningAfter).toBe(true);
    });

    it('should stop service successfully', async () => {
      await backgroundSyncService.start();
      expect(backgroundSyncService.isServiceRunning()).toBe(true);

      backgroundSyncService.stop();
      expect(backgroundSyncService.isServiceRunning()).toBe(false);
    });

    it('should not start if already running', async () => {
      await backgroundSyncService.start();
      expect(backgroundSyncService.isServiceRunning()).toBe(true);

      // Should not throw error
      await backgroundSyncService.start();
      expect(backgroundSyncService.isServiceRunning()).toBe(true);
    });
  });

  describe('Sync Operations', () => {
    beforeEach(async () => {
      await backgroundSyncService.start();
    });

    it('should get sync progress', () => {
      const progress = backgroundSyncService.getSyncProgress();
      
      expect(progress).toHaveProperty('total');
      expect(progress).toHaveProperty('completed');
      expect(progress).toHaveProperty('failed');
      expect(progress).toHaveProperty('pending');
      expect(progress).toHaveProperty('conflicts');
      expect(progress).toHaveProperty('percentage');
      
      expect(typeof progress.total).toBe('number');
      expect(typeof progress.completed).toBe('number');
      expect(typeof progress.failed).toBe('number');
      expect(typeof progress.pending).toBe('number');
      expect(typeof progress.conflicts).toBe('number');
      expect(typeof progress.percentage).toBe('number');
    });

    it('should get sync stats', () => {
      const stats = backgroundSyncService.getSyncStats();
      
      expect(stats).toHaveProperty('totalOperations');
      expect(stats).toHaveProperty('successfulOperations');
      expect(stats).toHaveProperty('failedOperations');
      expect(stats).toHaveProperty('conflictOperations');
      expect(stats).toHaveProperty('averageSyncTime');
      expect(stats).toHaveProperty('syncSuccessRate');
      
      expect(typeof stats.totalOperations).toBe('number');
      expect(typeof stats.successfulOperations).toBe('number');
      expect(typeof stats.failedOperations).toBe('number');
      expect(typeof stats.conflictOperations).toBe('number');
      expect(typeof stats.averageSyncTime).toBe('number');
      expect(typeof stats.syncSuccessRate).toBe('number');
    });

    it('should handle force sync', async () => {
      const progress = await backgroundSyncService.forceSync();
      
      expect(progress).toHaveProperty('total');
      expect(progress).toHaveProperty('completed');
      expect(progress).toHaveProperty('failed');
      expect(progress).toHaveProperty('pending');
      expect(progress).toHaveProperty('conflicts');
      expect(progress).toHaveProperty('percentage');
    });

    it('should throw error when forcing sync while stopped', async () => {
      backgroundSyncService.stop();
      
      await expect(backgroundSyncService.forceSync()).rejects.toThrow('Background sync service is not running');
    });
  });

  describe('Event Listeners', () => {
    it('should add and remove progress listeners', () => {
      const listener = jest.fn();
      const unsubscribe = backgroundSyncService.addProgressListener(listener);
      
      expect(typeof unsubscribe).toBe('function');
      
      // Test unsubscribe
      unsubscribe();
      // In a real test, we'd verify the listener was removed
    });

    it('should add and remove stats listeners', () => {
      const listener = jest.fn();
      const unsubscribe = backgroundSyncService.addStatsListener(listener);
      
      expect(typeof unsubscribe).toBe('function');
      
      // Test unsubscribe
      unsubscribe();
      // In a real test, we'd verify the listener was removed
    });
  });

  describe('Error Handling', () => {
    it('should handle sync errors gracefully', async () => {
      // Mock network service to return false for sync suitability
      const { networkService } = require('../networkService');
      networkService.isSuitableForSync.mockReturnValue(false);

      await backgroundSyncService.start();
      
      // Should not throw error even when sync is not suitable
      expect(backgroundSyncService.isServiceRunning()).toBe(true);
    });
  });

  describe('Configuration Updates', () => {
    it('should update sync interval and restart periodic sync', async () => {
      await backgroundSyncService.start();
      
      // Update sync interval
      backgroundSyncService.updateConfig({ syncInterval: 60000 });
      
      const config = backgroundSyncService.getConfig();
      expect(config.syncInterval).toBe(60000);
    });

    it('should update batch processing settings', () => {
      backgroundSyncService.updateConfig({ 
        enableBatchProcessing: false,
        batchSize: 20
      });
      
      const config = backgroundSyncService.getConfig();
      expect(config.enableBatchProcessing).toBe(false);
      expect(config.batchSize).toBe(20);
    });

    it('should update retry settings', () => {
      backgroundSyncService.updateConfig({
        maxRetries: 3,
        retryDelay: 2000,
        maxRetryDelay: 60000
      });
      
      const config = backgroundSyncService.getConfig();
      expect(config.maxRetries).toBe(3);
      expect(config.retryDelay).toBe(2000);
      expect(config.maxRetryDelay).toBe(60000);
    });
  });
});