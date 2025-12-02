// Provide minimal navigator.serviceWorker mock before importing service
(global as any).navigator = (global as any).navigator || {}
const navigatorRef = (global as any).navigator;
if (!navigatorRef.serviceWorker) {
  Object.defineProperty(navigatorRef, 'serviceWorker', {
    configurable: true,
    writable: true,
    value: {
      addEventListener: jest.fn()
    }
  });
}

import { backgroundSyncService } from '../BackgroundSyncService'
import { offlineDB } from '../offlineDatabase'

// Minimal mock for fetch
global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any

describe('backgroundSyncService performance', () => {
  beforeEach(async () => {
    jest.clearAllMocks()
    // Seed some pending operations
    const ops = Array.from({ length: 50 }).map((_, i) => ({
      id: crypto.randomUUID(),
      operation: 'create' as const,
      tableName: 'inspections',
      recordId: `rec_${i}`,
      data: { n: i },
      timestamp: new Date(),
      retryCount: 0,
      priority: (i % 3 === 0 ? 'high' : i % 3 === 1 ? 'medium' : 'low') as 'high' | 'medium' | 'low',
      status: 'pending' as const
    }))
    await offlineDB.syncQueue.bulkAdd(ops)
  })

  it('processes a batch under reasonable time', async () => {
    const start = performance.now()
    await backgroundSyncService.start()
    const progress = await backgroundSyncService.syncPendingOperations()
    const end = performance.now()

    // Expect no throw and progress object present
    expect(progress).toBeDefined()
    // Expect test to run within a reasonable time budget (~3s in CI)
    expect(end - start).toBeLessThan(3000)
  })
})


