/**
 * Station 3 Service
 * Frontend service for Station 3 junction box operations
 */

export interface Station3Panel {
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
  wattage?: number;
  voltage?: number;
  current?: number;
  frameType?: string;
  backsheetType?: string;
}

export interface Station3Operation {
  id: number;
  panelId: number;
  operationType: string;
  result: 'pass' | 'fail' | 'pending';
  operationData?: any;
  timestamp: string;
  operatorId: string;
}

export interface Station3Stats {
  period: string;
  line: number;
  summary: {
    totalPanels: number;
    completedToday: number;
    passRate: number;
    averageProcessingTime: number;
    currentQueue: number;
  };
  operations: {
    [key: string]: {
      completed: number;
      passRate: number;
    };
  };
  performance: {
    efficiency: number;
    uptime: number;
    qualityScore: number;
  };
  offlineStats: {
    pendingSync: number;
    syncQueueHealth: string;
    lastSyncAttempt?: string;
  };
}

export interface Station3SyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  pendingOperations: {
    total: number;
    station3Operations: number;
    panels: number;
    inspections: number;
  };
  lastSync?: string;
  syncStats: {
    totalSyncs: number;
    successfulSyncs: number;
    failedSyncs: number;
  };
  networkQuality: string;
}

export interface Station3Config {
  id: number;
  name: string;
  type: string;
  lineNumber: number;
  status: string;
  workflowSteps: Array<{
    id: number;
    name: string;
    description: string;
    duration: string;
    tools: string[];
    status: string;
  }>;
  criteria: any;
  capabilities: {
    offlineMode: boolean;
    syncEnabled: boolean;
    batchOperations: boolean;
    dataExport: boolean;
  };
}

class Station3Service {
  private baseUrl = '/api/v1/stations/3';
  private getAuthHeaders() {
    const token = localStorage.getItem('token');
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
  }

  /**
   * Get Station 3 configuration
   */
  async getConfig(line?: number): Promise<Station3Config> {
    const url = line ? `${this.baseUrl}?line=${line}` : this.baseUrl;
    const response = await fetch(url, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      throw new Error(`Failed to get Station 3 config: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Process barcode scan
   */
  async scanBarcode(barcode: string, line?: number): Promise<{
    panel: Station3Panel;
    workflow: any;
    barcodeInfo: any;
  }> {
    const response = await fetch(`${this.baseUrl}/scan`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({ barcode, line })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to scan barcode: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Record Station 3 operation
   */
  async recordOperation(
    panelId: number,
    operationType: string,
    result: 'pass' | 'fail',
    data?: any,
    operatorId?: string
  ): Promise<{
    operationId: number;
    panelId: number;
    operationType: string;
    result: string;
    nextStep?: any;
    statistics?: any;
  }> {
    const response = await fetch(`${this.baseUrl}/operations`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({
        panelId,
        operationType,
        result,
        data,
        operatorId
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to record operation: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Submit complete inspection
   */
  async submitInspection(
    panelId: number,
    criteria: any,
    result: 'pass' | 'fail',
    notes?: string,
    line?: number
  ): Promise<{
    inspectionId: number;
    panelId: number;
    result: string;
    validationScore: number;
    nextStation: string;
    syncTriggered: boolean;
    qualityMetrics: any;
  }> {
    const response = await fetch(`${this.baseUrl}/inspect`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({
        panelId,
        criteria,
        result,
        notes,
        line
      })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to submit inspection: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Get panel operations
   */
  async getPanelOperations(panelId: number): Promise<{
    panelId: number;
    operations: Station3Operation[];
    totalOperations: number;
    completedSteps: number;
    totalSteps: number;
    progress: number;
  }> {
    const response = await fetch(`${this.baseUrl}/operations/${panelId}`, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to get panel operations: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Get Station 3 queue
   */
  async getQueue(status?: string, limit?: number): Promise<{
    stationId: number;
    status: string;
    panels: Station3Panel[];
    totalCount: number;
    averageProcessingTime: string;
  }> {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (limit) params.append('limit', limit.toString());

    const url = `${this.baseUrl}/queue${params.toString() ? `?${params.toString()}` : ''}`;
    const response = await fetch(url, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to get queue: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Get Station 3 statistics
   */
  async getStatistics(period?: string, line?: number): Promise<Station3Stats> {
    const params = new URLSearchParams();
    if (period) params.append('period', period);
    if (line) params.append('line', line.toString());

    const url = `${this.baseUrl}/statistics${params.toString() ? `?${params.toString()}` : ''}`;
    const response = await fetch(url, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to get statistics: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Perform batch operations
   */
  async batchOperations(operations: Array<{
    panelId: number;
    operationType: string;
    result: 'pass' | 'fail';
    data?: any;
  }>): Promise<{
    processed: number;
    successful: number;
    failed: number;
    results: any[];
  }> {
    const response = await fetch(`${this.baseUrl}/batch-operations`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({ operations })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to perform batch operations: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Get sync status
   */
  async getSyncStatus(): Promise<Station3SyncStatus> {
    const response = await fetch(`${this.baseUrl}/sync-status`, {
      headers: this.getAuthHeaders()
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to get sync status: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * Validate barcode format
   */
  validateBarcode(barcode: string): { valid: boolean; error?: string } {
    const pattern = /^CRS\d{2}[WB][TWB]\d{2}\d{5}$/;
    
    if (!barcode) {
      return { valid: false, error: 'Barcode is required' };
    }
    
    if (!pattern.test(barcode)) {
      return { 
        valid: false, 
        error: 'Invalid barcode format. Expected CRSYYFBPP##### format' 
      };
    }
    
    return { valid: true };
  }

  /**
   * Extract panel information from barcode
   */
  extractPanelInfo(barcode: string): {
    year: number;
    frameType: string;
    backsheetType: string;
    panelType: number;
    sequence: number;
    line: number;
  } | null {
    const validation = this.validateBarcode(barcode);
    if (!validation.valid) return null;

    const match = barcode.match(/^CRS(\d{2})([WB])([TWB])(\d{2})(\d{5})$/);
    if (!match) return null;

    const [, year, frameType, backsheetType, panelType, sequence] = match;
    
    return {
      year: parseInt(year),
      frameType: frameType === 'W' ? 'silver' : 'black',
      backsheetType: backsheetType === 'T' ? 'transparent' : backsheetType === 'W' ? 'white' : 'black',
      panelType: parseInt(panelType),
      sequence: parseInt(sequence),
      line: parseInt(panelType) === 144 ? 2 : 1
    };
  }

  /**
   * Get operation types
   */
  getOperationTypes(): Array<{
    id: string;
    name: string;
    label: string;
    description: string;
    icon: string;
  }> {
    return [
      {
        id: 'potting_gel',
        name: 'potting_gel',
        label: 'Potting Gel Application',
        description: 'Apply potting gel to junction box area with correct coverage and thickness',
        icon: 'wrench-screwdriver'
      },
      {
        id: 'soldering',
        name: 'soldering',
        label: 'Junction Box Soldering',
        description: 'Solder junction box connections with good joint integrity',
        icon: 'bolt'
      },
      {
        id: 'capping',
        name: 'capping',
        label: 'Junction Box Capping',
        description: 'Secure junction box with proper cap and sealing',
        icon: 'cpu-chip'
      },
      {
        id: 'el_test',
        name: 'el_test',
        label: 'EL Testing',
        description: 'Perform electroluminescence testing with no defects detected',
        icon: 'check-circle'
      },
      {
        id: 'barcode_check',
        name: 'barcode_check',
        label: 'Barcode Verification',
        description: 'Verify barcode readability and positioning',
        icon: 'document-text'
      },
      {
        id: 'alignment',
        name: 'alignment',
        label: 'EVA and Backsheet Alignment',
        description: 'Check EVA and backsheet alignment within tolerance',
        icon: 'information-circle'
      }
    ];
  }
}

// Create singleton instance
const station3Service = new Station3Service();

export default station3Service;
