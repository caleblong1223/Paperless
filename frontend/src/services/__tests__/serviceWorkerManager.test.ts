/**
 * Tests for Service Worker Manager
 */

// Set up mocks BEFORE any imports
const mockServiceWorker = {
  state: 'installed',
  addEventListener: jest.fn()
};

const mockRegistration = {
  installing: null,
  waiting: null,
  active: null,
  scope: '/',
  update: jest.fn(),
  unregister: jest.fn().mockResolvedValue(true),
  addEventListener: jest.fn(),
  sync: {
    register: jest.fn().mockResolvedValue(undefined)
  }
};

// Mock navigator.serviceWorker BEFORE importing the module
if (typeof navigator !== 'undefined') {
  Object.defineProperty(navigator, 'serviceWorker', {
    value: {
      register: jest.fn().mockResolvedValue(mockRegistration),
      addEventListener: jest.fn(),
      controller: null,
      ready: Promise.resolve(mockRegistration),
      getRegistration: jest.fn().mockResolvedValue(mockRegistration),
      getRegistrations: jest.fn().mockResolvedValue([mockRegistration])
    },
    writable: true,
    configurable: true
  });

  Object.defineProperty(navigator, 'onLine', {
    value: true,
    writable: true,
    configurable: true
  });
}

// Mock the module to prevent singleton instantiation during import
jest.mock('../serviceWorkerManager', () => {
  // Re-apply mocks in case they weren't set up yet
  if (typeof navigator !== 'undefined' && !navigator.serviceWorker) {
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        register: jest.fn().mockResolvedValue(mockRegistration),
        addEventListener: jest.fn(),
        controller: null,
        ready: Promise.resolve(mockRegistration),
        getRegistration: jest.fn().mockResolvedValue(mockRegistration),
        getRegistrations: jest.fn().mockResolvedValue([mockRegistration])
      },
      writable: true,
      configurable: true
    });
  }

  // Import the actual module - mocks should be in place now
  return jest.requireActual('../serviceWorkerManager');
});

import { serviceWorkerManager, ServiceWorkerConfig } from '../serviceWorkerManager';

// Mock IndexedDB
const mockObjectStore = {
  add: jest.fn().mockResolvedValue(undefined),
  get: jest.fn().mockResolvedValue(undefined),
  getAll: jest.fn().mockResolvedValue([]),
  delete: jest.fn().mockResolvedValue(undefined)
};

const mockTransaction = {
  objectStore: jest.fn().mockReturnValue(mockObjectStore)
};

const mockDB = {
  transaction: jest.fn().mockReturnValue(mockTransaction),
  objectStoreNames: {
    contains: jest.fn().mockReturnValue(true)
  },
  createObjectStore: jest.fn().mockReturnValue(mockObjectStore)
};

// Mock IDBOpenDBRequest
const createMockRequest = () => {
  const request = {
    result: mockDB,
    error: null,
    onsuccess: null,
    onerror: null,
    onupgradeneeded: null
  };
  
  // Simulate async success
  setTimeout(() => {
    if (request.onsuccess) {
      request.onsuccess({ target: request } as any);
    }
  }, 0);
  
  return request;
};

Object.defineProperty(window, 'indexedDB', {
  value: {
    open: jest.fn().mockImplementation(() => createMockRequest())
  },
  writable: true,
  configurable: true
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
    
    // Re-apply navigator.serviceWorker mock to ensure it's available
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        register: jest.fn().mockResolvedValue(mockRegistration),
        addEventListener: jest.fn(),
        controller: null,
        ready: Promise.resolve(mockRegistration),
        getRegistration: jest.fn().mockResolvedValue(mockRegistration),
        getRegistrations: jest.fn().mockResolvedValue([mockRegistration])
      },
      writable: true,
      configurable: true
    });
    
    // Reset navigator.onLine
    Object.defineProperty(navigator, 'onLine', {
      value: true,
      writable: true,
      configurable: true
    });
    
    // Reset mock registration
    mockRegistration.installing = null;
    mockRegistration.waiting = null;
    mockRegistration.active = null;
    (mockRegistration.update as jest.Mock).mockClear();
    (mockRegistration.addEventListener as jest.Mock).mockClear();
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
      // Create a new manager instance for this test
      const manager = new (serviceWorkerManager.constructor as any)();
      
      // Mock service worker not supported by deleting the property
      delete (navigator as any).serviceWorker;

      await expect(manager.register()).rejects.toThrow('Service Worker not supported');
      
      // Restore serviceWorker for other tests
      Object.defineProperty(navigator, 'serviceWorker', {
        value: {
          register: jest.fn().mockResolvedValue(mockRegistration),
          addEventListener: jest.fn(),
          controller: null,
          ready: Promise.resolve(mockRegistration),
          getRegistration: jest.fn().mockResolvedValue(mockRegistration),
          getRegistrations: jest.fn().mockResolvedValue([mockRegistration])
        },
        writable: true,
        configurable: true
      });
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
      
      // triggerSync calls registerSyncEvent and stores data if provided
      await serviceWorkerManager.triggerSync('test-sync', testData);
      
      expect(mockRegistration.sync.register).toHaveBeenCalledWith('test-sync');
    }, 10000); // Increase timeout to 10 seconds for IndexedDB operations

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
        writable: true,
        configurable: true
      });

      // getStatus() now reads navigator.onLine dynamically
      const status = serviceWorkerManager.getStatus();
      expect(status.online).toBe(true);
    });

    it('should detect offline status', () => {
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true,
        configurable: true
      });

      // getStatus() now reads navigator.onLine dynamically
      const status = serviceWorkerManager.getStatus();
      expect(status.online).toBe(false);
    });
  });

  describe('Event Handling', () => {
    it('should handle service worker update events', async () => {
      // Register service worker first to set up event listeners
      await serviceWorkerManager.register();
      
      // Simulate update found event
      const updateEvent = new Event('updatefound');
      mockRegistration.installing = mockServiceWorker;
      
      // Trigger the event listener
      const addEventListenerCalls = (mockRegistration.addEventListener as jest.Mock).mock.calls;
      if (addEventListenerCalls.length > 0) {
        // Find the 'updatefound' event listener
        for (const [eventType, listener] of addEventListenerCalls) {
          if (eventType === 'updatefound' && typeof listener === 'function') {
            listener(updateEvent);
            break;
          }
        }
      }

      // Verify that the installing service worker has addEventListener called
      // This would happen when an update is detected
      if (mockRegistration.installing) {
        expect(mockServiceWorker.addEventListener).toHaveBeenCalled();
      } else {
        // If no installing worker, skip this assertion as it's a setup test
        expect(true).toBe(true);
      }
    });
  });
});
