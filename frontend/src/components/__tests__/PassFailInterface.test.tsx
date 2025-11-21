/**
 * Pass/Fail Interface Component Tests
 * Tests for the one-touch pass/fail interface components
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';

// Mock lucide-react icons (before other imports that use them)
jest.mock('lucide-react', () => {
  const React = require('react');
  return {
    CheckCircle: () => React.createElement('div', { 'data-testid': 'check-circle' }),
    XCircle: () => React.createElement('div', { 'data-testid': 'x-circle' }),
    AlertTriangle: () => React.createElement('div', { 'data-testid': 'alert-triangle' }),
    Loader2: () => React.createElement('div', { 'data-testid': 'loader-2' }),
    Volume2: () => React.createElement('div', { 'data-testid': 'volume-2' }),
    VolumeX: () => React.createElement('div', { 'data-testid': 'volume-x' })
  };
});

// Mock the service BEFORE importing the component
// Create mocks that will be used by the mock factory
const mockValidateStationCriteria = jest.fn();
const mockGetStationCriteriaConfig = jest.fn();

jest.mock('../../services/stationWorkflowService', () => {
  const actual = jest.requireActual('../../services/stationWorkflowService');
  return {
    __esModule: true,
    default: {
      validateStationCriteria: jest.fn(),
      getStationCriteriaConfig: jest.fn()
    },
    StationWorkflowError: actual.StationWorkflowError || class StationWorkflowError extends Error {
      constructor(message: string) {
        super(message);
        this.name = 'StationWorkflowError';
      }
    }
  };
});

// Import the mocked service and replace the functions with our mocks
import stationWorkflowService from '../../services/stationWorkflowService';
(stationWorkflowService as any).validateStationCriteria = mockValidateStationCriteria;
(stationWorkflowService as any).getStationCriteriaConfig = mockGetStationCriteriaConfig;

// Import component AFTER mocking
import PassFailInterface from '../PassFailInterface';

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

describe('PassFailInterface', () => {
  const defaultProps = {
    stationId: 'STATION_1',
    line: 'LINE_1' as const,
    panelId: 'PANEL_123',
    onPass: jest.fn(),
    onFail: jest.fn(),
    onError: jest.fn()
  };

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mocks and set up default implementations
    mockGetStationCriteriaConfig.mockReset();
    mockValidateStationCriteria.mockReset();
    
    // Mock getStationCriteriaConfig to return config (default for most tests)
    mockGetStationCriteriaConfig.mockResolvedValue(mockCriteriaConfig);
    // Mock validateStationCriteria to return success (default for most tests)
    mockValidateStationCriteria.mockResolvedValue({
      overallResult: 'PASS',
      percentageScore: 100
    });
  });

  test('renders pass and fail buttons', async () => {
    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for criteria config to load
    await waitFor(() => {
      expect(screen.getByText('PASS')).toBeInTheDocument();
    });
    
    expect(screen.getByText('PASS')).toBeInTheDocument();
    expect(screen.getByText('FAIL')).toBeInTheDocument();
    expect(screen.getByText('Auto-checks all criteria')).toBeInTheDocument();
    expect(screen.getByText('Select failed criteria')).toBeInTheDocument();
  });

  test('renders audio toggle button', async () => {
    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for component to render
    await waitFor(() => {
      expect(screen.getByTitle('Disable audio')).toBeInTheDocument();
    });
    
    const audioButton = screen.getByTitle('Disable audio');
    expect(audioButton).toBeInTheDocument();
  });

  test('calls onPass when pass button is clicked', async () => {
    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for criteria config to load
    await waitFor(() => {
      expect(screen.getByText('PASS')).toBeInTheDocument();
    });
    
    const passButton = screen.getByText('PASS').closest('button');
    expect(passButton).not.toBeNull();
    
    await act(async () => {
      if (passButton) {
        fireEvent.click(passButton);
      }
      // Wait for async operations to complete
      await waitFor(() => {
        expect(mockValidateStationCriteria).toHaveBeenCalled();
      }, { timeout: 1000 });
    });
    
    // Wait for onPass to be called after validation completes
    await waitFor(() => {
      expect(defaultProps.onPass).toHaveBeenCalledTimes(1);
    }, { timeout: 2000 });
    
    expect(mockValidateStationCriteria).toHaveBeenCalled();
  });

  test('opens fail modal when fail button is clicked', async () => {
    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for criteria config to load and buttons to be enabled
    await waitFor(() => {
      const failButton = screen.getByText('FAIL').closest('button');
      expect(failButton).not.toBeDisabled();
    }, { timeout: 2000 });
    
    const failButton = screen.getByText('FAIL').closest('button');
    expect(failButton).not.toBeNull();
    
    await act(async () => {
      if (failButton) {
        fireEvent.click(failButton);
      }
    });
    
    // Modal should appear with criteria selection
    await waitFor(() => {
      expect(screen.getByText('Select Failed Criteria')).toBeInTheDocument();
    }, { timeout: 2000 });
  });

  test('toggles audio when audio button is clicked', async () => {
    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for component to render
    await waitFor(() => {
      expect(screen.getByTitle('Disable audio')).toBeInTheDocument();
    });
    
    const audioButton = screen.getByTitle('Disable audio');
    
    await act(async () => {
      fireEvent.click(audioButton);
    });
    
    // Should show "Enable audio" after clicking
    expect(screen.getByTitle('Enable audio')).toBeInTheDocument();
  });

  test('shows processing state when pass button is clicked', async () => {
    // Mock a delayed response to see processing state
    mockValidateStationCriteria.mockImplementation(
      () => new Promise(resolve => setTimeout(() => resolve({
        overallResult: 'PASS',
        percentageScore: 100
      }), 500))
    );

    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for criteria config to load
    await waitFor(() => {
      const passButton = screen.getByText('PASS').closest('button');
      expect(passButton).not.toBeDisabled();
    }, { timeout: 2000 });
    
    const passButton = screen.getByText('PASS').closest('button');
    expect(passButton).not.toBeNull();
    
    await act(async () => {
      if (passButton) {
        fireEvent.click(passButton);
      }
    });
    
    // Should show processing state immediately after click
    await waitFor(() => {
      expect(screen.getByText('Processing...')).toBeInTheDocument();
      expect(screen.getByText('Processing inspection result...')).toBeInTheDocument();
    }, { timeout: 2000 });
  });

  test('shows error message when validation fails', async () => {
    const errorMessage = 'Validation failed';
    mockValidateStationCriteria.mockRejectedValue(new Error(errorMessage));

    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for criteria config to load
    await waitFor(() => {
      expect(screen.getByText('PASS')).toBeInTheDocument();
    });
    
    const passButton = screen.getByText('PASS');
    
    await act(async () => {
      fireEvent.click(passButton);
      // Wait for error to be processed
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    
    expect(defaultProps.onError).toHaveBeenCalled();
  });

  test('shows error when criteria config fails to load', async () => {
    mockGetStationCriteriaConfig.mockRejectedValue(new Error('Failed to load'));

    render(<PassFailInterface {...defaultProps} />);
    
    // Should show error message
    await waitFor(() => {
      expect(screen.getByText('Failed to load criteria configuration')).toBeInTheDocument();
    });
    
    expect(defaultProps.onError).toHaveBeenCalledWith('Failed to load criteria configuration');
  });

  test('disables buttons when criteria config is not loaded', async () => {
    // Mock getStationCriteriaConfig to never resolve
    mockGetStationCriteriaConfig.mockImplementation(
      () => new Promise(() => {}) // Never resolves
    );

    render(<PassFailInterface {...defaultProps} />);
    
    // Buttons should be disabled while loading (criteria config hasn't loaded)
    await waitFor(() => {
      const passButton = screen.getByText('PASS').closest('button');
      const failButton = screen.getByText('FAIL').closest('button');
      expect(passButton).not.toBeNull();
      expect(failButton).not.toBeNull();
      expect(passButton).toBeDisabled();
      expect(failButton).toBeDisabled();
    }, { timeout: 1000 });
  });

  test('disables buttons when disabled prop is true', async () => {
    render(<PassFailInterface {...defaultProps} disabled={true} />);
    
    // Wait for criteria config to load
    await waitFor(() => {
      expect(screen.getByText('PASS')).toBeInTheDocument();
    });
    
    // Get the button elements, not the text nodes
    const passButton = screen.getByText('PASS').closest('button');
    const failButton = screen.getByText('FAIL').closest('button');
    
    expect(passButton).not.toBeNull();
    expect(failButton).not.toBeNull();
    expect(passButton).toBeDisabled();
    expect(failButton).toBeDisabled();
  });

  test('shows fail modal when fail button is clicked', async () => {
    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for criteria config to load and buttons to be enabled
    await waitFor(() => {
      const failButton = screen.getByText('FAIL').closest('button');
      expect(failButton).not.toBeDisabled();
    }, { timeout: 2000 });
    
    const failButton = screen.getByText('FAIL').closest('button');
    expect(failButton).not.toBeNull();
    
    await act(async () => {
      if (failButton) {
        fireEvent.click(failButton);
      }
    });
    
    // Modal should appear
    await waitFor(() => {
      expect(screen.getByText('Select Failed Criteria')).toBeInTheDocument();
      expect(screen.getByText('Select which criteria failed for this panel')).toBeInTheDocument();
    }, { timeout: 2000 });
  });

  test('applies custom className', async () => {
    const customClass = 'custom-class';
    render(<PassFailInterface {...defaultProps} className={customClass} />);
    
    // Wait for criteria config to load
    await waitFor(() => {
      expect(screen.getByText('PASS')).toBeInTheDocument();
    });
    
    const container = screen.getByText('PASS').closest('.pass-fail-interface');
    expect(container).toHaveClass(customClass);
  });

  test('shows correct audio button state', async () => {
    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for component to render
    await waitFor(() => {
      expect(screen.getByTitle('Disable audio')).toBeInTheDocument();
    });
    
    // Initially should be enabled (Disable audio)
    expect(screen.getByTitle('Disable audio')).toBeInTheDocument();

    // Click to disable
    const audioButton = screen.getByTitle('Disable audio');
    await act(async () => {
      fireEvent.click(audioButton);
    });
    
    // Should show "Enable audio" after clicking
    expect(screen.getByTitle('Enable audio')).toBeInTheDocument();
  });

  test('shows animation classes when pass button is clicked', async () => {
    render(<PassFailInterface {...defaultProps} />);
    
    // Wait for criteria config to load
    await waitFor(() => {
      expect(screen.getByText('PASS')).toBeInTheDocument();
    });
    
    const passButtonText = screen.getByText('PASS');
    const passButton = passButtonText.closest('button');
    expect(passButton).not.toBeNull();
    
    await act(async () => {
      if (passButton) {
        fireEvent.click(passButton);
      }
    });
    
    // Button should have animation classes during processing
    await waitFor(() => {
      const buttonElement = screen.getByText('PASS').closest('button');
      expect(buttonElement).toHaveClass('animate-pulse');
    }, { timeout: 1000 });
    
    // Wait for processing to complete
    await waitFor(() => {
      expect(defaultProps.onPass).toHaveBeenCalled();
    }, { timeout: 2000 });
  });
});
