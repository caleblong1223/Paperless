import { useState, useEffect, useCallback, useRef, useReducer, lazy, Suspense } from 'react';
import { flushSync } from 'react-dom';
import { useParams } from 'react-router-dom';
import { 
  CheckCircleIcon, 
  XCircleIcon, 
  ExclamationTriangleIcon,
  CloudIcon,
  WifiIcon,
  NoSymbolIcon
} from '@heroicons/react/24/outline';
import stationWorkflowService, { StationWorkflowError } from '../services/stationWorkflowService';
import type { 
  StationInfo, 
  PanelInfo, 
  WorkflowState, 
  WorkflowStep, 
  InspectionCriteria,
  StationCriteriaResponse
} from '../services/stationWorkflowService';
import LoadingSpinner from './ui/LoadingSpinner';
import { StationThemeProvider } from '../contexts/StationThemeContext';
import { useAnalytics } from '../hooks/useAnalytics';
import BarcodeDisplay from './ui/BarcodeDisplay';
import { offlineInspectionService } from '../services/offlineInspectionService';
import PanelHistoryModal from './barcode/PanelHistoryModal';
import { ClockIcon } from '@heroicons/react/24/outline';
import { getDisplayValue } from '../utils/panelTypeMapping';
import { normalizePanelTypeToFamily, getSpecKeyForPanelType } from '../utils/panelTypeRules';
import LineSelection, { useLineSelection } from './LineSelection';
import { getApiBaseUrl } from '../utils/getApiBaseUrl';

// Lazy-load scanner UI to avoid pulling heavy camera/OCR code
// into the initial StationWorkflow bundle.
const BarcodeScanIntegration = lazy(() => import('./BarcodeScanIntegration'));

// Debug logging - enabled for history debugging
const DEBUG = import.meta.env.DEV; // Enable debug logging for history feature
const debugLog = (...args: any[]) => { if (DEBUG) console.log(...args); };
const apiBaseUrl = getApiBaseUrl();

// Format panel type for display (e.g., "200WT" -> "200W", "220M6" -> "220W M6")

const formatPanelType = (panelType: string | null | undefined): string => {
  if (!panelType) return 'Unknown';
  // Convert internal value to display value (200WT -> 200W, 220M6 -> 220W M6, etc.)
  return getDisplayValue(panelType);
};

// Format power rating for display (e.g., "300.00" -> "300W", 300 -> "300W")
const formatPowerRating = (powerRating: string | number | null | undefined): string => {
  if (powerRating === null || powerRating === undefined) return '';
  const numValue = typeof powerRating === 'string' ? parseFloat(powerRating) : powerRating;
  if (isNaN(numValue)) return '';
  // Round to whole number and add W suffix
  return `${Math.round(numValue)}W`;
};

interface StationWorkflowProps {
  stationId?: number;
  className?: string;
}

export default function StationWorkflow({ stationId: propStationId, className = '' }: StationWorkflowProps) {
  const { stationId: paramStationId } = useParams<{ stationId: string }>();
  
  // Use prop stationId or URL param, fallback to user's primary station
  const currentStationId = propStationId || (paramStationId ? parseInt(paramStationId) : null);
  
  const [stationInfo, setStationInfo] = useState<StationInfo | null>(null);
  const [currentPanel, setCurrentPanel] = useState<PanelInfo | null>(null);
  const [workflowState, setWorkflowState] = useState<WorkflowState | null>(null);
  const [currentStep, setCurrentStep] = useState<WorkflowStep | null>(null);
  const [inspectionCriteria, setInspectionCriteria] = useState<InspectionCriteria[]>([]);
  const [inspectionResult, setInspectionResult] = useState<'PASS' | 'FAIL'>('PASS');
  const [inspectionNotes, setInspectionNotes] = useState<string>('');
  const [panelWattage, setPanelWattage] = useState<string>(''); // For Station 4 performance testing
  const [stationCriteria, setStationCriteria] = useState<StationCriteriaResponse | null>(null);
  
  // Default notes for each station (fallback if API doesn't return them)
  const defaultStationNotes: Record<number, string[]> = {
    1: [
      'SCAN EYES IN GRID PATTERN: chips, cracks, debris, loose strings, cell spacing/touching, polarity, insulation, nubs trimmed, busbars soldered',
      'Barcode verified',
      'EVA aligned and rough side towards cells',
      'Backsheet aligned and air side up (if there\'s writing, can you "read" it)',
      'Mirror examination (NA Line 2)',
      'EL/Picture (look for cracks, dead cells, touching cells, loose strings, debris)'
    ],
    2: [
      'Barcode verified',
      'Panel trimmed',
      'SCAN EYES IN GRID PATTERN: chips, cracks, debris, loose strings, cell spacing/touching, polarity, insulation, nubs trimmed, busbars soldered. Any station can fail a panel and send it to QAQC for investigation',
      'Caulk applied',
      'Successful framing with no gaps at edges'
    ],
    3: [
      'SCAN EYES IN GRID PATTERN: chips, cracks, debris, loose strings, cell spacing/touching, polarity, insulation, nubs trimmed, busbars soldered. Any station can fail a panel and send it to QAQC for investigation',
      'Jbox successfully caulked, placed, soldered',
      'Potting gel applied (if applicable) and covering diodes'
    ],
    4: [
      'SCAN EYES IN GRID PATTERN: chips, cracks, debris, loose strings, cell spacing/touching, polarity, insulation, nubs trimmed, busbars soldered. Any station can fail a panel and send it to QAQC for investigation',
      'Wattage on sunlight simulator test within range',
      'Electrical safety testing (HiPOT, Insulation, Continuity)',
      'EL (look for cracks, dead cells, touching cells, loose strings, debris)'
    ]
  };
  
  // Get notes to display (from API or fallback to defaults)
  const displayNotes = stationCriteria?.notes && stationCriteria.notes.length > 0 
    ? stationCriteria.notes 
    : (currentStationId ? defaultStationNotes[currentStationId] || [] : []);
  const [selectedCommonFailChecklist, setSelectedCommonFailChecklist] = useState<Set<string>>(new Set());
  const [failureType, setFailureType] = useState<string>(''); // 'investigate_framed', 'investigate_unframed', 'rework'
  const [jboxOption, setJboxOption] = useState<string>(''); // 'jboxed', 'not_jboxed'
  const [gridLocation, setGridLocation] = useState<string>('');
  
  // Station 1 specific repair checklist
  const STATION_1_REPAIR_CHECKLIST = [
    'Crack or chip',
    'Dead Cell',
    'Cells touching',
    'Cell on Cell (try to remove)',
    'Chip bridging cells (try to remove)',
    'String crossing string',
    'Strings misaligned',
    'Insulation not isolating busbars',
    'String/ribbon not welded to busbars',
    'Metal debris (try to remove)',
    'Other debris (ex, tabber belt or glove), try to remove',
    'Scratch',
    'EL test failure',
    'Busbars touching cells',
    'Other'
  ];
  
  // Common failure checklist - applies to stations 2, 3, 4 when FAIL is selected
  const COMMON_FAIL_CHECKLIST = [
    'String crossing string',
    'Strings misaligned (judgement call)',
    'Cells touching',
    'Cell on Cell',
    'Insulation not isolating busbars',
    'String/ribbon not welded to busbars',
    'Metal debris',
    'Other debris (ex, tabber belt or glove)',
    'Crack or chip',
    'Chip bridging cells',
    'Scratch',
    'Testing failures (EL/HiPOT/Sim)',
    'Broken panel',
    'Bubbles',
    'Busbars touching cells',
    'Frame or Jbox rework',
    'Other'
  ];
  
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistoryPopup, setShowHistoryPopup] = useState(false);
  const [panelHasRelevantHistory, setPanelHasRelevantHistory] = useState(false);
  const [workflowStatus, setWorkflowStatus] = useState<'idle' | 'scanning' | 'inspecting' | 'completed'>('idle');
  
  // Line selection - persistent per inspector and station
  const [lineSelection, setLineSelection] = useLineSelection(currentStationId || 1);
  
  // Offline sync status
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncErrorSummary, setSyncErrorSummary] = useState<string | null>(null);
  
  // Use reducer for queue status to ensure synchronous updates
  const [queueStatus, dispatchQueueUpdate] = useReducer(
    (_state: any, action: any) => {
      debugLog('🔄 [REDUCER] Updating queue state:', action);
      return action; // Always replace with new state
    },
    null
  );
  const [queueUpdateKey, setQueueUpdateKey] = useState(0); // Force re-render trigger
  const [lastActionMessage, setLastActionMessage] = useState<string | null>(null);
  const liveRegionRef = useRef<HTMLDivElement | null>(null);
  const completedCountRef = useRef<HTMLDivElement | null>(null);
  const failedCountRef = useRef<HTMLDivElement | null>(null);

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

  const { track } = useAnalytics(currentStationId || 1);

  // Track online/offline status and pending sync count
  useEffect(() => {
    const updateSyncIndicators = () => {
      const status = offlineInspectionService.getStatus();
      setPendingSyncCount(status.pending);

      const failedInspections = offlineInspectionService.getFailedInspections();
      if (failedInspections.length > 0) {
        const latestFailure = failedInspections
          .slice()
          .sort((a, b) => new Date(b.lastAttempt || b.timestamp).getTime() - new Date(a.lastAttempt || a.timestamp).getTime())[0];
        const failureReason = latestFailure.errorMessage || 'Max retries reached';
        setSyncErrorSummary(`${latestFailure.panelBarcode}: ${failureReason}`);
      } else {
        setSyncErrorSummary(null);
      }
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    // Subscribe to offline inspection service status
    const unsubscribe = offlineInspectionService.subscribe(() => {
      updateSyncIndicators();
    });
    
    // Initial status check
    updateSyncIndicators();
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribe();
    };
  }, []);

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
          setCurrentStep(null);
          setWorkflowStatus('scanning');
        } else {
          setCurrentStep(null);
          setWorkflowStatus('idle');
        }
      } else {
        setCurrentStep(null);
        setWorkflowStatus('idle');
      }
    } catch (err) {
      setError(err instanceof StationWorkflowError ? err.message : 'Failed to load station information');
    } finally {
      setIsLoading(false);
    }
  }, [currentStationId]);

  const loadQueue = useCallback(async () => {
    if (!currentStationId) return;
    try {
      // Use lineSelection (user's selected line) instead of stationInfo.lineNumber
      // This allows users to switch between lines and see different queue data
      const line = lineSelection || (stationInfo?.lineNumber === 2 ? 'LINE_2' : 'LINE_1');
      const status = await stationWorkflowService.getStationQueue(currentStationId, line);
      
      // Force new object creation to ensure React detects the change
      const next = { 
        pending: [...(status.pending || [])],
        inProgress: [...(status.inProgress || [])],
        completed: status.completed || 0,
        failed: status.failed || 0,
        _timestamp: Date.now()
      };
      
      // Use flushSync to force immediate rendering (helps in production)
      flushSync(() => {
        dispatchQueueUpdate(next);
        setQueueUpdateKey(prev => prev + 1);
      });
      
      // Manual DOM update as workaround for dev server rendering issues
      // NOTE: In Vite dev mode, text content may not visually update without console open
      // This is a known dev-only issue and does NOT affect production builds
      setTimeout(() => {
        if (completedCountRef.current) {
          completedCountRef.current.textContent = String(next.completed || 0);
        }
        if (failedCountRef.current) {
          failedCountRef.current.textContent = String(next.failed || 0);
        }
      }, 0);
    } catch (e) {
      // ignore queue load errors
    }
  }, [currentStationId, stationInfo, lineSelection]);

  // Load station-level criteria (pass/fail lists with line-specific differences)
  useEffect(() => {
    const loadStationCriteria = async () => {
      if (!currentStationId) return;
      try {
        // Use lineSelection (user's selected line) instead of stationInfo.lineNumber
        const line = lineSelection;
        const criteria = await stationWorkflowService.getStationCriteria(currentStationId, line);
        setStationCriteria(criteria);
      } catch (err) {
        debugLog('Failed to load station criteria:', err);
      }
    };
    loadStationCriteria();
  }, [currentStationId, lineSelection]);

  // Load queue status on mount and when station or line selection changes
  useEffect(() => {
    loadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStationId, lineSelection]); // Re-run when station or line selection changes

  // Auto-refresh queue status every 3 seconds for near-real-time updates
  // Note: In production, this should be replaced with WebSocket/SSE for true real-time updates
  useEffect(() => {
    if (!currentStationId) return;
    const interval = setInterval(() => loadQueue(), 3000); // 3 second polling
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStationId, lineSelection]); // Reset interval when station or line selection changes

  // Load inspection criteria for current step
  const loadInspectionCriteria = useCallback(async (stepId: number) => {
    try {
      const line = stationInfo?.lineNumber === 2 ? 'LINE_2' : 'LINE_1';
      const criteria = await stationWorkflowService.getInspectionCriteria(stepId, line);
      setInspectionCriteria(criteria);
    } catch (err) {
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
      
      debugLog('🔍 Starting barcode scan:', barcode, 'Station:', currentStationId, 'Line:', lineSelection);
      
      // Check if offline BEFORE attempting scan
      const isCurrentlyOffline = !navigator.onLine;
      
      if (isCurrentlyOffline) {
        // Offline mode: Allow scan with "verify later" message
        debugLog('📴 Device is offline - allowing scan with deferred verification');
        
        // Show friendly offline message
        setError(null);
        const verifyLaterMessage = '📴 Working offline - we\'ll verify the sequence when connection is restored';
        setLastActionMessage(verifyLaterMessage);
        playTone('success'); // Success tone since we're allowing the operation
        
        // Create local panel info object for offline operation
        // Extract basic info from barcode if possible
        const offlinePanelInfo: PanelInfo = {
          id: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
          barcode: barcode,
          panelType: 'Unknown', // Will be determined when synced
          powerRating: '',
          status: 'SCANNED',
          manufacturingOrder: '',
          lineNumber: stationInfo?.lineNumber || 1,
          stationNumber: currentStationId,
          scannedAt: new Date().toISOString(),
        };
        
        setCurrentPanel(offlinePanelInfo);
        setPanelWattage(''); // Clear previous wattage
        setWorkflowStatus('scanning');
        
        // Skip history check when offline - we can't query server
        setPanelHasRelevantHistory(false);
        
        // Load workflow steps for this station type
        if (stationInfo) {
          debugLog('📋 Loading workflow steps for station type:', stationInfo.type);
          const steps = await stationWorkflowService.getWorkflowSteps(stationInfo.type);
          debugLog('✅ Workflow steps loaded:', steps.length, 'steps');
          const newWorkflowState: WorkflowState = {
            currentStep: 0,
            totalSteps: steps.length,
            steps,
            isCompleted: false,
            canProceed: true,
            nextAction: 'Begin inspection workflow (offline)'
          };
          setWorkflowState(newWorkflowState);
          
          // Start with first step
          if (steps.length > 0) {
            debugLog('🚀 Starting first step:', steps[0].name);
            setCurrentStep(steps[0]);
            await loadInspectionCriteria(steps[0].id);
            setWorkflowStatus('inspecting');
            debugLog('✅ Workflow started successfully (offline mode)');
          }
        } else {
          setError('Station information not available');
        }
        
        setIsProcessing(false);
        return; // Exit early, don't make server request
      }
      
      // Online mode: Continue with normal server request
      let panelInfo = await stationWorkflowService.processBarcodeScan(currentStationId, barcode, lineSelection);

      // If this panel was already inspected at this station, let operator decide whether to clear and re-inspect.
      if (panelInfo.rescan) {
        const shouldClearPreviousInspection = window.confirm(
          '⚠️ This panel has already been inspected.\n\nDo you want to clear the previous inspection and inspect again?\n\nOK = Clear previous inspection and inspect again\nCancel = Continue without clearing'
        );

        if (shouldClearPreviousInspection) {
          await stationWorkflowService.clearPreviousInspection(currentStationId, barcode, lineSelection);
          panelInfo = await stationWorkflowService.processBarcodeScan(currentStationId, barcode, lineSelection);
          setLastActionMessage('Previous inspection cleared. Please inspect the panel again.');
        } else {
          setLastActionMessage('Panel was already inspected. Continuing without clearing previous inspection.');
        }
      }
      
      setCurrentPanel(panelInfo);
      setPanelWattage(''); // Clear previous wattage
      setWorkflowStatus('scanning');
      
      // Check for relevant panel history (failures, comments, repairs)
      // Do this check AFTER setting currentPanel so the modal has the barcode
      try {
        const token = localStorage.getItem('auth_tokens');
        const authTokens = token ? JSON.parse(token) : null;
        const accessToken = authTokens?.accessToken || localStorage.getItem('token');
        
        debugLog('🔍 Checking panel history for:', barcode, 'at station:', currentStationId);
        const historyResponse = await fetch(`${apiBaseUrl}/api/v1/stations/${currentStationId}/panel-history/${encodeURIComponent(barcode)}`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        });
        
        if (historyResponse.ok) {
          const historyData = await historyResponse.json();
          console.log('[HISTORY CHECK] Response:', {
            success: historyData.success,
            hasRelevantHistory: historyData.data?.hasRelevantHistory,
            historyCount: historyData.data?.history?.length || 0,
            history: historyData.data?.history
          });
          debugLog('📜 History check response:', {
            success: historyData.success,
            hasRelevantHistory: historyData.data?.hasRelevantHistory,
            historyCount: historyData.data?.history?.length || 0,
            fullData: historyData.data
          });
          
          if (historyData.success && historyData.data?.hasRelevantHistory === true) {
            console.log('[HISTORY CHECK] ✅ Panel has relevant history, showing indicator badge');
            debugLog('✅ Panel has relevant history, showing indicator badge');
            setPanelHasRelevantHistory(true);
            // Don't auto-open modal - just show the indicator badge
            // User can click "View History" button if they want to see details
          } else {
            console.log('[HISTORY CHECK] ℹ️ No relevant history found', {
              success: historyData.success,
              hasRelevantHistory: historyData.data?.hasRelevantHistory,
              historyCount: historyData.data?.history?.length || 0
            });
            debugLog('ℹ️ No relevant history found', {
              success: historyData.success,
              hasRelevantHistory: historyData.data?.hasRelevantHistory,
              historyCount: historyData.data?.history?.length || 0
            });
            setPanelHasRelevantHistory(false);
          }
        } else {
          // Log non-OK responses but don't block
          const errorData = await historyResponse.json().catch(() => ({}));
          console.warn('Failed to check panel history:', historyResponse.status, errorData);
          debugLog('❌ History check failed:', historyResponse.status, errorData);
          setPanelHasRelevantHistory(false);
        }
      } catch (historyError: any) {
        console.warn('Failed to check panel history:', historyError);
        debugLog('❌ History check error:', historyError);
        // Don't block the scan if history check fails
        setPanelHasRelevantHistory(false);
      }
      
      // Load workflow steps for this station type
      if (stationInfo) {
        debugLog('📋 Loading workflow steps for station type:', stationInfo.type);
        const steps = await stationWorkflowService.getWorkflowSteps(stationInfo.type);
        debugLog('✅ Workflow steps loaded:', steps.length, 'steps');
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
          debugLog('🚀 Starting first step:', steps[0].name);
          setCurrentStep(steps[0]);
          await loadInspectionCriteria(steps[0].id);
          setWorkflowStatus('inspecting');
          debugLog('✅ Workflow started successfully');
        }
      } else {
        setError('Station information not available');
      }
    } catch (err) {
      debugLog('❌ Failed to process barcode scan:', err);
      const errorMessage = err instanceof StationWorkflowError ? err.message : 'Failed to process barcode scan';
      const errorCode = err instanceof StationWorkflowError ? err.code : '';
      const errorDetails = (err instanceof StationWorkflowError && err.details) ? err.details : (err as any)?.data?.details || {};

      debugLog('🔍 Error details:', { errorMessage, errorCode, errorDetails });

      // Special handling for line validation errors - these should NOT allow offline processing
      if (errorCode === 'LINE_ASSIGNMENT_MISMATCH') {
        debugLog('🚫 Line validation error - blocking scan completely');
        setError(errorMessage);
        setIsProcessing(false);
        playTone('error');
        return; // Exit early, don't allow offline processing
      }

      // Check if we're offline - treat network errors as offline case
      const isCurrentlyOffline = !navigator.onLine;
      const isNetworkError = errorMessage.includes('fetch') || errorMessage.includes('network') || errorMessage.includes('Failed to fetch');

      if (isCurrentlyOffline || isNetworkError) {
        // Network error or offline detected - treat as offline case with "verify later"
        debugLog('📴 Network error detected - switching to offline mode');

        setError(null);
        const verifyLaterMessage = '📴 Connection lost - we\'ll verify the sequence when connection is restored';
        setLastActionMessage(verifyLaterMessage);
        playTone('success'); // Success tone since we're allowing the operation
        
        // Create local panel info object for offline operation
        const offlinePanelInfo: PanelInfo = {
          id: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
          barcode: barcode,
          panelType: 'Unknown',
          powerRating: '',
          status: 'SCANNED',
          manufacturingOrder: '',
          lineNumber: stationInfo?.lineNumber || 1,
          stationNumber: currentStationId,
          scannedAt: new Date().toISOString(),
        };
        
        setCurrentPanel(offlinePanelInfo);
        setPanelWattage('');
        setWorkflowStatus('scanning');
        setPanelHasRelevantHistory(false);
        
        // Load workflow steps for offline operation
        if (stationInfo) {
          const steps = await stationWorkflowService.getWorkflowSteps(stationInfo.type);
          const newWorkflowState: WorkflowState = {
            currentStep: 0,
            totalSteps: steps.length,
            steps,
            isCompleted: false,
            canProceed: true,
            nextAction: 'Begin inspection workflow (offline)'
          };
          setWorkflowState(newWorkflowState);
          
          if (steps.length > 0) {
            setCurrentStep(steps[0]);
            await loadInspectionCriteria(steps[0].id);
            setWorkflowStatus('inspecting');
          }
        }
        
        setIsProcessing(false);
        return; // Exit early
      }
      
      // Check for new panel at wrong station
      if (errorCode === 'INVALID_STATION_FOR_NEW_PANEL' || errorMessage.includes('New panels can only be created at Station 1')) {
        const message = errorDetails.message || 'This barcode has not been scanned yet. New panels must start at Station 1.';
        alert(`⚠️ INVALID SCAN\n\n${message}`);
        setError('New panels must start at Station 1');
        playTone('error');
        vibrate([100, 50, 100]);
        return;
      }
      
      // Check for missing previous station inspection (only when online)
      if (errorCode === 'MISSING_PREVIOUS_INSPECTION' || errorMessage.includes('not been inspected at previous station')) {
        const previousStation = errorDetails.previousStation || (currentStationId - 1);
        const message = errorDetails.message || `This panel must be inspected at Station ${previousStation} before proceeding to Station ${currentStationId}.`;
        alert(`⚠️ WORKFLOW VIOLATION\n\n${message}\n\nPlease scan this panel at Station ${previousStation} first.`);
        setError(`Panel must be inspected at Station ${previousStation} first`);
        playTone('error');
        vibrate([100, 50, 100]);
        return;
      }
      
      // Show user-friendly error message
      // Check for duplicate barcode by error code or message
      if (errorMessage.includes('already exists') || errorMessage.includes('duplicate') || errorCode === 'DUPLICATE_BARCODE' || errorMessage.includes('409')) {
        // Dialog: Continue with existing panel or cancel
        const continueChoice = confirm(`⚠️ Duplicate Panel Detected\n\nBarcode: ${barcode}\n\nThis panel has already been processed.\n\n✅ OK = CONTINUE with existing panel (re-inspect)\n❌ Cancel = Cancel scan and return to waiting`);
        
        if (continueChoice) {
          // User chose to CONTINUE with existing panel
          setIsProcessing(true);
          setError(null);
          try {
            debugLog('🔄 Fetching existing panel:', barcode);
            const response = await fetch(`${apiBaseUrl}/api/v1/stations/${currentStationId}/scan/existing/${barcode}`, {
              method: 'GET',
              headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
              }
            });

            if (response.ok) {
              const data = await response.json();
              debugLog('✅ Existing panel fetched:', data.data);
              
              // Set panel
              setCurrentPanel(data.data);
              setPanelWattage(''); // Clear wattage for new inspection
              setWorkflowStatus('scanning');
              
              // Load workflow steps for this station type (same as normal scan)
              if (stationInfo) {
                debugLog('📋 Loading workflow steps for station type:', stationInfo.type);
                const steps = await stationWorkflowService.getWorkflowSteps(stationInfo.type);
                debugLog('✅ Workflow steps loaded:', steps.length, 'steps');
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
                  debugLog('🚀 Starting first step:', steps[0].name);
                  setCurrentStep(steps[0]);
                  await loadInspectionCriteria(steps[0].id);
                  setWorkflowStatus('inspecting');
                  debugLog('✅ Workflow started successfully');
                }
              } else {
                setError('Station information not available');
              }
              
              // Reload queue status only (don't overwrite workflow state we just created)
              if (currentStationId) {
                const queueInfo = await stationWorkflowService.getStationQueue(currentStationId);
                dispatchQueueUpdate(queueInfo);
              }
            } else {
              const fetchError = await response.json();
              alert(`❌ Failed to Load Panel\n\n${fetchError.error || 'Failed to fetch existing panel'}\n\nPlease contact your supervisor.`);
              setError('Failed to fetch existing panel');
            }
          } catch (fetchErr) {
            alert('❌ Failed to Load Panel\n\nFailed to connect to the server.\n\nPlease contact your supervisor.');
            setError('Failed to fetch existing panel');
          } finally {
            setIsProcessing(false);
          }
        } else {
          // User chose to CANCEL - just clear error and return to scanning state
          setError(null);
          setIsProcessing(false);
          // Return to idle/scanning state - ready for next scan
        }
      } else if (errorMessage.includes('Invalid barcode') || errorMessage.includes('invalid format')) {
        alert(`❌ Invalid Barcode Format\n\nBarcode ${barcode} does not match the expected format.\n\nExpected format: CRSYYFBPP#### (4-6 alphanumeric sequence)\nExamples: CRS25BT144A00224, CRS25WT3600001, CRS25BW1440016`);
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

  // Complete current workflow step
  const completeCurrentStep = useCallback(async () => {
    debugLog('[SUBMIT] completeCurrentStep called', { currentStationId, currentStep, currentPanel, inspectionResult });
    
    if (!currentStationId) {
      return;
    }
    
    if (!currentPanel) {
      setError('No panel scanned');
      return;
    }
    
    if (!inspectionResult) {
      setError('Please select PASS or FAIL');
      return;
    }
    
    try {
      track('step_complete_clicked', { stepId: currentStep?.id, stepName: currentStep?.name });
      setIsProcessing(true);
      setError(null);

      // Station 4 PASS flow: Validate wattage is entered and within acceptable range for panel type.
      // FAIL flow should not block on wattage range/value.
      if (currentStationId === 4 && inspectionResult === 'PASS') {
        if (!panelWattage || parseFloat(panelWattage) <= 0) {
          setError('Panel wattage is required for Station 4');
          setIsProcessing(false);
          return;
        }

        // Validate wattage against panel type acceptable range
        if (currentPanel?.panelType) {
          const wattageRanges: Record<string, { min: number; max: number }> = {
            '200WT': { min: 195, max: 206 },
            '220WT': { min: 214, max: 227 },
            '220M6': { min: 214, max: 227 },
            '330WT': { min: 320, max: 340 },
            '450WT': { min: 439, max: 463.5 },
            '450BT': { min: 439, max: 463.5 }
          };

          const panelFamily = normalizePanelTypeToFamily(currentPanel.panelType) || currentPanel.panelType;
          const panelTypeKey = getSpecKeyForPanelType(currentPanel.panelType) || currentPanel.panelType;
          const wattageRange = wattageRanges[panelTypeKey];
          const wattageValue = parseFloat(panelWattage);

          if (wattageRange) {
            if (wattageValue < wattageRange.min || wattageValue > wattageRange.max) {
              setError(`This is outside the panel spec wattage. Measured ${wattageValue}W, expected ${wattageRange.min}-${wattageRange.max}W for ${panelFamily}.`);
              setIsProcessing(false);
              return;
            }
          }
        }
      }

      // Validate required fields for FAIL results (Station 1 doesn't require Failure Type or JBOX Options)
      if (inspectionResult === 'FAIL' && currentStationId !== 1) {
        if (!failureType) {
          setError('Failure Type is required when marking a panel as FAIL');
          setIsProcessing(false);
          return;
        }
        if (!jboxOption) {
          setError('JBOX Option is required when marking a panel as FAIL');
          setIsProcessing(false);
          return;
        }
      }

      // Note: Failed criteria list is now display-only, no validation needed

      // For Station 4, include wattage in the inspection criteria
      let criteriaToSubmit: InspectionCriteria[] = Array.isArray(inspectionCriteria) ? [...inspectionCriteria] : [];
      // For FAIL results, build comprehensive notes including failure flow data
      let notesToSubmit: string | undefined;
      if (inspectionResult === 'FAIL') {
        const notesParts: string[] = [];
        
        // Add failure type (not for Station 1)
        if (currentStationId !== 1 && failureType) {
          const failureTypeLabels: { [key: string]: string } = {
            'investigate_framed': 'Investigate Framed',
            'investigate_unframed': 'Investigate Unframed',
            'rework': 'Rework'
          };
          notesParts.push(`Failure Type: ${failureTypeLabels[failureType] || failureType}`);
        }
        
        // Add JBOX option (not for Station 1)
        if (currentStationId !== 1 && jboxOption) {
          const jboxLabels: { [key: string]: string } = {
            'jboxed': 'Jboxed',
            'not_jboxed': 'Not Jboxed'
          };
          notesParts.push(`JBOX: ${jboxLabels[jboxOption] || jboxOption}`);
        }
        
        // Add grid location
        if (gridLocation) {
          notesParts.push(`Grid Location: ${gridLocation}`);
        }
        
        // Add selected checklist items - CRITICAL: Always include repair details for Station 1
        if (selectedCommonFailChecklist.size > 0) {
          const detailsLabel = currentStationId === 1 ? 'Repair Details' : 'Failure Details';
          notesParts.push(`${detailsLabel}: ${Array.from(selectedCommonFailChecklist).join(', ')}`);
        }
        
        // Add user notes if provided
        if (inspectionNotes?.trim()) {
          notesParts.push(`Notes: ${inspectionNotes.trim()}`);
        }
        
        // For Station 1 repairs, ensure repair details are always included in notes
        // If no checklist items selected but it's Station 1 FAIL, still include a note
        if (currentStationId === 1 && selectedCommonFailChecklist.size === 0 && notesParts.length === 0) {
          notesParts.push('Repair Details: (No specific details provided)');
        }
        
        // Combine all parts or use default
        notesToSubmit = notesParts.length > 0 ? notesParts.join('\n') : (currentStationId === 1 ? 'Panel marked for repair at Station 1' : 'Panel failed');
        
        // Debug log to verify notes are being built correctly
        debugLog('[SUBMIT] Notes built for Station 1 repair:', {
          stationId: currentStationId,
          notesToSubmit,
          checklistSize: selectedCommonFailChecklist.size,
          checklistItems: Array.from(selectedCommonFailChecklist),
          gridLocation,
          inspectionNotes
        });
      } else {
        notesToSubmit = inspectionNotes?.trim() || undefined;
      }
      
      debugLog('[SUBMIT] Preparing criteria', { stationId: currentStationId, criteriaCount: inspectionCriteria.length, result: inspectionResult });
      
      // If FAIL result, add common failure checklist to the criteria array
      // Note: Station-specific fail criteria list is now display-only
      if (inspectionResult === 'FAIL') {
        const failCriteriaItems: InspectionCriteria[] = [];
        
        // Add common failure checklist items
        if (selectedCommonFailChecklist.size > 0) {
          failCriteriaItems.push(...Array.from(selectedCommonFailChecklist).map(item => ({
            id: `common_fail_${item.toLowerCase().replace(/\s+/g, '_')}`,
            name: item,
            type: 'VISUAL' as const,
            description: `Common failure: ${item}`,
            isRequired: false,
            result: 'FAIL' as const,
            value: 'true' as string,
            passCondition: 'N/A'
          })));
        }
        
        // Add all fail criteria to the criteria array
        if (failCriteriaItems.length > 0) {
          criteriaToSubmit = [
            ...inspectionCriteria,
            ...failCriteriaItems
          ];
        }
      }
      
      if (currentStationId === 4 && panelWattage) {
        // Add wattage to criteria
        criteriaToSubmit = [
          ...criteriaToSubmit,
          {
            id: 'wattage_measured',
            name: 'Wattage (Pmax)',
            type: 'MEASUREMENT' as const,
            description: 'Measured panel wattage',
            isRequired: true,
            value: parseFloat(panelWattage),
            passCondition: 'Within rated tolerance'
          }
        ];
        // Also include in notes for visibility
        notesToSubmit = `Wattage: ${panelWattage}W${notesToSubmit ? '\n' + notesToSubmit : ''}`;
      }

      debugLog('[SUBMIT] Calling submitInspectionResults', { stationId: currentStationId, panelId: currentPanel.id });

      // Determine if this inspection needs sequence verification
      // This is needed when offline at Stations 2, 3, or 4
      const isCurrentlyOffline = !navigator.onLine;
      const needsSequenceVerification = isCurrentlyOffline && currentStationId > 1;
      const previousStationId = currentStationId > 1 ? currentStationId - 1 : undefined;

      let result;
      try {
        result = await stationWorkflowService.submitInspectionResults(
          currentStationId,
          currentPanel.id,
          criteriaToSubmit,
          inspectionResult,
          notesToSubmit,
          currentPanel.barcode, // Pass barcode for offline queueing
          panelWattage ? parseFloat(panelWattage) : undefined, // Pass wattage if available
          needsSequenceVerification, // Pass verification flag
          previousStationId, // Pass previous station ID for verification
          lineSelection // Pass selected line
        );
        debugLog('[SUBMIT] API call successful', result);
        
        // Check if the inspection was queued offline
        if (result.queued) {
          if (needsSequenceVerification) {
            setLastActionMessage('✅ Inspection saved offline - sequence verification will occur when connection is restored');
          } else {
            setLastActionMessage('✅ Inspection saved offline - will sync when connected');
          }
          playTone('success');
        }
      } catch (apiError) {
        throw apiError;
      }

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
        if (currentStep) {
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
        }

        return newState;
      });

      // Complete entire workflow in one go (no stepping through)
      setWorkflowStatus('completed');
      setWorkflowState(null); // Clear workflow state to hide inspection interface
      setCurrentStep(null);
      setInspectionCriteria([]);
      setSelectedCommonFailChecklist(new Set()); // Clear common failure checklist
      setFailureType(''); // Clear failure type
      setJboxOption(''); // Clear JBOX option
      setGridLocation(''); // Clear grid location
      track('workflow_completed', { stationId: currentStationId });
      setLastActionMessage('Inspection submitted. Panel workflow completed.');
      playTone('success');
      vibrate([20, 30, 20]);
      
      // Refresh queue status to show updated counts immediately after inspection
      // Add small delay to ensure backend has processed the inspection
      setTimeout(() => {
        loadQueue();
      }, 500); // 500ms delay to allow backend to update
    } catch (err: any) {
      const errorMessage = err instanceof StationWorkflowError 
        ? err.message 
        : (err?.message || err?.toString() || 'Failed to complete workflow step');
      setError(errorMessage);
      setLastActionMessage('There was an error completing the step.');
      track('step_complete_error', { 
        stepId: currentStep?.id, 
        error: errorMessage,
        errorDetails: err instanceof StationWorkflowError ? err.details : err
      });
      playTone('error');
      vibrate([40, 60]);
    } finally {
      setIsProcessing(false);
    }
  }, [currentStationId, currentStep, currentPanel, inspectionCriteria, inspectionResult, inspectionNotes, panelWattage, stationCriteria, loadInspectionCriteria]);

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
      setPanelWattage(''); // Clear wattage input
      setSelectedCommonFailChecklist(new Set()); // Clear common failure checklist
      setFailureType(''); // Clear failure type
      setJboxOption(''); // Clear JBOX option
      setGridLocation(''); // Clear grid location
      setWorkflowStatus('idle');
      
      // Reload station info
      await loadStationInfo();
    } catch (err) {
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

  const panelStatusLabels: Record<PanelInfo['status'], string> = {
    SCANNED: 'Scanned',
    IN_PROGRESS: 'In Progress',
    COMPLETED: 'Completed',
    FAILED: 'Failed',
    ON_PALLET: 'On Pallet'
  };

  const panelStatusClasses: Record<PanelInfo['status'], string> = {
    SCANNED: 'bg-blue-100 text-blue-800',
    IN_PROGRESS: 'bg-yellow-100 text-yellow-800',
    COMPLETED: 'bg-green-100 text-green-800',
    FAILED: 'bg-red-100 text-red-800',
    ON_PALLET: 'bg-purple-100 text-purple-800'
  };

  return (
    <StationThemeProvider stationType={stationInfo?.type}>
    <div className={`space-y-6 ${className}`}>
      {/* Panel History Modal */}
      {currentPanel && (
        <PanelHistoryModal
          isOpen={showHistoryPopup}
          barcode={currentPanel.barcode}
          onClose={() => setShowHistoryPopup(false)}
          stationId={currentStationId || undefined}
        />
      )}
      {/* Live region for audio/visual feedback */}
      <div ref={liveRegionRef} aria-live="polite" aria-atomic="true" className="sr-only">
        {lastActionMessage}
      </div>
      {/* Offline Status Banner */}
      {!isOnline && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
          <div className="flex items-start space-x-3">
            <NoSymbolIcon className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
            <div className="flex-1">
              <h4 className="text-sm font-medium text-yellow-800">Working Offline</h4>
              {currentStationId && currentStationId > 1 ? (
                <p className="text-sm text-yellow-700 mt-1">
                  Sequence validation will be verified when connection is restored. You can continue working normally.
                </p>
              ) : (
                <p className="text-sm text-yellow-700 mt-1">
                  You can continue working offline. All operations will sync when connection is restored.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Station Header */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              {currentStationId === 1 ? 'EL/Assembly' : 
               currentStationId === 2 ? 'Framing' :
               currentStationId === 3 ? 'Jbox' : 
               currentStationId === 4 ? 'Simulation/Testing' :
               `Station ${stationInfo.id} - ${stationInfo.name}`}
            </h2>
          </div>
          <div className="flex items-center space-x-2">
            {/* Network/Sync Status Indicator */}
            {!isOnline && (
              <div className="flex items-center px-3 py-1 rounded-full text-sm font-medium bg-amber-100 text-amber-800">
                <WifiIcon className="h-4 w-4 mr-1" />
                Offline Mode
              </div>
            )}
            {pendingSyncCount > 0 && (
              <div className="flex items-center px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800">
                <CloudIcon className="h-4 w-4 mr-1" />
                {pendingSyncCount} pending
              </div>
            )}
            {syncErrorSummary && (
              <div
                className="max-w-[26rem] truncate flex items-center px-3 py-1 rounded-full text-sm font-medium bg-red-100 text-red-800"
                title={syncErrorSummary}
              >
                <ExclamationTriangleIcon className="h-4 w-4 mr-1 flex-shrink-0" />
                Sync error: {syncErrorSummary}
              </div>
            )}
            <div className={`px-3 py-1 rounded-full text-sm font-medium ${
              stationInfo.isActive 
                ? 'bg-success-100 text-success-800' 
                : 'bg-gray-100 text-gray-800'
            }`}>
              {stationInfo.isActive ? 'Active' : 'Inactive'}
            </div>
          </div>
        </div>
      </div>

      {/* Current Panel Status */}
      {currentPanel && (
        <div className="card">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <h3 className="text-lg font-medium text-gray-900">Current Panel</h3>
              {/* View History Button */}
              {currentStationId && (
                <button
                  onClick={() => setShowHistoryPopup(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors"
                  title="View panel history"
                >
                  <ClockIcon className="h-4 w-4" />
                  View History
                  {panelHasRelevantHistory && (
                    <span className="ml-1 px-1.5 py-0.5 text-xs font-bold text-red-700 bg-red-100 rounded-full">
                      !
                    </span>
                  )}
                </button>
              )}
            </div>
            {/* Barcode Display - Upper Right (Stations 1 and 4 only) */}
            {(currentStationId === 1 || currentStationId === 4) && currentPanel?.barcode && (
              <div className="flex-shrink-0 ml-4">
                <BarcodeDisplay 
                  value={currentPanel.barcode}
                  width={1.5}
                  height={50}
                  displayValue={true}
                  className="bg-white p-2 rounded border border-gray-200 shadow-sm"
                />
              </div>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-600">Barcode</p>
              <p className="font-mono text-lg">{currentPanel.barcode}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Panel Type</p>
              <p className="text-lg">{formatPanelType(currentPanel.panelType)} - {formatPowerRating(currentPanel.powerRating)}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Manufacturing Order</p>
              <p className="text-lg">{currentPanel.manufacturingOrder}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Status</p>
              <p className="text-lg">
                <span
                  className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${panelStatusClasses[currentPanel.status]}`}
                >
                  {panelStatusLabels[currentPanel.status]}
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Queue Overview */}
      {queueStatus && (
        <div className="card" key={`queue-${queueUpdateKey}`}>
          <h3 className="text-lg font-medium text-gray-900 mb-2">Queue Status</h3>
          <div className="grid grid-cols-4 gap-4 text-sm text-gray-700">
            <div className="text-center">
              <div className="text-2xl font-bold text-gray-600">{queueStatus.pending?.length || 0}</div>
              <div className="text-xs text-gray-500">Pending</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{queueStatus.inProgress?.length || 0}</div>
              <div className="text-xs text-gray-500">In Progress</div>
            </div>
            <div className="text-center" key={`completed-wrapper-${queueUpdateKey}`}>
              <div className="text-2xl font-bold text-green-600" style={{ willChange: 'contents', transform: 'translateZ(0)' }}>
                <span ref={completedCountRef} key={`comp-num-${queueUpdateKey}-${queueStatus?.completed || 0}`} style={{ display: 'inline-block', minWidth: '2rem' }}>
                  {queueStatus.completed || 0}
                </span>
              </div>
              <div className="text-xs text-gray-500">Completed</div>
            </div>
            <div className="text-center" key={`failed-wrapper-${queueUpdateKey}`}>
              <div className="text-2xl font-bold text-red-600" style={{ willChange: 'contents', transform: 'translateZ(0)' }}>
                <span ref={failedCountRef} key={`failed-num-${queueUpdateKey}-${queueStatus?.failed || 0}`} style={{ display: 'inline-block', minWidth: '2rem' }}>
                  {queueStatus.failed || 0}
                </span>
              </div>
              <div className="text-xs text-gray-500">Failed Today</div>
            </div>
          </div>
        </div>
      )}

      {/* Line Selection - Show only on the barcode scan screen for stations 1-4 */}
      {currentStationId && currentStationId <= 4 && workflowStatus === 'idle' && !currentPanel && !currentStep && (
        <div className="card bg-blue-50 border-2 border-blue-200">
          <LineSelection
            stationId={currentStationId}
            selectedLine={lineSelection}
            onSelectLine={setLineSelection}
          />
        </div>
      )}

      {/* Inspection Section */}
      {workflowState && currentStep && (
        <div className="card">
          <div className="border rounded-lg p-4 bg-gray-50">
              {/* Inspection Checklist - Always visible at the top */}
              {displayNotes && displayNotes.length > 0 && (
                <div className="mb-6">
                  <h5 className="font-medium text-gray-900 mb-3">Inspection Checklist</h5>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <ul className="space-y-2">
                      {displayNotes.map((note, index) => (
                        <li key={index} className="text-sm text-gray-700 flex items-start">
                          <span className="text-blue-600 mr-2 mt-0.5">•</span>
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-gray-600 italic">
                      Review all items above before proceeding with inspection
                    </p>
                  </div>
                </div>
              )}

              {/* Station 4: Panel Wattage Input (Required) */}
              {currentStationId === 4 && (
                <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <label className="block text-sm font-semibold text-gray-900 mb-2">
                    Panel Wattage (Pmax) <span className="text-red-600">*</span>
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="1000"
                      value={panelWattage}
                      onChange={(e) => setPanelWattage(e.target.value)}
                      placeholder="Enter measured wattage..."
                      className="flex-1 rounded border border-gray-300 px-4 py-3 text-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      disabled={isProcessing}
                      required={inspectionResult === 'PASS'}
                    />
                    <span className="text-gray-600 font-medium">W</span>
                  </div>
                  <p className="mt-1 text-xs text-gray-600">Required for PASS. For FAIL, any value (or blank) is allowed.</p>
                </div>
              )}

              {/* Result selection */}
              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="flex items-center space-x-3">
                  <label className="text-sm font-medium text-gray-900">Result</label>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectionResult('PASS');
                      setSelectedCommonFailChecklist(new Set()); // Clear common failure checklist
                      setFailureType(''); // Clear failure type
                      setJboxOption(''); // Clear JBOX option
                      setGridLocation(''); // Clear grid location
                    }}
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
                    {currentStationId === 1 ? 'REPAIR' : 'FAIL'}
                  </button>
                </div>

                {/* Notes - Only show for PASS, FAIL has its own notes section */}
                {inspectionResult === 'PASS' && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-900 mb-1">Notes (optional)</label>
                    <textarea
                      className="w-full rounded border border-gray-300 p-2 text-sm"
                      rows={2}
                      value={inspectionNotes}
                      onChange={(e) => setInspectionNotes(e.target.value)}
                      placeholder="Notes"
                      disabled={isProcessing}
                    />
                  </div>
                )}
              </div>

              {/* Failure Flow - Appears when FAIL is selected */}
              {inspectionResult === 'FAIL' && (
                <div className="mt-6 space-y-4">
                  {/* Failure Type and JBOX Options - Side by side for compact layout (NOT shown for Station 1) */}
                  {currentStationId !== 1 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Failure Type (Radio Buttons) */}
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1.5">
                        Failure Type <span className="text-red-600">*</span>
                      </label>
                      <div className="flex flex-col gap-2">
                        <label className="flex items-center cursor-pointer">
                          <input
                            type="radio"
                            name="failureType"
                            value="investigate_framed"
                            checked={failureType === 'investigate_framed'}
                            onChange={(e) => setFailureType(e.target.value)}
                            className="h-4 w-4 text-red-600 border-gray-300 focus:ring-red-500"
                            disabled={isProcessing}
                          />
                          <span className="ml-2 text-sm text-gray-700">Investigate framed</span>
                        </label>
                        <label className="flex items-center cursor-pointer">
                          <input
                            type="radio"
                            name="failureType"
                            value="investigate_unframed"
                            checked={failureType === 'investigate_unframed'}
                            onChange={(e) => setFailureType(e.target.value)}
                            className="h-4 w-4 text-red-600 border-gray-300 focus:ring-red-500"
                            disabled={isProcessing}
                          />
                          <span className="ml-2 text-sm text-gray-700">Investigate unframed</span>
                        </label>
                        <label className="flex items-center cursor-pointer">
                          <input
                            type="radio"
                            name="failureType"
                            value="rework"
                            checked={failureType === 'rework'}
                            onChange={(e) => setFailureType(e.target.value)}
                            className="h-4 w-4 text-red-600 border-gray-300 focus:ring-red-500"
                            disabled={isProcessing}
                          />
                          <span className="ml-2 text-sm text-gray-700">Rework</span>
                        </label>
                      </div>
                    </div>

                    {/* JBOX Options (Radio Buttons) */}
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1.5">
                        JBOX Options <span className="text-red-600">*</span>
                      </label>
                      <div className="flex flex-col gap-2">
                        <label className="flex items-center cursor-pointer">
                          <input
                            type="radio"
                            name="jboxOption"
                            value="jboxed"
                            checked={jboxOption === 'jboxed'}
                            onChange={(e) => setJboxOption(e.target.value)}
                            className="h-4 w-4 text-red-600 border-gray-300 focus:ring-red-500"
                            disabled={isProcessing}
                          />
                          <span className="ml-2 text-sm text-gray-700">Jboxed</span>
                        </label>
                        <label className="flex items-center cursor-pointer">
                          <input
                            type="radio"
                            name="jboxOption"
                            value="not_jboxed"
                            checked={jboxOption === 'not_jboxed'}
                            onChange={(e) => setJboxOption(e.target.value)}
                            className="h-4 w-4 text-red-600 border-gray-300 focus:ring-red-500"
                            disabled={isProcessing}
                          />
                          <span className="ml-2 text-sm text-gray-700">Not Jboxed</span>
                        </label>
                      </div>
                    </div>
                  </div>
                  )}

                  {/* Failure Details - Optimized grid layout, no scrolling */}
                  <div>
                    <label className="block text-sm font-medium text-gray-900 mb-1.5">
                      {currentStationId === 1 ? 'Repair Details (Select all that apply)' : 'Failure Details (Select all that apply)'}
                    </label>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1.5 border border-gray-200 rounded-lg p-2.5 bg-gray-50">
                      {(currentStationId === 1 ? STATION_1_REPAIR_CHECKLIST : COMMON_FAIL_CHECKLIST).map(item => (
                        <label key={item} className="flex items-center space-x-1.5 cursor-pointer p-1 rounded hover:bg-white transition-colors">
                          <input
                            type="checkbox"
                            checked={selectedCommonFailChecklist.has(item)}
                            onChange={(e) => {
                              const newSet = new Set(selectedCommonFailChecklist);
                              if (e.target.checked) {
                                newSet.add(item);
                              } else {
                                newSet.delete(item);
                              }
                              setSelectedCommonFailChecklist(newSet);
                            }}
                            className="h-3.5 w-3.5 text-red-600 border-gray-300 rounded focus:ring-red-500 flex-shrink-0"
                            disabled={isProcessing}
                          />
                          <span className="text-xs text-gray-700 leading-tight">{item}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Grid Location and Notes - Side by side for compact layout */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Grid Location (Optional) */}
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1">Grid Location (if applicable)</label>
                      <input
                        type="text"
                        value={gridLocation}
                        onChange={(e) => setGridLocation(e.target.value)}
                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                        placeholder="Enter grid location"
                        disabled={isProcessing}
                      />
                    </div>

                    {/* Notes (Optional) */}
                    <div>
                      <label className="block text-sm font-medium text-gray-900 mb-1">Notes (optional)</label>
                      <textarea
                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                        rows={2}
                        value={inspectionNotes}
                        onChange={(e) => setInspectionNotes(e.target.value)}
                        placeholder="Add additional notes..."
                        disabled={isProcessing}
                      />
                    </div>
                  </div>
                </div>
              )}

          </div>
        </div>
      )}

      {/* Barcode Scanner */}
      {workflowStatus === 'idle' && (
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Scan Panel Barcode</h3>
          <Suspense
            fallback={
              <div className="text-sm text-gray-600">
                Loading scanner…
              </div>
            }
          >
            <BarcodeScanIntegration
              onPanelResolved={async (panel) => {
                await handleScanSuccess(panel.barcode);
              }}
              onError={(msg) => handleScanError(msg)}
              // Stations 1–4: single-scan only (no batch mode)
              allowBatch={false}
              stationId={currentStationId ?? undefined}
            />
          </Suspense>
        </div>
      )}

      {/* Workflow Actions */}
      {currentPanel && (workflowStatus === 'inspecting' || workflowStatus === 'scanning') && (
        <div className="card">
          <div className="flex gap-4">
            {/* Submit Inspection button */}
            <button
              onClick={completeCurrentStep}
              disabled={
                isProcessing || 
                !inspectionResult || 
                (currentStationId === 4 && inspectionResult === 'PASS' && (!panelWattage || parseFloat(panelWattage) <= 0))
              }
              className="flex-1 touch-button btn-primary px-8 py-5 text-lg focus:outline-4 focus:outline-offset-2"
            >
              {isProcessing ? (
                <LoadingSpinner size="sm" />
              ) : (
                <>
                  <CheckCircleIcon className="h-6 w-6 mr-2" />
                  Submit Inspection
                </>
              )}
            </button>

            {/* Clear Panel button */}
            <button
              onClick={clearCurrentPanel}
              disabled={isProcessing}
              className="flex-1 touch-button btn-secondary px-8 py-5 text-lg focus:outline-4 focus:outline-offset-2"
            >
              <XCircleIcon className="h-6 w-6 mr-2" />
              Clear Panel
            </button>
          </div>
        </div>
      )}

      {/* Workflow Completed */}
      {workflowStatus === 'completed' && (
        <div className={`card ${inspectionResult === 'FAIL' ? 'bg-error-50 border-error-200' : 'bg-success-50 border-success-200'}`}>
          <div className="flex items-center">
            {inspectionResult === 'FAIL' ? (
              <XCircleIcon className="h-8 w-8 text-error-600 mr-3" />
            ) : (
              <CheckCircleIcon className="h-8 w-8 text-success-600 mr-3" />
            )}
            <div>
              <h3 className={`text-lg font-medium ${inspectionResult === 'FAIL' ? 'text-error-900' : 'text-success-900'}`}>
                {inspectionResult === 'FAIL' 
                  ? (currentStationId === 1 ? 'Panel Marked for Repair' : 'Panel Marked as Failed')
                  : 'Workflow Completed'}
              </h3>
              <p className={inspectionResult === 'FAIL' ? 'text-error-700' : 'text-success-700'}>
                {inspectionResult === 'FAIL' 
                  ? (currentStationId === 1 
                      ? 'Panel has been marked for repair and will return to Station 1.'
                      : 'Panel has been marked as failed and will be routed for rework.')
                  : 'Panel has been successfully processed through all workflow steps.'}
              </p>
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
