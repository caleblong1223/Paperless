import '@testing-library/jest-dom';
import 'fake-indexeddb/auto';

// Mock service worker API for tests
Object.defineProperty(global.navigator, 'serviceWorker', {
  value: {
    ready: Promise.resolve({
      sync: { register: jest.fn() },
      pushManager: { subscribe: jest.fn() }
    })
  },
  configurable: true
});

// Ensure basic matchMedia mock
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn()
  })
});

// Polyfill TextEncoder/TextDecoder for libraries expecting Node encoders (e.g., react-router)
if (typeof (global as any).TextEncoder === 'undefined') {
  const { TextEncoder, TextDecoder } = require('util');
  (global as any).TextEncoder = TextEncoder;
  (global as any).TextDecoder = TextDecoder as any;
}

if (typeof (global as any).structuredClone === 'undefined') {
  // Polyfill structuredClone with proper circular reference handling
  (global as any).structuredClone = (value: any, visited = new WeakSet()): any => {
    // Handle primitives and functions
    if (value === null || typeof value !== 'object') {
      return value;
    }
    
    // Handle Date objects
    if (value instanceof Date) {
      return new Date(value.getTime());
    }
    
    // Handle RegExp objects
    if (value instanceof RegExp) {
      return new RegExp(value);
    }
    
    // Handle ArrayBuffer
    if (value instanceof ArrayBuffer) {
      return value.slice(0);
    }
    
    // Check for circular references
    if (visited.has(value)) {
      return undefined; // Return undefined for circular refs
    }
    visited.add(value);
    
    // Handle arrays
    if (Array.isArray(value)) {
      return value.map(item => (global as any).structuredClone(item, visited));
    }
    
    // Handle objects - exclude database instances and circular refs
    const clone: any = {};
    for (const key in value) {
      // Skip internal Dexie properties that cause circular refs
      if (key === 'db' || key === '_versions' || key.startsWith('_') || key === 'constructor') {
        continue;
      }
      
      // Skip database instances
      if (value[key]?.constructor?.name === 'OfflineDatabase' || 
          value[key]?.constructor?.name === 'Dexie') {
        continue;
      }
      
      try {
        const cloned = (global as any).structuredClone(value[key], visited);
        if (cloned !== undefined) {
          clone[key] = cloned;
        }
      } catch {
        // Skip properties that can't be cloned
        continue;
      }
    }
    
    return clone;
  };
}

// Mock encryption service to avoid import.meta issues
jest.mock('../src/services/encryptionService', () => ({
  encryptionService: {
    encrypt: jest.fn().mockResolvedValue('encrypted-data'),
    decrypt: jest.fn().mockResolvedValue('decrypted-data'),
    generateKey: jest.fn().mockResolvedValue('mock-key'),
    hash: jest.fn().mockReturnValue('hashed-value'),
    verifyHash: jest.fn().mockReturnValue(true),
    generateSalt: jest.fn().mockReturnValue('mock-salt'),
    deriveKey: jest.fn().mockResolvedValue('derived-key')
  }
}));

// Mock performance monitoring service with stable defaults
jest.mock('../src/services/performanceMonitoringService', () => {
  const okMetrics = {
    responseTime: { current: 450, average: 480, max: 800, min: 200, threshold: 600 },
    throughput: { current: 120, average: 100, threshold: 150 },
    errorRate: { current: 0.01, average: 0.02, threshold: 0.05 },
    equipmentUtilization: { highPotTester: 0.7, elTestEquipment: 0.8, stickerPrinter: 0.9 }
  };
  return {
    __esModule: true,
    performanceMonitoringService: {
      getDashboard: jest.fn().mockResolvedValue({}),
      getMetrics: jest.fn().mockResolvedValue(okMetrics),
      getAlerts: jest.fn().mockResolvedValue([]),
      getRecommendations: jest.fn().mockResolvedValue([]),
      getTrends: jest.fn().mockResolvedValue([]),
      getHealthScore: jest.fn().mockResolvedValue(75),
      acknowledgeAlert: jest.fn(),
      resolveAlert: jest.fn(),
      updateRecommendation: jest.fn()
    }
  };
});
