import { useState, useEffect } from 'react'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
// @ts-ignore - apiClient is a JavaScript file
import apiClient from '../../services/apiClient'

interface Barcode {
  id: string
  barcode: string
  status: string
  notes?: string
}

interface EditBarcodeModalProps {
  isOpen: boolean
  barcode: Barcode | null
  onClose: () => void
  onBarcodeUpdated: () => void
}

export default function EditBarcodeModal({
  isOpen,
  barcode,
  onClose,
  onBarcodeUpdated
}: EditBarcodeModalProps) {
  const [barcodeNumber, setBarcodeNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (barcode) {
      setBarcodeNumber(barcode.barcode || '')
      setNotes(barcode.notes || '')
    }
  }, [barcode])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!barcode) return

    setError(null)

    // Validate barcode format if changed
    const trimmedBarcode = barcodeNumber.trim()
    if (trimmedBarcode !== barcode.barcode) {
      // Support both 4 and 5 digit sequences for flexibility
      const barcodePattern = /^CRS\d{2}[WB][TWB](36|40|60|72|144)\d{4,5}$/
      if (!barcodePattern.test(trimmedBarcode)) {
        setError('Invalid barcode format. Expected format: CRSYYFBPP#### or CRSYYFBPP##### (e.g., CRS25BW1440016 or CRS25WT3600001)')
        return
      }
    }

    try {
      setIsSubmitting(true)
      const updateData: any = {
        notes: notes.trim() || null
      }
      
      // Only include barcode if it changed
      if (trimmedBarcode !== barcode.barcode) {
        updateData.barcode = trimmedBarcode
      }

      const response = await apiClient.put(
        `/api/v1/barcodes/${barcode.id}`,
        updateData
      )

      if (response.success) {
        onBarcodeUpdated()
      } else {
        setError(response.error || 'Failed to update barcode')
      }
    } catch (error: any) {
      console.error('Failed to update barcode:', error)
      setError(error.message || 'Failed to update barcode')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    setBarcodeNumber('')
    setNotes('')
    setError(null)
    onClose()
  }

  if (!barcode) return null

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Edit Barcode" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Barcode <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={barcodeNumber}
            onChange={(e) => setBarcodeNumber(e.target.value.toUpperCase())}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 font-mono"
            placeholder="e.g., CRS25WT360001 or CRS25BW1440016"
            maxLength={15}
            required
          />
          <p className="mt-1 text-xs text-gray-500">
            Format: CRSYYFBPP#### or ##### where YY=year, F=frame, B=backsheet, PP=panel type (36/40/60/72/144)
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Status
          </label>
          <div className="px-3 py-2 bg-gray-50 border border-gray-300 rounded-md text-gray-900">
            {barcode.status}
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Status is automatically updated by the system
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notes
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            placeholder="Add or update notes about this barcode..."
            rows={4}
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
            {isSubmitting ? 'Updating...' : 'Update Barcode'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
