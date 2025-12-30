import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'
import AddBarcodeModal from '../AddBarcodeModal'
import apiClient from '../../../services/apiClient'

jest.mock('../../../services/apiClient', () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
  },
}))

const mockedPost = (apiClient as any).post as jest.Mock

describe('AddBarcodeModal', () => {
  const onClose = jest.fn()
  const onBarcodeAdded = jest.fn()

  beforeEach(() => {
    mockedPost.mockReset()
    onClose.mockReset()
    onBarcodeAdded.mockReset()
  })

  function setup() {
    render(
      <AddBarcodeModal
        isOpen={true}
        moId={1}
        onClose={onClose}
        onBarcodeAdded={onBarcodeAdded}
      />
    )
  }

  it('shows format error for invalid barcode', async () => {
    setup()

    const input = screen.getByPlaceholderText(/CRS25WT360001/i)
    fireEvent.change(input, { target: { value: 'BADCODE' } })

    const submitButton = screen.getByRole('button', { name: /Add Barcode/i })
    fireEvent.click(submitButton)

    expect(
      await screen.findByText(/Invalid barcode format/i)
    ).toBeInTheDocument()
    expect(mockedPost).not.toHaveBeenCalled()
  })

  it('submits valid barcode and calls onBarcodeAdded', async () => {
    setup()

    mockedPost.mockResolvedValueOnce({ success: true })

    const input = screen.getByPlaceholderText(/CRS25WT360001/i)
    fireEvent.change(input, { target: { value: 'crs25wt3600001' } })

    const notes = screen.getByPlaceholderText(/Add any notes about this barcode/i)
    fireEvent.change(notes, { target: { value: 'Test note' } })

    const submitButton = screen.getByRole('button', { name: /Add Barcode/i })
    fireEvent.click(submitButton)

    await waitFor(() => {
      expect(mockedPost).toHaveBeenCalledWith(
        '/api/v1/manufacturing-orders/1/barcodes',
        {
          barcode: 'CRS25WT3600001',
          notes: 'Test note',
        }
      )
    })

    expect(onBarcodeAdded).toHaveBeenCalled()
  })
})


