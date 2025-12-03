import '@testing-library/jest-dom';
import 'fake-indexeddb/auto';

// Polyfill TextEncoder/TextDecoder for Node.js test environment
if (typeof global.TextEncoder === 'undefined') {
  const { TextEncoder, TextDecoder } = require('util');
  global.TextEncoder = TextEncoder;
  global.TextDecoder = TextDecoder;
}

// Polyfill structuredClone for Node.js test environment
if (typeof global.structuredClone === 'undefined') {
  global.structuredClone = (obj: any) => JSON.parse(JSON.stringify(obj));
}

// Extend Jest matchers
declare global {
  namespace jest {
    interface Matchers<R> {
      toBeInTheDocument(): R;
      toHaveClass(...classNames: string[]): R;
      toHaveAttribute(attr: string, value?: string): R;
      toBeChecked(): R;
      toBeDisabled(): R;
      toHaveValue(value: string | number | string[]): R;
      toHaveTextContent(text: string | RegExp): R;
      toHaveDisplayValue(value: string | string[]): R;
    }
  }
}

// Mock ResizeObserver if it's not available in jsdom
global.ResizeObserver = global.ResizeObserver || jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

// Mock IntersectionObserver if it's not available in jsdom
global.IntersectionObserver = global.IntersectionObserver || jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

// Mock matchMedia if it's not available in jsdom
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: jest.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(), // deprecated
    removeListener: jest.fn(), // deprecated
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

// Mock import.meta for Vite-specific features in Jest
// This allows tests to use import.meta.env.MODE and other Vite globals
if (typeof global.importMeta === 'undefined') {
  Object.defineProperty(global, 'importMeta', {
    value: {
      env: {
        MODE: 'test',
        DEV: false,
        PROD: false,
        SSR: false,
      },
    },
    writable: true,
  });
}

// Also define it on the module scope for direct access
if (typeof (global as any).import?.meta === 'undefined') {
  (global as any).import = {
    meta: {
      env: {
        MODE: 'test',
        DEV: false,
        PROD: false,
        SSR: false,
      },
    },
  };
}

// Mock navigator.serviceWorker for service worker tests
if (typeof navigator !== 'undefined' && !navigator.serviceWorker) {
  const mockRegistration : any = {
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
