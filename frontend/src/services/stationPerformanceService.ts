/**
 * Station Performance Service
 * Service for managing station performance monitoring operations
 */

import { StationWorkflowError } from './stationWorkflowService';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  details?: any;
}

interface PerformanceMetrics {
  stationId: string;
  timePeriod: string;
  timestamp: string;
  inspectionDuration: {
    current: number;
    average: number;
    min: number;
    max: number;
    trend: number;
  };
  throughput: {
    current: number;
    trend: number;
    completed: number;
  };
  errorRate: {
    current: number;
    trend: number;
    total: number;
  };
  qualityScore: {
    current: number;
    average: number;
    trend: number;
  };
  efficiency: {
    current: number;
    average: number;
    trend: number;
  };
  realTime: {
    activeInspections: number;
    currentThroughput: number;
    recentErrors: number;
  };
  trends: {
    inspectionDuration: number;
    throughput: number;
    errorRate: number;
    qualityScore: number;
    efficiency: number;
  };
  performance: string;
}

interface OperatorMetrics {
  operatorId: string;
  timePeriod: string;
  timestamp: string;
  totalInspections: number;
  averageDuration: number;
  successRate: number;
  errorRate: number;
  qualityScore: number;
  efficiency: number;
  performance: string;
  trends: {
    inspectionDuration: number;
    successRate: number;
    errorRate: number;
    qualityScore: number;
    efficiency: number;
  };
}

interface AllStationsMetrics {
  timePeriod: string;
  timestamp: string;
  totalStations: number;
  overallThroughput: number;
  overallErrorRate: number;
  overallQualityScore: number;
  overallEfficiency: number;
  stations: PerformanceMetrics[];
  topPerformers: PerformanceMetrics[];
  bottomPerformers: PerformanceMetrics[];
  alerts: Array<{
    type: string;
    stationId: string;
    message: string;
    severity: string;
    timestamp: string;
  }>;
}

interface HistoricalData {
  timestamp: string;
  period: string;
  stations: PerformanceMetrics[];
}

interface InspectionData {
  inspectionId: string;
  stationId: string;
  panelId: string;
  operatorId: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  metadata?: any;
  results?: any;
}

class StationPerformanceService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001';
  }

  /**
   * Record inspection start
   */
  async recordInspectionStart(
    stationId: string,
    panelId: string,
    operatorId: string,
    metadata?: any
  ): Promise<string> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/inspection/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          stationId,
          panelId,
          operatorId,
          metadata
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to record inspection start',
          errorData.code || 'RECORD_INSPECTION_START_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<{ inspectionId: string }> = await response.json();
      return apiResponse.data!.inspectionId;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while recording inspection start',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Record inspection completion
   */
  async recordInspectionComplete(
    inspectionId: string,
    success: boolean,
    results?: any
  ): Promise<InspectionData> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/inspection/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inspectionId,
          success,
          results
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to record inspection completion',
          errorData.code || 'RECORD_INSPECTION_COMPLETE_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<InspectionData> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while recording inspection completion',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Record error occurrence
   */
  async recordError(
    stationId: string,
    errorType: string,
    operatorId: string,
    errorData?: any
  ): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/error`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          stationId,
          errorType,
          operatorId,
          errorData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to record error',
          errorData.code || 'RECORD_ERROR_ERROR',
          errorData.details
        );
      }
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while recording error',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get station performance metrics
   */
  async getStationMetrics(
    stationId: string,
    timePeriod: string = 'REAL_TIME'
  ): Promise<PerformanceMetrics> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/metrics/${stationId}?timePeriod=${timePeriod}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get station metrics',
          errorData.code || 'GET_STATION_METRICS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<PerformanceMetrics> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station metrics',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get operator performance metrics
   */
  async getOperatorMetrics(
    operatorId: string,
    timePeriod: string = 'REAL_TIME'
  ): Promise<OperatorMetrics> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/operator/${operatorId}?timePeriod=${timePeriod}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get operator metrics',
          errorData.code || 'GET_OPERATOR_METRICS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<OperatorMetrics> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting operator metrics',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get all stations performance summary
   */
  async getAllStationsMetrics(timePeriod: string = 'REAL_TIME'): Promise<AllStationsMetrics> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/metrics?timePeriod=${timePeriod}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get all stations metrics',
          errorData.code || 'GET_ALL_STATIONS_METRICS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<AllStationsMetrics> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting all stations metrics',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get historical performance data
   */
  async getHistoricalData(
    stationId?: string,
    timePeriod: string = 'DAILY',
    limit: number = 30
  ): Promise<HistoricalData[]> {
    try {
      const url = stationId 
        ? `${this.baseUrl}/api/v1/station-performance/historical/${stationId}?timePeriod=${timePeriod}&limit=${limit}`
        : `${this.baseUrl}/api/v1/station-performance/historical?timePeriod=${timePeriod}&limit=${limit}`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get historical data',
          errorData.code || 'GET_HISTORICAL_DATA_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<HistoricalData[]> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting historical data',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get station operators
   */
  async getStationOperators(stationId: string): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/operators/${stationId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get station operators',
          errorData.code || 'GET_STATION_OPERATORS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<string[]> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station operators',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get performance alerts
   */
  async getPerformanceAlerts(): Promise<Array<{
    type: string;
    stationId: string;
    message: string;
    severity: string;
    timestamp: string;
  }>> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/alerts`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get performance alerts',
          errorData.code || 'GET_PERFORMANCE_ALERTS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<Array<{
        type: string;
        stationId: string;
        message: string;
        severity: string;
        timestamp: string;
      }>> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting performance alerts',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get service status
   */
  async getServiceStatus(): Promise<{
    initialized: boolean;
    totalStations: number;
    totalOperators: number;
    historicalDataPoints: number;
    timestamp: string;
  }> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/station-performance/status`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get service status',
          errorData.code || 'GET_SERVICE_STATUS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<{
        initialized: boolean;
        totalStations: number;
        totalOperators: number;
        historicalDataPoints: number;
        timestamp: string;
      }> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting service status',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }
}

// Create and export a singleton instance
const stationPerformanceService = new StationPerformanceService();
export default stationPerformanceService;
