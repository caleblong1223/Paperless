import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'
import PanelHistoryModal from '../PanelHistoryModal'
import apiClient from '../../../services/apiClient'

jest.mock('../../../services/apiClient', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}))

const mockedGet = (apiClient as any).get as jest.Mock

describe('PanelHistoryModal', () => {
  const BARCODE = 'CRS25WT3600001'
  const onClose = jest.fn()

  beforeEach(() => {
    mockedGet.mockReset()
    onClose.mockReset()
  })

  const historyUrl = `/api/v1/barcode/history/${encodeURIComponent(BARCODE)}`
  const panelUrl = `/api/v1/panels/${encodeURIComponent(BARCODE)}`
  const assignmentUrl = `/api/v1/panels/${encodeURIComponent(BARCODE)}/assignment`

  it('loads and renders pallet assignment and history events', async () => {
    ;(mockedGet as jest.Mock).mockImplementation((url: string) => {
      if (url.includes(historyUrl)) {
        return Promise.resolve({
          data: [
            {
              id: 1,
              event_type: 'PANEL_SCANNED',
              timestamp: '2025-01-01T12:00:00.000Z',
              station_name: 'Station 3',
              success: true,
              final_grade: 'A',
              error_message: null,
            },
            {
              id: 2,
              event_type: 'PALLETIZED',
              timestamp: '2025-01-01T13:00:00.000Z',
              station_name: 'Palletizer',
              success: true,
              pallet_number: 'P-123',
              pallet_id: 42,
              palletized_at: '2025-01-01T13:00:00.000Z',
            },
          ],
        })
      }
      if (url === panelUrl) {
        return Promise.resolve({
          data: {
            barcode: BARCODE,
            status: 'COMPLETED',
            current_station_name: 'Palletizer',
            station_4_completed_at: '2025-01-01T13:00:00.000Z',
          },
        })
      }
      if (url === assignmentUrl) {
        return Promise.resolve({
          data: {
            palletId: 42,
            palletNumber: 'P-123',
            assignedAt: '2025-01-01T13:05:00.000Z',
            position: 10,
          },
        })
      }
      return Promise.resolve({ data: [] })
    })

    render(<PanelHistoryModal isOpen={true} barcode={BARCODE} onClose={onClose} />)

    // Spinner shows first
    expect(await screen.findByRole('status')).toBeInTheDocument()

    // Pallet assignment summary is rendered
    await waitFor(() => {
      expect(screen.getByText(/Pallet Assignment/i)).toBeInTheDocument()
      expect(screen.getByText(/Pallet #P-123/)).toBeInTheDocument()
    })

    // History table shows events with formatted types
    expect(screen.getByText('Panel Scanned')).toBeInTheDocument()
    expect(screen.getByText('Palletized')).toBeInTheDocument()
    expect(screen.getByText('Station 3')).toBeInTheDocument()
    expect(screen.getByText('Palletizer')).toBeInTheDocument()

    // Result and grade badges
    expect(screen.getAllByText('Passed').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Grade A/)).toBeInTheDocument()
  })

  it('shows current station and pending status when panel is not palletized and in progress', async () => {
    ;(mockedGet as jest.Mock).mockImplementation((url: string) => {
      if (url.includes(historyUrl)) {
        return Promise.resolve({ data: [] })
      }
      if (url === panelUrl) {
        return Promise.resolve({
          data: {
            barcode: BARCODE,
            status: 'IN_PROGRESS',
            current_station_name: 'Station 2',
            station_4_completed_at: null,
          },
        })
      }
      if (url === assignmentUrl) {
        // No assignment yet -> 404 handled internally as "no assignment"
        return Promise.reject({ status: 404 })
      }
      return Promise.resolve({ data: [] })
    })

    render(<PanelHistoryModal isOpen={true} barcode={BARCODE} onClose={onClose} />)

    await waitFor(() => {
      expect(screen.getByText('Current Station')).toBeInTheDocument()
    })

    expect(screen.getByText('Station 2')).toBeInTheDocument()
    // IN_PROGRESS is mapped to "Pending"
    expect(screen.getByText('Pending')).toBeInTheDocument()
    expect(screen.getByText(/No scan events found/i)).toBeInTheDocument()
  })

  it('shows an error message when backend call fails', async () => {
    ;(mockedGet as jest.Mock).mockRejectedValueOnce({
      data: { message: 'Something went wrong' },
    })

    render(<PanelHistoryModal isOpen={true} barcode={BARCODE} onClose={onClose} />)

    // When backend returns a specific message, it should be shown
    expect(await screen.findByText(/Something went wrong/i)).toBeInTheDocument()
  })
})


