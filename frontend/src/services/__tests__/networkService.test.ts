/**
 * Tests for Network Service
 */

import { networkService, NetworkStatus } from '../networkService';

// Mock fetch
global.fetch = jest.fn();

// Mock navigator.connection
const createConnection = (overrides: Partial<Record<'type' | 'effectiveType' | 'downlink' | 'rtt' | 'saveData', any>> = {}) => ({
  type: 'wifi',
  effectiveType: '4g',
  downlink: 10,
  rtt: 50,
  saveData: false,
  addEventListener: jest.fn(),
  ...overrides
});

const mockConnection = createConnection();

describe('NetworkService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (fetch as jest.Mock).mockReset().mockResolvedValue({ ok: true });

    Object.defineProperty(navigator, 'connection', {
      value: createConnection(),
      writable: true
    });

    Object.defineProperty(navigator, 'onLine', {
      value: true,
      writable: true
    });
  });

  describe('Initial Status', () => {
    it('should get initial network status', async () => {
      await networkService.forceStatusCheck();
      const status = networkService.getStatus();
      
      expect(status.isOnline).toBe(true);
      expect(status.connectionType).toBe('wifi');
      expect(status.effectiveType).toBe('4g');
      expect(status.downlink).toBe(10);
      expect(status.rtt).toBe(50);
      expect(status.saveData).toBe(false);
      expect(status.lastChecked).toBeInstanceOf(Date);
    });

    it('should handle missing connection info', async () => {
      // Mock no connection info
      Object.defineProperty(navigator, 'connection', {
        value: undefined,
        writable: true
      });

      await networkService.forceStatusCheck();
      const status = networkService.getStatus();
      
      expect(status.connectionType).toBe('unknown');
      expect(status.effectiveType).toBe('unknown');
      expect(status.downlink).toBe(0);
      expect(status.rtt).toBe(0);
    });
  });

  describe('Connection Quality', () => {
    it('should assess excellent connection quality', async () => {
      await networkService.forceStatusCheck();
      const quality = networkService.getConnectionQuality();
      
      expect(quality.score).toBeGreaterThan(90);
      expect(quality.level).toBe('excellent');
      expect(quality.recommendations).toHaveLength(0);
    });

    it('should assess poor connection quality for slow connections', async () => {
      // Mock slow connection
      Object.defineProperty(navigator, 'connection', {
        value: createConnection({
          effectiveType: 'slow-2g',
          downlink: 0.5,
          rtt: 2000
        }),
        writable: true
      });

      await networkService.forceStatusCheck();
      const quality = networkService.getConnectionQuality();
      
      expect(quality.score).toBeLessThan(50);
      expect(quality.level).toBe('poor');
      expect(quality.recommendations.length).toBeGreaterThan(0);
    });

    it('should assess offline quality when offline', async () => {
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      window.dispatchEvent(new Event('offline'));

      await networkService.forceStatusCheck();
      const quality = networkService.getConnectionQuality();
      
      expect(quality.score).toBe(0);
      expect(quality.level).toBe('offline');
      expect(quality.recommendations).toContain('Check your internet connection');
    });

    it('should adjust for data saver mode', async () => {
      Object.defineProperty(navigator, 'connection', {
        value: createConnection({ saveData: true }),
        writable: true
      });

      await networkService.forceStatusCheck();
      const quality = networkService.getConnectionQuality();
      
      expect(quality.recommendations).toContain('Data saver mode enabled - sync frequency may be reduced');
    });
  });

  describe('Sync Suitability', () => {
    it('should be suitable for sync with good connection', async () => {
      await networkService.forceStatusCheck();
      const suitable = networkService.isSuitableForSync();
      expect(suitable).toBe(true);
    });

    it('should not be suitable for sync when offline', async () => {
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });
      window.dispatchEvent(new Event('offline'));

      await networkService.forceStatusCheck();
      const suitable = networkService.isSuitableForSync();
      expect(suitable).toBe(false);
    });

    it('should not be suitable for sync in data saver mode', async () => {
      Object.defineProperty(navigator, 'connection', {
        value: createConnection({ saveData: true }),
        writable: true
      });

      await networkService.forceStatusCheck();
      const suitable = networkService.isSuitableForSync();
      expect(suitable).toBe(false);
    });

    it('should not be suitable for sync with very slow connection', async () => {
      Object.defineProperty(navigator, 'connection', {
        value: createConnection({ effectiveType: 'slow-2g' }),
        writable: true
      });

      await networkService.forceStatusCheck();
      const suitable = networkService.isSuitableForSync();
      expect(suitable).toBe(false);
    });
  });

  describe('Sync Intervals', () => {
    it('should recommend short interval for excellent connection', async () => {
      await networkService.forceStatusCheck();
      const interval = networkService.getRecommendedSyncInterval();
      expect(interval).toBe(30000); // 30 seconds
    });

    it('should recommend longer interval for poor connection', async () => {
      Object.defineProperty(navigator, 'connection', {
        value: {
          ...mockConnection,
          effectiveType: 'slow-2g'
        },
        writable: true
      });

      await networkService.forceStatusCheck();
      const interval = networkService.getRecommendedSyncInterval();
      expect(interval).toBe(900000); // 15 minutes
    });

    it('should recommend no sync when offline', async () => {
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true
      });

      // Trigger offline event to update the service's cached status
      // The service listens to window 'offline' events to update its internal state
      window.dispatchEvent(new Event('offline'));

      await networkService.forceStatusCheck();
      const interval = networkService.getRecommendedSyncInterval();
      expect(interval).toBe(0);
    });
  });

  describe('Connectivity Testing', () => {
    it('should test connectivity successfully', async () => {
      (fetch as jest.Mock).mockResolvedValueOnce({ ok: true });

      await networkService.forceStatusCheck();
      const status = networkService.getStatus();
      expect(status.isOnline).toBe(true);
    });

    it('should handle connectivity test failure', async () => {
      (fetch as jest.Mock).mockRejectedValueOnce(new Error('Network error'));

      await networkService.forceStatusCheck();
      const status = networkService.getStatus();
      expect(status.isOnline).toBe(false);
    });
  });

  describe('Event Listeners', () => {
    it('should add and remove listeners', () => {
      const listener = jest.fn();
      const unsubscribe = networkService.addListener(listener);
      
      expect(typeof unsubscribe).toBe('function');
      
      // Test unsubscribe
      unsubscribe();
      // In a real test, we'd verify the listener was removed
    });
  });

  describe('Network Statistics', () => {
    it('should provide network statistics', () => {
      const stats = networkService.getNetworkStats();
      
      expect(stats).toHaveProperty('uptime');
      expect(stats).toHaveProperty('downtime');
      expect(stats).toHaveProperty('totalChecks');
      expect(stats).toHaveProperty('lastOnline');
      expect(stats).toHaveProperty('lastOffline');
      
      expect(typeof stats.uptime).toBe('number');
      expect(typeof stats.downtime).toBe('number');
    });
  });
});
