import { useState } from 'react'
import { PencilIcon, TrashIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import BarcodeStatusBadge from '../ui/BarcodeStatusBadge'
import PanelHistoryModal from './PanelHistoryModal'
import LoadingSpinner from '../ui/LoadingSpinner'
import Button from '../ui/Button'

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

interface BarcodeListTableProps {
  barcodes: Barcode[]
  isLoading: boolean
  onEdit: (barcode: Barcode) => void
  onDelete: (barcode: Barcode) => void
  onRefresh: () => void
}

export default function BarcodeListTable({
  barcodes,
  isLoading,
  onEdit,
  onDelete,
  onRefresh
}: BarcodeListTableProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [historyBarcode, setHistoryBarcode] = useState<string | null>(null)

  // Filter barcodes
  const filteredBarcodes = barcodes.filter((barcode) => {
    const matchesSearch = barcode.barcode.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || barcode.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A'
    return new Date(dateString).toLocaleString()
  }

  const canDelete = (barcode: Barcode) => {
    // Can only delete barcodes that haven't been scanned
    return barcode.status === 'GENERATED' && !barcode.firstScannedAt
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
        <div className="flex flex-col sm:flex-row gap-4">
          {/* Search */}
          <div className="flex-1">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search barcodes..."
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
              />
            </div>
          </div>

          {/* Status Filter */}
          <div className="sm:w-48">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm rounded-md"
            >
              <option value="all">All Status</option>
              <option value="GENERATED">Generated</option>
              <option value="SCANNED">Scanned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="ON_PALLET">On Pallet</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>

          {/* Refresh Button */}
          <Button
            onClick={onRefresh}
            variant="secondary"
            size="sm"
          >
            🔄 Refresh
          </Button>
        </div>

        {/* Results Count */}
        <div className="mt-2 text-sm text-gray-500">
          Showing {filteredBarcodes.length} of {barcodes.length} barcodes
        </div>
      </div>

      {/* Table */}
      <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-200">
        {isLoading ? (
          <div className="flex justify-center items-center py-12">
            <LoadingSpinner size="lg" />
          </div>
        ) : filteredBarcodes.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">
              {searchTerm || statusFilter !== 'all'
                ? 'No barcodes match your filters'
                : 'No barcodes generated for this MO yet'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Barcode
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Sequence
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Specifications
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Created
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    First Scanned
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Method
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredBarcodes.map((barcode) => (
                  <tr key={barcode.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="text-sm font-mono font-medium text-gray-900">
                          {barcode.barcode}
                        </span>
                        {barcode.notes && (
                          <span className="text-xs text-gray-500 mt-1">
                            {barcode.notes}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      #{barcode.sequenceNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <button
                        className="inline-flex items-center"
                        onClick={() => setHistoryBarcode(barcode.barcode)}
                        title="View scan history"
                      >
                        <BarcodeStatusBadge status={barcode.status} size="sm" />
                      </button>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {barcode.panelType}
                      </div>
                      <div className="text-xs text-gray-500">
                        {barcode.frameType} / {barcode.backsheetType}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">
                        {formatDate(barcode.createdAt)}
                      </div>
                      {barcode.createdByUsername && (
                        <div className="text-xs text-gray-500">
                          by {barcode.createdByUsername}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDate(barcode.firstScannedAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          barcode.generationMethod === 'AUTO'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                      >
                        {barcode.generationMethod === 'AUTO' ? 'Auto' : 'Manual'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => onEdit(barcode)}
                          className="text-primary-600 hover:text-primary-900"
                          title="Edit barcode notes"
                        >
                          <PencilIcon className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => onDelete(barcode)}
                          className={`${
                            canDelete(barcode)
                              ? 'text-red-600 hover:text-red-900'
                              : 'text-gray-300 cursor-not-allowed'
                          }`}
                          title={
                            canDelete(barcode)
                              ? 'Delete barcode'
                              : 'Cannot delete scanned barcode'
                          }
                          disabled={!canDelete(barcode)}
                        >
                          <TrashIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* History Modal */}
      {historyBarcode && (
        <PanelHistoryModal
          isOpen={!!historyBarcode}
          barcode={historyBarcode}
          onClose={() => setHistoryBarcode(null)}
        />
      )}
    </div>
  )
}
