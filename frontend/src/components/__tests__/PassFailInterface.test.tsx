/**
 * Pass/Fail Interface Component Tests
 * Tests for the one-touch pass/fail interface components
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import PassFailInterface from '../PassFailInterface';
import usePassFailInterface from '../../hooks/usePassFailInterface';

// Mock the hook
jest.mock('../../hooks/usePassFailInterface');
const mockUsePassFailInterface = usePassFailInterface as jest.MockedFunction<typeof usePassFailInterface>;

// Mock the service
jest.mock('../../services/stationWorkflowService', () => ({
  validateStationCriteria: jest.fn(),
  getStationCriteriaConfig: jest.fn()
}));

const mockCriteriaConfig = {
  stationId: 'STATION_1',
  line: 'LINE_1',
  stationName: 'Assembly & EL',
  allCriteria: {
    solderJoints: {
      id: 'solder_joints',
      label: 'Solder Joints',
      description: 'All solder joints are properly formed and secure',
      type: 'boolean',
      required: true,
      weight: 20
    },
    stringSpacing: {
      id: 'string_spacing',
      label: 'String Spacing',
      description: 'String spacing is uniform and within tolerance',
      type: 'boolean',
      required: true,
      weight: 15
    },
    wattageVerification: {
      id: 'wattage_verification',
      label: 'Wattage Verification',
      description: 'Wattage meets specifications',
      type: 'number',
      required: true,
      weight: 25,
      minValue: 0,
      maxValue: 1000
    }
  }
};

const defaultMockReturn = {
  isProcessing: false,
  lastAction: null,
  criteriaConfig: mockCriteriaConfig,
  audioEnabled: true,
  showFailModal: false,
  error: null,
  isReady: true,
  handlePass: jest.fn(),
  handleFail: jest.fn(),
  handleFailConfirm: jest.fn(),
  handleFailModalClose: jest.fn(),
  toggleAudio: jest.fn(),
  clearError: jest.fn(),
  playAudio: jest.fn()
};

describe('PassFailInterface', () => {
  const defaultProps = {
    stationId: 'STATION_1',
    line: 'LINE_1' as const,
    panelId: 'PANEL_123',
    onResult: jest.fn(),
    onError: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePassFailInterface.mockReturnValue(defaultMockReturn);
  });

  test('renders pass and fail buttons', () => {
    render(<PassFailInterface {...defaultProps} />);
    
    expect(screen.getByText('PASS')).toBeInTheDocument();
    expect(screen.getByText('FAIL')).toBeInTheDocument();
    expect(screen.getByText('Auto-checks all criteria')).toBeInTheDocument();
    expect(screen.getByText('Select failed criteria')).toBeInTheDocument();
  });

  test('renders audio toggle button', () => {
    render(<PassFailInterface {...defaultProps} />);
    
    const audioButton = screen.getByTitle('Disable audio');
    expect(audioButton).toBeInTheDocument();
  });

  test('calls handlePass when pass button is clicked', () => {
    const mockHandlePass = jest.fn();
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      handlePass: mockHandlePass
    });

    render(<PassFailInterface {...defaultProps} />);
    
    const passButton = screen.getByText('PASS');
    fireEvent.click(passButton);
    
    expect(mockHandlePass).toHaveBeenCalledTimes(1);
  });

  test('calls handleFail when fail button is clicked', () => {
    const mockHandleFail = jest.fn();
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      handleFail: mockHandleFail
    });

    render(<PassFailInterface {...defaultProps} />);
    
    const failButton = screen.getByText('FAIL');
    fireEvent.click(failButton);
    
    expect(mockHandleFail).toHaveBeenCalledTimes(1);
  });

  test('calls toggleAudio when audio button is clicked', () => {
    const mockToggleAudio = jest.fn();
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      toggleAudio: mockToggleAudio
    });

    render(<PassFailInterface {...defaultProps} />);
    
    const audioButton = screen.getByTitle('Disable audio');
    fireEvent.click(audioButton);
    
    expect(mockToggleAudio).toHaveBeenCalledTimes(1);
  });

  test('shows processing state when isProcessing is true', () => {
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      isProcessing: true,
      lastAction: 'pass'
    });

    render(<PassFailInterface {...defaultProps} />);
    
    expect(screen.getByText('Processing...')).toBeInTheDocument();
    expect(screen.getByText('Processing inspection result...')).toBeInTheDocument();
  });

  test('shows error message when error is present', () => {
    const errorMessage = 'Test error message';
    const mockClearError = jest.fn();
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      error: errorMessage,
      clearError: mockClearError
    });

    render(<PassFailInterface {...defaultProps} />);
    
    expect(screen.getByText(errorMessage)).toBeInTheDocument();
    
    const clearButton = screen.getByText('×');
    fireEvent.click(clearButton);
    expect(mockClearError).toHaveBeenCalledTimes(1);
  });

  test('shows loading state when criteria config is not loaded', () => {
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      criteriaConfig: null,
      isReady: false
    });

    render(<PassFailInterface {...defaultProps} />);
    
    expect(screen.getByText('Loading criteria configuration...')).toBeInTheDocument();
  });

  test('disables buttons when not ready', () => {
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      isReady: false
    });

    render(<PassFailInterface {...defaultProps} />);
    
    const passButton = screen.getByText('PASS');
    const failButton = screen.getByText('FAIL');
    
    expect(passButton).toBeDisabled();
    expect(failButton).toBeDisabled();
  });

  test('disables buttons when disabled prop is true', () => {
    render(<PassFailInterface {...defaultProps} disabled={true} />);
    
    const passButton = screen.getByText('PASS');
    const failButton = screen.getByText('FAIL');
    
    expect(passButton).toBeDisabled();
    expect(failButton).toBeDisabled();
  });

  test('shows fail modal when showFailModal is true', () => {
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      showFailModal: true
    });

    render(<PassFailInterface {...defaultProps} />);
    
    expect(screen.getByText('Select Failed Criteria')).toBeInTheDocument();
    expect(screen.getByText('Select which criteria failed for this panel')).toBeInTheDocument();
  });

  test('applies custom className', () => {
    const customClass = 'custom-class';
    render(<PassFailInterface {...defaultProps} className={customClass} />);
    
    const container = screen.getByText('PASS').closest('.pass-fail-interface');
    expect(container).toHaveClass(customClass);
  });

  test('shows correct audio button state', () => {
    // Test audio enabled state
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      audioEnabled: true
    });

    const { rerender } = render(<PassFailInterface {...defaultProps} />);
    expect(screen.getByTitle('Disable audio')).toBeInTheDocument();

    // Test audio disabled state
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      audioEnabled: false
    });

    rerender(<PassFailInterface {...defaultProps} />);
    expect(screen.getByTitle('Enable audio')).toBeInTheDocument();
  });

  test('shows animation classes when lastAction is set', () => {
    mockUsePassFailInterface.mockReturnValue({
      ...defaultMockReturn,
      lastAction: 'pass'
    });

    render(<PassFailInterface {...defaultProps} />);
    
    const passButton = screen.getByText('PASS');
    expect(passButton.closest('button')).toHaveClass('animate-pulse', 'bg-green-400');
  });
});
