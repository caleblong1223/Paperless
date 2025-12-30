import React, { useState, useEffect, useCallback } from 'react'
import { CheckCircleIcon, XCircleIcon, InformationCircleIcon, CloudArrowUpIcon, WifiIcon } from '@heroicons/react/24/outline'
import BarcodeScanner from '../components/BarcodeScanner'
import PanelHistoryModal from '../components/barcode/PanelHistoryModal'
import barcodeScanningService from '../services/barcodeScanningService'
import apiClient from '../services/apiClient'


export default function PanelScan() {
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [processingStatus, setProcessingStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle')
  const [statusMessage, setStatusMessage] = useState('')
  const [isOnline, setIsOnline] = useState(barcodeScanningService.isCurrentlyOnline())
  const [offlineScanStatus, setOfflineScanStatus] = useState({ total: 0, synced: 0, pending: 0 })
  const [isSyncing, setIsSyncing] = useState(false)
  const [showPanelHistory, setShowPanelHistory] = useState(false)

  const handleScanSuccess = async (barcode: string) => {
    setIsProcessing(true)
    setProcessingStatus('processing')
    setStatusMessage('Loading panel history...')

    try {
      // Validate barcode exists by attempting to load panel data
      await apiClient.get(`/api/v1/panels/${encodeURIComponent(barcode)}`)

      setScannedBarcode(barcode)
      setShowPanelHistory(true)
      setProcessingStatus('success')
      setStatusMessage('Panel history loaded successfully!')
    } catch (error) {
      console.error('Panel loading error:', error)

      let errorMessage = 'Failed to load panel history. Please try again.'

      // Normalize known error shapes
      const anyErr: any = error
      if (anyErr && typeof anyErr === 'object') {
        const code = anyErr.code as string | undefined
        const message = anyErr.message as string | undefined
        switch (code) {
          case 'VALIDATION_FAILED':
            errorMessage = 'Invalid barcode format.'
            break
          case 'NETWORK_ERROR':
            errorMessage = 'Unable to connect to backend. Please check your connection.'
            break
          default:
            if (message) errorMessage = message
        }
      }

      setProcessingStatus('error')
      setStatusMessage(errorMessage)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleScanError = (error: string) => {
    setStatusMessage(error)
    setProcessingStatus('error')
  }

  const handleManualEntry = async (barcode: string) => {
    await handleScanSuccess(barcode)
  }

  // Monitor online/offline status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      // Auto-sync when back online
      syncOfflineScans()
    }
    
    const handleOffline = () => {
      setIsOnline(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    // Load initial offline scan status
    loadOfflineScanStatus()

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Load offline scan status
  const loadOfflineScanStatus = async () => {
    try {
      const status = await barcodeScanningService.getOfflineScanStatus()
      setOfflineScanStatus(status)
    } catch (error) {
      console.error('Failed to load offline scan status:', error)
    }
  }

  // Sync offline scans
  const syncOfflineScans = async () => {
    if (!isOnline || isSyncing) return

    try {
      setIsSyncing(true)
      setStatusMessage('Syncing offline scans...')
      
      const result = await barcodeScanningService.syncOfflineScans()
      
      if (result.synced > 0) {
        setStatusMessage(`Successfully synced ${result.synced} offline scans`)
        await loadOfflineScanStatus()
      } else if (result.failed > 0) {
        setStatusMessage(`Failed to sync ${result.failed} offline scans`)
      } else {
        setStatusMessage('No offline scans to sync')
      }
    } catch (error) {
      console.error('Failed to sync offline scans:', error)
      setStatusMessage('Failed to sync offline scans')
    } finally {
      setIsSyncing(false)
    }
  }



  const resetScan = () => {
    setScannedBarcode(null)
    setShowPanelHistory(false)
    setProcessingStatus('idle')
    setStatusMessage('')
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="lg:hidden">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Panel Scan</h1>
        <p className="text-gray-600">Scan panel barcode to view history and pallet assignment</p>
      </div>

      {/* Connection Status */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            {isOnline ? (
              <WifiIcon className="h-5 w-5 text-success-600" />
            ) : (
              <XCircleIcon className="h-5 w-5 text-error-600" />
            )}
            <div>
              <p className="font-medium text-gray-900">
                {isOnline ? 'Online' : 'Offline'}
              </p>
              <p className="text-sm text-gray-600">
                {isOnline ? 'Connected to backend' : 'Working offline - scans will sync when online'}
              </p>
            </div>
          </div>
          
          {offlineScanStatus.pending > 0 && (
            <div className="flex items-center space-x-3">
              <div className="text-right">
                <p className="text-sm font-medium text-gray-900">
                  {offlineScanStatus.pending} pending sync
                </p>
                <p className="text-xs text-gray-600">
                  {offlineScanStatus.synced} synced
                </p>
              </div>
              {isOnline && (
                <button
                  onClick={syncOfflineScans}
                  disabled={isSyncing}
                  className="touch-button btn-primary btn-sm"
                >
                  {isSyncing ? (
                    <div className="flex items-center">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Syncing...
                    </div>
                  ) : (
                    <>
                      <CloudArrowUpIcon className="h-4 w-4 mr-1" />
                      Sync
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Barcode Scanner Component */}
      <BarcodeScanner
        onScanSuccess={handleScanSuccess}
        onScanError={handleScanError}
        onManualEntry={handleManualEntry}
      />

      {/* Processing Status */}
      {processingStatus !== 'idle' && (
        <div className="card">
          <div className="text-center">
            {processingStatus === 'processing' && (
              <div className="flex items-center justify-center space-x-2">
                <div className="spinner h-5 w-5" />
                <span className="text-gray-600">{statusMessage}</span>
              </div>
            )}
            
            {processingStatus === 'success' && (
              <div className="flex items-center justify-center space-x-2 text-success-600">
                <CheckCircleIcon className="h-5 w-5" />
                <span className="font-medium">{statusMessage}</span>
              </div>
            )}
            
            {processingStatus === 'error' && (
              <div className="flex items-center justify-center space-x-2 text-error-600">
                <XCircleIcon className="h-5 w-5" />
                <span className="font-medium">{statusMessage}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Panel History Modal */}
      <PanelHistoryModal
        isOpen={showPanelHistory}
        barcode={scannedBarcode || ''}
        onClose={() => {
          setShowPanelHistory(false)
          setScannedBarcode(null)
        }}
      />
    </div>
  )
}
