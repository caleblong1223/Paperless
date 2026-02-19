import { useState, useEffect, useCallback, useMemo, memo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  QrCodeIcon,
  ClipboardDocumentCheckIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ArrowPathIcon,
  ArrowDownTrayIcon,
  ArrowUpTrayIcon
} from '@heroicons/react/24/outline'
import PanelHistoryModal from '../components/barcode/PanelHistoryModal'
import BarcodeScanner from '../components/BarcodeScanner'
import ExportFilterModal, { type ExportFilters } from '../components/ExportFilterModal'
import { useLineSelection } from '../components/LineSelection'
import apiClient from '../services/apiClient'

interface StationDailyStats {
  id: number;
  stationName: string;
  stationNumber: number;
  line: string;
  passedToday: number;
  failedToday: number;
  totalToday: number;
}

// Memoized component for individual station items to prevent unnecessary re-renders
const StationItem = memo(({ station }: { station: StationDailyStats }) => (
  <div className="flex justify-between items-center py-1 border-b border-gray-100 last:border-0">
    <span className="text-gray-600">
      {station.stationName || `Station ${station.stationNumber}`}
    </span>
    <div className="flex items-center space-x-3 text-sm">
      <span className="text-green-600 font-medium" title="Passed today">
        ✓ {station.passedToday}
      </span>
      <span className="text-red-600 font-medium" title="Failed today">
        ✗ {station.failedToday}
      </span>
      <span className="text-gray-500 font-semibold" title="Total panels today">
        {station.totalToday} panels
      </span>
    </div>
  </div>
))

StationItem.displayName = 'StationItem'

export default function Dashboard() {
  const navigate = useNavigate()
  const [expandedSections, setExpandedSections] = useState({
    productionStats: true,
    stationStatus: true,
    recentActivity: false,
    dataExport: true,
    dataImport: true,
    scanPanel: false
  })
  
  const [stationStats, setStationStats] = useState<StationDailyStats[]>([])
  const [isLoadingStats, setIsLoadingStats] = useState(false)
  const [selectedLine, setSelectedLine] = useState<'LINE_1' | 'LINE_2' | 'ALL'>('ALL')
  const [isExporting, setIsExporting] = useState<string | null>(null)
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null)
  const [showPanelHistory, setShowPanelHistory] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const [showExportModal, setShowExportModal] = useState(false)
  const [selectedExportType, setSelectedExportType] = useState<string | null>(null)

  const loadStationStats = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) {
        setIsLoadingStats(true)
      }

      const response = await apiClient.get('/api/v1/stations/daily-stats')

      if (response.success && Array.isArray(response.data)) {
        setStationStats(response.data)
      }
    } catch (error) {
      console.error('Failed to load station stats:', error)
    } finally {
      if (showLoading) {
        setIsLoadingStats(false)
      }
    }
  }, [])

  // Memoize filtered stations to prevent recalculation on every render
  const filteredStations = useMemo(() => {
    return stationStats.filter(station => selectedLine === 'ALL' || station.line === selectedLine)
  }, [stationStats, selectedLine])

  // Memoize line filter handlers to prevent unnecessary re-renders
  const handleLineFilterAll = useCallback(() => setSelectedLine('ALL'), [])

  // Update both local state and localStorage for immediate sync with StationWorkflow
  const handleLineFilterLine1 = useCallback(() => {
    setSelectedLine('LINE_1')
    // Update localStorage so StationWorkflow sees the change immediately
    const userId = localStorage.getItem('userId') || 'default'
    // Update global line selection (fallback for any station)
    localStorage.setItem(`inspector_line_selection_${userId}_global`, 'LINE_1')
    // Update for common station IDs (1-4 are the main ones that need line selection)
    for (let stationId = 1; stationId <= 4; stationId++) {
      localStorage.setItem(`inspector_line_selection_${userId}_station_${stationId}`, 'LINE_1')
    }
    // Dispatch immediate event for instant sync
    window.dispatchEvent(new CustomEvent('lineSelectionChange', { detail: { line: 'LINE_1' } }))
    // Load fresh data in background without showing loading state
    loadStationStats(false)
  }, [loadStationStats])

  const handleLineFilterLine2 = useCallback(() => {
    setSelectedLine('LINE_2')
    // Update localStorage so StationWorkflow sees the change immediately
    const userId = localStorage.getItem('userId') || 'default'
    // Update global line selection (fallback for any station)
    localStorage.setItem(`inspector_line_selection_${userId}_global`, 'LINE_2')
    // Update for common station IDs (1-4 are the main ones that need line selection)
    for (let stationId = 1; stationId <= 4; stationId++) {
      localStorage.setItem(`inspector_line_selection_${userId}_station_${stationId}`, 'LINE_2')
    }
    // Dispatch immediate event for instant sync
    window.dispatchEvent(new CustomEvent('lineSelectionChange', { detail: { line: 'LINE_2' } }))
    // Load fresh data in background without showing loading state
    loadStationStats(false)
  }, [loadStationStats])

  useEffect(() => {
    loadStationStats(false) // Background load on mount
    // Refresh every 30 seconds in background
    const interval = setInterval(() => loadStationStats(false), 30000)
    return () => clearInterval(interval)
  }, [loadStationStats])

  const handleExportClick = (exportType: string) => {
    setSelectedExportType(exportType)
    setShowExportModal(true)
  }

  const handleExport = useCallback(async (exportType: string, filters?: ExportFilters) => {
    try {
      setIsExporting(exportType)
      
      // Map export types to the appropriate endpoints
      const exportEndpoints: Record<string, string> = {
        'panels': '/api/v1/exports/panels.csv',
        'inspections': '/api/v1/exports/inspections.csv',
        'manufacturing_orders': '/api/v1/exports/manufacturing-orders.csv',
        'rework': '/api/v1/exports/rework.csv',
        'decided_non_spec_panels': '/api/v1/exports/decided-non-spec-panels.csv',
        'pallets': '/api/v1/exports/pallets.csv',
        'sun_simulator': '/api/v1/exports/sun-simulator.csv',
        'el_images': '/api/v1/exports/el-images.csv',
        'el_images_zip': '/api/v1/exports/el-images.zip'
      }
      
      // Handle "Export All" - download all CSVs
      if (exportType === 'all') {
        const allTypes = Object.keys(exportEndpoints)
        for (const type of allTypes) {
          triggerDownload(exportEndpoints[type], `${type}_${new Date().toISOString().split('T')[0]}.csv`)
          // Delay between downloads
          await new Promise(resolve => setTimeout(resolve, 800))
        }
        return
      }
      
      const endpoint = exportEndpoints[exportType]
      if (!endpoint) {
        alert(`Export type "${exportType}" not supported`)
        return
      }
      
      // Build query string with filters
      let url = endpoint
      if (filters && Object.keys(filters).length > 0) {
        const params = new URLSearchParams()
        Object.entries(filters).forEach(([key, value]) => {
          if (value) params.append(key, value)
        })
        url += `?${params.toString()}`
      }
      
      // Determine file extension based on export type
      const extension = exportType.endsWith('_zip') ? 'zip' : 'csv'
      triggerDownload(url, `${exportType}_${new Date().toISOString().split('T')[0]}.${extension}`)
    } catch (error) {
      console.error('Export failed:', error)
      alert('Export failed. Please try again.')
    } finally {
      setTimeout(() => setIsExporting(null), 500)
    }
  }, [])

  const triggerDownload = (url: string, filename: string) => {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }))
  }

  const handleScanPanel = useCallback(async (barcode: string) => {
    const normalizedBarcode = String(barcode || '')
      .toUpperCase()
      .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
      .replace(/[^A-Z0-9]/g, '')
      .trim()
    setIsScanning(true)
    try {
      // Validate barcode exists by attempting to load panel data
      await apiClient.get(`/api/v1/panels/${encodeURIComponent(normalizedBarcode)}`)
      setScannedBarcode(normalizedBarcode)
      setShowPanelHistory(true)
    } catch (error: any) {
      console.error('Panel scan error:', error)
      alert('Panel not found. Please check the barcode and try again.')
    } finally {
      setIsScanning(false)
    }
  }, [])

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="lg:hidden">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Dashboard</h1>
        <p className="text-gray-600">Production floor overview</p>
      </div>

      {/* Production Stats - Collapsible */}
      <div className="card">
        <button
          onClick={() => toggleSection('productionStats')}
          className="collapsible-header"
        >
          <h3 className="text-lg font-medium text-gray-900">Today's Production</h3>
          {expandedSections.productionStats ? (
            <ChevronUpIcon className="collapsible-icon" />
          ) : (
            <ChevronDownIcon className="collapsible-icon" />
          )}
        </button>
        
        {expandedSections.productionStats && (
          <div className="collapsible-content space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-600">Panels Scanned</span>
              <span className="font-semibold">0</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Inspections Completed</span>
              <span className="font-semibold">0</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Pass Rate</span>
              <span className="font-semibold text-success-600">0%</span>
            </div>
          </div>
        )}
      </div>

      {/* Station Status - Collapsible */}
      <div className="card">
        <button
          onClick={() => toggleSection('stationStatus')}
          className="collapsible-header"
        >
          <h3 className="text-lg font-medium text-gray-900">Today's Station Activity</h3>
          {expandedSections.stationStatus ? (
            <ChevronUpIcon className="collapsible-icon" />
          ) : (
            <ChevronDownIcon className="collapsible-icon" />
          )}
        </button>
        
        {expandedSections.stationStatus && (
          <div className="collapsible-content space-y-3">
            <div className="flex justify-between items-center mb-2">
              {/* Line Filter */}
              <div className="flex rounded-lg border border-gray-300 overflow-hidden">
                <button
                  onClick={handleLineFilterAll}
                  className={`px-3 py-1 text-xs font-medium transition-colors ${
                    selectedLine === 'ALL'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  All Lines
                </button>
                <button
                  onClick={handleLineFilterLine1}
                  className={`px-3 py-1 text-xs font-medium transition-colors ${
                    selectedLine === 'LINE_1'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Line 1
                </button>
                <button
                  onClick={handleLineFilterLine2}
                  className={`px-3 py-1 text-xs font-medium transition-colors ${
                    selectedLine === 'LINE_2'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  Line 2
                </button>
              </div>
              <button
                onClick={() => loadStationStats(true)}
                disabled={isLoadingStats}
                className="text-sm text-gray-500 hover:text-gray-700 flex items-center"
              >
                <ArrowPathIcon className={`h-4 w-4 mr-1 ${isLoadingStats ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            {stationStats.length === 0 ? (
              <div className="text-sm text-gray-500">
                {isLoadingStats ? 'Loading...' : 'No station data available'}
              </div>
            ) : (
              filteredStations.map(station => (
                <StationItem key={station.id} station={station} />
              ))
            )}
          </div>
        )}
      </div>

      {/* Recent Activity - Collapsible */}
      <div className="card">
        <button
          onClick={() => toggleSection('recentActivity')}
          className="collapsible-header"
        >
          <h3 className="text-lg font-medium text-gray-900">Recent Activity</h3>
          {expandedSections.recentActivity ? (
            <ChevronUpIcon className="collapsible-icon" />
          ) : (
            <ChevronDownIcon className="collapsible-icon" />
          )}
        </button>
        
        {expandedSections.recentActivity && (
          <div className="collapsible-content space-y-3">
            <div className="text-sm text-gray-500">
              No recent activity
            </div>
          </div>
        )}
      </div>

      {/* Data Export - Collapsible */}
      <div className="card">
        <button
          onClick={() => toggleSection('dataExport')}
          className="collapsible-header"
        >
          <h3 className="text-lg font-medium text-gray-900">Export Data</h3>
          {expandedSections.dataExport ? (
            <ChevronUpIcon className="collapsible-icon" />
          ) : (
            <ChevronDownIcon className="collapsible-icon" />
          )}
        </button>
        
        {expandedSections.dataExport && (
          <div className="collapsible-content">
            <p className="text-sm text-gray-500 mb-4">Download production data as CSV files. Click any export button below to open filter options for date range, barcode, status, and more. EL Images ZIP includes all image files with metadata.</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              <button
                onClick={() => handleExportClick('panels')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'panels' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                Panels
              </button>
              <button
                onClick={() => handleExportClick('inspections')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'inspections' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                Inspections
              </button>
              <button
                onClick={() => handleExportClick('manufacturing_orders')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'manufacturing_orders' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                MO's
              </button>
              <button
                onClick={() => handleExportClick('rework')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'rework' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                Rework
              </button>
              <button
                onClick={() => handleExport('decided_non_spec_panels')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'decided_non_spec_panels' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                Decided Non-Spec Panels
              </button>
              <button
                onClick={() => handleExportClick('pallets')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'pallets' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                Pallets
              </button>
              <button
                onClick={() => handleExportClick('sun_simulator')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'sun_simulator' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                Sun Simulator
              </button>
              <button
                onClick={() => handleExportClick('el_images')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'el_images' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                EL Images (CSV)
              </button>
              <button
                onClick={() => handleExportClick('el_images_zip')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'el_images_zip' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                EL Images (ZIP)
              </button>
              <button
                onClick={() => handleExport('all')}
                disabled={isExporting !== null}
                className="flex items-center justify-center px-4 py-3 bg-gray-50 hover:bg-gray-100 border border-gray-300 rounded-lg text-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                {isExporting === 'all' ? (
                  <ArrowPathIcon className="h-5 w-5 mr-2 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="h-5 w-5 mr-2" />
                )}
                Export All
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Import Data - Collapsible */}
      <div className="card">
        <button
          onClick={() => toggleSection('dataImport')}
          className="collapsible-header"
        >
          <h3 className="text-lg font-medium text-gray-900">Import Data</h3>
          {expandedSections.dataImport ? (
            <ChevronUpIcon className="collapsible-icon" />
          ) : (
            <ChevronDownIcon className="collapsible-icon" />
          )}
        </button>
        
        {expandedSections.dataImport && (
          <div className="collapsible-content">
            <div className="mb-4">
              <p className="text-sm text-gray-600 mb-4">
                Import sun simulator data (CSV files) to update panel electrical values (Wattage, Vmp, Imp).
              </p>
              <button
                onClick={() => navigate('/admin/data-import')}
                className="touch-button btn-primary w-full md:w-auto"
              >
                <ArrowUpTrayIcon className="h-5 w-5 mr-2" />
                Open Import Wizard
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Scan Panel - Collapsible */}
      <div className="card">
        <button
          onClick={() => toggleSection('scanPanel')}
          className="collapsible-header"
        >
          <h3 className="text-lg font-medium text-gray-900">Scan Panel</h3>
          {expandedSections.scanPanel ? (
            <ChevronUpIcon className="collapsible-icon" />
          ) : (
            <ChevronDownIcon className="collapsible-icon" />
          )}
        </button>
        
        {expandedSections.scanPanel && (
          <div className="collapsible-content">
            <p className="text-sm text-gray-500 mb-4">
              Scan or enter a panel barcode to view its complete history.
            </p>
            <BarcodeScanner
              onScanSuccess={handleScanPanel}
              onManualEntry={handleScanPanel}
              onScanError={(msg) => alert(msg)}
              className=""
            />
          </div>
        )}
      </div>

      {/* Panel History Modal */}
      {scannedBarcode && (
        <PanelHistoryModal
          isOpen={showPanelHistory}
          barcode={scannedBarcode}
          onClose={() => {
            setShowPanelHistory(false)
            setScannedBarcode(null)
          }}
        />
      )}
      
      {selectedExportType && (
        <ExportFilterModal
          isOpen={showExportModal}
          onClose={() => {
            setShowExportModal(false)
            setSelectedExportType(null)
          }}
          onExport={(filters) => {
            if (selectedExportType) {
              handleExport(selectedExportType, filters)
            }
          }}
          exportType={selectedExportType}
        />
      )}
    </div>
  )
}
