import { useState } from 'react'
import Modal from '../ui/Modal'
import Button from '../ui/Button'
import { QrCodeIcon } from '@heroicons/react/24/outline'
// @ts-ignore - apiClient is a JavaScript file
import apiClient from '../../services/apiClient'

interface GenerateBarcodesModalProps {
  isOpen: boolean
  moId: number
  targetQuantity: number
  currentBarcodeCount: number
  onClose: () => void
  onBarcodesGenerated: () => void
}

export default function GenerateBarcodesModal({
  isOpen,
  moId,
  targetQuantity,
  currentBarcodeCount,
  onClose,
  onBarcodesGenerated
}: GenerateBarcodesModalProps) {
  const [quantity, setQuantity] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [generationResult, setGenerationResult] = useState<any>(null)

  const remainingQuantity = targetQuantity - currentBarcodeCount

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setGenerationResult(null)

    const qty = parseInt(quantity)
    if (isNaN(qty) || qty <= 0) {
      setError('Please enter a valid quantity')
      return
    }

    if (qty > remainingQuantity) {
      setError(`Quantity cannot exceed remaining panels (${remainingQuantity})`)
      return
    }

    try {
      setIsGenerating(true)
      const response = await apiClient.post(
        `/api/v1/manufacturing-orders/${moId}/barcodes/generate`,
        { quantity: qty }
      )

      if (response.success && response.data) {
        console.log('✅ Barcode generation successful:', response.data)
        setGenerationResult(response.data)
        // Call callback immediately to refresh the list
        console.log('🔄 Calling onBarcodesGenerated callback...')
        await onBarcodesGenerated()
        console.log('✅ Barcode list refreshed')
        // Close modal after brief delay to show success message
        setTimeout(() => {
          handleClose()
        }, 1500)
      } else {
        console.error('❌ Barcode generation failed:', response)
        setError(response.error || 'Failed to generate barcodes')
      }
    } catch (error: any) {
      console.error('Failed to generate barcodes:', error)
      // Log the full error details
      if (error.data) {
        console.error('Error details:', error.data)
        const errorObj = error.data.error || error.data
        let errorMessage = errorObj?.message || error.data.message || 'Failed to generate barcodes'
        
        // Add context details if available (validation errors include field info)
        if (errorObj?.context) {
          const context = errorObj.context
          if (context.field) {
            errorMessage += `\n\nField: ${context.field}`
            if (context.value) {
              errorMessage += `\nValue: ${context.value}`
            }
            if (context.allowedValues) {
              errorMessage += `\nAllowed values: ${Array.isArray(context.allowedValues) ? context.allowedValues.join(', ') : context.allowedValues}`
            }
            if (context.moId || context.orderNumber) {
              errorMessage += `\nMO: ${context.orderNumber || `ID ${context.moId}`}`
            }
          }
        }
        
        setError(errorMessage)
      } else {
        setError(error.message || 'Failed to generate barcodes')
      }
    } finally {
      setIsGenerating(false)
    }
  }

  const handleClose = () => {
    setQuantity('')
    setError(null)
    setGenerationResult(null)
    onClose()
  }

  const suggestedQuantity = Math.min(remainingQuantity, 100)

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Generate Barcodes" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Current Status */}
        <div className="bg-blue-50 border border-blue-200 rounded-md p-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="font-medium text-blue-900">Target Quantity:</span>
              <div className="text-blue-700 mt-1 text-lg font-semibold">{targetQuantity}</div>
            </div>
            <div>
              <span className="font-medium text-blue-900">Generated:</span>
              <div className="text-blue-700 mt-1 text-lg font-semibold">{currentBarcodeCount}</div>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-blue-200">
            <span className="font-medium text-blue-900">Remaining to Generate:</span>
            <div className="text-blue-700 mt-1 text-xl font-bold">{remainingQuantity}</div>
          </div>
        </div>

        {/* Quantity Input */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Quantity to Generate <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            placeholder={`e.g., ${suggestedQuantity}`}
            min="1"
            max={remainingQuantity}
            required
            disabled={isGenerating || remainingQuantity <= 0}
          />
          <div className="mt-2 flex gap-2">
            {[10, 50, 100, remainingQuantity]
              .filter((qty, index, array) => qty > 0 && qty <= remainingQuantity && array.indexOf(qty) === index)
              .map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => setQuantity(String(qty))}
                  className="text-xs px-2 py-1 bg-gray-100 hover:bg-gray-200 rounded"
                  disabled={isGenerating}
                >
                  {qty}
                </button>
              ))}
          </div>
        </div>

        {remainingQuantity <= 0 && (
          <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-md">
            <p className="text-sm text-yellow-800">
              All barcodes have been generated for this manufacturing order.
            </p>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md">
            <p className="text-sm text-red-800 whitespace-pre-line">{error}</p>
          </div>
        )}

        {generationResult && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-md">
            <div className="flex items-start gap-3">
              <QrCodeIcon className="h-6 w-6 text-green-600 flex-shrink-0" />
              <div className="flex-1">
                <h4 className="text-sm font-medium text-green-900">
                  Successfully Generated!
                </h4>
                <div className="mt-2 text-sm text-green-800 space-y-1">
                  <p><strong>Quantity:</strong> {generationResult.quantity}</p>
                  <p><strong>Sequence Range:</strong> {generationResult.startSequence} - {generationResult.endSequence}</p>
                  <p><strong>Total Barcodes:</strong> {generationResult.totalBarcodes}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-end space-x-3 pt-4">
          <Button
            type="button"
            onClick={handleClose}
            variant="secondary"
            disabled={isGenerating}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isGenerating || remainingQuantity <= 0 || generationResult !== null}
          >
            {isGenerating ? 'Generating...' : 'Generate Barcodes'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
