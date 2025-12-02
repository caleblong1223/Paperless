/**
 * Manual Entry Fields Component Tests
 * Tests for the manual entry fields component
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import ManualEntryFields from '../ManualEntryFields';

// Mock the service
jest.mock('../../services/stationWorkflowService', () => ({
  validateStationCriteria: jest.fn(),
  getStationCriteriaConfig: jest.fn()
}));

jest.mock('lucide-react', () => {
  const React = require('react');
  const MockIcon = ({ 'data-testid': dataTestId, ...props }: any) =>
    React.createElement('svg', { 'data-testid': dataTestId, ...props });

  return {
    Calculator: (props: any) => React.createElement(MockIcon, { ...props, 'data-testid': 'calculator-icon' }),
    Save: (props: any) => React.createElement(MockIcon, { ...props, 'data-testid': 'save-icon' }),
    RotateCcw: (props: any) => React.createElement(MockIcon, { ...props, 'data-testid': 'reset-icon' }),
    CheckCircle: (props: any) => React.createElement(MockIcon, { ...props, 'data-testid': 'check-icon' }),
    AlertTriangle: (props: any) => React.createElement(MockIcon, { ...props, 'data-testid': 'alert-icon' }),
    Loader2: (props: any) => React.createElement(MockIcon, { ...props, 'data-testid': 'loader-icon' })
  };
});

const defaultProps = {
  stationId: 'STATION_4',
  line: 'LINE_1' as const,
  panelId: 'PANEL_123',
  onDataChange: jest.fn(),
  onValidationChange: jest.fn()
};

describe('ManualEntryFields', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders all input fields', () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    expect(screen.getByText('Electrical Measurements')).toBeInTheDocument();
    expect(screen.getByText('Wattage (Pmax)')).toBeInTheDocument();
    expect(screen.getByText('Vmp')).toBeInTheDocument();
    expect(screen.getByText('Imp')).toBeInTheDocument();
    expect(screen.getByText('Save')).toBeInTheDocument();
  });

  test('renders virtual keyboard when input is focused', () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.focus(wattageInput);
    
    expect(screen.getByText('Virtual Keyboard')).toBeInTheDocument();
    expect(screen.getByText('Clear')).toBeInTheDocument();
    expect(screen.getByText('Enter')).toBeInTheDocument();
  });

  test('handles input changes correctly', () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.change(wattageInput, { target: { value: '350.5' } });
    
    expect(wattageInput).toHaveValue('350.5');
    expect(defaultProps.onDataChange).toHaveBeenCalled();
  });

  test('validates input values correctly', async () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    // Test valid input
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.change(wattageInput, { target: { value: '350' } });
    
    await waitFor(() => {
      expect(screen.getByText('Wattage (Pmax): Valid')).toBeInTheDocument();
    });

    // Test invalid input
    fireEvent.change(wattageInput, { target: { value: '1500' } });
    
    await waitFor(() => {
      expect(screen.getByText('Must be no more than 1000W')).toBeInTheDocument();
    });
  });

  test('handles virtual keyboard input', () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.focus(wattageInput);
    
    const key1 = screen.getByText('1');
    fireEvent.click(key1);
    
    expect(wattageInput).toHaveValue('1.0');
  });

  test('handles virtual keyboard backspace', () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.focus(wattageInput);
    
    // Enter some digits
    fireEvent.click(screen.getByText('3'));
    fireEvent.click(screen.getByText('5'));
    fireEvent.click(screen.getByText('0'));
    
    expect(wattageInput).toHaveValue('350.0');
    
    // Backspace
    fireEvent.click(screen.getByText('←'));
    
    expect(wattageInput).toHaveValue('35.0');
  });

  test('handles virtual keyboard clear', () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.focus(wattageInput);
    
    // Enter some digits
    fireEvent.click(screen.getByText('3'));
    fireEvent.click(screen.getByText('5'));
    fireEvent.click(screen.getByText('0'));
    
    expect(wattageInput).toHaveValue('350.0');
    
    // Clear
    fireEvent.click(screen.getByText('Clear'));
    
    expect(wattageInput).toHaveValue('');
  });

  test('handles virtual keyboard enter', () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.focus(wattageInput);
    
    expect(screen.getByText('Virtual Keyboard')).toBeInTheDocument();
    
    fireEvent.click(screen.getByText('Enter'));
    
    expect(screen.queryByText('Virtual Keyboard')).not.toBeInTheDocument();
  });

  test('handles save button click', async () => {
    jest.useFakeTimers();
    render(<ManualEntryFields {...defaultProps} />);
    
    // Fill in valid data
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    const vmpInput = screen.getByPlaceholderText('Enter vmp');
    const impInput = screen.getByPlaceholderText('Enter imp');
    
    fireEvent.change(wattageInput, { target: { value: '350' } });
    fireEvent.change(vmpInput, { target: { value: '40.5' } });
    fireEvent.change(impInput, { target: { value: '8.6' } });
    
    const saveButton = screen.getByRole('button', { name: /save/i });
    fireEvent.click(saveButton);
    
    expect(screen.getByText('Saving...')).toBeInTheDocument();
    
    // Fast-forward the simulated save delay
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });

    expect(screen.getByText('Save')).toBeInTheDocument();

    jest.useRealTimers();
  });

  test('handles reset button click', () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    // Fill in some data
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.change(wattageInput, { target: { value: '350' } });
    
    expect(wattageInput).toHaveValue('350.0');
    
    // Reset
    const resetButton = screen.getByTitle('Reset all fields');
    fireEvent.click(resetButton);
    
    expect(wattageInput).toHaveValue('');
  });

  test('disables inputs when disabled prop is true', () => {
    render(<ManualEntryFields {...defaultProps} disabled={true} />);
    
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    const vmpInput = screen.getByPlaceholderText('Enter vmp');
    const impInput = screen.getByPlaceholderText('Enter imp');
    const saveButton = screen.getByRole('button', { name: /save/i });
    
    expect(wattageInput).toBeDisabled();
    expect(vmpInput).toBeDisabled();
    expect(impInput).toBeDisabled();
    expect(saveButton).toBeDisabled();
  });

  test('shows validation summary', async () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    // Fill in valid data
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.change(wattageInput, { target: { value: '350' } });
    
    await waitFor(() => {
      expect(screen.getByText('Validation Summary')).toBeInTheDocument();
      expect(screen.getByText('Wattage (Pmax): Valid')).toBeInTheDocument();
    });
  });

  test('handles initial data correctly', () => {
    const initialData = {
      wattage: 350,
      vmp: 40.5,
      imp: 8.6,
      timestamp: '2024-01-01T00:00:00Z'
    };

    render(<ManualEntryFields {...defaultProps} initialData={initialData} />);
    
    expect(screen.getByDisplayValue('350.0')).toBeInTheDocument();
    expect(screen.getByDisplayValue('40.50')).toBeInTheDocument();
    expect(screen.getByDisplayValue('8.60')).toBeInTheDocument();
  });

  test('calls onValidationChange when validation state changes', async () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.change(wattageInput, { target: { value: '350' } });
    
    await waitFor(() => {
      expect(defaultProps.onValidationChange).toHaveBeenCalledWith(true);
    });
  });

  test('applies custom className', () => {
    const customClass = 'custom-class';
    render(<ManualEntryFields {...defaultProps} className={customClass} />);
    
    const container = screen.getByText('Electrical Measurements').closest('.manual-entry-fields');
    expect(container).toHaveClass(customClass);
  });

  test('shows last saved time after save', async () => {
    render(<ManualEntryFields {...defaultProps} />);
    
    // Fill in valid data
    const wattageInput = screen.getByPlaceholderText('Enter wattage (pmax)');
    fireEvent.change(wattageInput, { target: { value: '350' } });
    
    const saveButton = screen.getByRole('button', { name: /save/i });
    fireEvent.click(saveButton);
    
    await waitFor(() => {
      expect(screen.getByText(/Saved at/)).toBeInTheDocument();
    }, { timeout: 2000 });
  });
});
