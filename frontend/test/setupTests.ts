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
  (global as any).structuredClone = (value: any) => JSON.parse(JSON.stringify(value));
}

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
