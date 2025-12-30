import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import PanelScan from '../PanelScan'
import apiClient from '../../services/apiClient'

jest.mock('../../services/apiClient', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}))

// Use the manual mock in src/components/__mocks__/BarcodeScanner.tsx
jest.mock('../../components/BarcodeScanner')

const mockedGet = (apiClient as any).get as jest.Mock

describe('PanelScan', () => {
  const BARCODE = 'CRS25WT3600001'

  beforeEach(() => {
    mockedGet.mockReset()
  })

  it('shows panel history modal when scan succeeds and panel exists', async () => {
    // First call: validate panel exists
    ;(mockedGet as jest.Mock).mockImplementation((url: string) => {
      if (url.includes(`/api/v1/panels/${encodeURIComponent(BARCODE)}`) && !url.endsWith('/assignment')) {
        return Promise.resolve({ data: { barcode: BARCODE, status: 'COMPLETED', current_station_name: 'Station 4' } })
      }
      if (url.includes(`/api/v1/barcode/history/${encodeURIComponent(BARCODE)}`)) {
        return Promise.resolve({ data: [] })
      }
      if (url.includes(`/api/v1/panels/${encodeURIComponent(BARCODE)}/assignment`)) {
        // No assignment
        return Promise.reject({ status: 404 })
      }
      return Promise.resolve({ data: [] })
    })

    render(<PanelScan />)

    const manualInput = await screen.findByTestId('test-barcode-input')
    await userEvent.clear(manualInput)
    await userEvent.type(manualInput, BARCODE)

    const submitButton = screen.getByRole('button', { name: /submit test barcode/i })
    await userEvent.click(submitButton)

    // Status should eventually show success
    await waitFor(() => {
      expect(screen.getByText(/Panel history loaded successfully/i)).toBeInTheDocument()
    })

    // Panel History modal should open with the correct barcode in the title
    await waitFor(() => {
      expect(screen.getByText(`Panel History — ${BARCODE}`)).toBeInTheDocument()
    })
  })

  it('shows an error message when panel lookup fails', async () => {
    ;(mockedGet as jest.Mock).mockRejectedValueOnce({
      code: 'VALIDATION_FAILED',
      message: 'Invalid barcode format.',
    })

    render(<PanelScan />)

    const manualInput = await screen.findByTestId('test-barcode-input')
    await userEvent.clear(manualInput)
    await userEvent.type(manualInput, 'BADCODE')
    const submitButton = screen.getByRole('button', { name: /submit test barcode/i })
    await userEvent.click(submitButton)

    await waitFor(() => {
      expect(screen.getByText(/Invalid barcode format/i)).toBeInTheDocument()
    })
  })
})


