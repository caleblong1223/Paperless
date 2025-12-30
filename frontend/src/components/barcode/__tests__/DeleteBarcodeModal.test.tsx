import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'
import DeleteBarcodeModal from '../DeleteBarcodeModal'
import apiClient from '../../../services/apiClient'

jest.mock('../../../services/apiClient', () => ({
  __esModule: true,
  default: {
    delete: jest.fn(),
  },
}))

const mockedDelete = (apiClient as any).delete as jest.Mock

describe('DeleteBarcodeModal', () => {
  const onClose = jest.fn()
  const onBarcodeDeleted = jest.fn()

  const barcode = {
    id: '99',
    barcode: 'CRS25WT3600001',
    status: 'AVAILABLE',
  }

  beforeEach(() => {
    mockedDelete.mockReset()
    onClose.mockReset()
    onBarcodeDeleted.mockReset()
  })

  function setup() {
    render(
      <DeleteBarcodeModal
        isOpen={true}
        barcode={barcode}
        onClose={onClose}
        onBarcodeDeleted={onBarcodeDeleted}
      />
    )
  }

  it('disables delete button when no reason is provided', async () => {
    setup()

    const deleteButton = screen.getByRole('button', { name: /Delete Barcode/i })
    expect(deleteButton).toBeDisabled()
  })

  it('calls API and onBarcodeDeleted when reason is provided', async () => {
    setup()

    mockedDelete.mockResolvedValueOnce({ success: true })

    const reasonInput = screen.getByPlaceholderText(/Explain why this barcode needs to be deleted/i)
    fireEvent.change(reasonInput, { target: { value: 'Test delete reason' } })

    const deleteButton = screen.getByRole('button', { name: /Delete Barcode/i })
    fireEvent.click(deleteButton)

    await waitFor(() => {
      expect(mockedDelete).toHaveBeenCalledWith(
        '/api/v1/barcodes/99',
        { reason: 'Test delete reason' }
      )
    })

    expect(onBarcodeDeleted).toHaveBeenCalled()
  })
})


