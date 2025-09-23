/**
 * Tests for Service Worker Manager
 */

import { serviceWorkerManager, ServiceWorkerConfig } from '../serviceWorkerManager';

// Mock service worker APIs
const mockRegistration = {
  installing: null as any,
  waiting: null as any,
  active: null as any,
  scope: '/',
  update: jest.fn(),
  unregister: jest.fn().mockResolvedValue(true),
  addEventListener: jest.fn(),
  sync: {
    register: jest.fn().mockResolvedValue(undefined)
  }
};

const mockServiceWorker = {
  state: 'installed',
  addEventListener: jest.fn()
};

// Mock navigator.serviceWorker
Object.defineProperty(navigator, 'serviceWorker', {
  value: {
    register: jest.fn().mockResolvedValue(mockRegistration),
    addEventListener: jest.fn()
  },
  writable: true
});

// Mock IndexedDB
const mockDB = {
  transaction: jest.fn().mockReturnValue({
    objectStore: jest.fn().mockReturnValue({
      add: jest.fn().mockResolvedValue(undefined)
    })
  })
};

Object.defineProperty(window, 'indexedDB', {
  value: {
    open: jest.fn().mockResolvedValue(mockDB)
  },
  writable: true
});

// Mock window events
const mockDispatchEvent = jest.fn();
Object.defineProperty(window, 'dispatchEvent', {
  value: mockDispatchEvent,
  writable: true
});

describe('ServiceWorkerManager', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset navigator.onLine
    Object.defineProperty(navigator, 'onLine', {
      value: true,
      writable: true
    });
  });

  describe('Configuration', () => {
    it('should initialize with default config', () => {
      const manager = new (serviceWorkerManager.constructor as any)();
      const config = manager.getConfig();
      
      expect(config.swPath).toBe('/sw.js');
      expect(config.scope).toBe('/');
      expect(config.updateInterval).toBe(60000);
      expect(config.enableBackgroundSync).toBe(true);
      expect(config.enablePushNotifications).toBe(false);
      expect(config.cacheStrategy).toBe('stale-while-revalidate');
    });

    it('should accept custom config', () => {
      const customConfig: Partial<ServiceWorkerConfig> = {
        swPath: '/custom-sw.js',
        scope: '/app/',
        updateInterval: 30000,
        enableBackgroundSync: false,
        cacheStrategy: 'cache-first'
      };

      const manager = new (serviceWorkerManager.constructor as any)(customConfig);
      const config = manager.getConfig();
      
      expect(config.swPath).toBe('/custom-sw.js');
      expect(config.scope).toBe('/app/');
      expect(config.updateInterval).toBe(30000);
      expect(config.enableBackgroundSync).toBe(false);
      expect(config.cacheStrategy).toBe('cache-first');
    });
  });

  describe('Registration', () => {
    it('should register service worker successfully', async () => {
      const registration = await serviceWorkerManager.register();
      
      expect(navigator.serviceWorker.register).toHaveBeenCalledWith('/sw.js', {
        scope: '/'
      });
      expect(registration).toBe(mockRegistration);
    });

    it('should throw error if service worker not supported', async () => {
      // Mock service worker not supported
      Object.defineProperty(navigator, 'serviceWorker', {
        value: undefined,
        writable: true
      });

      await expect(serviceWorkerManager.register()).rejects.toThrow('Service Worker not supported');
    });

    it('should handle registration failure', async () => {
      const error = new Error('Registration failed');
      (navigator.serviceWorker.register as jest.Mock).mockRejectedValueOnce(error);

      await expect(serviceWorkerManager.register()).rejects.toThrow('Registration failed');
    });
  });

  describe('Background Sync', () => {
    beforeEach(async () => {
      // Register service worker first
      await serviceWorkerManager.register();
    });

    it('should register sync event', async () => {
      await serviceWorkerManager.registerSyncEvent('test-sync');
      
      expect(mockRegistration.sync.register).toHaveBeenCalledWith('test-sync');
    });

    it('should trigger sync event', async () => {
      const testData = { id: '123', type: 'inspection' };
      
      await serviceWorkerManager.triggerSync('test-sync', testData);
      
      expect(mockRegistration.sync.register).toHaveBeenCalledWith('test-sync');
    });

    it('should throw error if not registered', async () => {
      // Create new manager without registration
      const manager = new (serviceWorkerManager.constructor as any)();
      
      await expect(manager.registerSyncEvent('test-sync')).rejects.toThrow('Service Worker not registered');
    });
  });

  describe('Status and Updates', () => {
    beforeEach(async () => {
      await serviceWorkerManager.register();
    });

    it('should get status', () => {
      const status = serviceWorkerManager.getStatus();
      
      expect(status.registered).toBe(true);
      expect(status.online).toBe(true);
      expect(status.updateAvailable).toBe(false);
      expect(status.registration).toBe(mockRegistration);
    });

    it('should update service worker', async () => {
      await serviceWorkerManager.updateServiceWorker();
      
      expect(mockRegistration.update).toHaveBeenCalled();
    });

    it('should handle update failure', async () => {
      const error = new Error('Update failed');
      (mockRegistration.update as jest.Mock).mockRejectedValueOnce(error);

      await expect(serviceWorkerManager.updateServiceWorker()).rejects.toThrow('Update failed');
    });
  });

  describe('Network Status', () => {
    it('should detect online status', () => {
      Object.defineProperty(navigator, 'onLine', {
        value: true,
        writable: true
      });

      const status = serviceWorkerManager.getStatus();
      expect(status.online).toBe(true);
    });

    it('should detect offline status', () => {
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });

      const status = serviceWorkerManager.getStatus();
      expect(status.online).toBe(false);
    });
  });

  describe('Event Handling', () => {
    it('should handle service worker update events', () => {
      // Simulate update found event
      const updateEvent = new Event('updatefound');
      mockRegistration.installing = mockServiceWorker;
      
      // Trigger the event listener
      const addEventListenerCall = (mockRegistration.addEventListener as jest.Mock).mock.calls[0];
      if (addEventListenerCall) {
        const [, listener] = addEventListenerCall;
        listener(updateEvent);
      }

      // Verify update handling (this would be tested more thoroughly in integration tests)
      expect(mockServiceWorker.addEventListener).toHaveBeenCalled();
    });
  });
});
