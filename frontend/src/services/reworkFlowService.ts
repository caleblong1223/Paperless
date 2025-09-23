/**
 * Rework Flow Service
 * Service for managing rework flow operations
 */

import { StationWorkflowError } from './stationWorkflowService';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  details?: any;
}

interface ReworkEntry {
  reworkId: string;
  panelId: string;
  failureStationId: string;
  line: string;
  failureReasons: string[];
  operatorId: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  createdAt: string;
  reworkStationId: string;
  estimatedDuration: number;
  actualDuration?: number;
  reworkCount: number;
  assignedOperator?: string;
  startedAt?: string;
  completedAt?: string;
  notes: string[];
}

interface FailureReasons {
  panelId: string;
  failureReasons: string[];
  failureStationId: string;
  line: string;
  operatorId: string;
  timestamp: string;
}

interface ReworkStatistics {
  totalReworks: number;
  pendingReworks: number;
  inProgressReworks: number;
  completedReworks: number;
  failedReworks: number;
  cancelledReworks: number;
  averageReworkTime: number;
  reworkByStation: Record<string, number>;
  reworkByPriority: Record<string, number>;
  reworkByCategory: Record<string, number>;
}

class ReworkFlowService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001';
  }

  /**
   * Create rework entry for failed panel
   */
  async createReworkEntry(
    panelId: string,
    failureStationId: string,
    line: 'LINE_1' | 'LINE_2',
    failureReasons: string[],
    operatorId: string,
    metadata?: any
  ): Promise<ReworkEntry> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          panelId,
          failureStationId,
          line,
          failureReasons,
          operatorId,
          metadata
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to create rework entry',
          errorData.code || 'CREATE_REWORK_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ReworkEntry> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while creating rework entry',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get rework queue for station
   */
  async getReworkQueue(stationId: string): Promise<ReworkEntry[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/queue/${stationId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get rework queue',
          errorData.code || 'GET_QUEUE_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ReworkEntry[]> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting rework queue',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Assign rework to operator
   */
  async assignRework(reworkId: string, operatorId: string): Promise<ReworkEntry> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/${reworkId}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          operatorId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to assign rework',
          errorData.code || 'ASSIGN_REWORK_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ReworkEntry> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while assigning rework',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Complete rework
   */
  async completeRework(
    reworkId: string,
    success: boolean,
    operatorId: string,
    completionData?: any
  ): Promise<ReworkEntry> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/${reworkId}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          success,
          operatorId,
          completionData
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to complete rework',
          errorData.code || 'COMPLETE_REWORK_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ReworkEntry> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while completing rework',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Cancel rework
   */
  async cancelRework(reworkId: string, reason: string): Promise<ReworkEntry> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/${reworkId}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reason
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to cancel rework',
          errorData.code || 'CANCEL_REWORK_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ReworkEntry> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while cancelling rework',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get rework history for panel
   */
  async getReworkHistory(panelId: string): Promise<ReworkEntry[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/history/${panelId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get rework history',
          errorData.code || 'GET_HISTORY_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ReworkEntry[]> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting rework history',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get failure reasons for panel
   */
  async getFailureReasons(panelId: string): Promise<FailureReasons | null> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/failure-reasons/${panelId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get failure reasons',
          errorData.code || 'GET_FAILURE_REASONS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<FailureReasons> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting failure reasons',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get rework statistics
   */
  async getReworkStatistics(): Promise<ReworkStatistics> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/statistics`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get rework statistics',
          errorData.code || 'GET_STATISTICS_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ReworkStatistics> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting rework statistics',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get all rework queues
   */
  async getAllReworkQueues(): Promise<Record<string, ReworkEntry[]>> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/rework-flow/queues`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get all rework queues',
          errorData.code || 'GET_ALL_QUEUES_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<Record<string, ReworkEntry[]>> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting all rework queues',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }
}

// Create and export a singleton instance
const reworkFlowService = new ReworkFlowService();
export default reworkFlowService;
