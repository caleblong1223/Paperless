import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'
import ManualSyncConsole from '../ManualSyncConsole'

// Mocks
const mockStart = jest.fn()
const mockStop = jest.fn()
const mockForce = jest.fn()

jest.mock('../../hooks/useBackgroundSync', () => ({
  useBackgroundSync: () => ({
    isRunning: false,
    isOnline: true,
    progress: { total: 0, completed: 0, failed: 0, pending: 0, conflicts: 0, percentage: 0 },
    stats: { totalOperations: 0, successfulOperations: 0, failedOperations: 0, conflictOperations: 0, averageSyncTime: 0, syncSuccessRate: 0 },
    start: mockStart,
    stop: mockStop,
    forceSync: mockForce,
    error: null,
    isLoading: false,
  })
}))

const mockExport = jest.fn().mockResolvedValue({ version: 1, exportedAt: new Date().toISOString(), inspections: [], syncQueue: [], conflicts: [], auditLogs: [], userSessions: [] })
const mockImport = jest.fn().mockResolvedValue(undefined)

jest.mock('../../services/offlineDatabase', () => ({
  offlineDB: {
    exportBackup: (...args: any[]) => mockExport(...args),
    importBackup: (...args: any[]) => mockImport(...args),
  }
}))

jest.mock('../../components/OfflineDataQueueManager', () => ({
  __esModule: true,
  default: () => <div data-testid="mock-queue-manager" />
}))

describe('ManualSyncConsole', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('renders and shows controls', () => {
    render(<ManualSyncConsole />)
    expect(screen.getByText('Manual Sync & Recovery')).toBeInTheDocument()
    expect(screen.getByText('Start Background Sync')).toBeInTheDocument()
    expect(screen.getByText('Force Sync')).toBeInTheDocument()
    expect(screen.getByText('Export Backup')).toBeInTheDocument()
    expect(screen.getByText('Import Backup')).toBeInTheDocument()
    expect(screen.getByTestId('mock-queue-manager')).toBeInTheDocument()
  })

  it('starts background sync and forces sync', async () => {
    render(<ManualSyncConsole />)
    fireEvent.click(screen.getByText('Start Background Sync'))
    expect(mockStart).toHaveBeenCalled()
    fireEvent.click(screen.getByText('Force Sync'))
    expect(mockForce).toHaveBeenCalled()
  })

  it('exports and imports backups', async () => {
    render(<ManualSyncConsole />)
    // Export
    fireEvent.click(screen.getByText('Export Backup'))
    await waitFor(() => expect(mockExport).toHaveBeenCalled())

    // Import: simulate choosing a file by calling onChange directly
    const input = screen.getByLabelText('file-input-hidden', { selector: 'input[type="file"]' }) || document.querySelector('input[type="file"]')
    // Fallback if aria-label not present: select hidden input
    if (input) {
      const file = new File([JSON.stringify({ version: 1, inspections: [] })], 'backup.json', { type: 'application/json' })
      fireEvent.change(input, { target: { files: [file] } })
      await waitFor(() => expect(mockImport).toHaveBeenCalled())
    }
  })
})


