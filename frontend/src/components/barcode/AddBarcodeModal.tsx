import React, { useState } from 'react'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
// @ts-ignore - apiClient is a JavaScript file
import apiClient from '../../services/apiClient'

interface AddBarcodeModalProps {
  isOpen: boolean
  moId: number
  onClose: () => void
  onBarcodeAdded: () => void
}

export default function AddBarcodeModal({
  isOpen,
  moId,
  onClose,
  onBarcodeAdded
}: AddBarcodeModalProps) {
  const [barcode, setBarcode] = useState('')
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!barcode.trim()) {
      setError('Barcode is required')
      return
    }

    // Basic barcode format validation - support 4-6 alphanumeric sequence characters
    const barcodePattern = /^CRS\d{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$/
    if (!barcodePattern.test(barcode)) {
      setError('Invalid barcode format. Expected format: CRSYYFBPP##### (4-6 alphanumeric characters) (e.g., CRS25BW1440016, CRS25WT3600001, or CRS25BT144A00224)')
      return
    }

    try {
      setIsSubmitting(true)
      const response = await apiClient.post(
        `/api/v1/manufacturing-orders/${moId}/barcodes`,
        {
          barcode: barcode.trim(),
          notes: notes.trim() || null
        }
      )

      if (response.success) {
        onBarcodeAdded()
        setBarcode('')
        setNotes('')
      } else {
        setError(response.error || 'Failed to add barcode')
      }
    } catch (error: any) {
      console.error('Failed to add barcode:', error)
      setError(error.message || 'Failed to add barcode')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    setBarcode('')
    setNotes('')
    setError(null)
    onClose()
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Add Manual Barcode" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Barcode <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value.toUpperCase())}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 font-mono"
            placeholder="e.g., CRS25WT360001, CRS25BW1440016, or CRS25BT144A00224"
            maxLength={16}
            required
          />
          <p className="mt-1 text-xs text-gray-500">
            Format: CRSYYFBPP##### where YY=year, F=frame, B=backsheet, PP=panel type, #####=sequence (4-6 alphanumeric characters)
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notes (Optional)
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            placeholder="Add any notes about this barcode..."
            rows={3}
          />
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        <div className="flex justify-end space-x-3 pt-4">
          <Button
            type="button"
            onClick={handleClose}
            variant="secondary"
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Adding...' : 'Add Barcode'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
