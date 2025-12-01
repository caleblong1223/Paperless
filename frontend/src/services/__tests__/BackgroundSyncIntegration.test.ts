import { BackgroundSyncService } from '../BackgroundSyncService';
import type { SyncQueue } from '../offlineDatabase';
import { offlineDB } from '../offlineDatabase';
import { networkService } from '../networkService';

jest.mock('../offlineDatabase', () => {
  const offlineDB = {
    getNextPendingBatch: jest.fn(),
    updateSyncStatuses: jest.fn(),
    getPendingSyncOperations: jest.fn(),
    enforceStorageLimit: jest.fn()
  };

  return { offlineDB };
});

jest.mock('../networkService', () => ({
  networkService: {
    addListener: jest.fn(),
    isSuitableForSync: jest.fn(() => true),
    getRecommendedSyncInterval: jest.fn(() => 15000),
    getConnectionQuality: jest.fn(() => ({ level: 'good' }))
  }
}));

const mockOfflineDB = offlineDB as jest.Mocked<typeof offlineDB>;
const mockNetworkService = networkService as jest.Mocked<typeof networkService>;
const fetchMock = jest.fn();
(global as any).fetch = fetchMock;

const buildOperation = (id: string, overrides: Partial<SyncQueue> = {}): SyncQueue => ({
  id,
  operation: 'create',
  tableName: 'inspections',
  recordId: `record-${id}`,
  data: { id },
  timestamp: new Date('2024-01-01T00:00:00Z'),
  retryCount: 0,
  priority: 'high',
  status: 'pending',
  lastAttempt: undefined,
  errorMessage: undefined,
  ...overrides
});

describe('BackgroundSyncService Integration', () => {
  let service: BackgroundSyncService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockOfflineDB.getNextPendingBatch.mockResolvedValue([]);
    mockOfflineDB.updateSyncStatuses.mockResolvedValue(undefined);
    mockOfflineDB.getPendingSyncOperations.mockResolvedValue([]);
    mockOfflineDB.enforceStorageLimit.mockResolvedValue(0);
    mockNetworkService.isSuitableForSync.mockReturnValue(false);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true });
      
    service = new BackgroundSyncService();
    service.updateConfig({ enableAutoSync: false, batchSize: 25 });
    await service.start();
  });

  afterEach(() => {
    service.stop();
  });

  it('processes pending operations successfully', async () => {
    const operations = [
      buildOperation('1', { priority: 'high' }),
      buildOperation('2', { priority: 'low' })
    ];

    mockOfflineDB.getNextPendingBatch.mockResolvedValueOnce(operations);
    await service.syncPendingOperations();

    expect(mockOfflineDB.updateSyncStatuses).toHaveBeenNthCalledWith(
      1,
      operations.map(op => ({ id: op.id, status: 'processing' }))
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(mockOfflineDB.enforceStorageLimit).toHaveBeenCalledWith(800);

    const progress = service.getSyncProgress();
    expect(progress.completed).toBeGreaterThanOrEqual(1);
    expect(progress.failed).toBe(0);
  });

  it('marks operations as failed when server rejects them', async () => {
    const operations = [buildOperation('fail-me')];
    mockOfflineDB.getNextPendingBatch.mockResolvedValueOnce(operations);
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500 });

    await service.syncPendingOperations();

    const failureCall = mockOfflineDB.updateSyncStatuses.mock.calls[1]?.[0];
    expect(failureCall).toBeDefined();
    expect(failureCall![0]).toEqual(expect.objectContaining({ id: 'fail-me', status: 'failed' }));

    const progress = service.getSyncProgress();
    expect(progress.failed).toBeGreaterThanOrEqual(1);
    });

  it('returns progress immediately when no operations remain', async () => {
    mockOfflineDB.getNextPendingBatch.mockResolvedValueOnce([]);

    const progress = await service.syncPendingOperations();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(progress.pending).toBe(0);
    });

  it('throws when sync is invoked while service is stopped', async () => {
    service.stop();

    await expect(service.syncPendingOperations()).rejects.toThrow('Background sync service is not running');
    });

  it('invokes sync when network listener reports online status', async () => {
    const operations = [buildOperation('network-1')];
    mockOfflineDB.getNextPendingBatch.mockResolvedValueOnce(operations);
    mockNetworkService.isSuitableForSync.mockReturnValue(true);

    const listener = (mockNetworkService.addListener as jest.Mock).mock.calls[0]?.[0];
    expect(typeof listener).toBe('function');
    listener?.({ isOnline: true } as any);

    await new Promise(resolve => setTimeout(resolve, 0));

    expect(mockOfflineDB.getNextPendingBatch).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

