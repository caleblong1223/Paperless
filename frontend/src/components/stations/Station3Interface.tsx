/**
 * Station 3 - Junction Box Interface Component
 * Specialized interface for Station 3 junction box operations with offline-first capabilities
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  CheckCircleIcon, 
  XCircleIcon, 
  InformationCircleIcon,
  WrenchScrewdriverIcon,
  BoltIcon,
  DocumentTextIcon,
  CloudIcon,
  CloudArrowUpIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  CpuChipIcon,
  ArrowDownTrayIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';
import StationWorkflow from '../StationWorkflow';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { StatusIndicator } from '../ui/StatusIndicator';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { SyncStatusIndicator } from '../ui/SyncStatusIndicator';
import OfflineIndicator from '../OfflineIndicator';
import OfflineStatusBar from '../OfflineStatusBar';
import StationHelpPanel from '../StationHelpPanel';
import { StationThemeProvider } from '../../contexts/StationThemeContext';
import USBExportModal from './USBExportModal';
import PerformanceDashboard from '../performance/PerformanceDashboard';
import { useAuth } from '../../contexts/AuthContext';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useUSBExport } from '../../hooks/useUSBExport';
import BarcodeScanner from '../BarcodeScanner';

interface Station3Operation {
  id: number;
  operationType: string;
  result: 'pass' | 'fail' | 'pending';
  timestamp: string;
  operatorId: string;
  data?: any;
}

interface Station3Panel {
  id: number;
  barcode: string;
  panelType: string;
  lineNumber: number;
  status: string;
  currentStep: number;
  totalSteps: number;
  operations: Station3Operation[];
  startedAt: string;
  estimatedCompletion?: string;
}

interface Station3Stats {
  totalOperations: number;
  passRate: number;
  averageProcessingTime: number;
  currentQueue: number;
  offlineOperations: number;
  syncStatus: string;
}

interface Station3InterfaceProps {
  stationId: number;
  className?: string;
}

export default function Station3Interface({ stationId, className = '' }: Station3InterfaceProps) {
  const { user } = useAuth();
  const { isOnline } = useNetworkStatus();
  const { exportToUSB } = useUSBExport();
  const navigate = useNavigate();
  
  const [currentPanel, setCurrentPanel] = useState<Station3Panel | null>(null);
  const [isLoadingPanel, setIsLoadingPanel] = useState(false);
  const [showOperationModal, setShowOperationModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [showUSBExportModal, setShowUSBExportModal] = useState(false);
  const [showPerformanceDashboard, setShowPerformanceDashboard] = useState(false);
  const [currentOperation, setCurrentOperation] = useState<Station3Operation | null>(null);
  const [stationStats, setStationStats] = useState<Station3Stats | null>(null);
  const [syncStatus, setSyncStatus] = useState<any>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  // Load current panel information
  const loadCurrentPanel = useCallback(async () => {
    try {
      setIsLoadingPanel(true);
      const response = await fetch('/api/v1/stations/3/queue', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        // Check both pending and inProgress arrays for panels
        const allPanels = [...(data.data.pending || []), ...(data.data.inProgress || [])];
        if (allPanels.length > 0) {
          setCurrentPanel(allPanels[0]);
        } else {
          setCurrentPanel(null);
        }
      }
    } catch (error) {
      console.error('Failed to load current panel:', error);
    } finally {
      setIsLoadingPanel(false);
    }
  }, []);

  // Load station statistics
  const loadStationStats = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/stations/3/statistics', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setStationStats(data.data.summary);
      }
    } catch (error) {
      console.error('Failed to load station statistics:', error);
    }
  }, []);

  // Load sync status
  const loadSyncStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/stations/3/sync-status', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        setSyncStatus(data.data);
      }
    } catch (error) {
      console.error('Failed to load sync status:', error);
    }
  }, []);

  // Record Station 3 operation
  const recordOperation = useCallback(async (operationType: string, result: 'pass' | 'fail', data?: any) => {
    if (!currentPanel) return;

    try {
      setIsProcessing(true);
      const response = await fetch('/api/v1/stations/3/operations', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          panelId: currentPanel.id,
          operationType,
          result,
          data,
          operatorId: user?.id || 'system'
        })
      });

      if (response.ok) {
        const result = await response.json();
        setLastAction(`Operation recorded: ${operationType} - ${result.data.result.toUpperCase()}`);
        
        // Update current panel with new operation
        setCurrentPanel(prev => prev ? {
          ...prev,
          operations: [...prev.operations, {
            id: result.data.operationId,
            operationType,
            result: result.data.result,
            timestamp: new Date().toISOString(),
            operatorId: user?.id || 'system',
            data
          }],
          currentStep: prev.currentStep + 1
        } : null);

        // Show next step guidance
        if (result.data.nextStep) {
          setCurrentOperation({
            id: result.data.operationId,
            operationType: result.data.nextStep.step,
            result: 'pending',
            timestamp: new Date().toISOString(),
            operatorId: user?.id || 'system'
          });
          setShowOperationModal(true);
        }
      }
    } catch (error) {
      console.error('Failed to record operation:', error);
      setLastAction('Failed to record operation');
    } finally {
      setIsProcessing(false);
    }
  }, [currentPanel, user]);

  // Submit complete inspection
  const submitInspection = useCallback(async (criteria: any, result: 'pass' | 'fail', notes?: string) => {
    if (!currentPanel) return;

    try {
      setIsProcessing(true);
      const response = await fetch('/api/v1/stations/3/inspect', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          panelId: currentPanel.id,
          criteria,
          result,
          notes,
          line: currentPanel.lineNumber
        })
      });

      if (response.ok) {
        const result = await response.json();
        setLastAction(`Inspection completed: ${result.data.result.toUpperCase()} - ${result.data.nextStation}`);
        
        // Clear current panel
        setCurrentPanel(null);
        
        // Load next panel
        loadCurrentPanel();
      }
    } catch (error) {
      console.error('Failed to submit inspection:', error);
      setLastAction('Failed to submit inspection');
    } finally {
      setIsProcessing(false);
    }
  }, [currentPanel, loadCurrentPanel]);

  // Trigger manual sync
  const triggerSync = useCallback(async () => {
    try {
      setIsProcessing(true);
      const response = await fetch('/api/v1/sync/trigger', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const result = await response.json();
        setLastAction(`Sync triggered: ${result.data.status}`);
        loadSyncStatus();
      }
    } catch (error) {
      console.error('Failed to trigger sync:', error);
      setLastAction('Failed to trigger sync');
    } finally {
      setIsProcessing(false);
    }
  }, [loadSyncStatus]);

  // Handle USB export
  const handleUSBExport = useCallback(async (exportOptions: any) => {
    try {
      await exportToUSB(exportOptions);
      setLastAction(`Data exported to USB: ${exportOptions.exportType}`);
    } catch (error) {
      console.error('USB export failed:', error);
      setLastAction('USB export failed');
    }
  }, [exportToUSB]);

  // Load data on component mount
  useEffect(() => {
    loadCurrentPanel();
    loadStationStats();
    loadSyncStatus();
  }, [loadCurrentPanel, loadStationStats, loadSyncStatus]);

  // Auto-refresh data every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      loadCurrentPanel();
      loadStationStats();
      loadSyncStatus();
    }, 30000);
    return () => clearInterval(interval);
  }, [loadCurrentPanel, loadStationStats, loadSyncStatus]);

  const getOperationIcon = (operationType: string) => {
    switch (operationType) {
      case 'potting_gel': return <WrenchScrewdriverIcon className="h-5 w-5" />;
      case 'soldering': return <BoltIcon className="h-5 w-5" />;
      case 'capping': return <CpuChipIcon className="h-5 w-5" />;
      case 'el_test': return <CheckCircleIcon className="h-5 w-5" />;
      case 'barcode_check': return <DocumentTextIcon className="h-5 w-5" />;
      case 'alignment': return <CheckCircleIcon className="h-5 w-5" />;
      default: return <InformationCircleIcon className="h-5 w-5" />;
    }
  };

  const getOperationLabel = (operationType: string) => {
    switch (operationType) {
      case 'potting_gel': return 'Potting Gel Application';
      case 'soldering': return 'Junction Box Soldering';
      case 'capping': return 'Junction Box Capping';
      case 'el_test': return 'EL Testing';
      case 'barcode_check': return 'Barcode Verification';
      case 'alignment': return 'EVA and Backsheet Alignment';
      default: return operationType;
    }
  };

  // Handle barcode scan success
  const handleScanSuccess = useCallback(async (barcode: string) => {
    try {
      // Send barcode to backend to process scan
      const response = await fetch(`/api/v1/stations/${stationId}/scan`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ barcode })
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          // Update current panel with scanned data
          setCurrentPanel({
            ...result.data,
            operations: result.data.operations || [] // Initialize operations array if not present
          });
          setLastAction(`Panel scanned: ${barcode}`);
          setShowScanner(false);
        }
      } else {
        const error = await response.json();
        const errorMessage = error?.error || error?.message || 'Unknown error';
        
        // Show user-friendly error message
        if (errorMessage.includes('already exists')) {
          const restart = confirm(`⚠️ Barcode Already Scanned\n\nBarcode ${barcode} has already been scanned and is in the system.\n\nWould you like to restart the workflow for this panel?\n\nClick OK to restart workflow, or Cancel to scan a different panel.`);
          
          if (restart) {
            // Reset the panel workflow
            setLastAction('Resetting panel workflow...'); // Clear error message
            try {
              const resetResponse = await fetch(`/api/v1/stations/${stationId}/reset-panel`, {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${localStorage.getItem('token')}`,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({ barcode })
              });

              if (resetResponse.ok) {
                alert('✅ Workflow Reset\n\nThe panel has been reset. You can now scan it again.');
                // Automatically retry the scan
                await handleScanSuccess(barcode);
              } else {
                const resetError = await resetResponse.json();
                alert(`❌ Reset Failed\n\n${resetError.error || 'Failed to reset panel workflow'}\n\nPlease contact your supervisor.`);
                setLastAction(`Reset failed: ${resetError.error || 'Unknown error'}`);
              }
            } catch (resetErr) {
              alert('❌ Reset Failed\n\nFailed to connect to the server.\n\nPlease contact your supervisor.');
              console.error('Failed to reset panel:', resetErr);
              setLastAction('Reset failed: Connection error');
            }
          } else {
            // User cancelled - show error so they know to scan a different panel
            setLastAction(`Scan failed: ${errorMessage}`);
          }
        } else if (errorMessage.includes('Invalid barcode')) {
          alert(`❌ Invalid Barcode Format\n\nBarcode ${barcode} does not match the expected format.\n\nExpected format: CRSYYFBPP##### (e.g., CRS25WT3600001)`);
          setLastAction(`Scan failed: ${errorMessage}`);
        } else {
          alert(`❌ Scan Error\n\n${errorMessage}\n\nPlease try again or contact support.`);
          setLastAction(`Scan failed: ${errorMessage}`);
        }
      }
    } catch (error) {
      alert(`❌ Connection Error\n\nFailed to connect to the server.\n\nPlease check your connection and try again.`);
      console.error('Failed to process scanned barcode:', error);
      setLastAction('Failed to process barcode scan');
    }
  }, [stationId]);

  // Handle barcode scan error
  const handleScanError = useCallback((error: string) => {
    console.error('Barcode scan error:', error);
  }, []);

  // Handle manual barcode entry
  const handleManualEntry = useCallback(async (barcode: string) => {
    await handleScanSuccess(barcode);
  }, [handleScanSuccess]);

  return (
    <StationThemeProvider stationType={'JUNCTION_BOX'}>
    <div className={`space-y-6 ${className}`}>
      {/* Station 3 Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center">
              <WrenchScrewdriverIcon className="h-8 w-8 text-blue-600 mr-3" />
              Station 3 - Junction Box
            </h1>
            <p className="text-gray-600 mt-1">
              Junction box operations with offline-first capabilities
            </p>
          </div>
          <div className="flex items-center space-x-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowUSBExportModal(true)}
            >
              <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
              Export to USB
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowPerformanceDashboard(true)}
            >
              <ChartBarIcon className="h-4 w-4 mr-2" />
              Performance
            </Button>
            <StatusIndicator 
              status={currentPanel ? 'warning' : 'success'}
              text={currentPanel ? `Panel: ${currentPanel.barcode}` : 'Ready for Next Panel'}
            />
          </div>
        </div>
        {/* Offline-first status bar */}
        <div className="mt-4">
          <OfflineStatusBar showDetails={true} showControls={true} showStats={true} />
        </div>
        {/* Station-specific guidance */}
        <div className="mt-4">
          <StationHelpPanel stationType={'JUNCTION_BOX'} />
        </div>
      </div>

      {/* Current Panel Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Panel Information */}
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Current Panel</h3>
            <Button
              variant="outline"
              size="sm"
              onClick={loadCurrentPanel}
              disabled={isLoadingPanel}
            >
              {isLoadingPanel ? <LoadingSpinner size="sm" /> : 'Refresh'}
            </Button>
          </div>
          
          {currentPanel ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-600">Barcode</p>
                  <p className="font-mono text-sm font-semibold">{currentPanel.barcode}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Panel Type</p>
                  <p className="font-semibold">{currentPanel.panelType}-cell</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Line</p>
                  <p className="font-semibold">Line {currentPanel.lineNumber}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Progress</p>
                  <p className="font-semibold">{currentPanel.currentStep}/{currentPanel.totalSteps}</p>
                </div>
              </div>
              
              <div className="w-full bg-gray-200 rounded-full h-2">
                {(() => {
                  const total = currentPanel.totalSteps || 0;
                  const idx = Math.min(Math.max(currentPanel.currentStep || 0, 0), Math.max(total - 1, 0));
                  const pct = total > 0 ? (idx / total) * 100 : 0;
                  return (
                    <div 
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  );
                })()}
              </div>
              
              {currentPanel.estimatedCompletion && (
                <div className="flex items-center text-sm text-gray-600">
                  <ClockIcon className="h-4 w-4 mr-2" />
                  ETA: {new Date(currentPanel.estimatedCompletion).toLocaleTimeString()}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8">
              <WrenchScrewdriverIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600 mb-4">No panel in process</p>
              <p className="text-sm text-gray-500 mb-4">Scan a barcode to begin</p>
              <Button
                onClick={() => setShowScanner(true)}
                size="sm"
              >
                <DocumentTextIcon className="h-4 w-4 mr-2" />
                Scan Panel Barcode
              </Button>
              <div className="mt-2">
                <button 
                  onClick={() => setShowScanner(true)}
                  className="text-sm text-blue-600 hover:underline"
                >
                  Or tap here if the button doesn't respond
                </button>
              </div>
            </div>
          )}
        </Card>

        {/* Operation Progress */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Operation Progress</h3>
          <div className="space-y-3">
            {currentPanel?.operations.map((operation, index) => (
              <div key={operation.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div className="flex items-center">
                  {getOperationIcon(operation.operationType)}
                  <span className="ml-2 text-sm font-medium">
                    {getOperationLabel(operation.operationType)}
                  </span>
                </div>
                <div className="flex items-center">
                  {operation.result === 'pass' && <CheckCircleIcon className="h-5 w-5 text-green-500" />}
                  {operation.result === 'fail' && <XCircleIcon className="h-5 w-5 text-red-500" />}
                  {operation.result === 'pending' && <ClockIcon className="h-5 w-5 text-yellow-500" />}
                </div>
              </div>
            ))}
            
            {currentPanel && currentPanel.operations.length === 0 && (
              <p className="text-sm text-gray-500 text-center py-4">
                No operations recorded yet
              </p>
            )}
          </div>
        </Card>

        {/* Station Statistics */}
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Statistics</h3>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowStatsModal(true)}
            >
              View Details
            </Button>
          </div>
          
          {stationStats ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Pass Rate</span>
                <span className="font-semibold text-green-600">
                  {stationStats.passRate.toFixed(1)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Avg. Time</span>
                <span className="font-semibold">
                  {stationStats.averageProcessingTime.toFixed(1)}m
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Queue</span>
                <span className="font-semibold">{stationStats.currentQueue}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Offline Ops</span>
                <span className="font-semibold text-orange-600">
                  {stationStats.offlineOperations}
                </span>
              </div>
            </div>
          ) : (
            <LoadingSpinner />
          )}
        </Card>
      </div>

      {/* Last Action Notification */}
      {lastAction && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center">
            <InformationCircleIcon className="h-5 w-5 text-blue-600 mr-2" />
            <p className="text-blue-800">{lastAction}</p>
          </div>
        </div>
      )}

      {/* Station 3 uses operation-based system, not StationWorkflow */}

      {/* Sync Status Modal */}
      <Modal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        title="Sync Status"
        size="lg"
      >
        {syncStatus ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-600">Network Status</p>
                <p className={`font-semibold ${isOnline ? 'text-green-600' : 'text-red-600'}`}>
                  {isOnline ? 'Online' : 'Offline'}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Pending Operations</p>
                <p className="font-semibold">{syncStatus.pendingOperations?.total || 0}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Station 3 Ops</p>
                <p className="font-semibold">{syncStatus.pendingOperations?.station3Operations || 0}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Sync Status</p>
                <p className={`font-semibold ${syncStatus.isSyncing ? 'text-blue-600' : 'text-gray-600'}`}>
                  {syncStatus.isSyncing ? 'Syncing...' : 'Idle'}
                </p>
              </div>
            </div>
            
            <div className="border-t pt-4">
              <Button
                variant="primary"
                onClick={triggerSync}
                disabled={isProcessing || !isOnline}
                className="w-full"
              >
                <CloudArrowUpIcon className="h-4 w-4 mr-2" />
                {isProcessing ? 'Syncing...' : 'Trigger Manual Sync'}
              </Button>
            </div>
          </div>
        ) : (
          <LoadingSpinner />
        )}
      </Modal>

      {/* Statistics Modal */}
      <Modal
        isOpen={showStatsModal}
        onClose={() => setShowStatsModal(false)}
        title="Station 3 Statistics"
        size="lg"
      >
        <div className="space-y-4">
          <h4 className="font-semibold">Performance Metrics</h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-600">Total Operations</p>
              <p className="font-semibold text-lg">{stationStats?.totalOperations || 0}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Pass Rate</p>
              <p className="font-semibold text-lg text-green-600">
                {stationStats?.passRate.toFixed(1) || 0}%
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Avg. Processing Time</p>
              <p className="font-semibold text-lg">
                {stationStats?.averageProcessingTime.toFixed(1) || 0} minutes
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Current Queue</p>
              <p className="font-semibold text-lg">{stationStats?.currentQueue || 0}</p>
            </div>
          </div>
          
          <div className="border-t pt-4">
            <h4 className="font-semibold mb-2">Offline Operations</h4>
            <p className="text-sm text-gray-600">
              {stationStats?.offlineOperations || 0} operations pending sync
            </p>
          </div>
        </div>
      </Modal>

      {/* USB Export Modal */}
      <USBExportModal
        isOpen={showUSBExportModal}
        onClose={() => setShowUSBExportModal(false)}
        onExport={handleUSBExport}
      />

      {/* Performance Dashboard */}
      <PerformanceDashboard
        isOpen={showPerformanceDashboard}
        onClose={() => setShowPerformanceDashboard(false)}
      />

      {/* Barcode Scanner Modal */}
      <Modal
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        title="Scan Panel Barcode"
        size="lg"
      >
        <div className="p-4">
          <BarcodeScanner
            onScanSuccess={handleScanSuccess}
            onScanError={handleScanError}
            onManualEntry={handleManualEntry}
            autoStart={true}
          />
        </div>
      </Modal>
    </div>
    </StationThemeProvider>
  );
}
