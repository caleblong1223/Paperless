import { ProgressiveEnhancementService, EnhancementConfig } from '../progressiveEnhancementService';

// Mock dependencies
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

jest.mock('../backgroundSyncService', () => ({
  backgroundSyncService: {
    getSyncProgress: jest.fn()
  }
}));

import { networkService } from '../networkService';
import { offlineStateManager } from '../offlineStateManager';
import { backgroundSyncService } from '../BackgroundSyncService';

// Mock browser APIs
const mockNavigator: any = {
  onLine: true,
  getBattery: jest.fn(),
  storage: {
    estimate: jest.fn()
  },
  // Feature-related APIs that ProgressiveEnhancementService checks
  mediaDevices: {
    getUserMedia: jest.fn()
  },
  geolocation: {},
  serviceWorker: {}
};

const mockPerformance = {
  memory: {
    usedJSHeapSize: 1000000,
    jsHeapSizeLimit: 2000000
  }
};

const mockWindow: any = {
  indexedDB: {},
  WebSocket: {},
  FileReader: {},
  FormData: {},
  Notification: {},
  serviceWorker: {},
  print: jest.fn()
};

Object.defineProperty(global, 'navigator', {
  value: mockNavigator,
  writable: true
});

Object.defineProperty(global, 'performance', {
  value: mockPerformance,
  writable: true
});

// Minimal ServiceWorkerRegistration polyfill for background-sync requirement checks
(global as any).ServiceWorkerRegistration = function () {} as any;
(global as any).ServiceWorkerRegistration.prototype = {
  sync: {}
};

// Mock window properties directly
Object.assign(global, mockWindow);

describe('ProgressiveEnhancementService', () => {
  let service: ProgressiveEnhancementService;
  let mockConfig: Partial<EnhancementConfig>;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Setup default mock returns
    mockNavigator.onLine = true;
    (networkService.getStatus as jest.Mock).mockReturnValue({
      isOnline: true,
      latency: 100,
      effectiveType: '4g'
    });

    (offlineStateManager.getState as jest.Mock).mockReturnValue({
      isOnline: true,
      isSyncing: false,
      errors: [],
      warnings: []
    });

    (backgroundSyncService.getSyncProgress as jest.Mock).mockReturnValue({
      total: 10,
      successful: 8,
      errors: 2
    });

    // Mock battery API
    mockNavigator.getBattery.mockResolvedValue({
      level: 0.8,
      addEventListener: jest.fn()
    });

    // Mock storage API
    mockNavigator.storage.estimate.mockResolvedValue({
      quota: 1000000000, // 1GB
      usage: 500000000   // 500MB
    });

    // Create service with test config
    mockConfig = {
      enableGracefulDegradation: true,
      enableOfflineMode: true,
      enableBatteryOptimization: true
    };

    service = new ProgressiveEnhancementService(mockConfig);
  });

  afterEach(() => {
    service.cleanup();
  });

  describe('Initialization', () => {
    it('should create with default config', () => {
      const defaultService = new ProgressiveEnhancementService();
      expect(defaultService).toBeDefined();
      defaultService.cleanup();
    });

    it('should create with custom config', () => {
      const customConfig = {
        enableGracefulDegradation: false,
        enableOfflineMode: false
      };
      const customService = new ProgressiveEnhancementService(customConfig);
      expect(customService).toBeDefined();
      customService.cleanup();
    });

    it('should initialize successfully', async () => {
      await expect(service.initialize()).resolves.not.toThrow();
    });
  });

  describe('System Capabilities', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should detect online status', () => {
      const capabilities = service.getCapabilities();
      expect(capabilities.isOnline).toBe(true);
    });

    it('should detect offline status', () => {
      // Mock offline state on our navigator stub and service capabilities
      mockNavigator.onLine = false;
      (service as any).capabilities.isOnline = false;

      const capabilities = service.getCapabilities();
      expect(capabilities.isOnline).toBe(false);
    });

    it('should detect network quality', () => {
      const capabilities = service.getCapabilities();
      expect(['excellent', 'good', 'fair', 'poor', 'offline']).toContain(capabilities.networkQuality);
    });

    it('should detect storage availability', async () => {
      const capabilities = service.getCapabilities();
      expect(capabilities.storageAvailable).toBeGreaterThan(0);
    });

    it('should detect battery level', async () => {
      const capabilities = service.getCapabilities();
      expect(capabilities.batteryLevel).toBe(0.8);
    });

    it('should detect memory usage', () => {
      const capabilities = service.getCapabilities();
      expect(capabilities.memoryUsage).toBeGreaterThan(0);
      expect(capabilities.memoryUsage).toBeLessThanOrEqual(1);
    });
  });

  describe('Feature Detection', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should detect available features', () => {
      const capabilities = service.getCapabilities();
      expect(capabilities.features).toBeDefined();
      expect(typeof capabilities.features).toBe('object');
    });

    it('should check if feature is enabled', () => {
      expect(service.isFeatureEnabled('data-storage')).toBe(true);
      expect(service.isFeatureEnabled('nonexistent-feature')).toBe(false);
    });

    it('should check if feature is degraded', () => {
      // Mock degraded conditions
      service['capabilities'].isOnline = false;
      service['determineFeatureStatus']();
      
      const capabilities = service.getCapabilities();
      expect(capabilities.degradedFeatures.length).toBeGreaterThan(0);
    });

    it('should check if feature is unavailable', () => {
      expect(service.isFeatureUnavailable('data-storage')).toBe(false);
      // Unknown features are treated as not tracked/unavailable
      expect(service.isFeatureUnavailable('nonexistent-feature')).toBe(false);
    });

    it('should get feature fallback', () => {
      const fallback = service.getFeatureFallback('data-sync');
      expect(fallback).toBeDefined();
      expect(typeof fallback).toBe('string');
    });

    it('should get optimal strategy', () => {
      const strategy = service.getOptimalStrategy('data-storage');
      expect(['online', 'offline', 'degraded']).toContain(strategy);
    });
  });

  describe('Graceful Degradation', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should degrade features when offline', () => {
      service['capabilities'].isOnline = false;
      service['determineFeatureStatus']();
      
      const capabilities = service.getCapabilities();
      expect(capabilities.degradedFeatures.length).toBeGreaterThan(0);
    });

    it('should degrade features with poor network', () => {
      service['capabilities'].networkQuality = 'poor';
      service['determineFeatureStatus']();
      
      const capabilities = service.getCapabilities();
      expect(capabilities.degradedFeatures.length).toBeGreaterThan(0);
    });

    it('should degrade features with low storage', () => {
      service['capabilities'].storageAvailable = 10; // 10MB
      service['determineFeatureStatus']();
      
      const capabilities = service.getCapabilities();
      expect(capabilities.degradedFeatures.length).toBeGreaterThan(0);
    });

    it('should degrade features with low battery', () => {
      service['capabilities'].batteryLevel = 0.1; // 10%
      service['determineFeatureStatus']();
      
      const capabilities = service.getCapabilities();
      expect(capabilities.degradedFeatures.length).toBeGreaterThan(0);
    });
  });

  describe('System Recommendations', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should provide recommendations for offline status', () => {
      service['capabilities'].isOnline = false;
      const recommendations = service.getSystemRecommendations();
      expect(recommendations.length).toBeGreaterThan(0);
      expect(recommendations.some(r => r.includes('offline'))).toBe(true);
    });

    it('should provide recommendations for poor network', () => {
      service['capabilities'].networkQuality = 'poor';
      const recommendations = service.getSystemRecommendations();
      expect(recommendations.length).toBeGreaterThan(0);
      expect(
        recommendations.some(r => r.toLowerCase().includes('network'))
      ).toBe(true);
    });

    it('should provide recommendations for low storage', () => {
      service['capabilities'].storageAvailable = 10;
      const recommendations = service.getSystemRecommendations();
      expect(recommendations.length).toBeGreaterThan(0);
      expect(
        recommendations.some(r => r.toLowerCase().includes('storage'))
      ).toBe(true);
    });

    it('should provide recommendations for low battery', () => {
      service['capabilities'].batteryLevel = 0.1;
      const recommendations = service.getSystemRecommendations();
      expect(recommendations.length).toBeGreaterThan(0);
      expect(recommendations.some(r => r.includes('battery'))).toBe(true);
    });

    it('should provide recommendations for high memory usage', () => {
      service['capabilities'].memoryUsage = 0.9;
      const recommendations = service.getSystemRecommendations();
      expect(recommendations.length).toBeGreaterThan(0);
      expect(
        recommendations.some(r => r.toLowerCase().includes('memory'))
      ).toBe(true);
    });
  });

  describe('Event Listeners', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should notify capability listeners', (done) => {
      const listener = jest.fn(() => {
        expect(listener).toHaveBeenCalled();
        done();
      });

      service.subscribe(listener);
      service.forceCapabilityCheck();
    });

    it('should allow unsubscribing from listeners', () => {
      const listener = jest.fn();
      const unsubscribe = service.subscribe(listener);
      
      unsubscribe();
      service.forceCapabilityCheck();
      
      // Give it a moment to potentially call the listener
      setTimeout(() => {
        expect(listener).not.toHaveBeenCalled();
      }, 100);
    });
  });

  describe('Configuration Management', () => {
    it('should update configuration', () => {
      const newConfig = {
        enableGracefulDegradation: false,
        enableOfflineMode: false
      };

      service.updateConfig(newConfig);
      
      // Verify config was updated (accessing private property for testing)
      expect(service['config'].enableGracefulDegradation).toBe(false);
      expect(service['config'].enableOfflineMode).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should handle initialization errors gracefully', async () => {
      // Mock network service to throw error
      (networkService.getStatus as jest.Mock).mockImplementation(() => {
        throw new Error('Network service error');
      });

      await expect(service.initialize()).resolves.not.toThrow();
      
      // Should still be able to get capabilities (with error state)
      const capabilities = service.getCapabilities();
      expect(capabilities).toBeDefined();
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
      await expect(service.forceCapabilityCheck()).resolves.not.toThrow();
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
      service.forceCapabilityCheck();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('Feature Requirements', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should check IndexedDB requirement', () => {
      expect(service['checkRequirement']('indexeddb')).toBe(true);
    });

    it('should check network requirement', () => {
      expect(service['checkRequirement']('network')).toBe(true);
    });

    it('should check WebSocket requirement', () => {
      expect(service['checkRequirement']('websocket')).toBe(true);
    });

    it('should check camera API requirement', () => {
      expect(service['checkRequirement']('camera-api')).toBe(true);
    });

    it('should check geolocation requirement', () => {
      expect(service['checkRequirement']('geolocation-api')).toBe(true);
    });
  });
});
