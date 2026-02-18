/**
 * Station Workflow Service
 * Handles station-specific workflow operations and barcode scanning integration
 * Supports offline inspection submission with automatic sync
 */

import { offlineInspectionService } from './offlineInspectionService';

// API base URL - use env when provided, otherwise rely on Vite proxy
import { getApiBaseUrl } from '../utils/getApiBaseUrl';
const API_BASE_URL = getApiBaseUrl();

// API response types
interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  metadata?: any;
}

export interface StationInfo {
  id: number;
  name: string;
  type: 'INSPECTION' | 'ASSEMBLY' | 'TESTING' | 'PACKAGING';
  lineNumber: number;
  isActive: boolean;
  currentPanel?: PanelInfo;
  workflowState: WorkflowState;
}

export interface PanelInfo {
  id: string;
  barcode: string;
  panelType: string;
  powerRating: string;
  status: 'SCANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'ON_PALLET';
  manufacturingOrder: string;
  lineNumber: number;
  stationNumber: number;
  scannedAt: string;
  assignedTo?: string;
  rescan?: boolean;
  previousInspection?: {
    result: 'PASS' | 'FAIL';
    completedAt?: string;
  } | null;
}

export interface WorkflowState {
  currentStep: number;
  totalSteps: number;
  steps: WorkflowStep[];
  isCompleted: boolean;
  canProceed: boolean;
  nextAction?: string;
}

export interface WorkflowStep {
  id: number;
  name: string;
  description: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';
  isRequired: boolean;
  criteria?: InspectionCriteria[];
  completedAt?: string;
  completedBy?: string;
}

export interface InspectionCriteria {
  id: string;
  name: string;
  type: 'VISUAL' | 'MEASUREMENT' | 'FUNCTIONAL' | 'SAFETY';
  description: string;
  isRequired: boolean;
  passCondition: string;
  result?: 'PASS' | 'FAIL' | 'N/A';
  notes?: string;
  value?: string | number;
  completedAt?: string;
}

export interface StationCriteriaResponse {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  name: string;
  description: string;
  notes?: string[];
  criteria: {
    pass: Array<{ id: string; label: string; required: boolean; lineSpecific?: boolean }>;
    fail: Array<{ id: string; label: string; required: boolean; notesRequired?: boolean; lineSpecific?: boolean }>;
  };
  notApplicable?: {
    pass: Array<{ id: string; label: string }>;
    fail: Array<{ id: string; label: string }>;
  };
  qualityThresholds?: Record<string, unknown>;
  requiresOperatorConfirmation?: boolean;
}

export class StationWorkflowError extends Error {
  public code: string;
  public details?: any;

  constructor(message: string, code: string, details?: any) {
    super(message);
    this.name = 'StationWorkflowError';
    this.code = code;
    this.details = details;
  }
}

// Helper function to check if we're in development mode
// This can be mocked in tests
// Uses process.env.NODE_ENV for Jest compatibility, falls back to import.meta for Vite
function isDevelopmentMode(): boolean {
  // Check process.env first (works in Jest/Node)
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development') {
    return true;
  }
  // Fallback to Vite runtime env.
  return import.meta.env.MODE === 'development';
}

export class StationWorkflowService {
  private baseUrl: string;
  private defaultRetries = 2;
  // Allow overriding the dev mode check for testing
  private _isDevMode: () => boolean = isDevelopmentMode;

  constructor() {
    this.baseUrl = API_BASE_URL;
  }

  // Method to override dev mode check for testing
  public setDevModeCheck(checkFn: () => boolean): void {
    this._isDevMode = checkFn;
  }

  private async request<T>(input: RequestInfo, init?: RequestInit, retries: number = this.defaultRetries): Promise<T> {
    let attempt = 0;
    let lastErr: any;
    while (attempt <= retries) {
      try {
        // Attach Authorization header from localStorage token when available
        let mergedInit: RequestInit = { ...(init || {}) };
        try {
          const raw = localStorage.getItem('auth_tokens');
          const parsed = raw ? JSON.parse(raw) : null;
          const token: string | undefined = parsed?.accessToken;
          const baseHeaders: any = (mergedInit.headers as any) || {};
          mergedInit.headers = {
            ...baseHeaders,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          };
        } catch { /* ignore storage issues */ }

        const response = await fetch(input, mergedInit);
        if (!response.ok) {
          let errorData: any = {};
          try { errorData = await response.json(); } catch (_) {}
          
          // Extract error message properly (handle both string and object)
          let errorMessage = `Request failed with status ${response.status}`;
          if (errorData.error) {
            errorMessage = typeof errorData.error === 'string' 
              ? errorData.error 
              : (errorData.error.message || JSON.stringify(errorData.error));
          } else if (errorData.message) {
            errorMessage = typeof errorData.message === 'string'
              ? errorData.message
              : (errorData.message.message || JSON.stringify(errorData.message));
          }
          
          throw new StationWorkflowError(
            errorMessage,
            errorData.code || 'REQUEST_FAILED',
            errorData.details || errorData
          );
        }
        return (await response.json()).data as T;
      } catch (err) {
        lastErr = err;
        // Retry only on network errors or 5xx
        const isWorkflowErr = err instanceof StationWorkflowError;
        const code = isWorkflowErr ? err.code : undefined;
        const shouldRetry = !isWorkflowErr || (code === 'REQUEST_FAILED');
        if (attempt === retries || !shouldRetry) break;
        await new Promise(res => setTimeout(res, 200 * Math.pow(2, attempt)));
        attempt++;
      }
    }
    // Dev fallback: return mocked responses when backend is unavailable
    if (this._isDevMode()) {
      const url = typeof input === 'string' ? input : (input as any).toString();
      try {
        if (/\/api\/v1\/stations\/\d+$/.test(url)) {
          const stationId = parseInt(url.match(/\d+$/)![0], 10);
          const mock: any = {
            id: stationId,
            name: `Station ${stationId}`,
            type: stationId === 1 ? 'ASSEMBLY' : stationId === 2 ? 'TESTING' : 'INSPECTION',
            lineNumber: stationId <= 4 ? 1 : 2,
            isActive: true,
            workflowState: {
              currentStep: 'SCAN_BARCODE',
              steps: [
                { key: 'SCAN_BARCODE', status: 'PENDING' },
                { key: 'VISUAL_INSPECTION', status: 'PENDING' },
                { key: 'RECORD_RESULTS', status: 'PENDING' }
              ]
            }
          };
          return mock as T;
        }
        if (/\/api\/v1\/stations\/\d+\/scan$/.test(url)) {
          const mock: any = {
            id: 'MOCK-PANEL-1',
            barcode: 'CRS2510FB6000123',
            panelType: '60',
            status: 'IN_PROCESS'
          };
          return mock as T;
        }
      } catch {/* ignore */}
    }
    if (lastErr instanceof StationWorkflowError) throw lastErr;
    throw new StationWorkflowError('Unknown error occurred while making request', 'UNKNOWN_ERROR', { originalError: lastErr });
  }

  /**
   * Get station information and current workflow state
   */
  async getStationInfo(stationId: number): Promise<StationInfo> {
    try {
      return await this.request<StationInfo>(`${this.baseUrl}/api/v1/stations/${stationId}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station information',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Process barcode scan at a specific station
   */
  async processBarcodeScan(stationId: number, barcode: string, line?: 'LINE_1' | 'LINE_2'): Promise<PanelInfo> {
    try {
      // Debug logging to troubleshoot missing barcode issue
      console.log('🔍 StationWorkflowService.processBarcodeScan called with:', {
        stationId,
        barcode: barcode ? `"${barcode}"` : 'UNDEFINED/NULL',
        barcodeLength: barcode ? barcode.length : 'N/A',
        line
      });

      const requestBody = { barcode, timestamp: new Date().toISOString(), line };
      console.log('📤 Sending request body:', JSON.stringify(requestBody, null, 2));

      return await this.request<PanelInfo>(`${this.baseUrl}/api/v1/stations/${stationId}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while processing barcode scan',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Submit inspection results for a panel
   * Supports offline mode - queues inspections when network is unavailable
   */
  async submitInspectionResults(
    stationId: number, 
    panelId: string, 
    results: InspectionCriteria[],
    result: 'PASS' | 'FAIL' = 'PASS',
    notes?: string,
    panelBarcode?: string,
    wattage?: number,
    needsSequenceVerification?: boolean,
    previousStationId?: number,
    line?: 'LINE_1' | 'LINE_2'
  ): Promise<{ success: boolean; nextStep?: WorkflowStep; queued?: boolean }> {
    try {
      // Use offline-aware inspection service
      const submitResult = await offlineInspectionService.submitInspection(
        stationId,
        panelId,
        panelBarcode || panelId, // Fallback to panelId if barcode not provided
        result,
        results,
        notes,
        wattage,
        needsSequenceVerification,
        previousStationId,
        line
      );

      if (submitResult.queued) {
        // Inspection was queued for later sync
        console.log('[StationWorkflow] Inspection queued for offline sync');
        return { 
          success: true, 
          queued: true,
          nextStep: {
            id: 0,
            name: 'Queued',
            description: 'Inspection saved offline - will sync when connected',
            status: 'PENDING',
            isRequired: true,
            criteria: []
          }
        };
      }

      // Direct submission succeeded
      return { success: true, queued: false };
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while submitting inspection results',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Complete the current workflow step
   */
  async completeWorkflowStep(
    stationId: number, 
    stepId: number, 
    results?: any
  ): Promise<WorkflowState> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/workflow/complete-step`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          stepId,
          results,
          timestamp: new Date().toISOString()
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to complete workflow step',
          errorData.code || 'WORKFLOW_STEP_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<WorkflowState> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while completing workflow step',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get workflow steps for a station type
   */
  async getWorkflowSteps(stationType: string): Promise<WorkflowStep[]> {
    try {
      return await this.request<WorkflowStep[]>(`${this.baseUrl}/api/v1/stations/workflow/${stationType}/steps`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting workflow steps',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get station-specific criteria (with line-specific differences)
   */
  async getStationCriteria(stationId: number | string, line: 'LINE_1' | 'LINE_2' = 'LINE_1'): Promise<StationCriteriaResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/criteria?line=${line}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get station criteria',
          errorData.code || 'CRITERIA_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<StationCriteriaResponse> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }

      throw new StationWorkflowError(
        'Unknown error occurred while getting station criteria',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get inspection criteria for a specific step
   */
  async getInspectionCriteria(stepId: number, line?: 'LINE_1' | 'LINE_2'): Promise<InspectionCriteria[]> {
    try {
      const lineParam = line ? `?line=${line}` : '';
      return await this.request<InspectionCriteria[]>(`${this.baseUrl}/api/v1/stations/workflow/steps/${stepId}/criteria${lineParam}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting inspection criteria',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Clear current panel from station (for testing or error recovery)
   */
  async clearCurrentPanel(stationId: number): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/clear`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to clear current panel',
          errorData.code || 'CLEAR_PANEL_ERROR',
          errorData.details
        );
      }
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while clearing current panel',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Clear the previous inspection at the current station so operator can re-inspect from scratch.
   */
  async clearPreviousInspection(
    stationId: number,
    barcode: string,
    line?: 'LINE_1' | 'LINE_2'
  ): Promise<void> {
    try {
      await this.request<any>(`${this.baseUrl}/api/v1/stations/${stationId}/clear-inspection`, {
        method: 'POST',
        body: JSON.stringify({
          barcode,
          line
        }),
      }, 0);
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }

      throw new StationWorkflowError(
        'Unknown error occurred while clearing previous inspection',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Route panel to next station or handle rework
   */
  async routePanel(stationId: number, panelId: string, result: 'PASS' | 'FAIL', inspectionData?: any): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/route-panel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          panelId,
          result,
          inspectionData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to route panel',
          errorData.code || 'ROUTING_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while routing panel',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get station queue status
   */
  async getStationQueue(stationId: number, line?: 'LINE_1' | 'LINE_2'): Promise<any> {
    try {
      const url = line 
        ? `${this.baseUrl}/api/v1/stations/${stationId}/queue?line=${line}`
        : `${this.baseUrl}/api/v1/stations/${stationId}/queue`;
      return await this.request<any>(url, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station queue',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get next panel from station queue
   */
  async getNextPanel(stationId: number): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/next-panel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get next panel',
          errorData.code || 'NEXT_PANEL_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting next panel',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get all station configurations
   */
  async getAllStationConfigs(): Promise<any[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/config/all`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get station configurations',
          errorData.code || 'CONFIG_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any[]> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station configurations',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get stations by line
   */
  async getStationsByLine(line: 'LINE_1' | 'LINE_2'): Promise<any[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/config/line/${line}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get stations by line',
          errorData.code || 'LINE_STATIONS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any[]> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting stations by line',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get station workflow configuration
   */
  async getStationWorkflowConfig(stationId: number): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/config/${stationId}/workflow`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get station workflow configuration',
          errorData.code || 'WORKFLOW_CONFIG_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station workflow configuration',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Update station status
   */
  async updateStationStatus(stationId: number, status: string, updateData?: any): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status,
          updateData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to update station status',
          errorData.code || 'STATUS_UPDATE_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while updating station status',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Assign panel to station
   */
  async assignPanelToStation(stationId: number, panelId: string, operatorId: string): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/assign-panel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          panelId,
          operatorId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to assign panel to station',
          errorData.code || 'PANEL_ASSIGNMENT_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while assigning panel to station',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Release panel from station
   */
  async releasePanelFromStation(stationId: number, panelId: string): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/release-panel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          panelId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to release panel from station',
          errorData.code || 'PANEL_RELEASE_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while releasing panel from station',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Subscribe to station/events SSE stream
   */
  subscribeToStationEvents(handlers: {
    onSnapshot?: (data: any) => void,
    onStationStatusChanged?: (data: any) => void,
    onPanelAssigned?: (data: any) => void,
    onPanelReleased?: (data: any) => void,
    onMaintenanceUpdated?: (data: any) => void,
    onWorkflowInitialized?: (data: any) => void,
    onPanelRouted?: (data: any) => void,
    onPanelReworked?: (data: any) => void,
    onWorkflowCompleted?: (data: any) => void,
    onHeartbeat?: (data: any) => void,
    onError?: (err: any) => void
  }) {
    // Get token from localStorage for SSE (EventSource doesn't support custom headers)
    const token = localStorage.getItem('auth_tokens');
    const parsedTokens = token ? JSON.parse(token) : null;
    const accessToken = parsedTokens?.accessToken;
    
    if (!accessToken) {
      console.warn('[StationWorkflowService] No access token available for SSE connection');
      handlers.onError?.(new Error('No access token available'));
      return () => {}; // Return no-op unsubscribe function
    }
    
    // Include token as query parameter for SSE authentication
    // Use stations/events endpoint (not performance-monitoring/events) for station workflow events
    const url = `${this.baseUrl}/api/v1/stations/events?token=${encodeURIComponent(accessToken)}`;
    const es = new EventSource(url);

    const mapHandler = (eventName: string, handler?: (data: any) => void) => {
      if (!handler) return;
      es.addEventListener(eventName, (evt: MessageEvent) => {
        try {
          const data = JSON.parse((evt as any).data);
          handler(data);
        } catch (e) {
          // Ignore parse errors
        }
      });
    };

    mapHandler('snapshot', handlers.onSnapshot);
    mapHandler('stationStatusChanged', handlers.onStationStatusChanged);
    mapHandler('panelAssigned', handlers.onPanelAssigned);
    mapHandler('panelReleased', handlers.onPanelReleased);
    mapHandler('maintenanceUpdated', handlers.onMaintenanceUpdated);
    mapHandler('workflowInitialized', handlers.onWorkflowInitialized);
    mapHandler('panelRouted', handlers.onPanelRouted);
    mapHandler('panelReworked', handlers.onPanelReworked);
    mapHandler('workflowCompleted', handlers.onWorkflowCompleted);
    mapHandler('heartbeat', handlers.onHeartbeat);

    es.onerror = (err) => {
      handlers.onError?.(err);
    };

    return () => es.close();
  }

  /**
   * Create new panel workflow
   */
  async createPanelWorkflow(panelId: string, barcode: string, panelType: string, operatorId: string, metadata?: any): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/workflow/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          panelId,
          barcode,
          panelType,
          operatorId,
          metadata
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to create panel workflow',
          errorData.code || 'WORKFLOW_CREATE_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while creating panel workflow',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Process panel at station
   */
  async processPanelAtStation(panelId: string, stationId: string, inspectionData?: any): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/workflow/${panelId}/process`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          stationId,
          inspectionData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to process panel at station',
          errorData.code || 'PANEL_PROCESS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while processing panel at station',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get panel workflow state
   */
  async getPanelWorkflow(panelId: string): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/workflow/${panelId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get panel workflow',
          errorData.code || 'WORKFLOW_GET_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting panel workflow',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get panel workflow history
   */
  async getPanelWorkflowHistory(panelId: string): Promise<any[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/workflow/${panelId}/history`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get panel workflow history',
          errorData.code || 'WORKFLOW_HISTORY_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any[]> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting panel workflow history',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get all active workflows
   */
  async getActiveWorkflows(): Promise<any[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/workflow/active`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get active workflows',
          errorData.code || 'ACTIVE_WORKFLOWS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any[]> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting active workflows',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get workflow statistics
   */
  async getWorkflowStats(): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/workflow/stats`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get workflow statistics',
          errorData.code || 'WORKFLOW_STATS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting workflow statistics',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Validate station-specific criteria
   */
  async validateStationCriteria(stationId: string, line: 'LINE_1' | 'LINE_2', criteriaData: any): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/validate-criteria`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          line,
          criteriaData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to validate station criteria',
          errorData.code || 'CRITERIA_VALIDATION_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while validating station criteria',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get station criteria configuration
   */
  async getStationCriteriaConfig(stationId: string, line: 'LINE_1' | 'LINE_2' = 'LINE_1'): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/${stationId}/criteria-config?line=${line}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get station criteria configuration',
          errorData.code || 'CRITERIA_CONFIG_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station criteria configuration',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get all station criteria configurations
   */
  async getAllStationCriteriaConfigs(): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/criteria-configs`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get station criteria configurations',
          errorData.code || 'CRITERIA_CONFIGS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station criteria configurations',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Validate multiple criteria at once (batch validation)
   */
  async validateBatchCriteria(validationRequests: any[]): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/stations/validate-batch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          validationRequests
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to validate batch criteria',
          errorData.code || 'BATCH_VALIDATION_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<any> = await response.json();
      return apiResponse.data;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while validating batch criteria',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }
}

// Create and export a singleton instance
const stationWorkflowService = new StationWorkflowService();
export default stationWorkflowService;

// Types are already exported as interfaces above
