/**
 * Manual Entry Service
 * Service for managing manual entry of electrical measurements
 */

import { StationWorkflowError } from './stationWorkflowService';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  details?: any;
}

interface ElectricalMeasurements {
  wattage: number | null;
  vmp: number | null;
  imp: number | null;
}

interface ManualEntryData {
  stationId: string;
  panelId: string;
  line: string;
  measurements: ElectricalMeasurements;
  timestamp: string;
  createdAt: string;
  updatedAt: string;
}

class ManualEntryService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001';
  }

  /**
   * Save manual entry data for a panel
   */
  async saveManualEntryData(
    stationId: string, 
    panelId: string, 
    line: 'LINE_1' | 'LINE_2', 
    measurements: ElectricalMeasurements,
    timestamp?: string
  ): Promise<ManualEntryData> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/manual-entry/${stationId}/${panelId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          line,
          measurements,
          timestamp: timestamp || new Date().toISOString()
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to save manual entry data',
          errorData.code || 'SAVE_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ManualEntryData> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while saving manual entry data',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get manual entry data for a panel
   */
  async getManualEntryData(
    stationId: string, 
    panelId: string, 
    line: 'LINE_1' | 'LINE_2'
  ): Promise<ManualEntryData | null> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/manual-entry/${stationId}/${panelId}?line=${line}`, {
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
          errorData.message || 'Failed to get manual entry data',
          errorData.code || 'GET_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ManualEntryData> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting manual entry data',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Update manual entry data for a panel
   */
  async updateManualEntryData(
    stationId: string, 
    panelId: string, 
    line: 'LINE_1' | 'LINE_2', 
    measurements: ElectricalMeasurements,
    timestamp?: string
  ): Promise<ManualEntryData> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/manual-entry/${stationId}/${panelId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          line,
          measurements,
          timestamp: timestamp || new Date().toISOString()
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to update manual entry data',
          errorData.code || 'UPDATE_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ManualEntryData> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while updating manual entry data',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Delete manual entry data for a panel
   */
  async deleteManualEntryData(
    stationId: string, 
    panelId: string, 
    line: 'LINE_1' | 'LINE_2'
  ): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/manual-entry/${stationId}/${panelId}?line=${line}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to delete manual entry data',
          errorData.code || 'DELETE_ERROR',
          errorData.details
        );
      }
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while deleting manual entry data',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Get all manual entry data for a station
   */
  async getStationManualEntryData(
    stationId: string, 
    line: 'LINE_1' | 'LINE_2'
  ): Promise<ManualEntryData[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/manual-entry/station/${stationId}?line=${line}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new StationWorkflowError(
          errorData.message || 'Failed to get station manual entry data',
          errorData.code || 'GET_STATION_ERROR',
          errorData.details
        );
      }

      const apiResponse: ApiResponse<ManualEntryData[]> = await response.json();
      return apiResponse.data!;
    } catch (error) {
      if (error instanceof StationWorkflowError) {
        throw error;
      }
      
      throw new StationWorkflowError(
        'Unknown error occurred while getting station manual entry data',
        'UNKNOWN_ERROR',
        { originalError: error }
      );
    }
  }

  /**
   * Validate electrical measurements
   */
  validateMeasurements(measurements: ElectricalMeasurements): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (measurements.wattage !== null && measurements.wattage !== undefined) {
      if (typeof measurements.wattage !== 'number' || isNaN(measurements.wattage)) {
        errors.push('Wattage must be a valid number');
      } else if (measurements.wattage < 0 || measurements.wattage > 1000) {
        errors.push('Wattage must be between 0 and 1000W');
      }
    }

    if (measurements.vmp !== null && measurements.vmp !== undefined) {
      if (typeof measurements.vmp !== 'number' || isNaN(measurements.vmp)) {
        errors.push('Vmp must be a valid number');
      } else if (measurements.vmp < 0 || measurements.vmp > 100) {
        errors.push('Vmp must be between 0 and 100V');
      }
    }

    if (measurements.imp !== null && measurements.imp !== undefined) {
      if (typeof measurements.imp !== 'number' || isNaN(measurements.imp)) {
        errors.push('Imp must be a valid number');
      } else if (measurements.imp < 0 || measurements.imp > 20) {
        errors.push('Imp must be between 0 and 20A');
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Format measurements for display
   */
  formatMeasurements(measurements: ElectricalMeasurements): {
    wattage: string;
    vmp: string;
    imp: string;
  } {
    return {
      wattage: measurements.wattage !== null ? measurements.wattage.toFixed(1) : '',
      vmp: measurements.vmp !== null ? measurements.vmp.toFixed(2) : '',
      imp: measurements.imp !== null ? measurements.imp.toFixed(2) : ''
    };
  }
}

// Create and export a singleton instance
const manualEntryService = new ManualEntryService();
export default manualEntryService;
