import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useNetworkStatus } from '../useNetworkStatus';

// Minimal environment mocks for the hook
let mockOnline = true;
Object.defineProperty(navigator, 'onLine', {
  get: () => mockOnline,
  set: (value: boolean) => { mockOnline = value; },
  configurable: true
});

// Mock service worker and caches to avoid runtime errors
(global as any).caches = {
  keys: jest.fn().mockResolvedValue([])
};

Object.defineProperty(navigator, 'serviceWorker', {
  writable: true,
  value: {
    getRegistration: jest.fn().mockResolvedValue({
      addEventListener: jest.fn()
    }),
    ready: Promise.resolve({
      addEventListener: jest.fn(),
      sync: { register: jest.fn().mockResolvedValue(undefined) }
    }),
    controller: {} as any,
    addEventListener: jest.fn()
  }
});

describe('useNetworkStatus', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
    // Suppress expected service worker / network error logs during tests
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('returns basic online status derived from navigator.onLine', async () => {
    const { result } = renderHook(() => useNetworkStatus());

    await waitFor(() => {
      expect(result.current.isOnline).toBe(true);
      expect(result.current.connectionSpeed).toBeDefined();
    });

    // Switch to offline and verify it updates
    act(() => {
      mockOnline = false;
      window.dispatchEvent(new Event('offline'));
    });

    await waitFor(() => {
      expect(result.current.isOnline).toBe(false);
    });
  });

  it('exposes syncStatus and PWA-related fields without throwing', async () => {
    const { result } = renderHook(() => useNetworkStatus());

    await waitFor(() => {
      expect(result.current.syncStatus).toBeDefined();
      expect(result.current.webVitals).toBeDefined();
      expect(result.current.pwaStatus).toBeDefined();
      expect(result.current.updateAvailable).toBeDefined();
    });
  });

  it('handles service worker registration errors gracefully', async () => {
    (navigator.serviceWorker.getRegistration as jest.Mock).mockRejectedValueOnce(
      new Error('Service worker error')
    );

    const { result } = renderHook(() => useNetworkStatus());

    await waitFor(() => {
      expect(result.current.isOnline).toBe(true);
    });
  });
});
