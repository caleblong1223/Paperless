/**
 * Line-Specific Test Handler Component Tests
 * Tests for the line-specific test handler component
 */

// lucide-react is mocked via moduleNameMapper in jest.config.cjs

// Mock the service BEFORE any imports
jest.mock('../../services/stationWorkflowService', () => ({
  validateStationCriteria: jest.fn(),
  getStationCriteriaConfig: jest.fn()
}));

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import LineSpecificTestHandler from '../LineSpecificTestHandler';

const defaultProps = {
  stationId: 'STATION_1',
  line: 'LINE_1' as const,
  panelId: 'PANEL_123',
  onTestChange: jest.fn(),
  onValidationChange: jest.fn()
};

describe('LineSpecificTestHandler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Cleanup to prevent memory leaks
    jest.clearAllMocks();
  });

  test('renders line-specific tests for LINE_1', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    expect(screen.getByText('Line-Specific Tests')).toBeInTheDocument();
    expect(screen.getByText('Tests specific to LINE_1 - Mirror examination required')).toBeInTheDocument();
    expect(screen.getByText('Mirror Examination')).toBeInTheDocument();
    expect(screen.getByText('Mirror examination completed (Line 1 only)')).toBeInTheDocument();
  });

  test('renders line-specific tests for LINE_2', () => {
    render(<LineSpecificTestHandler {...defaultProps} line="LINE_2" />);
    
    expect(screen.getByText('Tests specific to LINE_2 - Second EL test required')).toBeInTheDocument();
    expect(screen.getByText('Second EL Test')).toBeInTheDocument();
    expect(screen.getByText('Second EL test completed (Line 2 only)')).toBeInTheDocument();
  });

  test('shows N/A tests for LINE_1', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    expect(screen.getByText('Not Applicable for LINE_1')).toBeInTheDocument();
    expect(screen.getByText('Second EL Test')).toBeInTheDocument();
    expect(screen.getByText('Not applicable for LINE_1')).toBeInTheDocument();
  });

  test('shows N/A tests for LINE_2', () => {
    render(<LineSpecificTestHandler {...defaultProps} line="LINE_2" />);
    
    expect(screen.getByText('Not Applicable for LINE_2')).toBeInTheDocument();
    expect(screen.getByText('Mirror Examination')).toBeInTheDocument();
    expect(screen.getByText('Not applicable for LINE_2')).toBeInTheDocument();
  });

  test('handles test result changes', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    const passButton = screen.getByText('Pass');
    fireEvent.click(passButton);
    
    expect(defaultProps.onTestChange).toHaveBeenCalledWith('mirror_examination', {
      status: 'PASS',
      timestamp: expect.any(String),
      value: true
    });
  });

  test('handles fail button click', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    const failButton = screen.getByText('Fail');
    fireEvent.click(failButton);
    
    expect(defaultProps.onTestChange).toHaveBeenCalledWith('mirror_examination', {
      status: 'FAIL',
      timestamp: expect.any(String),
      value: false
    });
  });

  test('handles N/A button click', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    const naButton = screen.getByText('N/A');
    fireEvent.click(naButton);
    
    expect(defaultProps.onTestChange).toHaveBeenCalledWith('mirror_examination', {
      status: 'N/A',
      timestamp: expect.any(String)
    });
  });

  test('shows validation errors when required tests are not completed', async () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    // Initially should show validation error for required test
    await waitFor(() => {
      expect(screen.getByText('Validation Errors')).toBeInTheDocument();
      expect(screen.getByText(/Mirror Examination is required/i)).toBeInTheDocument();
    });
  });

  test('calls onValidationChange when validation state changes', async () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    // Initially invalid (required test not completed)
    await waitFor(() => {
      expect(defaultProps.onValidationChange).toHaveBeenCalledWith(false);
    });

    // Complete the required test
    const passButton = screen.getByText('Pass');
    fireEvent.click(passButton);
    
    await waitFor(() => {
      expect(defaultProps.onValidationChange).toHaveBeenCalledWith(true);
    });
  });

  test('hides action buttons when disabled prop is true', () => {
    render(<LineSpecificTestHandler {...defaultProps} disabled={true} />);
    
    expect(screen.queryByText('Pass')).not.toBeInTheDocument();
    expect(screen.queryByText('Fail')).not.toBeInTheDocument();
    expect(screen.queryByText('N/A')).not.toBeInTheDocument();
  });

  test('shows test summary', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    expect(screen.getByText('Test Summary')).toBeInTheDocument();
    expect(screen.getByText('Applicable Tests:')).toBeInTheDocument();
    expect(screen.getByText('N/A Tests:')).toBeInTheDocument();
    expect(screen.getByText('Status:')).toBeInTheDocument();
  });

  test('handles initial results correctly', () => {
    const initialResults = {
      mirror_examination: {
        status: 'PASS',
        timestamp: '2024-01-01T00:00:00Z'
      }
    };

    render(<LineSpecificTestHandler {...defaultProps} initialResults={initialResults} />);
    
    // Should show as completed
    expect(screen.getByText('Pass')).toHaveClass('bg-green-600', 'text-white');
  });

  test('shows timestamp for completed tests', () => {
    const initialResults = {
      mirror_examination: {
        status: 'PASS',
        timestamp: '2024-01-01T12:30:00Z'
      }
    };

    const spy = jest.spyOn(Date.prototype, 'toLocaleTimeString').mockReturnValue('12:30:00 PM');
    render(<LineSpecificTestHandler {...defaultProps} initialResults={initialResults} />);
    
    expect(screen.getByText('12:30:00 PM')).toBeInTheDocument();
    spy.mockRestore();
  });

  test('shows reason for N/A tests', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    const badges = screen.getAllByText(/Not applicable for LINE_1/i);
    expect(badges.length).toBeGreaterThan(0);
  });

  test('applies custom className', () => {
    const customClass = 'custom-class';
    render(<LineSpecificTestHandler {...defaultProps} className={customClass} />);
    
    const container = screen.getByText('Line-Specific Tests').closest('.line-specific-test-handler');
    expect(container).toHaveClass(customClass);
  });

  test('shows completion percentage', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    expect(screen.getByText('Completed:')).toBeInTheDocument();
  });

  test('handles LINE_2 specific tests', () => {
    render(<LineSpecificTestHandler {...defaultProps} line="LINE_2" />);
    
    expect(screen.getByText('Required Tests for LINE_2')).toBeInTheDocument();
    expect(screen.getByText('Second EL Test')).toBeInTheDocument();
  });

  test('shows different icons for different test types', () => {
    render(<LineSpecificTestHandler {...defaultProps} />);
    
    // Mirror examination should have Eye icon
    expect(screen.getByTestId('eye-icon')).toBeInTheDocument();
  });

  test('handles test result with reason', () => {
    const initialResults = {
      mirror_examination: {
        status: 'FAIL',
        timestamp: '2024-01-01T00:00:00Z',
        reason: 'Defect found'
      }
    };

    render(<LineSpecificTestHandler {...defaultProps} initialResults={initialResults} />);
    
    expect(screen.getByText('Reason: Defect found')).toBeInTheDocument();
  });
});
