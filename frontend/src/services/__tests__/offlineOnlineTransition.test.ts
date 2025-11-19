// Ensure navigator SW mock for service init paths
import { waitFor } from '@testing-library/react'

Object.defineProperty(global, 'navigator', {
  value: { serviceWorker: { addEventListener: () => {} } },
  configurable: true
})
import { BackgroundSyncService } from '../BackgroundSyncService'
import { networkService } from '../networkService'
import { offlineDB } from '../offlineDatabase'

// Mock fetch
global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any

describe('Offline→Online transition', () => {
  let syncSpy: jest.SpyInstance
  let service: BackgroundSyncService
  let listenerCallback: ((status: any) => void) | undefined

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
      listenerCallback = cb
      return () => {
        listenerCallback = undefined
      }
    })
    service = new BackgroundSyncService()
    syncSpy = jest.spyOn(service, 'syncPendingOperations')
    await service.start()
    syncSpy.mockClear()
  })

  afterEach(() => {
    service?.stop()
    syncSpy?.mockRestore()
    listenerCallback = undefined
  })

  it('triggers sync when coming online', async () => {
    expect(listenerCallback).toBeDefined()
    listenerCallback?.({ isOnline: false })
    listenerCallback?.({ isOnline: true })

    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalled()
    }, { timeout: 200 })
  })
})


