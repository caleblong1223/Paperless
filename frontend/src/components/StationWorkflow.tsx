import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  CheckCircleIcon, 
  XCircleIcon, 
  InformationCircleIcon,
  PlayIcon,
  PauseIcon,
  ArrowRightIcon,
  ArrowLeftIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import BarcodeScanner from './BarcodeScanner';
import BarcodeScanIntegration from './BarcodeScanIntegration';
import stationWorkflowService, { StationWorkflowError } from '../services/stationWorkflowService';
import type { 
  StationInfo, 
  PanelInfo, 
  WorkflowState, 
  WorkflowStep, 
  InspectionCriteria,
  StationCriteriaResponse
} from '../services/stationWorkflowService';
import { useAuth } from '../contexts/AuthContext';
import LoadingSpinner from './ui/LoadingSpinner';
import StationHelpPanel from './StationHelpPanel';
import { StationThemeProvider } from '../contexts/StationThemeContext';
import { useAnalytics } from '../hooks/useAnalytics';

interface StationWorkflowProps {
  stationId?: number;
  className?: string;
}

export default function StationWorkflow({ stationId: propStationId, className = '' }: StationWorkflowProps) {
  const { stationId: paramStationId } = useParams<{ stationId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  
  // Use prop stationId or URL param, fallback to user's primary station
  const currentStationId = propStationId || (paramStationId ? parseInt(paramStationId) : null);
  
  const [stationInfo, setStationInfo] = useState<StationInfo | null>(null);
  const [currentPanel, setCurrentPanel] = useState<PanelInfo | null>(null);
  const [workflowState, setWorkflowState] = useState<WorkflowState | null>(null);
  const [currentStep, setCurrentStep] = useState<WorkflowStep | null>(null);
  const [inspectionCriteria, setInspectionCriteria] = useState<InspectionCriteria[]>([]);
  const [inspectionResult, setInspectionResult] = useState<'PASS' | 'FAIL'>('PASS');
  const [inspectionNotes, setInspectionNotes] = useState<string>('');
  const [stationCriteria, setStationCriteria] = useState<StationCriteriaResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workflowStatus, setWorkflowStatus] = useState<'idle' | 'scanning' | 'inspecting' | 'completed'>('idle');
  const [queueStatus, setQueueStatus] = useState<{ pending: any[]; inProgress: any[] } | null>(null);
  const [lastActionMessage, setLastActionMessage] = useState<string | null>(null);
  const liveRegionRef = useRef<HTMLDivElement | null>(null);

  const playTone = useCallback((type: 'success' | 'error' = 'success') => {
    try {
      const AudioContextCtor = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) return;
      const audioCtx = new AudioContextCtor();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = type === 'success' ? 880 : 220;
      gainNode.gain.value = 0.06;
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      oscillator.start();
      setTimeout(() => {
        oscillator.stop();
        audioCtx.close?.();
      }, type === 'success' ? 120 : 200);
    } catch (_) {}
  }, []);

  const vibrate = useCallback((pattern: number | number[] = 30) => {
    try {
      if (navigator?.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  }, []);

  const { track } = useAnalytics(currentStationId);

  // Load station information and workflow state
  const loadStationInfo = useCallback(async () => {
    if (!currentStationId) return;
    
    try {
      setIsLoading(true);
      setError(null);
      
      const info = await stationWorkflowService.getStationInfo(currentStationId);
      setStationInfo(info);
      setCurrentPanel(info.currentPanel || null);
      setWorkflowState(info.workflowState);
      
      // Set current step if workflow is in progress
      if (info.workflowState && info.workflowState.steps.length > 0) {
        const activeStep = info.workflowState.steps.find(step => step.status === 'IN_PROGRESS');
        if (activeStep) {
          setCurrentStep(activeStep);
          setWorkflowStatus('inspecting');
        } else if (info.currentPanel) {
          setWorkflowStatus('scanning');
        } else {
          setWorkflowStatus('idle');
        }
      } else {
        setWorkflowStatus('idle');
      }
    } catch (err) {
      console.error('Failed to load station info:', err);
      setError(err instanceof StationWorkflowError ? err.message : 'Failed to load station information');
    } finally {
      setIsLoading(false);
    }
  }, [currentStationId]);

  const loadQueue = useCallback(async () => {
    if (!currentStationId) return;
    try {
      const status = await stationWorkflowService.getStationQueue(currentStationId);
      const next = { pending: status.pending || [], inProgress: status.inProgress || [] };
      setQueueStatus(prev => {
        if (!prev) return next;
        const sameLengths = prev.pending.length === next.pending.length && prev.inProgress.length === next.inProgress.length;
        return sameLengths ? prev : next;
      });
    } catch (e) {
      // ignore queue load errors for now
    }
  }, [currentStationId]);

  // Load station-level criteria (pass/fail lists with line-specific differences)
  useEffect(() => {
    const loadStationCriteria = async () => {
      if (!currentStationId || !stationInfo) return;
      try {
        const line = stationInfo.lineNumber === 2 ? 'LINE_2' : 'LINE_1';
        const criteria = await stationWorkflowService.getStationCriteria(currentStationId, line);
        setStationCriteria(criteria);
      } catch (err) {
        console.error('Failed to load station criteria:', err);
      }
    };
    loadStationCriteria();
  }, [currentStationId, stationInfo]);

  // Load inspection criteria for current step
  const loadInspectionCriteria = useCallback(async (stepId: number) => {
    try {
      const line = stationInfo?.lineNumber === 2 ? 'LINE_2' : 'LINE_1';
      const criteria = await stationWorkflowService.getInspectionCriteria(stepId, line);
      setInspectionCriteria(criteria);
    } catch (err) {
      console.error('Failed to load inspection criteria:', err);
      setError(err instanceof StationWorkflowError ? err.message : 'Failed to load inspection criteria');
    }
  }, [stationInfo]);

  // Handle barcode scan success
  const handleScanSuccess = useCallback(async (barcode: string) => {
    if (!currentStationId) return;
    
    try {
      track('scan_success', { barcode });
      setIsProcessing(true);
      setError(null);
      
      const panelInfo = await stationWorkflowService.processBarcodeScan(currentStationId, barcode);
      setCurrentPanel(panelInfo);
      setWorkflowStatus('scanning');
      
      // Load workflow steps for this station type
      if (stationInfo) {
        const steps = await stationWorkflowService.getWorkflowSteps(stationInfo.type);
        const newWorkflowState: WorkflowState = {
          currentStep: 0,
          totalSteps: steps.length,
          steps,
          isCompleted: false,
          canProceed: true,
          nextAction: 'Begin inspection workflow'
        };
        setWorkflowState(newWorkflowState);
        
        // Start with first step
        if (steps.length > 0) {
          setCurrentStep(steps[0]);
          await loadInspectionCriteria(steps[0].id);
          setWorkflowStatus('inspecting');
        }
      }
    } catch (err) {
      console.error('Failed to process barcode scan:', err);
      const errorMessage = err instanceof StationWorkflowError ? err.message : 'Failed to process barcode scan';
      const errorCode = err instanceof StationWorkflowError ? err.code : '';
      
      // Show user-friendly error message
      // Check for duplicate barcode by error code or message
      if (errorMessage.includes('already exists') || errorMessage.includes('duplicate') || errorCode === 'DUPLICATE_BARCODE' || errorMessage.includes('409')) {
        const restart = confirm(`⚠️ Barcode Already Scanned\n\nBarcode ${barcode} has already been scanned and is in the system.\n\nWould you like to restart the workflow for this panel?\n\nClick OK to restart workflow, or Cancel to scan a different panel.`);
        
        if (restart) {
          // Reset the panel workflow
          setIsProcessing(true);
          setError(null); // Clear error before reset
          try {
            const resetResponse = await fetch(`/api/v1/stations/${currentStationId}/reset-panel`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ barcode })
            });

            if (resetResponse.ok) {
              alert('✅ Workflow Reset\n\nThe panel has been reset. Scanning again...');
              
              // Now retry the scan - this time it should succeed
              try {
                const panelInfo = await stationWorkflowService.processBarcodeScan(currentStationId, barcode);
                setCurrentPanel(panelInfo);
                setWorkflowStatus('scanning');
                
                // Load workflow steps for this station type
                if (stationInfo) {
                  const steps = await stationWorkflowService.getWorkflowSteps(stationInfo.type);
                  const newWorkflowState: WorkflowState = {
                    currentStep: 0,
                    totalSteps: steps.length,
                    steps,
                    isCompleted: false,
                    canProceed: true,
                    nextAction: 'Begin inspection workflow'
                  };
                  setWorkflowState(newWorkflowState);
                  
                  // Start with first step
                  if (steps.length > 0) {
                    setCurrentStep(steps[0]);
                    await loadInspectionCriteria(steps[0].id);
                    setWorkflowStatus('inspecting');
                  }
                }
              } catch (retryErr) {
                console.error('Failed to retry scan after reset:', retryErr);
                setError('Failed to restart workflow after reset');
              }
            } else {
              const resetError = await resetResponse.json();
              alert(`❌ Reset Failed\n\n${resetError.error || 'Failed to reset panel workflow'}\n\nPlease contact your supervisor.`);
              setError('Failed to reset panel workflow');
            }
          } catch (resetErr) {
            alert('❌ Reset Failed\n\nFailed to connect to the server.\n\nPlease contact your supervisor.');
            console.error('Failed to reset panel:', resetErr);
            setError('Failed to reset panel workflow');
          } finally {
            setIsProcessing(false);
          }
        } else {
          // User cancelled - set error so they know to scan a different panel
          setError(errorMessage);
        }
      } else if (errorMessage.includes('Invalid barcode') || errorMessage.includes('invalid format')) {
        alert(`❌ Invalid Barcode Format\n\nBarcode ${barcode} does not match the expected format.\n\nExpected format: CRSYYFBPP##### (e.g., CRS25WT3600001)`);
        setError(errorMessage);
      } else {
        alert(`❌ Scan Error\n\n${errorMessage}\n\nPlease try again or contact support.`);
        setError(errorMessage);
      }
      
      track('scan_error', { error: errorMessage });
    } finally {
      setIsProcessing(false);
    }
  }, [currentStationId, stationInfo, loadInspectionCriteria, track]);

  // Handle scan error
  const handleScanError = useCallback((error: string) => {
    setError(error);
  }, []);

  // Handle manual barcode entry
  const handleManualEntry = useCallback(async (barcode: string) => {
    await handleScanSuccess(barcode);
  }, [handleScanSuccess]);

  // Complete current workflow step
  const completeCurrentStep = useCallback(async () => {
    if (!currentStationId || !currentStep) return;
    
    try {
      track('step_complete_clicked', { stepId: currentStep.id, stepName: currentStep.name });
      setIsProcessing(true);
      setError(null);

      // Prefer submitInspectionResults API which our backend implements
      if (!currentPanel) {
        throw new Error('No panel scanned');
      }

      const result = await stationWorkflowService.submitInspectionResults(
        currentStationId,
        currentPanel.id,
        inspectionCriteria,
        inspectionResult,
        inspectionNotes?.trim() || undefined
      );

      // Update local workflow state optimistically
      setWorkflowState(prev => {
        const prevState = prev || {
          currentStep: 0,
          totalSteps: 0,
          steps: [],
          isCompleted: false,
          canProceed: true
        };
        const newState = { ...prevState } as WorkflowState;

        // Mark current IN_PROGRESS as completed and advance
        const currentIndex = newState.steps.findIndex(s => s.id === currentStep.id);
        if (currentIndex >= 0) {
          newState.steps = newState.steps.map((s, idx) => ({
            ...s,
            status: idx === currentIndex ? 'COMPLETED' : s.status
          }));
          if (result?.nextStep) {
            const nextIdx = newState.steps.findIndex(s => s.id === result.nextStep!.id);
            if (nextIdx >= 0) {
              newState.steps = newState.steps.map((s, idx) => ({
                ...s,
                status: idx === nextIdx ? 'IN_PROGRESS' : s.status
              }));
              newState.currentStep = nextIdx;
              newState.isCompleted = false;
            }
          } else {
            // No next step → completed
            newState.currentStep = newState.steps.length - 1;
            newState.isCompleted = true;
          }
        }

        return newState;
      });

      // Move to next step or complete workflow
      if (!result?.nextStep) {
        setWorkflowStatus('completed');
        setCurrentStep(null);
        setInspectionCriteria([]);
        track('workflow_completed', { stationId: currentStationId });
        setLastActionMessage('Workflow completed. Ready for next panel.');
        playTone('success');
        vibrate([20, 30, 20]);
      } else {
        setCurrentStep(result.nextStep);
        await loadInspectionCriteria(result.nextStep.id);
        setLastActionMessage(`Step completed. Next: ${result.nextStep.name}`);
        track('step_advanced', { nextStepId: result.nextStep.id, nextStepName: result.nextStep.name });
        playTone('success');
        vibrate(30);
      }
    } catch (err) {
      console.error('Failed to complete workflow step:', err);
      setError(err instanceof StationWorkflowError ? err.message : 'Failed to complete workflow step');
      setLastActionMessage('There was an error completing the step.');
      track('step_complete_error', { stepId: currentStep.id, error: err instanceof StationWorkflowError ? err.message : String(err) });
      playTone('error');
      vibrate([40, 60]);
    } finally {
      setIsProcessing(false);
    }
  }, [currentStationId, currentStep, currentPanel, inspectionCriteria, loadInspectionCriteria]);

  // Clear current panel
  const clearCurrentPanel = useCallback(async () => {
    if (!currentStationId) return;
    
    try {
      track('clear_panel_clicked', { panelId: currentPanel?.id });
      setIsProcessing(true);
      setError(null);
      
      await stationWorkflowService.clearCurrentPanel(currentStationId);
      setCurrentPanel(null);
      setWorkflowState(null);
      setCurrentStep(null);
      setInspectionCriteria([]);
      setWorkflowStatus('idle');
      
      // Reload station info
      await loadStationInfo();
    } catch (err) {
      console.error('Failed to clear current panel:', err);
      setError(err instanceof StationWorkflowError ? err.message : 'Failed to clear current panel');
      track('clear_panel_error', { error: err instanceof StationWorkflowError ? err.message : String(err) });
    } finally {
      setIsProcessing(false);
    }
  }, [currentStationId, loadStationInfo]);

  // Load station info on mount
  useEffect(() => {
    loadStationInfo();
    loadQueue();
  }, [loadStationInfo]);

  // Subscribe to station events for live updates
  useEffect(() => {
    if (!currentStationId) return;
    const unsubscribe = stationWorkflowService.subscribeToStationEvents({
      onStationStatusChanged: () => loadStationInfo(),
      onPanelAssigned: () => { loadStationInfo(); loadQueue(); },
      onPanelReleased: () => { loadStationInfo(); loadQueue(); },
      onWorkflowInitialized: () => loadStationInfo(),
      onPanelRouted: () => { loadStationInfo(); loadQueue(); },
      onWorkflowCompleted: () => { loadStationInfo(); loadQueue(); },
    });
    return () => { try { unsubscribe?.(); } catch (_) {} };
  }, [currentStationId, loadStationInfo, loadQueue]);

  // Load inspection criteria when current step changes
  useEffect(() => {
    if (currentStep) {
      loadInspectionCriteria(currentStep.id);
    }
  }, [currentStep, loadInspectionCriteria]);

  if (isLoading) {
    return (
      <div className={`flex items-center justify-center min-h-96 ${className}`}>
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  const handleRetry = async () => {
    if (!currentStationId) return;
    if (currentStep) {
      await loadInspectionCriteria(currentStep.id);
    } else {
      await loadStationInfo();
    }
    setError(null);
  };

  if (error) {
    return (
      <div className={`card bg-error-50 border-error-200 ${className}`}>
        <div className="flex items-center">
          <ExclamationTriangleIcon className="h-5 w-5 text-error-600 mr-2" />
          <span className="text-error-800">{error}</span>
        </div>
        <button 
          onClick={() => setError(null)}
          className="mt-2 text-sm text-error-600 hover:text-error-800"
        >
          Dismiss
        </button>
        <button
          onClick={handleRetry}
          className="mt-2 ml-3 text-sm text-primary-600 hover:text-primary-800"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!stationInfo) {
    return (
      <div className={`card ${className}`}>
        <div className="text-center">
          <ExclamationTriangleIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">Station Not Found</h3>
          <p className="text-gray-600">Unable to load station information.</p>
        </div>
      </div>
    );
  }

  return (
    <StationThemeProvider stationType={stationInfo?.type}>
    <div className={`space-y-6 ${className}`}>
      {/* Live region for audio/visual feedback */}
      <div ref={liveRegionRef} aria-live="polite" aria-atomic="true" className="sr-only">
        {lastActionMessage}
      </div>
      {/* Station Header */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              Station {stationInfo.id} - {stationInfo.name}
            </h2>
            <p className="text-gray-600">
              Line {stationInfo.lineNumber} • {stationInfo.type}
            </p>
          </div>
          <div className="flex items-center space-x-2">
            <div className={`px-3 py-1 rounded-full text-sm font-medium ${
              stationInfo.isActive 
                ? 'bg-success-100 text-success-800' 
                : 'bg-gray-100 text-gray-800'
            }`}>
              {stationInfo.isActive ? 'Active' : 'Inactive'}
            </div>
          </div>
        </div>
        {/* Station-specific guidance */}
        <div className="mt-4">
          <StationHelpPanel stationType={(stationInfo?.type as any) || 'ASSEMBLY_EL'} />
        </div>
      </div>

      {/* Current Panel Status */}
      {currentPanel && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Current Panel</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-600">Barcode</p>
              <p className="font-mono text-lg">{currentPanel.barcode}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Panel Type</p>
              <p className="text-lg">{currentPanel.panelType} - {currentPanel.powerRating}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Manufacturing Order</p>
              <p className="text-lg">{currentPanel.manufacturingOrder}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Status</p>
              <p className="text-lg">{currentPanel.status}</p>
            </div>
          </div>
        </div>
      )}

      {/* Queue Overview */}
      {queueStatus && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-2">Queue Status</h3>
          <div className="grid grid-cols-2 gap-4 text-sm text-gray-700">
            <div>Pending: <span className="font-semibold">{queueStatus.pending.length}</span></div>
            <div>In Progress: <span className="font-semibold">{queueStatus.inProgress.length}</span></div>
          </div>
        </div>
      )}

      {/* Workflow Progress */}
      {workflowState && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Workflow Progress</h3>
          <div className="mb-4">
            <div className="flex justify-between text-sm text-gray-600 mb-2">
              {(() => {
                const total = workflowState.totalSteps || workflowState.steps?.length || 0;
                const currentIndex = Math.min(Math.max((workflowState.currentStep ?? 0), 0), Math.max(total - 1, 0));
                const completed = total > 0 ? Math.round((currentIndex / total) * 100) : 0;
                return (
                  <>
                    <span>Step {total > 0 ? currentIndex + 1 : 0} of {total}</span>
                    <span>{completed}% Complete</span>
                  </>
                );
              })()}
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              {(() => {
                const total = workflowState.totalSteps || workflowState.steps?.length || 0;
                const currentIndex = Math.min(Math.max((workflowState.currentStep ?? 0), 0), Math.max(total - 1, 0));
                const pct = total > 0 ? (currentIndex / total) * 100 : 0;
                return (
                  <div 
                    className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                );
              })()}
            </div>
          </div>
          
          {currentStep && (
            <div className="border rounded-lg p-4 bg-gray-50">
              <h4 className="font-medium text-gray-900 mb-2">{currentStep.name}</h4>
              <p className="text-gray-600 mb-4">{currentStep.description}</p>

              {/* Step-specific operator guidance for Glass Placement */}
              {currentStep.name === 'Glass Placement' && (
                <div className="mb-4 p-3 rounded-md bg-primary-50 border border-primary-200">
                  <p className="text-primary-800 font-medium">Operator Guidance</p>
                  <ul className="list-disc ml-5 text-primary-900 text-sm mt-1 space-y-1">
                    <li>Place glass with smooth side down on alignment guides</li>
                    <li>Ensure edges are within guide boundaries</li>
                    <li>Verify surface is clean (no debris or bubbles)</li>
                  </ul>
                </div>
              )}

              {/* Step-specific operator guidance for Barcode Application */}
              {currentStep.name === 'Barcode Application' && (
                <div className="mb-4 p-3 rounded-md bg-primary-50 border border-primary-200">
                  <p className="text-primary-800 font-medium">Operator Guidance</p>
                  <ul className="list-disc ml-5 text-primary-900 text-sm mt-1 space-y-1">
                    <li>Apply barcode label firmly to the designated area</li>
                    <li>Ensure full adhesion with no peeling edges</li>
                    <li>Scan the barcode to verify readability</li>
                  </ul>
                </div>
              )}
              
              {inspectionCriteria.length > 0 && (
                <div className="space-y-2">
                  <h5 className="font-medium text-gray-900">Inspection Criteria:</h5>
                  {inspectionCriteria.map((criteria) => (
                    <div key={criteria.id} className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id={criteria.id}
                        className="rounded border-gray-300"
                      />
                      <label htmlFor={criteria.id} className="text-sm text-gray-700">
                        {criteria.name} {criteria.isRequired && <span className="text-error-500">*</span>}
                      </label>
                    </div>
                  ))}
                </div>
              )}

              {/* Result selection */}
              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="flex items-center space-x-3">
                  <label className="text-sm font-medium text-gray-900">Result</label>
                  <button
                    type="button"
                    onClick={() => setInspectionResult('PASS')}
                    className={`px-3 py-1 rounded border text-sm ${inspectionResult === 'PASS' ? 'bg-green-600 text-white border-green-600' : 'bg-white text-gray-700 border-gray-300'}`}
                    disabled={isProcessing}
                  >
                    PASS
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectionResult('FAIL')}
                    className={`px-3 py-1 rounded border text-sm ${inspectionResult === 'FAIL' ? 'bg-red-600 text-white border-red-600' : 'bg-white text-gray-700 border-gray-300'}`}
                    disabled={isProcessing}
                  >
                    FAIL
                  </button>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-900 mb-1">Notes (optional)</label>
                  <textarea
                    className="w-full rounded border border-gray-300 p-2 text-sm"
                    rows={2}
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder={inspectionResult === 'FAIL' ? 'Add failure reason...' : 'Notes'}
                    disabled={isProcessing}
                  />
                </div>
              </div>

              {stationCriteria && (
                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h5 className="font-medium text-gray-900 mb-2">Pass Criteria</h5>
                    <ul className="list-disc ml-5 space-y-1">
                      {stationCriteria.criteria.pass.map(item => (
                        <li key={item.id} className="text-sm text-gray-700">
                          {item.label}
                          {item.lineSpecific ? <span className="ml-2 text-xs text-gray-500">(Line-specific)</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h5 className="font-medium text-gray-900 mb-2">Fail Criteria</h5>
                    <ul className="list-disc ml-5 space-y-1">
                      {stationCriteria.criteria.fail.map(item => (
                        <li key={item.id} className="text-sm text-gray-700">
                          {item.label}
                          {item.notesRequired ? <span className="ml-2 text-xs text-error-600">(Notes required)</span> : null}
                          {item.lineSpecific ? <span className="ml-2 text-xs text-gray-500">(Line-specific)</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {stationCriteria?.notApplicable && (
                <div className="mt-6">
                  <h5 className="font-medium text-gray-900 mb-2">Not Applicable for this Line</h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-600">
                    <div>
                      <p className="font-medium mb-1">Pass (N/A)</p>
                      <ul className="list-disc ml-5 space-y-1">
                        {stationCriteria.notApplicable.pass.map(item => (
                          <li key={item.id}>{item.label}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-medium mb-1">Fail (N/A)</p>
                      <ul className="list-disc ml-5 space-y-1">
                        {stationCriteria.notApplicable.fail.map(item => (
                          <li key={item.id}>{item.label}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Barcode Scanner */}
      {workflowStatus === 'idle' && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Scan Panel Barcode</h3>
          <BarcodeScanIntegration
            onPanelResolved={async (panel) => {
              await handleScanSuccess(panel.barcode);
            }}
            onError={(msg) => handleScanError(msg)}
            allowBatch={true}
          />
        </div>
      )}

      {/* Workflow Actions */}
      {currentPanel && (workflowStatus === 'inspecting' || workflowStatus === 'scanning') && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            {workflowStatus === 'inspecting' ? 'Inspection Actions' : 'Panel Actions'}
          </h3>
          <div className="flex flex-wrap gap-3">
            {/* Show workflow step actions when inspecting */}
            {workflowStatus === 'inspecting' && currentStep && (
              <>
                {/* Dedicated confirm button for Glass Placement step */}
                {currentStep.name === 'Glass Placement' && (
                  <button
                    onClick={completeCurrentStep}
                    disabled={isProcessing}
                    className="touch-button btn-primary px-8 py-5 text-lg min-w-[220px] focus:outline-4 focus:outline-offset-2"
                  >
                    {isProcessing ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <>
                        <CheckCircleIcon className="h-5 w-5 mr-2" />
                        Confirm Glass Placement
                      </>
                    )}
                  </button>
                )}

                {/* Dedicated confirm button for Barcode Application step */}
                {currentStep.name === 'Barcode Application' && (
                  <button
                    onClick={completeCurrentStep}
                    disabled={isProcessing}
                    className="touch-button btn-primary px-8 py-5 text-lg min-w-[220px] focus:outline-4 focus:outline-offset-2"
                  >
                    {isProcessing ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <>
                        <CheckCircleIcon className="h-5 w-5 mr-2" />
                        Confirm Barcode Application
                      </>
                    )}
                  </button>
                )}

                {/* Generic complete step button */}
                <button
                  onClick={completeCurrentStep}
                  disabled={isProcessing}
                  className="touch-button btn-primary px-8 py-5 text-lg min-w-[220px] focus:outline-4 focus:outline-offset-2"
                >
                  {isProcessing ? (
                    <LoadingSpinner size="sm" />
                  ) : (
                    <>
                      <CheckCircleIcon className="h-5 w-5 mr-2" />
                      Complete Step
                    </>
                  )}
                </button>
              </>
            )}

            {/* Clear panel button - always available when there's a current panel */}
            <button
              onClick={clearCurrentPanel}
              disabled={isProcessing}
              className="touch-button btn-secondary px-8 py-5 text-lg min-w-[200px] focus:outline-4 focus:outline-offset-2"
            >
              <XCircleIcon className="h-5 w-5 mr-2" />
              Clear Panel
            </button>
          </div>
        </div>
      )}

      {/* Workflow Completed */}
      {workflowStatus === 'completed' && (
        <div className="card bg-success-50 border-success-200">
          <div className="flex items-center">
            <CheckCircleIcon className="h-8 w-8 text-success-600 mr-3" />
            <div>
              <h3 className="text-lg font-medium text-success-900">Workflow Completed</h3>
              <p className="text-success-700">Panel has been successfully processed through all workflow steps.</p>
            </div>
          </div>
          <button
            onClick={clearCurrentPanel}
            className="mt-4 touch-button btn-primary"
          >
            Process Next Panel
          </button>
        </div>
      )}
    </div>
    </StationThemeProvider>
  );
}
