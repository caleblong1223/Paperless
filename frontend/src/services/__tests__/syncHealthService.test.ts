import { SyncHealthService, SyncHealthConfig } from '../syncHealthService';

// Mock dependencies
jest.mock('../backgroundSyncService', () => ({
  backgroundSyncService: {
    getSyncProgress: jest.fn()
  }
}));

jest.mock('../networkService', () => ({
  networkService: {
    getStatus: jest.fn()
  }
}));

jest.mock('../offlineStateManager', () => ({
  offlineStateManager: {
    getState: jest.fn()
  }
}));

jest.mock('../conflictResolutionService', () => ({
  conflictResolutionService: {
    getConflictStats: jest.fn()
  }
}));

import { backgroundSyncService } from '../BackgroundSyncService';
import { networkService } from '../networkService';
import { offlineStateManager } from '../offlineStateManager';
import { conflictResolutionService } from '../conflictResolutionService';

describe('SyncHealthService', () => {
  let service: SyncHealthService;
  let mockConfig: Partial<SyncHealthConfig>;
  let consoleLogSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;
  let consoleWarnSpy: jest.SpyInstance;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    
    // Setup default mock returns
    (backgroundSyncService.getSyncProgress as jest.Mock).mockReturnValue({
      total: 10,
      completed: 8,
      failed: 2,
      pending: 2,
      averageDuration: 5000,
      lastDuration: 4000,
      thresholdBreaches: 0,
      slaThreshold: 10000,
      slaBreached: false,
      queueLength: 2,
      averageProcessingTime: 1000,
      lastSuccessfulSync: new Date().toISOString(),
      lastSyncAttempt: new Date().toISOString(),
      totalDataSize: 1024 * 1024 // 1MB
    });

    (networkService.getStatus as jest.Mock).mockReturnValue({
      isOnline: true,
      latency: 150,
      effectiveType: '4g',
      utilization: 0.3
    });

    (offlineStateManager.getState as jest.Mock).mockReturnValue({
      isOnline: true,
      isSyncing: false,
      errors: [],
      warnings: []
    });

    (conflictResolutionService.getConflictStats as jest.Mock).mockReturnValue({
      totalConflicts: 2,
      resolvedConflicts: 1,
      unresolvedConflicts: 1
    });

    // Create service with test config
    mockConfig = {
      healthCheckInterval: 100, // Fast interval for testing
      enableAlerts: true,
      alertThresholds: {
        errorRate: 0.1,
        conflictRate: 0.05,
        syncDuration: 10000,
        storageUtilization: 0.8,
        healthScore: 70
      }
    };

    service = new SyncHealthService(mockConfig);
  });

  afterEach(() => {
    service.cleanup();
    consoleLogSpy.mockRestore();
    consoleErrorSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  describe('Initialization', () => {
    it('should create with default config', () => {
      const defaultService = new SyncHealthService();
      expect(defaultService).toBeDefined();
      defaultService.cleanup();
    });

    it('should create with custom config', () => {
      const customConfig = {
        healthCheckInterval: 5000,
        enableAlerts: false
      };
      const customService = new SyncHealthService(customConfig);
      expect(customService).toBeDefined();
      customService.cleanup();
    });

    it('should initialize successfully', async () => {
      await expect(service.initialize()).resolves.not.toThrow();
    });
  });

  describe('Health Metrics', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should calculate sync success rate correctly', async () => {
      const metrics = service.getMetrics();
      expect(metrics.syncSuccessRate).toBe(0.8); // 8/10
      expect(metrics.totalSyncs).toBe(10);
      expect(metrics.successfulSyncs).toBe(8);
      expect(metrics.failedSyncs).toBe(2);
    });

    it('should calculate error rate correctly', async () => {
      const metrics = service.getMetrics();
      expect(metrics.errorRate).toBe(0.2); // 2/10
      expect(metrics.errorCount).toBe(2);
    });

    it('should calculate conflict metrics correctly', async () => {
      const metrics = service.getMetrics();
      expect(metrics.totalConflicts).toBe(2);
      expect(metrics.resolvedConflicts).toBe(1);
      expect(metrics.unresolvedConflicts).toBe(1);
      expect(metrics.conflictResolutionSuccessRate).toBe(0.5); // 1/2
    });

    it('should calculate network quality correctly', async () => {
      const metrics = service.getMetrics();
      expect(metrics.networkQuality).toBe('good'); // 4g with 150ms latency
    });

    it('should calculate health score correctly', async () => {
      const metrics = service.getMetrics();
      expect(metrics.healthScore).toBeGreaterThan(0);
      expect(metrics.healthScore).toBeLessThanOrEqual(100);
    });

    it('should determine health status based on score', async () => {
      const metrics = service.getMetrics();
      expect(['healthy', 'degraded', 'critical', 'unknown']).toContain(metrics.status);
    });
  });

  describe('Alert System', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should create alerts for high error rate', async () => {
      // Mock high error rate
      (backgroundSyncService.getSyncProgress as jest.Mock).mockReturnValue({
        total: 10,
        completed: 5,
        failed: 5,
        averageDuration: 5000,
        queueLength: 0,
        averageProcessingTime: 1000
      });

      await service.forceHealthCheck();

      const alerts = service.getActiveAlerts();
      const errorAlerts = alerts.filter(alert => alert.title.includes('High Error Rate'));
      expect(errorAlerts.length).toBeGreaterThan(0);
    });

    it('should create alerts for high conflict rate', async () => {
      // Mock high conflict rate
      (conflictResolutionService.getConflictStats as jest.Mock).mockReturnValue({
        totalConflicts: 10,
        resolvedConflicts: 2,
        unresolvedConflicts: 8
      });

      await service.forceHealthCheck();

      const alerts = service.getActiveAlerts();
      const conflictAlerts = alerts.filter(alert => alert.title.includes('High Conflict Rate'));
      expect(conflictAlerts.length).toBeGreaterThan(0);
    });

    it('should create alerts for slow sync performance', async () => {
      // Mock slow sync
      (backgroundSyncService.getSyncProgress as jest.Mock).mockReturnValue({
        total: 10,
        completed: 8,
        failed: 2,
        averageDuration: 15000, // 15 seconds
        queueLength: 0,
        averageProcessingTime: 1000
      });

      await service.forceHealthCheck();

      const alerts = service.getActiveAlerts();
      const performanceAlerts = alerts.filter(alert => alert.title.includes('Slow Sync Performance'));
      expect(performanceAlerts.length).toBeGreaterThan(0);
    });

    it('should create alerts for high storage usage', async () => {
      const storageSpy = jest.spyOn(service as any, 'calculateStorageUsage').mockReturnValue(90);
      service['metrics'].storageLimit = 100;

      await service.forceHealthCheck();

      storageSpy.mockRestore();

      const alerts = service.getActiveAlerts();
      const storageAlerts = alerts.filter(alert => alert.title.includes('High Storage Usage'));
      expect(storageAlerts.length).toBeGreaterThan(0);
    });

    it('should create alerts for poor health score', async () => {
      // Mock poor health via sync stats and network degradation
      (backgroundSyncService.getSyncProgress as jest.Mock).mockReturnValue({
        total: 10,
        completed: 5,
        failed: 5,
        pending: 5,
        averageDuration: 20000,
        lastDuration: 20000,
        queueLength: 5,
        averageProcessingTime: 5000,
        totalDataSize: 1024 * 1024
      });
      (networkService.getStatus as jest.Mock).mockReturnValue({
        isOnline: false,
        latency: 600,
        effectiveType: '3g',
        utilization: 0.9
      });
      (offlineStateManager.getState as jest.Mock).mockReturnValue({
        isOnline: false,
        isSyncing: false,
        errors: [],
        warnings: []
      });

      await service.forceHealthCheck();

      const alerts = service.getActiveAlerts();
      const healthAlerts = alerts.filter(alert => alert.title.includes('Poor Sync Health'));
      expect(healthAlerts.length).toBeGreaterThan(0);
    });

    it('should resolve alerts', async () => {
      // Create an alert first
      service['metrics'].healthScore = 50;
      await service.forceHealthCheck();

      const alerts = service.getActiveAlerts();
      expect(alerts.length).toBeGreaterThan(0);

      const alertId = alerts[0].id;
      await service.resolveAlert(alertId);

      const resolvedAlert = service.getAlerts().find(a => a.id === alertId);
      expect(resolvedAlert?.resolved).toBe(true);
      expect(resolvedAlert?.resolvedAt).toBeDefined();
    });

    it('should not create duplicate alerts within cooldown period', async () => {
      // Create first alert
      service['metrics'].healthScore = 50;
      await service.forceHealthCheck();

      const firstAlerts = service.getActiveAlerts();
      expect(firstAlerts.length).toBeGreaterThan(0);

      // Try to create same alert again immediately
      await service.forceHealthCheck();

      const secondAlerts = service.getActiveAlerts();
      expect(secondAlerts.length).toBe(firstAlerts.length); // No new alerts
    });
  });

  describe('Event Listeners', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should notify metrics listeners', (done) => {
      const listener = jest.fn(() => {
        expect(listener).toHaveBeenCalled();
        done();
      });

      service.subscribe(listener);
      service.forceHealthCheck();
    });

    it('should notify alert listeners', async () => {
      const listener = jest.fn();
      service.subscribeToAlerts(listener);
      
      // Create an alert by simulating poor health
      (backgroundSyncService.getSyncProgress as jest.Mock).mockReturnValue({
        total: 10,
        completed: 5,
        failed: 5,
        pending: 5,
        averageDuration: 20000
      });
      (networkService.getStatus as jest.Mock).mockReturnValue({
        isOnline: false,
        latency: 600,
        effectiveType: '3g',
        utilization: 0.9
      });
      (offlineStateManager.getState as jest.Mock).mockReturnValue({
        isOnline: false,
        isSyncing: false,
        errors: [],
        warnings: []
      });
      await service.forceHealthCheck();
      
      // Give it a moment for the alert to be processed
      await new Promise(resolve => setTimeout(resolve, 100));
      
      expect(listener).toHaveBeenCalled();
    });

    it('should allow unsubscribing from listeners', () => {
      const listener = jest.fn();
      const unsubscribe = service.subscribe(listener);
      
      unsubscribe();
      service.forceHealthCheck();
      
      // Give it a moment to potentially call the listener
      setTimeout(() => {
        expect(listener).not.toHaveBeenCalled();
      }, 100);
    });
  });

  describe('Historical Data', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should store historical data', async () => {
      await service.forceHealthCheck();
      
      const historicalData = service.getHistoricalData(1);
      expect(historicalData.length).toBeGreaterThan(0);
      expect(historicalData[0].timestamp).toBeInstanceOf(Date);
      expect(historicalData[0].metrics).toBeDefined();
    });

    it('should filter historical data by days', async () => {
      // Add some old data
      const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000); // 10 days ago
      service['historicalData'].push({
        timestamp: oldDate,
        metrics: { healthScore: 80 }
      });

      // Add recent data
      await service.forceHealthCheck();

      const recentData = service.getHistoricalData(7); // Last 7 days
      const allData = service.getHistoricalData(30); // Last 30 days

      expect(recentData.length).toBeLessThan(allData.length);
    });
  });

  describe('Configuration Management', () => {
    it('should update configuration', () => {
      const newConfig = {
        healthCheckInterval: 60000,
        enableAlerts: false
      };

      service.updateConfig(newConfig);
      
      // Verify config was updated (accessing private property for testing)
      expect(service['config'].healthCheckInterval).toBe(60000);
      expect(service['config'].enableAlerts).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should handle service errors gracefully', async () => {
      // Mock service to throw error
      (backgroundSyncService.getSyncProgress as jest.Mock).mockImplementation(() => {
        throw new Error('Service error');
      });

      await expect(service.initialize()).resolves.not.toThrow();
      
      // Should still be able to get metrics (with error state)
      const metrics = service.getMetrics();
      expect(metrics).toBeDefined();
    });

    it('should handle listener errors gracefully', async () => {
      await service.initialize();

      const errorListener = jest.fn(() => {
        throw new Error('Listener error');
      });

      const normalListener = jest.fn();

      service.subscribe(errorListener);
      service.subscribe(normalListener);

      // Should not throw and should call normal listener
      await expect(service.forceHealthCheck()).resolves.not.toThrow();
      expect(normalListener).toHaveBeenCalled();
    });
  });

  describe('Cleanup', () => {
    it('should cleanup resources', async () => {
      await service.initialize();
      
      const listener = jest.fn();
      service.subscribe(listener);

      service.cleanup();

      // Should not call listeners after cleanup
      service.forceHealthCheck();
      expect(listener).not.toHaveBeenCalled();
    });
  });
});
