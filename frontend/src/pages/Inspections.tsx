import React, { useState, useEffect, useCallback, useRef } from 'react'
import { 
  ClipboardDocumentCheckIcon, 
  CheckCircleIcon, 
  XCircleIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ChevronLeftIcon,
  ChevronRightIcon
} from '@heroicons/react/24/outline'
import Button from '../components/ui/Button'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import PanelHistoryModal from '../components/barcode/PanelHistoryModal'
import { requestDeduplication } from '../utils/requestDeduplication'

interface Inspection {
  id: number
  barcode: string
  moNumber: string
  stationName: string
  result: 'PASS' | 'FAIL'
  notes: string
  failureReasons: string[]
  inspector: string
  createdAt: string
}

interface InspectionStats {
  total: number
  passed: number
  failed: number
}

const PAGE_SIZE = 100

// Default lookback window for inspections in days
const DEFAULT_LOOKBACK_DAYS = 90

export default function Inspections() {
  const [inspections, setInspections] = useState<Inspection[]>([])
  const [stats, setStats] = useState<InspectionStats>({ total: 0, passed: 0, failed: 0 })
  const [totalCount, setTotalCount] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filterStation, setFilterStation] = useState('')
  const [filterResult, setFilterResult] = useState('')
  const [filterStartDate, setFilterStartDate] = useState('')
  const [filterEndDate, setFilterEndDate] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedBarcode, setSelectedBarcode] = useState<string | null>(null)
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false)
  const loadTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const getAuthToken = () => {
    const token = localStorage.getItem('auth_tokens')
    const parsedTokens = token ? JSON.parse(token) : null
    return parsedTokens?.accessToken
  }

  const loadInspections = useCallback(async (page = 1) => {
    try {
      setIsLoading(true)
      const accessToken = getAuthToken()
      
      // Build query params
      const params = new URLSearchParams()
      if (filterStation) params.set('station', filterStation)
      if (filterResult) params.set('status', filterResult)
      if (filterStartDate) params.set('from', filterStartDate)
      if (filterEndDate) params.set('to', filterEndDate)
      if (searchQuery) params.set('search', searchQuery)
      params.set('limit', String(PAGE_SIZE))
      params.set('offset', String((page - 1) * PAGE_SIZE))
      
      const queryString = params.toString()
      const cacheKey = `inspections_${queryString}_${page}`
      
      const response = await requestDeduplication.execute(
        cacheKey,
        async () => {
          const res = await fetch(`/api/v1/inspections?${queryString}`, {
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            }
          })
          
          // Handle 429 errors - throw with status for deduplication to handle
          if (res.status === 429) {
            const retryAfter = parseInt(res.headers.get('Retry-After') || '60', 10)
            const error: any = new Error(`Rate limited: ${retryAfter}s`)
            error.status = 429
            throw error
          }
          
          return res
        },
        { 
          ttl: 10000, // 10 second deduplication window (increased to prevent rate limits)
          endpointPattern: 'inspections' // Use endpoint pattern for global rate limiting
        }
      )
      
      if (response.ok) {
        const data = await response.json()
        const inspectionData = (data.data || data.inspections || []).map((i: any) => ({
          id: i.id,
          barcode: i.barcode || i.panel_barcode || '',
          moNumber: i.mo_number || i.order_number || '',
          stationName: i.station_name || `Station ${i.station_id}`,
          result: i.result || i.status,
          notes: i.notes || '',
          failureReasons: i.failure_reasons || [],
          inspector: i.inspector || i.username || '',
          createdAt: i.created_at || i.inspected_at
        }))
        
        setInspections(inspectionData)
        setTotalCount(data.pagination?.total || inspectionData.length)
        
        // Use statistics from API (filtered by date range) instead of current page
        if (data.statistics) {
          setStats({
            total: data.statistics.total || 0,
            passed: data.statistics.passed || 0,
            failed: data.statistics.failed || 0
          })
        } else {
          // Fallback: calculate from current page if stats not available
          const passed = inspectionData.filter((i: Inspection) => i.result === 'PASS').length
          const failed = inspectionData.filter((i: Inspection) => i.result === 'FAIL').length
          setStats({
            total: data.pagination?.total || inspectionData.length,
            passed,
            failed
          })
        }
      } else if (response.status === 429) {
        // Rate limited - deduplication will handle retry logic
        // Silently handle to avoid console noise during HMR
        const retryAfter = response.headers.get('Retry-After') || '60'
        console.warn(`[Inspections] Rate limited. Retry after ${retryAfter}s`)
        return // Exit early, don't set error state for 429s
      }
    } catch (error: any) {
      // Check if this is a 429 error
      const is429 = error?.message?.includes('Rate limited') || error?.status === 429
      if (is429) {
        // Silently handle 429 errors - endpoint rate limiting is working correctly
        // The endpoint rate limit check prevents new requests, so we don't need to show errors
        console.debug(`[Inspections] Rate limited (handled by endpoint rate limiting): ${error.message}`)
      } else {
        console.error('Failed to load inspections:', error)
        setError(error.message || 'Failed to load inspections')
      }
    } finally {
      setIsLoading(false)
    }
  }, [filterStation, filterResult, filterStartDate, filterEndDate, searchQuery])

  // On initial mount, default the date filters to the last 90 days
  useEffect(() => {
    if (!filterStartDate || !filterEndDate) {
      const now = new Date()
      const lookback = new Date(now.getTime() - DEFAULT_LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
      const fromIso = lookback.toISOString().slice(0, 10) // YYYY-MM-DD
      const toIso = now.toISOString().slice(0, 10) // YYYY-MM-DD
      if (!filterStartDate) {
        setFilterStartDate(fromIso)
      }
      if (!filterEndDate) {
        setFilterEndDate(toIso)
      }
    }
  }, [filterStartDate, filterEndDate])

  useEffect(() => {
    // Debounce loadInspections to prevent rapid successive calls during HMR/re-renders
    if (loadTimeoutRef.current) {
      clearTimeout(loadTimeoutRef.current)
    }
    
    loadTimeoutRef.current = setTimeout(() => {
      loadInspections(currentPage)
    }, 150) // 150ms debounce - allows rapid filter changes to batch
    
    return () => {
      if (loadTimeoutRef.current) {
        clearTimeout(loadTimeoutRef.current)
      }
    }
  }, [loadInspections, currentPage])

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [filterStation, filterResult, filterStartDate, filterEndDate, searchQuery])

  const totalPages = Math.ceil(totalCount / PAGE_SIZE)

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page)
    }
  }

  // Export all inspections
  const handleExportAll = () => {
    const params = new URLSearchParams()
    if (filterStation) params.set('station', filterStation)
    if (filterResult) params.set('status', filterResult)
    if (filterStartDate) params.set('from', filterStartDate)
    if (filterEndDate) params.set('to', filterEndDate)
    
    window.open(`/api/v1/exports/inspections.csv?${params.toString()}`, '_blank')
  }

  // Export failures only
  const handleExportFailures = () => {
    const params = new URLSearchParams()
    if (filterStation) params.set('station', filterStation)
    if (filterStartDate) params.set('from', filterStartDate)
    if (filterEndDate) params.set('to', filterEndDate)
    
    window.open(`/api/v1/exports/failures.csv?${params.toString()}`, '_blank')
  }

  return (
    <div className="space-y-6 p-4">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Inspections</h1>
          <p className="text-gray-600">View inspection history and results</p>
        </div>
        <div className="flex space-x-2">
          <Button onClick={handleExportFailures} variant="secondary" size="sm">
            <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
            Export Failures
          </Button>
          <Button onClick={handleExportAll} variant="secondary" size="sm">
            <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
            Export All
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <ClipboardDocumentCheckIcon className="h-8 w-8 text-primary-600" />
            </div>
            <div className="ml-4">
              <h3 className="text-lg font-medium text-gray-900">Total Inspections</h3>
              <p className="text-2xl font-bold text-primary-600">{stats.total}</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <CheckCircleIcon className="h-8 w-8 text-success-600" />
            </div>
            <div className="ml-4">
              <h3 className="text-lg font-medium text-gray-900">Passed</h3>
              <p className="text-2xl font-bold text-success-600">{stats.passed}</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <XCircleIcon className="h-8 w-8 text-error-600" />
            </div>
            <div className="ml-4">
              <h3 className="text-lg font-medium text-gray-900">Failed</h3>
              <p className="text-2xl font-bold text-error-600">{stats.failed}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 mb-4">Filters</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="form-group">
            <label htmlFor="from-date" className="label">Start Date</label>
            <input
              type="date"
              id="from-date"
              className="input max-w-xs md:max-w-sm"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="to-date" className="label">End Date</label>
            <input
              type="date"
              id="to-date"
              className="input max-w-xs md:max-w-sm"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="station" className="label">Station</label>
            <select 
              id="station" 
              className="input"
              value={filterStation}
              onChange={(e) => setFilterStation(e.target.value)}
            >
              <option value="">All Stations</option>
              <option value="1">EL/Assembly</option>
              <option value="2">Framing</option>
              <option value="3">Jbox</option>
              <option value="4">Simulation/Testing</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="result" className="label">Result</label>
            <select 
              id="result" 
              className="input"
              value={filterResult}
              onChange={(e) => setFilterResult(e.target.value)}
            >
              <option value="">All Results</option>
              <option value="PASS">Pass</option>
              <option value="FAIL">Fail</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="search" className="label">Search</label>
            <input
              type="text"
              id="search"
              className="input"
              placeholder="Search by barcode..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="form-group flex items-end">
            <Button onClick={() => loadInspections()} variant="secondary" size="sm" className="w-full lg:w-auto">
              <ArrowPathIcon className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Inspection List */}
      <div className="card">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-medium text-gray-900">Recent Inspections</h3>
          {totalCount > 0 && (
            <span className="text-sm text-gray-500">
              Showing {((currentPage - 1) * PAGE_SIZE) + 1}-{Math.min(currentPage * PAGE_SIZE, totalCount)} of {totalCount}
            </span>
          )}
        </div>
        
        {isLoading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner size="lg" />
          </div>
        ) : inspections.length === 0 ? (
          <div className="text-center py-8">
            <ClipboardDocumentCheckIcon className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900">No inspections</h3>
            <p className="mt-1 text-sm text-gray-500">
              Start scanning panels to see inspection results here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <div className="inline-block min-w-full align-middle">
                <div className="overflow-hidden">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">Barcode</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">MO</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">Station</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">Result</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Notes</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">Inspector</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">Date</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {inspections.map((inspection) => (
                        <tr key={inspection.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-sm whitespace-nowrap">
                            <button
                              onClick={() => {
                                setSelectedBarcode(inspection.barcode)
                                setIsHistoryModalOpen(true)
                              }}
                              className="font-mono font-medium text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                              title="Click to view panel history"
                            >
                              {inspection.barcode}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{inspection.moNumber}</td>
                          <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{inspection.stationName}</td>
                          <td className="px-4 py-3 text-sm whitespace-nowrap">
                            {inspection.result === 'PASS' ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                                <CheckCircleIcon className="h-3 w-3 mr-1" />
                                Pass
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                                <XCircleIcon className="h-3 w-3 mr-1" />
                                Fail
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-500 max-w-md">
                            <div className="break-words" title={inspection.notes || (inspection.failureReasons?.length > 0 ? inspection.failureReasons.join(', ') : '-')}>
                              {inspection.notes || (inspection.failureReasons?.length > 0 ? inspection.failureReasons.join(', ') : '-')}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{inspection.inspector || '-'}</td>
                          <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
                            {inspection.createdAt ? new Date(inspection.createdAt).toLocaleDateString() : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-200 bg-white px-4 py-3 sm:px-6 mt-4">
                <div className="flex flex-1 justify-between sm:hidden">
                  <button
                    onClick={() => goToPage(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="relative inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => goToPage(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="relative ml-3 inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
                <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm text-gray-700">
                      Page <span className="font-medium">{currentPage}</span> of{' '}
                      <span className="font-medium">{totalPages}</span>
                    </p>
                  </div>
                  <div>
                    <nav className="isolate inline-flex -space-x-px rounded-md shadow-sm" aria-label="Pagination">
                      <button
                        onClick={() => goToPage(currentPage - 1)}
                        disabled={currentPage === 1}
                        className="relative inline-flex items-center rounded-l-md px-2 py-2 text-gray-400 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ChevronLeftIcon className="h-5 w-5" />
                      </button>
                      {/* Page numbers */}
                      {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let pageNum: number
                        if (totalPages <= 5) {
                          pageNum = i + 1
                        } else if (currentPage <= 3) {
                          pageNum = i + 1
                        } else if (currentPage >= totalPages - 2) {
                          pageNum = totalPages - 4 + i
                        } else {
                          pageNum = currentPage - 2 + i
                        }
                        return (
                          <button
                            key={pageNum}
                            onClick={() => goToPage(pageNum)}
                            className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold ${
                              currentPage === pageNum
                                ? 'z-10 bg-primary-600 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600'
                                : 'text-gray-900 ring-1 ring-inset ring-gray-300 hover:bg-gray-50'
                            }`}
                          >
                            {pageNum}
                          </button>
                        )
                      })}
                      <button
                        onClick={() => goToPage(currentPage + 1)}
                        disabled={currentPage === totalPages}
                        className="relative inline-flex items-center rounded-r-md px-2 py-2 text-gray-400 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <ChevronRightIcon className="h-5 w-5" />
                      </button>
                    </nav>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Panel History Modal */}
      {selectedBarcode && (
        <PanelHistoryModal
          isOpen={isHistoryModalOpen}
          barcode={selectedBarcode}
          onClose={() => {
            setIsHistoryModalOpen(false)
            setSelectedBarcode(null)
          }}
        />
      )}
    </div>
  )
}
