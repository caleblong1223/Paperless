import React, { useState, useEffect, useCallback } from 'react'
import { ArrowDownTrayIcon, FunnelIcon, ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
// @ts-ignore - apiClient is a JavaScript file
import apiClient from '../services/apiClient'
import Button from '../components/ui/Button'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import PanelHistoryModal from '../components/barcode/PanelHistoryModal'

interface AuditLogEntry {
  id: number
  barcode: string
  moId: number
  moOrderNumber: string
  barcodeId: string
  action: string
  actionCategory: string
  changesSummary: string
  performedBy: string
  performedByUsername: string
  performedAt: string
  ipAddress?: string
  stationId?: number
  stationName?: string
  notes?: string
}

export default function BarcodeAuditLog() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set())
  const [selectedBarcode, setSelectedBarcode] = useState<string | null>(null)
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false)
  
  // Filters
  const [searchBarcode, setSearchBarcode] = useState('')
  const [searchMO, setSearchMO] = useState('')
  const [actionFilter, setActionFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  // Pagination
  const [total, setTotal] = useState(0)
  const [limit] = useState(100)
  const [offset, setOffset] = useState(0)

  const toggleRow = (logId: number) => {
    const newExpandedRows = new Set(expandedRows)
    if (newExpandedRows.has(logId)) {
      newExpandedRows.delete(logId)
    } else {
      newExpandedRows.add(logId)
    }
    setExpandedRows(newExpandedRows)
  }

  // Transform snake_case API response to camelCase
  const transformAuditLog = (log: any): AuditLogEntry => ({
    id: log.id,
    barcode: log.barcode,
    moId: log.mo_id,
    moOrderNumber: log.mo_order_number,
    barcodeId: log.barcode_id,
    action: log.action,
    actionCategory: log.action_category,
    changesSummary: log.changes_summary,
    performedBy: log.performed_by,
    performedByUsername: log.performed_by_username,
    performedAt: log.performed_at,
    ipAddress: log.ip_address,
    stationId: log.station_id,
    stationName: log.station_name,
    notes: log.notes
  })

  // Load audit logs
  const loadAuditLogs = useCallback(async () => {
    try {
      setIsLoading(true)
      
      const params = new URLSearchParams()
      if (searchBarcode) params.append('barcode', searchBarcode)
      if (searchMO) params.append('moId', searchMO)
      if (actionFilter) params.append('action', actionFilter)
      if (categoryFilter) params.append('actionCategory', categoryFilter)
      if (dateFrom) params.append('dateFrom', dateFrom)
      if (dateTo) params.append('dateTo', dateTo)
      params.append('limit', String(limit))
      params.append('offset', String(offset))

      const response = await apiClient.get(`/api/v1/barcode-audit?${params.toString()}`)

      if (response.success && response.data) {
        // Debug: Log first entry to check data structure
        if (response.data.logs.length > 0) {
          console.log('First audit log entry (raw):', response.data.logs[0])
        }
        
        // Filter out routine scan events - only show significant status changes
        const filteredLogs = response.data.logs.filter((log: any) => {
          const action = (log.action || '').toUpperCase();
          const category = (log.action_category || '').toUpperCase();
          // Filter out routine scan events
          // Keep: GENERATED, INSPECTION events, PALLET events, REWORK events, STATUS_CHANGE, etc.
          // Remove: SCAN, SCANNED, RESCAN, BARCODE_SCAN, STATION_SCAN (routine scans)
          if (['SCAN', 'SCANNED', 'RESCAN', 'BARCODE_SCAN'].includes(action)) {
            return false;
          }
          if (category === 'STATION_SCAN' && !action.includes('INSPECTION') && !action.includes('PALLET') && !action.includes('REWORK')) {
            return false;
          }
          return true;
        });
        
        // Transform snake_case to camelCase
        const transformedLogs = filteredLogs.map(transformAuditLog)
        
        // Debug: Log first transformed entry
        if (transformedLogs.length > 0) {
          console.log('First audit log entry (transformed):', transformedLogs[0])
        }
        
        setLogs(transformedLogs)
        setTotal(response.data.total)
      }
    } catch (error) {
      console.error('Failed to load audit logs:', error)
    } finally {
      setIsLoading(false)
    }
  }, [searchBarcode, searchMO, actionFilter, categoryFilter, dateFrom, dateTo, limit, offset])

  useEffect(() => {
    loadAuditLogs()
  }, [loadAuditLogs])

  const handleExport = async () => {
    try {
      setIsExporting(true)
      
      const params = new URLSearchParams()
      if (searchBarcode) params.append('barcode', searchBarcode)
      if (searchMO) params.append('moId', searchMO)
      if (actionFilter) params.append('action', actionFilter)
      if (categoryFilter) params.append('actionCategory', categoryFilter)
      if (dateFrom) params.append('dateFrom', dateFrom)
      if (dateTo) params.append('dateTo', dateTo)

      const response = await fetch(
        `/api/v1/barcode-audit/export?${params.toString()}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      )

      if (response.ok) {
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `barcode_audit_${new Date().toISOString().split('T')[0]}.csv`
        document.body.appendChild(a)
        a.click()
        window.URL.revokeObjectURL(url)
        document.body.removeChild(a)
      } else {
        alert('Failed to export audit log')
      }
    } catch (error) {
      console.error('Failed to export audit log:', error)
      alert('Failed to export audit log')
    } finally {
      setIsExporting(false)
    }
  }

  const clearFilters = () => {
    setSearchBarcode('')
    setSearchMO('')
    setActionFilter('')
    setCategoryFilter('')
    setDateFrom('')
    setDateTo('')
    setOffset(0)
  }

  const formatDate = (dateString: string | undefined | null) => {
    if (!dateString) return 'N/A'
    try {
      const date = new Date(dateString)
      // Check if date is valid
      if (isNaN(date.getTime())) return 'Invalid Date'
      return date.toLocaleString()
    } catch (error) {
      console.error('Date formatting error:', error, 'Value:', dateString)
      return 'Invalid Date'
    }
  }

  const getActionBadgeColor = (action: string) => {
    const normalized = action?.toUpperCase() || ''
    const colors: Record<string, string> = {
      GENERATED: 'bg-blue-100 text-blue-800',
      ADDED: 'bg-green-100 text-green-800',
      CREATED: 'bg-green-100 text-green-800',
      UPDATED: 'bg-blue-100 text-blue-800',
      UPDATE: 'bg-blue-100 text-blue-800',
      DELETED: 'bg-red-100 text-red-800',
      DELETE: 'bg-red-100 text-red-800',
      HARD_DELETED: 'bg-red-100 text-red-800',
      SCANNED: 'bg-purple-100 text-purple-800',
      SCAN: 'bg-purple-100 text-purple-800',
      STATUS_CHANGED: 'bg-yellow-100 text-yellow-800',
      STATUS_CHANGE: 'bg-yellow-100 text-yellow-800',
      INSPECTION_PASS: 'bg-green-100 text-green-800',
      INSPECTION_FAIL: 'bg-red-100 text-red-800',
      FINAL_VISUAL_INSPECTION: 'bg-orange-100 text-orange-800'
    }
    return colors[normalized] || 'bg-gray-100 text-gray-800'
  }

  const formatActionLabel = (action: string) => {
    const normalized = action?.toUpperCase() || ''
    if (normalized === 'INSPECTION_PASS') {
      return 'Inspection Passed'
    }
    if (normalized === 'INSPECTION_FAIL') {
      return 'Inspection Failed'
    }
    if (normalized === 'STATUS_CHANGED' || normalized === 'STATUS_CHANGE') {
      return 'Status Change'
    }
    if (normalized === 'FINAL_VISUAL_INSPECTION') {
      return 'Final Visual Inspection'
    }
    // Convert snake_case to Title Case for other actions
    return action
      ? action
          .split('_')
          .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(' ')
      : '-'
  }

  const totalPages = Math.ceil(total / limit)
  const currentPage = Math.floor(offset / limit) + 1

  const handleBarcodeClick = (barcode: string) => {
    setSelectedBarcode(barcode)
    setIsHistoryModalOpen(true)
  }

  const handleCloseHistoryModal = () => {
    setIsHistoryModalOpen(false)
    setSelectedBarcode(null)
  }

  return (
    <div className="space-y-6">
      {/* Panel History Modal */}
      {selectedBarcode && (
        <PanelHistoryModal
          isOpen={isHistoryModalOpen}
          barcode={selectedBarcode}
          onClose={handleCloseHistoryModal}
        />
      )}
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Barcode Audit Log</h1>
          <p className="mt-1 text-sm text-gray-500">
            Complete audit trail of all barcode operations
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => setShowFilters(!showFilters)}
            variant="secondary"
            size="sm"
          >
            <FunnelIcon className="h-4 w-4 mr-1" />
            {showFilters ? 'Hide Filters' : 'Show Filters'}
          </Button>
          <Button
            onClick={handleExport}
            variant="secondary"
            size="sm"
            disabled={isExporting}
          >
            <ArrowDownTrayIcon className="h-4 w-4 mr-1" />
            {isExporting ? 'Exporting...' : 'Export CSV'}
          </Button>
        </div>
      </div>

      {/* Statistics */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
        <div className="text-sm text-gray-600">
          <strong>Total Entries:</strong> {total.toLocaleString()}
        </div>
      </div>

      {/* Filters Panel */}
      {showFilters && (
        <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Filters</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Barcode Search */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Barcode
              </label>
              <input
                type="text"
                value={searchBarcode}
                onChange={(e) => setSearchBarcode(e.target.value)}
                placeholder="Search by barcode..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
              />
            </div>

            {/* MO Search */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Manufacturing Order
              </label>
              <input
                type="text"
                value={searchMO}
                onChange={(e) => setSearchMO(e.target.value)}
                placeholder="Search by MO ID..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
              />
            </div>

            {/* Action Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Action
              </label>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="">All Actions</option>
                <option value="GENERATED">Generated</option>
                <option value="ADDED">Added</option>
                <option value="CREATED">Created</option>
                <option value="UPDATED">Updated</option>
                <option value="DELETED">Deleted</option>
                <option value="HARD_DELETED">Hard Deleted</option>
                <option value="SCANNED">Scanned</option>
                <option value="STATUS_CHANGED">Status Changed</option>
              </select>
            </div>

            {/* Category Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="">All Categories</option>
                <option value="ADMIN_ACTION">Admin Action</option>
                <option value="SYSTEM_ACTION">System Action</option>
                <option value="STATION_SCAN">Station Scan</option>
              </select>
            </div>

            {/* Date From */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date From
              </label>
              <input
                type="datetime-local"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
              />
            </div>

            {/* Date To */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date To
              </label>
              <input
                type="datetime-local"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
              />
            </div>
          </div>

          {/* Filter Actions */}
          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={clearFilters} variant="secondary" size="sm">
              Clear Filters
            </Button>
            <Button onClick={loadAuditLogs} variant="primary" size="sm">
              Apply Filters
            </Button>
          </div>
        </div>
      )}

      {/* Audit Log Table */}
      <div className="bg-white shadow rounded-lg overflow-hidden border border-gray-200">
        {isLoading ? (
          <div className="flex justify-center items-center py-12">
            <LoadingSpinner size="lg" />
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">No audit log entries found</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="w-8 px-2 py-3"></th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Timestamp
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Barcode
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      MO
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Action
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Category
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Summary
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Performed By
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {logs.map((log) => (
                    <React.Fragment key={log.id}>
                      <tr className="hover:bg-gray-50">
                        {/* Expand/Collapse Button */}
                        <td className="px-2 py-3">
                          {log.notes && (
                            <button
                              onClick={() => toggleRow(log.id)}
                              className="text-gray-400 hover:text-gray-600"
                            >
                              {expandedRows.has(log.id) ? (
                                <ChevronDownIcon className="h-4 w-4" />
                              ) : (
                                <ChevronRightIcon className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">
                          {formatDate(log.performedAt)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <button
                            onClick={() => handleBarcodeClick(log.barcode)}
                            className="text-xs font-mono font-medium text-primary-600 hover:text-primary-800 hover:underline cursor-pointer"
                            title="Click to view full barcode history"
                          >
                            {log.barcode}
                          </button>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">
                          {log.moOrderNumber || (log.moId ? `MO-${log.moId}` : '-')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-1 inline-flex text-xs leading-4 font-semibold rounded-full ${getActionBadgeColor(log.action)}`}
                          >
                            {formatActionLabel(log.action)}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">
                          {log.actionCategory?.replace('_', ' ') || '-'}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-900 max-w-md">
                          <div className="truncate" title={log.changesSummary}>
                            {log.changesSummary || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">
                          {log.performedByUsername || 'System'}
                        </td>
                      </tr>
                      {/* Expandable Row for Notes/Details */}
                      {expandedRows.has(log.id) && log.notes && (
                        <tr className="bg-gray-50">
                          <td></td>
                          <td colSpan={7} className="px-4 py-3">
                            <div className="space-y-2">
                              <div>
                                <span className="text-xs font-semibold text-gray-700">Notes/Reason:</span>
                                <p className="text-xs text-gray-600 mt-1 whitespace-pre-wrap">{log.notes}</p>
                              </div>
                              {log.stationName && (
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-gray-700">Station:</span>
                                  <span className="text-xs text-gray-600">{log.stationName}</span>
                                </div>
                              )}
                              {log.ipAddress && (
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-gray-700">IP Address:</span>
                                  <span className="text-xs text-gray-600 font-mono">{log.ipAddress}</span>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="bg-gray-50 px-6 py-3 border-t border-gray-200 flex items-center justify-between">
              <div className="text-sm text-gray-700">
                Showing {offset + 1} to {Math.min(offset + limit, total)} of {total} entries
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={() => setOffset(Math.max(0, offset - limit))}
                  variant="secondary"
                  size="sm"
                  disabled={offset === 0}
                >
                  Previous
                </Button>
                <span className="px-3 py-1 text-sm text-gray-700">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  onClick={() => setOffset(offset + limit)}
                  variant="secondary"
                  size="sm"
                  disabled={offset + limit >= total}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
