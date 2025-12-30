import { useState, useEffect, useCallback } from 'react'
import { PlusIcon, QrCodeIcon } from '@heroicons/react/24/outline'
// @ts-ignore - apiClient is a JavaScript file
import apiClient from '../../services/apiClient'
import Button from '../ui/Button'
import BarcodeListTable from './BarcodeListTable'
import AddBarcodeModal from './AddBarcodeModal'
import EditBarcodeModal from './EditBarcodeModal'
import DeleteBarcodeModal from './DeleteBarcodeModal'
import GenerateBarcodesModal from './GenerateBarcodesModal'

interface Barcode {
  id: string
  barcode: string
  status: string
  panelType: string
  frameType: string
  backsheetType: string
  sequenceNumber: number
  createdAt: string
  firstScannedAt?: string
  panelId?: string
  generationMethod: string
  createdByUsername?: string
  notes?: string
}

interface MOBarcodeManagementProps {
  moId: number
  moOrderNumber: string
  targetQuantity: number
  /**
   * Optional callback to notify parent when barcodes for this MO change.
   * Useful for refreshing MO-level counts/progress in the parent table.
   */
  onBarcodesChanged?: () => void | Promise<void>
}

export default function MOBarcodeManagement({
  moId,
  moOrderNumber,
  targetQuantity,
  onBarcodesChanged
}: MOBarcodeManagementProps) {
  const [barcodes, setBarcodes] = useState<Barcode[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [showGenerateModal, setShowGenerateModal] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [selectedBarcode, setSelectedBarcode] = useState<Barcode | null>(null)
  const [totalGeneratedCount, setTotalGeneratedCount] = useState<number>(0)

  // Load barcodes for this MO
  const loadBarcodes = useCallback(async (forceRefresh = false) => {
    try {
      setIsLoading(true)
      // Add cache-busting timestamp to ensure fresh data after generation
      const cacheBuster = forceRefresh ? `&_t=${Date.now()}` : ''
      const response = await apiClient.get(
        `/api/v1/manufacturing-orders/${moId}/barcodes?limit=1000${cacheBuster}`
      )

      if (response.success && response.data) {
        console.log('📋 Barcode API response:', response.data)
        const barcodesData = response.data.barcodes.map((b: any) => ({
          id: b.id,
          barcode: b.barcode,
          status: b.status,
          panelType: b.panel_type,
          frameType: b.frame_type,
          backsheetType: b.backsheet_type,
          sequenceNumber: b.sequence_number,
          createdAt: b.created_at,
          firstScannedAt: b.first_scanned_at,
          panelId: b.panel_id,
          generationMethod: b.generation_method,
          createdByUsername: b.created_by_username,
          notes: b.notes
        }))
        console.log('📋 Processed barcodes:', barcodesData.length, 'barcodes')
        setBarcodes(barcodesData)
        setTotalGeneratedCount(
          typeof response.data.total === 'number' ? response.data.total : barcodesData.length
        )
      }
    } catch (error: any) {
      console.error('Failed to load barcodes:', error)
      // Log detailed error information
      if (error.data) {
        console.error('Error details:', error.data)
      }
    } finally {
      setIsLoading(false)
    }
  }, [moId])

  useEffect(() => {
    loadBarcodes()
  }, [loadBarcodes])

  const handleEdit = (barcode: Barcode) => {
    setSelectedBarcode(barcode)
    setShowEditModal(true)
  }

  const handleDelete = (barcode: Barcode) => {
    setSelectedBarcode(barcode)
    setShowDeleteModal(true)
  }

  const handleBarcodeGenerated = async () => {
    console.log('🔄 [MOBarcodeManagement] Barcode generation completed, refreshing barcode list...')
    // Small delay to ensure backend has committed the new barcodes
    await new Promise(resolve => setTimeout(resolve, 300))
    // Force refresh with cache-busting to get fresh data
    await loadBarcodes(true)
    console.log('✅ [MOBarcodeManagement] Barcode list refreshed, closing modal')
    setShowGenerateModal(false)

    // Notify parent so MO-level counts/progress can refresh immediately
    if (onBarcodesChanged) {
      try {
        await onBarcodesChanged()
      } catch (err) {
        console.error('⚠️ [MOBarcodeManagement] onBarcodesChanged callback failed:', err)
      }
    }
  }

  const handleBarcodeAdded = async () => {
    await loadBarcodes()
    setShowAddModal(false)

    if (onBarcodesChanged) {
      try {
        await onBarcodesChanged()
      } catch (err) {
        console.error('⚠️ [MOBarcodeManagement] onBarcodesChanged callback failed:', err)
      }
    }
  }

  const handleBarcodeUpdated = async () => {
    await loadBarcodes()
    setShowEditModal(false)
    setSelectedBarcode(null)

    if (onBarcodesChanged) {
      try {
        await onBarcodesChanged()
      } catch (err) {
        console.error('⚠️ [MOBarcodeManagement] onBarcodesChanged callback failed:', err)
      }
    }
  }

  const handleBarcodeDeleted = async () => {
    await loadBarcodes()
    setShowDeleteModal(false)
    setSelectedBarcode(null)

    if (onBarcodesChanged) {
      try {
        await onBarcodesChanged()
      } catch (err) {
        console.error('⚠️ [MOBarcodeManagement] onBarcodesChanged callback failed:', err)
      }
    }
  }

  // Calculate statistics
  const stats = {
    total: barcodes.length,
    generated: totalGeneratedCount,
    scanned: barcodes.filter(b => b.status === 'SCANNED').length,
    inProgress: barcodes.filter(b => b.status === 'IN_PROGRESS').length,
    completed: barcodes.filter(b => b.status === 'COMPLETED').length,
    failed: barcodes.filter(b => b.status === 'FAILED').length
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <QrCodeIcon className="h-6 w-6" />
            Barcode Management
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            MO: {moOrderNumber} | Target: {targetQuantity} panels
          </p>
          <p className="text-xs text-gray-400">
            Debug: {barcodes.length} barcodes in state | Total Generated: {stats.generated}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => setShowAddModal(true)}
            variant="secondary"
            size="sm"
          >
            <PlusIcon className="h-4 w-4 mr-1" />
            Add Manual
          </Button>
          <Button
            onClick={() => setShowGenerateModal(true)}
            variant="primary"
            size="sm"
          >
            <QrCodeIcon className="h-4 w-4 mr-1" />
            Generate Barcodes
          </Button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
          <div className="text-sm font-medium text-gray-500">Total</div>
          <div className="mt-1 text-2xl font-semibold text-gray-900">{stats.total}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
          <div className="text-sm font-medium text-gray-500">Generated</div>
          <div className="mt-1 text-2xl font-semibold text-gray-600">{stats.generated}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-blue-200 bg-blue-50">
          <div className="text-sm font-medium text-blue-700">Scanned</div>
          <div className="mt-1 text-2xl font-semibold text-blue-900">{stats.scanned}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-yellow-200 bg-yellow-50">
          <div className="text-sm font-medium text-yellow-700">In Progress</div>
          <div className="mt-1 text-2xl font-semibold text-yellow-900">{stats.inProgress}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-green-200 bg-green-50">
          <div className="text-sm font-medium text-green-700">Completed</div>
          <div className="mt-1 text-2xl font-semibold text-green-900">{stats.completed}</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow-sm border border-red-200 bg-red-50">
          <div className="text-sm font-medium text-red-700">Failed</div>
          <div className="mt-1 text-2xl font-semibold text-red-900">{stats.failed}</div>
        </div>
      </div>

      {/* Barcode List Table */}
      <BarcodeListTable
        barcodes={barcodes}
        isLoading={isLoading}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onRefresh={loadBarcodes}
      />

      {/* Modals */}
      <GenerateBarcodesModal
        isOpen={showGenerateModal}
        moId={moId}
        targetQuantity={targetQuantity}
          currentBarcodeCount={stats.generated}
        onClose={() => setShowGenerateModal(false)}
        onBarcodesGenerated={handleBarcodeGenerated}
      />

      <AddBarcodeModal
        isOpen={showAddModal}
        moId={moId}
        onClose={() => setShowAddModal(false)}
        onBarcodeAdded={handleBarcodeAdded}
      />

      <EditBarcodeModal
        isOpen={showEditModal}
        barcode={selectedBarcode}
        onClose={() => {
          setShowEditModal(false)
          setSelectedBarcode(null)
        }}
        onBarcodeUpdated={handleBarcodeUpdated}
      />

      <DeleteBarcodeModal
        isOpen={showDeleteModal}
        barcode={selectedBarcode}
        onClose={() => {
          setShowDeleteModal(false)
          setSelectedBarcode(null)
        }}
        onBarcodeDeleted={handleBarcodeDeleted}
      />
    </div>
  )
}
