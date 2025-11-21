/**
 * usePassFailInterface Hook Tests
 * Tests for the pass/fail interface hook logic
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import usePassFailInterface from '../usePassFailInterface';
import stationWorkflowService from '../../services/stationWorkflowService';

// Mock the service
jest.mock('../../services/stationWorkflowService', () => ({
  validateStationCriteria: jest.fn(),
  getStationCriteriaConfig: jest.fn()
}));

const mockStationWorkflowService = stationWorkflowService as jest.Mocked<typeof stationWorkflowService>;

const mockCriteriaConfig = {
  stationId: 'STATION_1',
  line: 'LINE_1',
  stationName: 'Assembly & EL',
  allCriteria: {
    solderJoints: {
      id: 'solder_joints',
      label: 'Solder Joints',
      type: 'boolean',
      required: true,
      weight: 20
    },
    stringSpacing: {
      id: 'string_spacing',
      label: 'String Spacing',
      type: 'boolean',
      required: true,
      weight: 15
    },
    wattageVerification: {
      id: 'wattage_verification',
      label: 'Wattage Verification',
      type: 'number',
      required: true,
      weight: 25,
      minValue: 0,
      maxValue: 1000
    }
  }
};

const defaultProps = {
  stationId: 'STATION_1',
  line: 'LINE_1' as const,
  panelId: 'PANEL_123',
  onResult: jest.fn(),
  onError: jest.fn()
};

describe('usePassFailInterface', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStationWorkflowService.getStationCriteriaConfig.mockResolvedValue(mockCriteriaConfig);
  });

  test('initializes with correct default state', () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    expect(result.current.isProcessing).toBe(false);
    expect(result.current.lastAction).toBe(null);
    expect(result.current.criteriaConfig).toBe(null);
    expect(result.current.audioEnabled).toBe(true);
    expect(result.current.showFailModal).toBe(false);
    expect(result.current.error).toBe(null);
    expect(result.current.isReady).toBe(false);
  });

  test('loads criteria configuration on mount', async () => {
    renderHook(() => usePassFailInterface(defaultProps));

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(mockStationWorkflowService.getStationCriteriaConfig).toHaveBeenCalledWith('STATION_1', 'LINE_1');
  });

  test('handles criteria config loading error', async () => {
    const errorMessage = 'Failed to load config';
    mockStationWorkflowService.getStationCriteriaConfig.mockRejectedValue(new Error(errorMessage));

    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(result.current.error).toBe('Failed to load criteria configuration');
    expect(defaultProps.onError).toHaveBeenCalledWith('Failed to load criteria configuration');
  });

  test('handlePass creates correct criteria data and calls service', async () => {
    const mockValidationResult = {
      overallResult: 'PASS',
      percentageScore: 100
    };
    mockStationWorkflowService.validateStationCriteria.mockResolvedValue(mockValidationResult);

    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Wait for criteria config to load
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    await act(async () => {
      result.current.handlePass();
    });

    expect(mockStationWorkflowService.validateStationCriteria).toHaveBeenCalledWith(
      'STATION_1',
      'LINE_1',
      {
        solderJoints: true,
        stringSpacing: true,
        wattageVerification: 800 // 80% of max value
      }
    );

    expect(defaultProps.onResult).toHaveBeenCalledWith(mockValidationResult);
    expect(result.current.isProcessing).toBe(false);
  });

  test('handlePass handles validation error', async () => {
    const errorMessage = 'Validation failed';
    mockStationWorkflowService.validateStationCriteria.mockRejectedValue(new Error(errorMessage));

    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Wait for criteria config to load
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    // Wait for handlePass to complete (including error handling)
    await act(async () => {
      await result.current.handlePass();
    });

    // Wait for state updates to propagate
    await waitFor(() => {
      expect(result.current.error).toBe('Failed to process pass result');
    });

    expect(defaultProps.onError).toHaveBeenCalledWith('Failed to process pass result');
  });

  test('handleFail opens modal', async () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Wait for criteria config to load
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    act(() => {
      result.current.handleFail();
    });

    expect(result.current.showFailModal).toBe(true);
  });

  test('handleFailConfirm creates correct criteria data with failures', async () => {
    const mockValidationResult = {
      overallResult: 'FAIL',
      percentageScore: 50
    };
    mockStationWorkflowService.validateStationCriteria.mockResolvedValue(mockValidationResult);

    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Wait for criteria config to load
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const failedCriteria = ['solderJoints', 'wattageVerification'];

    await act(async () => {
      result.current.handleFailConfirm(failedCriteria);
    });

    expect(mockStationWorkflowService.validateStationCriteria).toHaveBeenCalledWith(
      'STATION_1',
      'LINE_1',
      {
        solderJoints: false, // Failed
        stringSpacing: true, // Passed
        wattageVerification: -1 // Failed (below min value)
      }
    );

    expect(defaultProps.onResult).toHaveBeenCalledWith(mockValidationResult);
  });

  test('handleFailConfirm handles validation error', async () => {
    const errorMessage = 'Validation failed';
    mockStationWorkflowService.validateStationCriteria.mockRejectedValue(new Error(errorMessage));

    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Wait for criteria config to load
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    // Wait for handleFailConfirm to complete (including error handling)
    await act(async () => {
      await result.current.handleFailConfirm(['solderJoints']);
    });

    // Wait for state updates to propagate
    await waitFor(() => {
      expect(result.current.error).toBe('Failed to process fail result');
    });

    expect(defaultProps.onError).toHaveBeenCalledWith('Failed to process fail result');
  });

  test('handleFailModalClose closes modal', async () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Wait for criteria config to load
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    // Open modal first
    act(() => {
      result.current.handleFail();
    });

    expect(result.current.showFailModal).toBe(true);

    // Close modal
    act(() => {
      result.current.handleFailModalClose();
    });

    expect(result.current.showFailModal).toBe(false);
  });

  test('toggleAudio toggles audio state', () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    expect(result.current.audioEnabled).toBe(true);

    act(() => {
      result.current.toggleAudio();
    });

    expect(result.current.audioEnabled).toBe(false);

    act(() => {
      result.current.toggleAudio();
    });

    expect(result.current.audioEnabled).toBe(true);
  });

  test('clearError clears error state', async () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Set an error
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBe(null);
  });

  test('playAudio does not play when audio is disabled', () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Mock Audio constructor
    const mockAudio = {
      src: '',
      volume: 0,
      play: jest.fn()
    };
    (global as any).Audio = jest.fn(() => mockAudio);

    act(() => {
      result.current.toggleAudio(); // Disable audio
    });

    act(() => {
      result.current.playAudio('pass');
    });

    expect(mockAudio.play).not.toHaveBeenCalled();
  });

  test('playAudio plays when audio is enabled', () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Mock Audio constructor
    const mockAudio = {
      src: '',
      volume: 0,
      play: jest.fn()
    };
    (global as any).Audio = jest.fn(() => mockAudio);

    act(() => {
      result.current.playAudio('pass');
    });

    expect(mockAudio.src).toBe('/sounds/pass.mp3');
    expect(mockAudio.volume).toBe(0.7);
    expect(mockAudio.play).toHaveBeenCalled();
  });

  test('createCriteriaData handles different criterion types correctly', async () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    // Wait for criteria config to load
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    // Test with all passing
    const passData = result.current.createCriteriaData(true);
    expect(passData).toEqual({
      solderJoints: true,
      stringSpacing: true,
      wattageVerification: 800
    });

    // Test with failures
    const failData = result.current.createCriteriaData(false, ['solderJoints']);
    expect(failData).toEqual({
      solderJoints: false, // Failed
      stringSpacing: true, // Passed
      wattageVerification: 800 // Passed
    });
  });

  test('isReady is true when criteria config is loaded and not processing', async () => {
    const { result } = renderHook(() => usePassFailInterface(defaultProps));

    expect(result.current.isReady).toBe(false);

    // Wait for criteria config to load
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(result.current.isReady).toBe(true);
  });
});
