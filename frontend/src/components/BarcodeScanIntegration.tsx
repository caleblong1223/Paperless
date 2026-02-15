import React, { useCallback, useMemo, useState, useEffect, lazy, Suspense } from 'react';
import { CheckCircleIcon, ExclamationTriangleIcon, ClockIcon, QrCodeIcon } from '@heroicons/react/24/outline';
import barcodeScanningService, { type PanelData } from '../services/barcodeScanningService';
import { barcodePerformanceService } from '../services/barcodePerformanceService';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { LoadingSpinner } from './ui/LoadingSpinner';
import { useAnalytics } from '../hooks/useAnalytics';

// Lazy-load scanner components (they pull in camera/OCR dependencies).
const BarcodeScanner = lazy(() => import('./BarcodeScanner'));
const BatchBarcodeScanner = lazy(() => import('./BatchBarcodeScanner'));

interface BarcodeScanIntegrationProps {
  onPanelResolved: (panel: PanelData) => void;
  onError?: (message: string) => void;
  allowBatch?: boolean;
  className?: string;
  stationId?: number;
}

interface HistoryItem {
  id: string;
  barcode: string;
  status: 'success' | 'error';
  message?: string;
  timestamp: number;
}

// FORMAT FUNCTIONS - Commented out (only used in confirmation modal, restore if needed)
// Format panel type for display (e.g., "TYPE_60" -> "60 Cell", "60" -> "60 Cell")
// const formatPanelType = (panelType: string | null | undefined): string => {
//   if (!panelType) return 'Unknown';
//   // Remove TYPE_ prefix if present
//   const typeNum = panelType.replace(/^TYPE_/i, '');
//   return `${typeNum} Cell`;
// };

// Format power rating for display (e.g., 300.00 -> "300W", 300 -> "300W")
// const formatPowerRating = (powerRating: string | number | null | undefined): string => {
//   if (powerRating === null || powerRating === undefined) return '';
//   const numValue = typeof powerRating === 'string' ? parseFloat(powerRating) : powerRating;
//   if (isNaN(numValue)) return '';
//   // Round to whole number and add W suffix
//   return `${Math.round(numValue)}W`;
// };

export default function BarcodeScanIntegration({ onPanelResolved, onError, allowBatch = true, className = '', stationId }: BarcodeScanIntegrationProps) {
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [lastScan, setLastScan] = useState<string | null>(null);
  
  // CONFIRMATION POPUP STATE - Commented out (restore if needed)
  // const [confirmOpen, setConfirmOpen] = useState(false);
  // const [confirmPanel, setConfirmPanel] = useState<PanelData | null>(null);
  
  const [processing, setProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  // Station-specific history key
  const HISTORY_KEY = `station_scan_history_v2_${stationId || 'default'}`;
  const { track } = useAnalytics();

  // Helper to check if timestamp is from today
  const isToday = useCallback((timestamp: number) => {
    const today = new Date();
    const date = new Date(timestamp);
    return date.getDate() === today.getDate() &&
           date.getMonth() === today.getMonth() &&
           date.getFullYear() === today.getFullYear();
  }, []);

  const addHistory = useCallback((entry: Omit<HistoryItem, 'id' | 'timestamp'>) => {
    setHistory(prev => {
      const newEntry = { id: `h_${Date.now()}_${Math.random().toString(36).slice(2)}`, timestamp: Date.now(), ...entry };
      // Filter to only today's scans, add new entry, limit to 10
      const todayScans = prev.filter(item => isToday(item.timestamp));
      return [newEntry, ...todayScans].slice(0, 10);
    });
  }, [isToday]);

  // Load history on mount (filtered to today only)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const parsed: HistoryItem[] = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          // Only load today's scans
          const todayScans = parsed.filter(item => isToday(item.timestamp));
          setHistory(todayScans.slice(0, 10));
        }
      }
    } catch (_) {}
  }, [HISTORY_KEY, isToday]);

  // Persist history on change
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch (_) {}
  }, [history, HISTORY_KEY]);

  const handleScanSuccess = useCallback(async (barcode: string) => {
    setLastScan(barcode);
    setErrorMessage(null);
    setProcessing(true);
    try {
      track('scan_success', { barcode });
      const panel = await barcodeScanningService.processBarcode(barcode);
      
      // CONFIRMATION POPUP REMOVED - Load panel directly after scanning
      // If you want to restore the confirmation popup, comment out the line below
      // and uncomment the two lines after it
      onPanelResolved(panel);
      // setConfirmPanel(panel);
      // setConfirmOpen(true);
      
      addHistory({ barcode, status: 'success' });
    } catch (err: any) {
      const message = err?.message || 'Failed to process barcode';
      setErrorMessage(message);
      onError?.(message);
      track('scan_error', { error: message });
      addHistory({ barcode, status: 'error', message });
    } finally {
      setProcessing(false);
    }
  }, [addHistory, onError, onPanelResolved]);

  const handleScanError = useCallback((message: string) => {
    setErrorMessage(message);
    onError?.(message);
  }, [onError]);

  const handleManualEntry = useCallback(async (barcode: string) => {
    await handleScanSuccess(barcode);
  }, [handleScanSuccess]);

  // CONFIRMATION POPUP FUNCTIONS - Commented out (restore if needed)
  // const confirmPanelSelection = useCallback(() => {
  //   if (!confirmPanel) return;
  //   track('scan_confirmed', { barcode: confirmPanel.barcode });
  //   onPanelResolved(confirmPanel);
  //   setConfirmOpen(false);
  //   setConfirmPanel(null);
  // }, [confirmPanel, onPanelResolved]);

  // const cancelConfirmation = useCallback(() => {
  //   setConfirmOpen(false);
  //   setConfirmPanel(null);
  // }, []);

  const header = useMemo(() => (
    <div className="flex items-center justify-between">
      <div className="flex items-center">
        <QrCodeIcon className="h-6 w-6 text-primary-600 mr-2" />
        <div>
          <h3 className="text-lg font-medium text-gray-900">Barcode Scanning</h3>
          <p className="text-sm text-gray-600">Scan panel barcode to begin workflow</p>
        </div>
      </div>
      {allowBatch && (
        <div className="flex items-center space-x-2">
          <Button
            size="sm"
            variant={mode === 'single' ? 'primary' : 'secondary'}
            onClick={() => setMode('single')}
          >
            Single
          </Button>
          <Button
            size="sm"
            variant={mode === 'batch' ? 'primary' : 'secondary'}
            onClick={() => setMode('batch')}
          >
            Batch
          </Button>
        </div>
      )}
    </div>
  ), [mode, allowBatch]);

  return (
    <div className={`space-y-4 ${className}`}>
      <Card className="p-4">
        {header}
        <div className="mt-4">
          <Suspense
            fallback={
              <div className="text-sm text-gray-600">
                Loading scanner…
              </div>
            }
          >
            {mode === 'single' ? (
              <BarcodeScanner
                onScanSuccess={handleScanSuccess}
                onScanError={handleScanError}
                onManualEntry={handleManualEntry}
              />
            ) : (
              <BatchBarcodeScanner
                onBatchComplete={(result) => {
                  // Record batch performance and surface quick summary
                  barcodePerformanceService.recordBatchMetrics(result);
                  setHistory(prev => [
                    { id: `h_${Date.now()}`, barcode: `${result.valid.length} valid, ${result.invalid.length} invalid`, status: result.invalid.length ? 'error' : 'success', timestamp: Date.now() },
                    ...prev
                  ]);
                }}
                onScanError={handleScanError}
              />
            )}
          </Suspense>
        </div>

        {processing && (
          <div className="mt-3 flex items-center text-sm text-gray-600">
            <LoadingSpinner size="sm" />
            <span className="ml-2">Processing scan...</span>
          </div>
        )}

        {errorMessage && (
          <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-start">
            <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mr-2" />
            <div>
              <div className="font-medium">Scan Error</div>
              <div className="mt-0.5">{errorMessage}</div>
            </div>
          </div>
        )}
      </Card>

      {/* Recent History */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center">
            <ClockIcon className="h-5 w-5 text-gray-500 mr-2" />
            <h4 className="text-sm font-medium text-gray-900">Recent Scans</h4>
          </div>
          <Button size="sm" variant="ghost" onClick={() => { setHistory([]); try { localStorage.removeItem(HISTORY_KEY); } catch (_) {} }} className="text-xs">
            Clear
          </Button>
        </div>
        {history.length === 0 ? (
          <div className="text-xs text-gray-500">No scans yet.</div>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {history.map(item => (
              <div key={item.id} className={`flex items-center justify-between p-2 rounded border ${item.status === 'success' ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                <div className="flex items-center">
                  {item.status === 'success' ? (
                    <CheckCircleIcon className="h-4 w-4 text-green-600 mr-2" />
                  ) : (
                    <ExclamationTriangleIcon className="h-4 w-4 text-red-600 mr-2" />
                  )}
                  <span className="font-mono text-xs">{item.barcode}</span>
                </div>
                <div className="text-xs text-gray-500">
                  {new Date(item.timestamp).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* CONFIRMATION DIALOG - Commented out (restore if needed) */}
      {/* {confirmOpen && confirmPanel && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-lg p-6 w-full max-w-lg">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-medium text-gray-900">Confirm Panel</h3>
              <button onClick={cancelConfirmation} className="text-gray-400 hover:text-gray-600">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-gray-600">Barcode</span><span className="font-mono">{confirmPanel.barcode}</span></div>
              <div className="flex justify-between">
                <span className="text-gray-600">Panel</span>
                <span>
                  {formatPanelType(confirmPanel.panelType)}
                  {confirmPanel.powerRating && ` - ${formatPowerRating(confirmPanel.powerRating)}`}
                </span>
              </div>
              {confirmPanel.manufacturingOrder && (
                <div className="flex justify-between"><span className="text-gray-600">MO</span><span>{confirmPanel.manufacturingOrder}</span></div>
              )}
              {confirmPanel.lineName && (
                <div className="flex justify-between"><span className="text-gray-600">Line</span><span>{confirmPanel.lineName}</span></div>
              )}
            </div>
            <div className="mt-5 flex justify-end space-x-2">
              <Button variant="secondary" onClick={cancelConfirmation}>
                Cancel
              </Button>
              <Button variant="primary" onClick={confirmPanelSelection}>
                Confirm
              </Button>
            </div>
          </div>
        </div>
      )} */}
    </div>
  );
}
