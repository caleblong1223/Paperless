/**
 * Offline Sync Service Tests
 * Comprehensive tests for offline scanning sync functionality
 */

import { offlineSyncService, OfflineScanData, SyncStatus, SyncResult } from '../offlineSyncService';

// Mock localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
};
Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
});

// Mock fetch
global.fetch = jest.fn();

describe('OfflineSyncService', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    localStorageMock.getItem.mockReturnValue('[]');
    // Silence expected error-path logs while still allowing assertions if needed
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  describe('Sync Status Management', () => {
    it('should get sync status with empty data', async () => {
      const status = await offlineSyncService.getSyncStatus();
      
      expect(status).toEqual({
        total: 0,
        synced: 0,
        pending: 0,
        failed: 0,
        retrying: 0,
        isOnline: true,
        syncInProgress: false
      });
    });

    it('should get sync status with existing data', async () => {
      const mockScans: OfflineScanData[] = [
        {
          id: 'scan1',
          barcode: 'CRS01YF01PP12345',
          timestamp: Date.now(),
          encryptedData: 'encrypted1',
          synced: true,
          retryCount: 0
        },
        {
          id: 'scan2',
          barcode: 'CRS01YF01PP12346',
          timestamp: Date.now(),
          encryptedData: 'encrypted2',
          synced: false,
          retryCount: 1
        },
        {
          id: 'scan3',
          barcode: 'CRS01YF01PP12347',
          timestamp: Date.now(),
          encryptedData: 'encrypted3',
          synced: false,
          retryCount: 5
        }
      ];

      localStorageMock.getItem.mockReturnValue(JSON.stringify(mockScans));

      const status = await offlineSyncService.getSyncStatus();
      
      expect(status).toEqual({
        total: 3,
        synced: 1,
        pending: 1,
        failed: 1,
        retrying: 1,
        isOnline: true,
        syncInProgress: true // This will be true because there are retryable scans
      });
    });
  });

  describe('Offline Scan Storage', () => {
    it('should store offline scan data', async () => {
      const scanData = {
        barcode: 'CRS01YF01PP12345',
        timestamp: Date.now(),
        stationId: 1,
        panelType: 'BP',
        powerRating: '550'
      };

      await offlineSyncService.storeOfflineScan(scanData, 'encryptedData');

      expect(localStorageMock.setItem).toHaveBeenCalledWith(
        'offlineScans',
        expect.stringContaining('CRS01YF01PP12345')
      );
    });

    it('should generate unique scan IDs', async () => {
      const scanData1 = {
        barcode: 'CRS01YF01PP12345',
        timestamp: Date.now()
      };

      const scanData2 = {
        barcode: 'CRS01YF01PP12346',
        timestamp: Date.now()
      };

      await offlineSyncService.storeOfflineScan(scanData1, 'encrypted1');
      await offlineSyncService.storeOfflineScan(scanData2, 'encrypted2');

      const calls = localStorageMock.setItem.mock.calls;
      const storedData1 = JSON.parse(calls[0][1]);
      const storedData2 = JSON.parse(calls[1][1]);

      expect(storedData1[0].id).not.toBe(storedData2[0].id);
    });
  });

  describe('Sync Operations', () => {
    beforeEach(() => {
      // Mock successful fetch responses
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ success: true })
      });
    });

    it('should sync offline scans successfully', async () => {
      const mockScans: OfflineScanData[] = [
        {
          id: 'scan1',
          barcode: 'CRS01YF01PP12345',
          timestamp: Date.now(),
          encryptedData: JSON.stringify({ barcode: 'CRS01YF01PP12345' }),
          synced: false,
          retryCount: 0
        }
      ];

      localStorageMock.getItem.mockReturnValue(JSON.stringify(mockScans));

      const result = await offlineSyncService.syncOfflineScans();

      expect(result).toEqual({
        synced: 1,
        failed: 0,
        conflicts: 0,
        retries: 0,
        errors: []
      });

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/v1/barcode/process-offline',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: expect.stringContaining('CRS01YF01PP12345')
        })
      );
    });

    it('should handle sync failures with retry', async () => {
      const mockScans: OfflineScanData[] = [
        {
          id: 'scan1',
          barcode: 'CRS01YF01PP12345',
          timestamp: Date.now(),
          encryptedData: JSON.stringify({ barcode: 'CRS01YF01PP12345' }),
          synced: false,
          retryCount: 0
        }
      ];

      localStorageMock.getItem.mockReturnValue(JSON.stringify(mockScans));

      // Mock fetch failure
      (global.fetch as jest.Mock).mockRejectedValue(new Error('Network error'));

      const result = await offlineSyncService.syncOfflineScans();

      expect(result.synced).toBe(0);
      expect(result.failed).toBe(0);
      expect(result.retries).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].retryable).toBe(true);
    });

    it('should handle conflicts with latest resolution', async () => {
      const mockScans: OfflineScanData[] = [
        {
          id: 'scan1',
          barcode: 'CRS01YF01PP12345',
          timestamp: Date.now(),
          encryptedData: JSON.stringify({ barcode: 'CRS01YF01PP12345' }),
          synced: false,
          retryCount: 0
        }
      ];

      localStorageMock.getItem.mockReturnValue(JSON.stringify(mockScans));

      // Mock conflict response
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: false,
          status: 409,
          json: () => Promise.resolve({ error: 'Conflict' })
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ success: true })
        });

      const result = await offlineSyncService.syncOfflineScans({
        conflictResolution: 'latest'
      });

      expect(result.synced).toBe(1);
      expect(result.conflicts).toBe(0); // Conflicts are handled internally, not tracked in result
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('Batch Processing', () => {
    it('should process scans in batches', async () => {
      const mockScans: OfflineScanData[] = Array.from({ length: 25 }, (_, i) => ({
        id: `scan${i}`,
        barcode: `CRS01YF01PP1234${i}`,
        timestamp: Date.now(),
        encryptedData: JSON.stringify({ barcode: `CRS01YF01PP1234${i}` }),
        synced: false,
        retryCount: 0
      }));

      localStorageMock.getItem.mockReturnValue(JSON.stringify(mockScans));

      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ success: true })
      });

      const result = await offlineSyncService.syncOfflineScans({
        batchSize: 10
      });

      expect(result.synced).toBe(25);
      expect(global.fetch).toHaveBeenCalledTimes(25); // Each scan is processed individually
    });
  });

  describe('Retry Logic', () => {
    it('should get retryable scans', async () => {
      const now = Date.now();
      const mockScans: OfflineScanData[] = [
        {
          id: 'scan1',
          barcode: 'CRS01YF01PP12345',
          timestamp: now - 10000,
          encryptedData: 'encrypted1',
          synced: false,
          retryCount: 1,
          lastSyncAttempt: now - 10000
        },
        {
          id: 'scan2',
          barcode: 'CRS01YF01PP12346',
          timestamp: now - 10000,
          encryptedData: 'encrypted2',
          synced: false,
          retryCount: 0
        },
        {
          id: 'scan3',
          barcode: 'CRS01YF01PP12347',
          timestamp: now - 10000,
          encryptedData: 'encrypted3',
          synced: false,
          retryCount: 5
        }
      ];

      localStorageMock.getItem.mockReturnValue(JSON.stringify(mockScans));

      const retryableScans = await offlineSyncService.getRetryableScans();

      expect(retryableScans).toHaveLength(2); // Both scans are retryable based on the logic
      expect(retryableScans.map(s => s.id)).toContain('scan1');
      expect(retryableScans.map(s => s.id)).toContain('scan2');
    });
  });

  describe('Data Management', () => {
    it('should export offline scans', async () => {
      const mockScans: OfflineScanData[] = [
        {
          id: 'scan1',
          barcode: 'CRS01YF01PP12345',
          timestamp: Date.now(),
          encryptedData: 'encrypted1',
          synced: true,
          retryCount: 0
        }
      ];

      localStorageMock.getItem.mockReturnValue(JSON.stringify(mockScans));

      const exportedScans = await offlineSyncService.exportOfflineScans();

      expect(exportedScans).toEqual(mockScans);
    });

    it('should clear all offline scans', async () => {
      await offlineSyncService.clearAllOfflineScans();

      expect(localStorageMock.removeItem).toHaveBeenCalledWith('offlineScans');
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('syncStatus');
    });
  });

  describe('Error Handling', () => {
    it('should handle localStorage errors gracefully', async () => {
      localStorageMock.getItem.mockImplementation(() => {
        throw new Error('localStorage error');
      });

      const status = await offlineSyncService.getSyncStatus();

      expect(status.total).toBe(0);
    });

    it('should handle JSON parsing errors', async () => {
      localStorageMock.getItem.mockReturnValue('invalid json');

      const status = await offlineSyncService.getSyncStatus();

      expect(status.total).toBe(0);
    });
  });
});
