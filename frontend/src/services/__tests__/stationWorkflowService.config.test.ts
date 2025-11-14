/**
 * Station Workflow Service Configuration Tests
 * Tests for station configuration service methods
 */

// Jest imports
import stationWorkflowService from '../stationWorkflowService';

// Mock fetch
global.fetch = jest.fn();

describe('StationWorkflowService - Configuration Methods', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (stationWorkflowService as any).baseUrl = 'http://localhost:3000';
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getAllStationConfigs', () => {
    test('should fetch all station configurations successfully', async () => {
      const mockStations = [
        {
          id: 'STATION_1_LINE_1',
          physicalId: 'S1L1',
          logicalStation: 'STATION_1',
          line: 'LINE_1',
          stationType: 'ASSEMBLY_EL',
          status: 'IDLE'
        },
        {
          id: 'STATION_1_LINE_2',
          physicalId: 'S1L2',
          logicalStation: 'STATION_1',
          line: 'LINE_2',
          stationType: 'ASSEMBLY_EL',
          status: 'IDLE'
        }
      ];

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: mockStations
        })
      });

      const result = await stationWorkflowService.getAllStationConfigs();

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/v1/stations/config/all',
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );
      expect(result).toEqual(mockStations);
    });

    test('should handle API error', async () => {
      (fetch as any).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          success: false,
          message: 'Failed to get station configurations',
          code: 'CONFIG_ERROR'
        })
      });

      await expect(stationWorkflowService.getAllStationConfigs()).rejects.toThrow(
        'Failed to get station configurations'
      );
    });

    test('should handle network error', async () => {
      (fetch as any).mockRejectedValueOnce(new Error('Network error'));

      await expect(stationWorkflowService.getAllStationConfigs()).rejects.toThrow(
        'Unknown error occurred while getting station configurations'
      );
    });
  });

  describe('getStationsByLine', () => {
    test('should fetch stations by line successfully', async () => {
      const mockStations = [
        {
          id: 'STATION_1_LINE_1',
          physicalId: 'S1L1',
          line: 'LINE_1',
          stationType: 'ASSEMBLY_EL'
        },
        {
          id: 'STATION_2_LINE_1',
          physicalId: 'S2L1',
          line: 'LINE_1',
          stationType: 'FRAMING'
        }
      ];

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: mockStations
        })
      });

      const result = await stationWorkflowService.getStationsByLine('LINE_1');

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/v1/stations/config/line/LINE_1',
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );
      expect(result).toEqual(mockStations);
    });

    test('should handle API error for invalid line', async () => {
      (fetch as any).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          success: false,
          message: 'Invalid line identifier',
          code: 'INVALID_LINE'
        })
      });

      await expect(stationWorkflowService.getStationsByLine('INVALID_LINE' as any)).rejects.toThrow(
        'Invalid line identifier'
      );
    });
  });

  describe('getStationWorkflowConfig', () => {
    test('should fetch station workflow configuration successfully', async () => {
      const mockConfig = {
        station: {
          id: 'STATION_1_LINE_1',
          physicalId: 'S1L1',
          line: 'LINE_1',
          stationType: 'ASSEMBLY_EL',
          status: 'IDLE'
        },
        stationType: {
          id: 'ASSEMBLY_EL',
          name: 'Assembly & EL',
          qualityChecks: ['EL_TEST', 'VISUAL_INSPECTION'],
          equipment: ['EL_TESTER', 'ASSEMBLY_TOOLS'],
          safetyRequirements: ['SAFETY_GLASSES']
        },
        lineConfig: {
          additionalChecks: ['MIRROR_EXAMINATION'],
          equipment: ['MIRROR_TEST_DEVICE']
        },
        qualityChecks: ['EL_TEST', 'VISUAL_INSPECTION', 'MIRROR_EXAMINATION'],
        equipment: ['EL_TESTER', 'ASSEMBLY_TOOLS', 'MIRROR_TEST_DEVICE'],
        safetyRequirements: ['SAFETY_GLASSES'],
        processingTime: 8,
        maxConcurrentPanels: 1,
        requiresOperator: true
      };

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: mockConfig
        })
      });

      const result = await stationWorkflowService.getStationWorkflowConfig(1);

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/v1/stations/config/1/workflow',
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );
      expect(result).toEqual(mockConfig);
    });

    test('should handle API error for non-existent station', async () => {
      (fetch as any).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          success: false,
          message: 'Station not found',
          code: 'STATION_NOT_FOUND'
        })
      });

      await expect(stationWorkflowService.getStationWorkflowConfig(999)).rejects.toThrow(
        'Station not found'
      );
    });
  });

  describe('updateStationStatus', () => {
    test('should update station status successfully', async () => {
      const mockUpdatedStation = {
        id: 'STATION_1_LINE_1',
        status: 'BUSY',
        reason: 'Processing panel',
        lastUpdate: '2024-01-01T00:00:00.000Z'
      };

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: mockUpdatedStation
        })
      });

      const result = await stationWorkflowService.updateStationStatus(1, 'BUSY', { reason: 'Processing panel' });

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/v1/stations/1/status',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: 'BUSY',
            updateData: { reason: 'Processing panel' }
          }),
        }
      );
      expect(result).toEqual(mockUpdatedStation);
    });

    test('should handle API error for invalid status', async () => {
      (fetch as any).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          success: false,
          message: 'Invalid status',
          code: 'INVALID_STATUS'
        })
      });

      await expect(stationWorkflowService.updateStationStatus(1, 'INVALID_STATUS')).rejects.toThrow(
        'Invalid status'
      );
    });
  });

  describe('assignPanelToStation', () => {
    test('should assign panel to station successfully', async () => {
      const mockUpdatedStation = {
        id: 'STATION_1_LINE_1',
        currentPanel: 'PANEL_123',
        operator: 'OPERATOR_456',
        status: 'BUSY',
        panelAssignedAt: '2024-01-01T00:00:00.000Z'
      };

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: mockUpdatedStation
        })
      });

      const result = await stationWorkflowService.assignPanelToStation(1, 'PANEL_123', 'OPERATOR_456');

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/v1/stations/1/assign-panel',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            panelId: 'PANEL_123',
            operatorId: 'OPERATOR_456'
          }),
        }
      );
      expect(result).toEqual(mockUpdatedStation);
    });

    test('should handle API error when station not available', async () => {
      (fetch as any).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          success: false,
          message: 'Station not available',
          code: 'STATION_NOT_AVAILABLE'
        })
      });

      await expect(stationWorkflowService.assignPanelToStation(1, 'PANEL_123', 'OPERATOR_456')).rejects.toThrow(
        'Station not available'
      );
    });
  });

  describe('releasePanelFromStation', () => {
    test('should release panel from station successfully', async () => {
      const mockUpdatedStation = {
        id: 'STATION_1_LINE_1',
        currentPanel: null as any,
        operator: null as any,
        status: 'IDLE',
        panelReleasedAt: '2024-01-01T00:00:00.000Z'
      };

      (fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: mockUpdatedStation
        })
      });

      const result = await stationWorkflowService.releasePanelFromStation(1, 'PANEL_123');

      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/v1/stations/1/release-panel',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            panelId: 'PANEL_123'
          }),
        }
      );
      expect(result).toEqual(mockUpdatedStation);
    });

    test('should handle API error when panel not assigned', async () => {
      (fetch as any).mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          success: false,
          message: 'Panel not assigned to station',
          code: 'PANEL_NOT_ASSIGNED'
        })
      });

      await expect(stationWorkflowService.releasePanelFromStation(1, 'WRONG_PANEL')).rejects.toThrow(
        'Panel not assigned to station'
      );
    });
  });
});
