import { useState, useEffect, useCallback } from 'react'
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
  const [isExporting, setIsExporting] = useState<string | null>(null)
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null)
  const [showPanelHistory, setShowPanelHistory] = useState(false)
  const [isScanning, setIsScanning] = useState(false)

  const loadStationStats = useCallback(async () => {
    try {
      setIsLoadingStats(true)
      const token = localStorage.getItem('auth_tokens')
      const accessToken = token ? JSON.parse(token).accessToken : null
      
      const response = await fetch('/api/v1/stations/daily-stats', {
        headers: accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}
      })
      
      if (response.ok) {
        const data = await response.json()
        if (data.success && Array.isArray(data.data)) {
          setStationStats(data.data)
        }
      }
    } catch (error) {
      console.error('Failed to load station stats:', error)
    } finally {
      setIsLoadingStats(false)
    }
  }, [])

  useEffect(() => {
    loadStationStats()
    // Refresh every 30 seconds
    const interval = setInterval(loadStationStats, 30000)
    return () => clearInterval(interval)
  }, [loadStationStats])

  const handleExport = useCallback(async (exportType: string) => {
    try {
      setIsExporting(exportType)
      
      // Map export types to the appropriate endpoints
      const exportEndpoints: Record<string, string> = {
        'panels': '/api/v1/exports/panels.csv',
        'inspections': '/api/v1/exports/inspections.csv',
        'manufacturing_orders': '/api/v1/exports/manufacturing-orders.csv',
        'rework': '/api/v1/exports/rework.csv',
        'pallets': '/api/v1/exports/pallets.csv'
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
      
      triggerDownload(endpoint, `${exportType}_${new Date().toISOString().split('T')[0]}.csv`)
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
    setIsScanning(true)
    try {
      // Validate barcode exists by attempting to load panel data
      await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}`)
      setScannedBarcode(barcode)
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
            <div className="flex justify-end mb-2">
              <button
                onClick={loadStationStats}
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
              stationStats.map(station => (
                <div key={station.id} className="flex justify-between items-center py-1 border-b border-gray-100 last:border-0">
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
            <p className="text-sm text-gray-500 mb-4">Download production data as CSV files</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <button
                onClick={() => handleExport('panels')}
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
                onClick={() => handleExport('inspections')}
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
                onClick={() => handleExport('manufacturing_orders')}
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
                onClick={() => handleExport('rework')}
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
                onClick={() => handleExport('pallets')}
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
    </div>
  )
}
