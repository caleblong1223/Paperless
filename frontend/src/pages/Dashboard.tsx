import { useState, useEffect, useCallback } from 'react'
import {
  QrCodeIcon,
  ClipboardDocumentCheckIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ArrowPathIcon,
  ArrowDownTrayIcon
} from '@heroicons/react/24/outline'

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
  const [expandedSections, setExpandedSections] = useState({
    quickActions: true,
    productionStats: true,
    stationStatus: true,
    dataExport: true,
    recentActivity: false,
    quickStart: true
  })
  
  const [stationStats, setStationStats] = useState<StationDailyStats[]>([])
  const [isLoadingStats, setIsLoadingStats] = useState(false)
  const [isExporting, setIsExporting] = useState<string | null>(null)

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

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="lg:hidden">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Dashboard</h1>
        <p className="text-gray-600">Production floor overview</p>
      </div>

      {/* Quick Actions - Collapsible */}
      <div className="card">
        <button
          onClick={() => toggleSection('quickActions')}
          className="collapsible-header"
        >
          <h3 className="text-lg font-medium text-gray-900">Quick Actions</h3>
          {expandedSections.quickActions ? (
            <ChevronUpIcon className="collapsible-icon" />
          ) : (
            <ChevronDownIcon className="collapsible-icon" />
          )}
        </button>
        
        {expandedSections.quickActions && (
          <div className="collapsible-content grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="production-card">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <QrCodeIcon className="h-8 w-8 text-primary-600" />
                </div>
                <div className="ml-4">
                  <h3 className="text-lg font-medium text-gray-900">Scan Panel</h3>
                  <p className="text-sm text-gray-500">Scan barcode to begin inspection</p>
                </div>
              </div>
            </div>

            <div className="production-card">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <ClipboardDocumentCheckIcon className="h-8 w-8 text-success-600" />
                </div>
                <div className="ml-4">
                  <h3 className="text-lg font-medium text-gray-900">Inspections</h3>
                  <p className="text-sm text-gray-500">View inspection history</p>
                </div>
              </div>
            </div>

            <div className="production-card">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <ExclamationTriangleIcon className="h-8 w-8 text-warning-600" />
                </div>
                <div className="ml-4">
                  <h3 className="text-lg font-medium text-gray-900">Alerts</h3>
                  <p className="text-sm text-gray-500">System notifications</p>
                </div>
              </div>
            </div>

            <div className="production-card">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <CheckCircleIcon className="h-8 w-8 text-success-600" />
                </div>
                <div className="ml-4">
                  <h3 className="text-lg font-medium text-gray-900">Status</h3>
                  <p className="text-sm text-gray-500">System health</p>
                </div>
              </div>
            </div>
          </div>
        )}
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

      {/* Quick Start - Collapsible */}
      <div className="card">
        <button
          onClick={() => toggleSection('quickStart')}
          className="collapsible-header"
        >
          <h3 className="text-lg font-medium text-gray-900">Quick Start</h3>
          {expandedSections.quickStart ? (
            <ChevronUpIcon className="collapsible-icon" />
          ) : (
            <ChevronDownIcon className="collapsible-icon" />
          )}
        </button>
        
        {expandedSections.quickStart && (
          <div className="collapsible-content grid grid-cols-1 md:grid-cols-2 gap-4">
            <button className="touch-button btn-primary">
              <QrCodeIcon className="h-5 w-5 mr-2" />
              Start Panel Scan
            </button>
            <button className="touch-button btn-secondary">
              <ClipboardDocumentCheckIcon className="h-5 w-5 mr-2" />
              View Inspections
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
