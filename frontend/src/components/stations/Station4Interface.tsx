/**
 * Station 4 - Performance & Final Inspection Interface Component
 * Specialized interface for Station 4 performance testing and final inspection operations
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  CheckCircleIcon,
  XCircleIcon,
  InformationCircleIcon,
  BoltIcon,
  DocumentTextIcon,
  PrinterIcon,
  CogIcon,
  ExclamationTriangleIcon,
  ChartBarIcon,
  CpuChipIcon,
  EyeIcon,
  WrenchScrewdriverIcon,
  XMarkIcon,
  ClipboardDocumentListIcon
} from '@heroicons/react/24/outline';
import StationWorkflow from '../StationWorkflow';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { StatusIndicator } from '../ui/StatusIndicator';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import { useAuth } from '../../contexts/AuthContext';
import { useStation4 } from '../../hooks/useStation4';
import PerformanceDataEntry from './PerformanceDataEntry';
import HighPotTestInterface from './HighPotTestInterface';
import ELTestInterface from './ELTestInterface';
import QualityInspectionInterface from './QualityInspectionInterface';
import StickerPrintingInterface from './StickerPrintingInterface';
import WorkflowCompletionInterface from './WorkflowCompletionInterface';
import StationHelpPanel from '../StationHelpPanel';
import { StationThemeProvider } from '../../contexts/StationThemeContext';
import BarcodeScanner from '../BarcodeScanner';

interface Station4InterfaceProps {
  stationId: number;
  className?: string;
}

export default function Station4Interface({ stationId, className = '' }: Station4InterfaceProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    data,
    isLoadingPanel,
    isSavingPerformance,
    isRunningTest,
    isSavingQuality,
    isPrinting,
    isCompletingWorkflow,
    error,
    isOffline,
    lastSyncTime,
    loadCurrentPanel,
    savePerformanceData,
    performHighPotTest,
    performELTest,
    saveQualityInspection,
    printSticker,
    completeWorkflow,
    clearError,
    syncOfflineData
  } = useStation4(stationId);

  // Local state for scanned panel (used until hook is updated)
  const [scannedPanel, setScannedPanel] = useState<any>(null);

  // Extract data for easier access
  const currentPanel = scannedPanel || data.panel;
  const performanceData = data.performanceData;
  const testResults = data.testResults;
  const qualityScores = data.qualityInspections.reduce((acc, inspection) => {
    acc[inspection.inspectionType] = inspection.score;
    return acc;
  }, {} as Record<string, number>);
  const printJob = data.printJob;
  const workflowProgress = data.workflowStatus;

  const [showPerformanceModal, setShowPerformanceModal] = useState(false);
  const [showHighPotModal, setShowHighPotModal] = useState(false);
  const [showELTestModal, setShowELTestModal] = useState(false);
  const [showQualityInspectionModal, setShowQualityInspectionModal] = useState(false);
  const [showStickerPrintModal, setShowStickerPrintModal] = useState(false);
  const [showWorkflowCompletionModal, setShowWorkflowCompletionModal] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  // Handle performance data entry
  const handlePerformanceDataEntry = useCallback(async (data: any) => {
    try {
      await savePerformanceData(data);
      setShowPerformanceModal(false);
    } catch (error) {
      console.error('Error saving performance data:', error);
      throw error; // Re-throw to let the component handle the error
    }
  }, [savePerformanceData]);

  // Handle high pot test
  const handleHighPotTest = useCallback(async (result: any) => {
    try {
      await performHighPotTest();
      setShowHighPotModal(false);
    } catch (error) {
      console.error('Error during high pot test:', error);
      throw error; // Re-throw to let the component handle the error
    }
  }, [performHighPotTest]);

  // Handle second EL test (Line 2 only)
  const handleELTest = useCallback(async (result: any) => {
    try {
      await performELTest();
      setShowELTestModal(false);
    } catch (error) {
      console.error('Error during EL test:', error);
      throw error; // Re-throw to let the component handle the error
    }
  }, [performELTest]);

  // Handle quality inspection
  const handleQualityInspection = useCallback(async (result: any) => {
    try {
      await saveQualityInspection(result);
      setShowQualityInspectionModal(false);
    } catch (error) {
      console.error('Error during quality inspection:', error);
      throw error; // Re-throw to let the component handle the error
    }
  }, [saveQualityInspection]);

  // Handle sticker printing
  const handleStickerPrint = useCallback(async (result: any) => {
    try {
      await printSticker();
      setShowStickerPrintModal(false);
    } catch (error) {
      console.error('Error during sticker printing:', error);
      throw error; // Re-throw to let the component handle the error
    }
  }, [printSticker]);

  // Handle workflow completion
  const handleWorkflowCompletion = useCallback(async (result: any) => {
    try {
      await completeWorkflow();
      setShowWorkflowCompletionModal(false);
    } catch (error) {
      console.error('Error during workflow completion:', error);
      throw error; // Re-throw to let the component handle the error
    }
  }, [completeWorkflow]);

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
          // Set the panel data directly from the scan response using local state
          setScannedPanel({
            id: result.data.id,
            barcode: result.data.barcode,
            panelType: result.data.panelType,
            lineNumber: result.data.lineNumber,
            manufacturingOrderId: result.data.manufacturingOrder,
            status: result.data.status,
            createdAt: result.data.scannedAt,
            orderNumber: result.data.manufacturingOrder,
            priority: 'normal',
            currentStep: result.data.currentStep || 1,
            totalSteps: result.data.totalSteps || 5
          });
          console.log('✅ Panel loaded successfully:', result.data.barcode);
        }
      } else {
        // Handle error response with user-friendly messages
        try {
          const error = await response.json();
          const errorMessage = error?.error || error?.message || 'Unknown error';
          
          // Show user-friendly error message
          if (errorMessage.includes('already exists')) {
            const restart = confirm(`⚠️ Barcode Already Scanned\n\nBarcode ${barcode} has already been scanned and is in the system.\n\nWould you like to restart the workflow for this panel?\n\nClick OK to restart workflow, or Cancel to scan a different panel.`);
            
            if (restart) {
              // Reset the panel workflow
              clearError(); // Clear any error state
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
                }
              } catch (resetErr) {
                alert('❌ Reset Failed\n\nFailed to connect to the server.\n\nPlease contact your supervisor.');
                console.error('Failed to reset panel:', resetErr);
              }
            }
          } else if (errorMessage.includes('Invalid barcode')) {
            alert(`❌ Invalid Barcode Format\n\nBarcode ${barcode} does not match the expected format.\n\nExpected format: CRSYYFBPP##### (e.g., CRS25WT3600001)`);
          } else {
            alert(`❌ Scan Error\n\n${errorMessage}\n\nPlease try again or contact support.`);
          }
          
          console.error('Scan failed:', errorMessage);
        } catch (jsonError) {
          alert(`❌ Scan Failed\n\nServer returned status ${response.status}: ${response.statusText}\n\nPlease try again.`);
          console.error('Scan failed with status:', response.status, response.statusText);
        }
      }
    } catch (error) {
      alert(`❌ Connection Error\n\nFailed to connect to the server.\n\nPlease check your connection and try again.`);
      console.error('Failed to process scanned barcode:', error);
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

  if (isLoadingPanel) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="p-6 text-center">
        <ExclamationTriangleIcon className="h-12 w-12 text-red-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">Error</h3>
        <p className="text-red-600 mb-4">{error}</p>
        <div className="flex justify-center space-x-3">
          <Button onClick={clearError} variant="outline">Clear Error</Button>
          <Button onClick={() => currentPanel && loadCurrentPanel(currentPanel.barcode)}>Retry</Button>
        </div>
      </Card>
    );
  }

  if (!currentPanel) {
    return (
      <StationThemeProvider stationType={'PERFORMANCE'}>
        <div className={`space-y-6 ${className}`}>
          {/* Header */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Station 4 - Performance & Final Inspection</h1>
                <p className="text-gray-600 mt-1">Manual performance testing and comprehensive quality inspection</p>
              </div>
              <div className="flex items-center space-x-4">
                <StatusIndicator 
                  status="info"
                  label="Ready for Panel"
                />
              </div>
            </div>
            {/* Station-specific guidance */}
            <div className="mt-4">
              <StationHelpPanel stationType={'PERFORMANCE'} />
            </div>
          </div>

          {/* No Panel Available - Show Scanner Inline */}
          <div className="bg-white rounded-lg shadow-sm border p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Scan Panel Barcode</h3>
              <div className="text-sm text-gray-500">
                No panel in process - scan a barcode to begin
              </div>
            </div>
            <BarcodeScanner
              onScanSuccess={handleScanSuccess}
              onScanError={handleScanError}
              onManualEntry={handleManualEntry}
              autoStart={true}
            />
          </div>
        </div>
      </StationThemeProvider>
    );
  }

  return (
    <StationThemeProvider stationType={'PERFORMANCE'}>
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Station 4 - Performance & Final Inspection</h1>
            <p className="text-gray-600 mt-1">Manual performance testing and comprehensive quality inspection</p>
          </div>
          <div className="flex items-center space-x-4">
            {/* Offline Status */}
            {isOffline && (
              <div className="flex items-center space-x-2 bg-yellow-50 px-3 py-2 rounded-lg border border-yellow-200">
                <div className="w-2 h-2 bg-yellow-500 rounded-full animate-pulse" />
                <span className="text-sm text-yellow-800">Offline Mode</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={syncOfflineData}
                  className="ml-2"
                >
                  Sync
                </Button>
              </div>
            )}
            
            {/* Last Sync Time */}
            {lastSyncTime && (
              <div className="text-xs text-gray-500">
                Last sync: {new Date(lastSyncTime).toLocaleTimeString()}
              </div>
            )}
            
            <StatusIndicator 
              status={currentPanel.status.toLowerCase()}
              label={`Step ${currentPanel.currentStep} of ${currentPanel.totalSteps}`}
            />
          </div>
        </div>
        {/* Station-specific guidance with manual entry focus */}
        <div className="mt-4">
          <StationHelpPanel stationType={'PERFORMANCE'} />
        </div>
      </div>

      {/* Current Panel Info */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Current Panel</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">Barcode</label>
            <p className="mt-1 text-lg font-mono">{currentPanel.barcode}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Panel Type</label>
            <p className="mt-1 text-lg">{currentPanel.panelType}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Line</label>
            <p className="mt-1 text-lg">Line {currentPanel.lineNumber}</p>
          </div>
        </div>
      </Card>

      {/* Station 4 Workflow Steps */}
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Workflow Steps</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Step 1: Performance Data Entry */}
          <Button
            variant="outline"
            size="lg"
            className="h-24 flex flex-col items-center justify-center space-y-2"
            onClick={() => setShowPerformanceModal(true)}
          >
            <ChartBarIcon className="h-6 w-6" />
            <span className="text-sm font-medium">Performance Data</span>
            <span className="text-xs text-gray-500">Wattage, Vmp, Imp</span>
          </Button>

          {/* Step 2: High Pot Test */}
          <Button
            variant="outline"
            size="lg"
            className="h-24 flex flex-col items-center justify-center space-y-2"
            onClick={() => setShowHighPotModal(true)}
          >
            <BoltIcon className="h-6 w-6" />
            <span className="text-sm font-medium">High Pot Test</span>
            <span className="text-xs text-gray-500">Electrical Safety</span>
          </Button>

          {/* Step 3: Second EL Test (Line 2 only) */}
          {currentPanel.panelType === '144' && (
            <Button
              variant="outline"
              size="lg"
              className="h-24 flex flex-col items-center justify-center space-y-2"
              onClick={() => setShowELTestModal(true)}
            >
              <EyeIcon className="h-6 w-6" />
              <span className="text-sm font-medium">Second EL Test</span>
              <span className="text-xs text-gray-500">Line 2 Only</span>
            </Button>
          )}

          {/* Step 4: Quality Inspection */}
          <Button
            variant="outline"
            size="lg"
            className="h-24 flex flex-col items-center justify-center space-y-2"
            onClick={() => setShowQualityInspectionModal(true)}
          >
            <WrenchScrewdriverIcon className="h-6 w-6" />
            <span className="text-sm font-medium">Quality Inspection</span>
            <span className="text-xs text-gray-500">Comprehensive Check</span>
          </Button>
        </div>
      </Card>

      {/* Test Results Summary */}
      {(Object.keys(testResults).length > 0 || Object.keys(qualityScores).length > 0) && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Test Results</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {testResults.highPot && (
              <div className="flex items-center space-x-2">
                <CheckCircleIcon className="h-5 w-5 text-green-500" />
                <span>High Pot Test: {testResults.highPot.result}</span>
              </div>
            )}
            {testResults.elTest2 && (
              <div className="flex items-center space-x-2">
                <CheckCircleIcon className="h-5 w-5 text-green-500" />
                <span>Second EL Test: {testResults.elTest2.result}</span>
              </div>
            )}
            {Object.keys(qualityScores).length > 0 && (
              <div className="flex items-center space-x-2">
                <CheckCircleIcon className="h-5 w-5 text-green-500" />
                <span>Quality Inspection: Completed</span>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Pass/Fail Interface */}
      <StationWorkflow
        stationId={stationId.toString()}
        panelId={currentPanel.id.toString()}
        onComplete={loadCurrentPanel}
      />

      {/* Workflow Completion Button */}
      <Card className="p-6">
        <div className="text-center">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Complete Station 4 Workflow</h3>
          <p className="text-gray-600 mb-4">
            Once all tests and inspections are complete, finalize the workflow with comprehensive validation.
          </p>
          <Button
            onClick={() => setShowWorkflowCompletionModal(true)}
            size="lg"
            className="min-w-[200px]"
          >
            <ClipboardDocumentListIcon className="h-5 w-5 mr-2" />
            Complete Workflow
          </Button>
        </div>
      </Card>

      {/* Performance Data Entry Modal */}
      <Modal
        isOpen={showPerformanceModal}
        onClose={() => setShowPerformanceModal(false)}
        title=""
        size="lg"
      >
        <PerformanceDataEntry
          initialData={performanceData}
          panelType={currentPanel?.panelType || '72'}
          onSave={handlePerformanceDataEntry}
          onCancel={() => setShowPerformanceModal(false)}
          isLoading={isSavingPerformance}
        />
      </Modal>

      {/* High Pot Test Modal */}
      <Modal
        isOpen={showHighPotModal}
        onClose={() => setShowHighPotModal(false)}
        title=""
        size="xl"
      >
        <HighPotTestInterface
          panelId={currentPanel?.barcode || ''}
          panelType={currentPanel?.panelType || '72'}
          operatorId={user?.id || ''}
          onTestComplete={handleHighPotTest}
          onCancel={() => setShowHighPotModal(false)}
          isLoading={isRunningTest}
        />
      </Modal>

      {/* Second EL Test Modal */}
      <Modal
        isOpen={showELTestModal}
        onClose={() => setShowELTestModal(false)}
        title=""
        size="xl"
      >
        <ELTestInterface
          panelId={currentPanel?.barcode || ''}
          panelType={currentPanel?.panelType || '72'}
          lineNumber={currentPanel?.lineNumber || 1}
          operatorId={user?.id || ''}
          onTestComplete={handleELTest}
          onCancel={() => setShowELTestModal(false)}
          isLoading={isRunningTest}
        />
      </Modal>

      {/* Quality Inspection Modal */}
      <Modal
        isOpen={showQualityInspectionModal}
        onClose={() => setShowQualityInspectionModal(false)}
        title=""
        size="xl"
      >
        <QualityInspectionInterface
          panelId={currentPanel?.barcode || ''}
          panelType={currentPanel?.panelType || '72'}
          operatorId={user?.id || ''}
          onInspectionComplete={handleQualityInspection}
          onCancel={() => setShowQualityInspectionModal(false)}
          isLoading={isSavingQuality}
        />
      </Modal>

      {/* Sticker Printing Modal */}
      <Modal
        isOpen={showStickerPrintModal}
        onClose={() => setShowStickerPrintModal(false)}
        title=""
        size="xl"
      >
        <StickerPrintingInterface
          panelId={currentPanel?.barcode || ''}
          panelData={{
            barcode: currentPanel?.barcode || '',
            panelType: currentPanel?.panelType || '72',
            wattage: performanceData?.wattage || 0,
            vmp: performanceData?.vmp || 0,
            imp: performanceData?.imp || 0,
            testResults: testResults,
            qualityScore: qualityScores ? Object.values(qualityScores).reduce((a, b) => a + b, 0) / Object.keys(qualityScores).length : 0,
            operatorId: user?.id || ''
          }}
          onPrintComplete={handleStickerPrint}
          onCancel={() => setShowStickerPrintModal(false)}
          isLoading={isPrinting}
        />
      </Modal>

      {/* Workflow Completion Modal */}
      <Modal
        isOpen={showWorkflowCompletionModal}
        onClose={() => setShowWorkflowCompletionModal(false)}
        title=""
        size="xl"
      >
        <WorkflowCompletionInterface
          panelId={currentPanel?.barcode || ''}
          panelData={{
            panelId: currentPanel?.barcode || '',
            panelType: currentPanel?.panelType || '72',
            lineNumber: currentPanel?.lineNumber || 1,
            performanceData: performanceData,
            testResults: testResults,
            qualityInspection: qualityScores ? {
              overallScore: Object.values(qualityScores).reduce((a, b) => a + b, 0) / Object.keys(qualityScores).length,
              timestamp: new Date().toISOString()
            } : null,
            stickerPrint: printJob ? {
              status: printJob.status === 'completed' ? 'success' : 'failed',
              verificationResult: {
                barcodeReadable: true,
                textLegible: true,
                alignment: 'good',
                overallQuality: 'excellent'
              }
            } : null,
            operatorId: user?.id || ''
          }}
          workflowSteps={[
            {
              id: 'performance-data',
              name: 'Performance Data Entry',
              description: 'Manual wattage, Vmp, and Imp entry',
              status: performanceData ? 'completed' : 'pending',
              required: true,
              completedAt: performanceData?.timestamp,
              operatorId: user?.id
            },
            {
              id: 'high-pot-test',
              name: 'High Pot Test',
              description: 'High voltage safety test',
              status: testResults.some((t: any) => t.testName === 'high_pot' && t.result === 'pass') ? 'completed' : 'pending',
              required: true,
              completedAt: testResults.find((t: any) => t.testName === 'high_pot')?.timestamp,
              operatorId: user?.id
            },
            {
              id: 'el-test',
              name: 'Second EL Test',
              description: 'Electroluminescence test (Line 2 only)',
              status: currentPanel?.lineNumber === 2 ? 
                (testResults.some((t: any) => t.testName === 'el_test' && t.result === 'pass') ? 'completed' : 'pending') : 
                'skipped',
              required: currentPanel?.lineNumber === 2,
              completedAt: testResults.find((t: any) => t.testName === 'el_test')?.timestamp,
              operatorId: user?.id
            },
            {
              id: 'quality-inspection',
              name: 'Quality Inspection',
              description: 'Comprehensive quality assessment',
              status: qualityScores && Object.keys(qualityScores).length > 0 ? 'completed' : 'pending',
              required: true,
              completedAt: new Date().toISOString(),
              operatorId: user?.id
            },
            {
              id: 'sticker-printing',
              name: 'Sticker Printing',
              description: 'Panel identification sticker',
              status: printJob?.status === 'completed' ? 'completed' : 'pending',
              required: true,
              completedAt: printJob?.completedAt,
              operatorId: user?.id
            }
          ]}
          onWorkflowComplete={handleWorkflowCompletion}
          onCancel={() => setShowWorkflowCompletionModal(false)}
          isLoading={isCompletingWorkflow}
        />
      </Modal>

    </div>
    </StationThemeProvider>
  );
}
