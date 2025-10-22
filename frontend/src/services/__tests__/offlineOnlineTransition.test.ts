// Ensure navigator SW mock for service init paths
Object.defineProperty(global, 'navigator', {
  value: { serviceWorker: { addEventListener: () => {} } },
  configurable: true
})
import { backgroundSyncService } from '../BackgroundSyncService'
import { networkService } from '../networkService'
import { offlineDB } from '../offlineDatabase'

// Mock fetch
global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any

describe('Offline→Online transition', () => {
  beforeEach(async () => {
    jest.clearAllMocks()
    // Seed one pending operation
    const pending = {
      id: crypto.randomUUID(),
      operation: 'create' as const,
      tableName: 'inspections',
      recordId: 'rec_1',
      data: { foo: 'bar' },
      timestamp: new Date(),
      retryCount: 0,
      priority: 'high' as const,
      status: 'pending' as const
    }
    await offlineDB.syncQueue.add(pending as any)
    // Ensure batch helper returns the seeded op (stabilize test across environments)
    if (typeof (offlineDB as any).getNextPendingBatch === 'function') {
      jest.spyOn(offlineDB as any, 'getNextPendingBatch').mockResolvedValue([pending])
    }
    // Ensure service is running
    // Ensure network allows sync
    jest.spyOn(networkService, 'isSuitableForSync').mockReturnValue(true)
    // Mock listener to proxy window online events into the callback with a minimal status
    jest.spyOn(networkService, 'addListener').mockImplementation((cb: any) => {
      const handler = () => cb({ isOnline: true } as any)
      window.addEventListener('online', handler)
      return () => window.removeEventListener('online', handler)
    })
    await backgroundSyncService.start()
  })

  it('triggers sync when coming online', async () => {
    // Simulate offline to online event
    const status = networkService.getStatus()
    expect(status.isOnline).toBeDefined()

    // Fire offline then online to ensure a status change and listener notification
    window.dispatchEvent(new Event('offline'))
    await new Promise(res => setTimeout(res, 5))
    window.dispatchEvent(new Event('online'))

    // Give service a moment to react
    await new Promise(res => setTimeout(res, 50))

    // Because fetch is mocked to ok: true, the sync should attempt
    expect(fetch).toHaveBeenCalled()
  })
})


