import React, { useState } from 'react'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
// @ts-ignore - apiClient is a JavaScript file
import apiClient from '../../services/apiClient'

interface Barcode {
  id: string
  barcode: string
  status: string
}

interface DeleteBarcodeModalProps {
  isOpen: boolean
  barcode: Barcode | null
  onClose: () => void
  onBarcodeDeleted: () => void
}

export default function DeleteBarcodeModal({
  isOpen,
  barcode,
  onClose,
  onBarcodeDeleted
}: DeleteBarcodeModalProps) {
  const [reason, setReason] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleDelete = async () => {
    if (!barcode) return

    setError(null)

    if (!reason.trim()) {
      setError('Please provide a reason for deletion')
      return
    }

    try {
      setIsDeleting(true)
      const response = await apiClient.delete(`/api/v1/barcodes/${barcode.id}`, { reason: reason.trim() })

      if (response.success) {
        // Show success message
        alert(`Barcode ${barcode.barcode} deleted successfully`)
        onBarcodeDeleted()
        setReason('')
      } else {
        setError(response.error || 'Failed to delete barcode')
      }
    } catch (error: any) {
      console.error('Failed to delete barcode:', error)
      setError(error.message || 'Failed to delete barcode')
    } finally {
      setIsDeleting(false)
    }
  }

  const handleClose = () => {
    setReason('')
    setError(null)
    onClose()
  }

  if (!barcode) return null

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Delete Barcode" size="md">
      <div className="space-y-4">
        {/* Warning Icon and Message */}
        <div className="flex items-start space-x-3 p-4 bg-yellow-50 border border-yellow-200 rounded-md">
          <ExclamationTriangleIcon className="h-6 w-6 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="text-sm font-medium text-yellow-800">
              Warning: This action cannot be undone
            </h4>
            <p className="mt-1 text-sm text-yellow-700">
              The barcode will be soft deleted and marked as deleted in the system.
              This action will be logged in the audit trail.
            </p>
          </div>
        </div>

        {/* Barcode Details */}
        <div className="bg-gray-50 p-4 rounded-md">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <span className="font-medium text-gray-700">Barcode:</span>
              <div className="font-mono text-gray-900 mt-1">{barcode.barcode}</div>
            </div>
            <div>
              <span className="font-medium text-gray-700">Status:</span>
              <div className="text-gray-900 mt-1">{barcode.status}</div>
            </div>
          </div>
        </div>

        {/* Reason Input */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Reason for Deletion <span className="text-red-500">*</span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            placeholder="Explain why this barcode needs to be deleted..."
            rows={3}
            required
          />
          <p className="mt-1 text-xs text-gray-500">
            This reason will be recorded in the audit log
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-end space-x-3 pt-4">
          <Button
            onClick={handleClose}
            variant="secondary"
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleDelete}
            variant="primary"
            className="bg-red-600 hover:bg-red-700 focus:ring-red-500"
            disabled={isDeleting || !reason.trim()}
          >
            {isDeleting ? 'Deleting...' : 'Delete Barcode'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

