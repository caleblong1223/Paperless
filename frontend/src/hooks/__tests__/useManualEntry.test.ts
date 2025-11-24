/**
 * useManualEntry Hook Tests
 * Tests for the manual entry hook logic
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import useManualEntry from '../useManualEntry';
import manualEntryService from '../../services/manualEntryService';

jest.mock('../../services/manualEntryService', () => ({
  __esModule: true,
  default: {
    saveManualEntryData: jest.fn(),
    getManualEntryData: jest.fn()
  }
}));

const mockManualEntryService = manualEntryService as jest.Mocked<typeof manualEntryService>;

const defaultProps = {
  stationId: 'STATION_4',
  line: 'LINE_1' as const,
  panelId: 'PANEL_123',
  onDataChange: jest.fn(),
  onValidationChange: jest.fn()
};

describe('useManualEntry', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockManualEntryService.saveManualEntryData.mockResolvedValue({
      stationId: defaultProps.stationId,
      panelId: defaultProps.panelId,
      line: defaultProps.line,
      measurements: { wattage: 350, vmp: 40.5, imp: 8.6 },
      timestamp: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    mockManualEntryService.getManualEntryData.mockResolvedValue(null);
  });

  test('initializes with correct default state', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    expect(result.current.data).toEqual({
      wattage: null,
      vmp: null,
      imp: null,
      timestamp: expect.any(String)
    });
    expect(result.current.isSaving).toBe(false);
    expect(result.current.lastSaved).toBe(null);
    expect(result.current.error).toBe(null);
    expect(result.current.isComplete).toBe(false);
    expect(result.current.hasChanges).toBe(false);
  });

  test('handles initial data correctly', () => {
    const initialData = {
      wattage: 350,
      vmp: 40.5,
      imp: 8.6,
      timestamp: '2024-01-01T00:00:00Z'
    };

    const { result } = renderHook(() => 
      useManualEntry({ ...defaultProps, initialData })
    );

    expect(result.current.data).toEqual(initialData);
  });

  test('validates field values correctly', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    // Test valid wattage
    act(() => {
      result.current.updateField('wattage', 350);
    });

    expect(result.current.validation.wattage.isValid).toBe(true);
    expect(result.current.validation.wattage.message).toBe('');

    // Test invalid wattage (too high)
    act(() => {
      result.current.updateField('wattage', 1500);
    });

    expect(result.current.validation.wattage.isValid).toBe(false);
    expect(result.current.validation.wattage.message).toBe('Must be no more than 1000W');

    // Test invalid wattage (too low)
    act(() => {
      result.current.updateField('wattage', -10);
    });

    expect(result.current.validation.wattage.isValid).toBe(false);
    expect(result.current.validation.wattage.message).toBe('Must be at least 0W');
  });

  test('validates Vmp correctly', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    // Test valid Vmp
    act(() => {
      result.current.updateField('vmp', 40.5);
    });

    expect(result.current.validation.vmp.isValid).toBe(true);

    // Test invalid Vmp (too high)
    act(() => {
      result.current.updateField('vmp', 150);
    });

    expect(result.current.validation.vmp.isValid).toBe(false);
    expect(result.current.validation.vmp.message).toBe('Must be no more than 100V');
  });

  test('validates Imp correctly', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    // Test valid Imp
    act(() => {
      result.current.updateField('imp', 8.6);
    });

    expect(result.current.validation.imp.isValid).toBe(true);

    // Test invalid Imp (too high)
    act(() => {
      result.current.updateField('imp', 25);
    });

    expect(result.current.validation.imp.isValid).toBe(false);
    expect(result.current.validation.imp.message).toBe('Must be no more than 20A');
  });

  test('handles input changes correctly', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    act(() => {
      result.current.handleInputChange('wattage', '350.5');
    });

    expect(result.current.data.wattage).toBe(350.5);
    expect(defaultProps.onDataChange).toHaveBeenCalledWith({
      wattage: 350.5,
      vmp: null,
      imp: null,
      timestamp: expect.any(String)
    });
  });

  test('parses input values correctly', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    // Test valid number
    act(() => {
      result.current.handleInputChange('wattage', '350.5');
    });

    expect(result.current.data.wattage).toBe(350.5);

    // Test empty string
    act(() => {
      result.current.handleInputChange('wattage', '');
    });

    expect(result.current.data.wattage).toBe(null);

    // Test decimal point only
    act(() => {
      result.current.handleInputChange('wattage', '.');
    });

    expect(result.current.data.wattage).toBe(null);

    // Test invalid string
    act(() => {
      result.current.handleInputChange('wattage', 'abc');
    });

    expect(result.current.data.wattage).toBe(null);
  });

  test('formats numbers correctly', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    expect(result.current.formatNumber(350.5, 'wattage')).toBe('350.5');
    expect(result.current.formatNumber(40.55, 'vmp')).toBe('40.55');
    expect(result.current.formatNumber(8.6, 'imp')).toBe('8.60');
    expect(result.current.formatNumber(null, 'wattage')).toBe('');
  });

  test('calls onValidationChange when validation state changes', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    // Initially valid (all null)
    expect(defaultProps.onValidationChange).toHaveBeenCalledWith(true);

    // Add invalid data
    act(() => {
      result.current.updateField('wattage', 1500);
    });

    expect(defaultProps.onValidationChange).toHaveBeenCalledWith(false);

    // Fix the data
    act(() => {
      result.current.updateField('wattage', 350);
    });

    expect(defaultProps.onValidationChange).toHaveBeenCalledWith(true);
  });

  test('handles save data', async () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    // Fill in some data
    act(() => {
      result.current.updateField('wattage', 350);
    });

    await act(async () => {
      await result.current.saveData();
    });

    expect(result.current.isSaving).toBe(false);
    expect(result.current.lastSaved).toBeTruthy();
  });

  test('handles save data error', async () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    mockManualEntryService.saveManualEntryData.mockRejectedValueOnce(new Error('Save failed'));

    await act(async () => {
      try {
        await result.current.saveData();
      } catch (error) {
        // Expected to throw
      }
    });

    expect(result.current.error).toBe('Save failed');
    expect(mockManualEntryService.saveManualEntryData).toHaveBeenCalled();
  });

  test('handles reset data', async () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    // Fill in some data
    act(() => {
      result.current.updateField('wattage', 350);
      result.current.updateField('vmp', 40.5);
    });

    await waitFor(() => {
      expect(result.current.data.wattage).toBe(350);
      expect(result.current.data.vmp).toBe(40.5);
    });

    // Reset
    act(() => {
      result.current.resetData();
    });

    expect(result.current.data.wattage).toBe(null);
    expect(result.current.data.vmp).toBe(null);
    expect(result.current.data.imp).toBe(null);
    expect(result.current.error).toBe(null);
  });

  test('clears error', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    // Set an error
    act(() => {
      result.current.updateField('wattage', 1500); // Invalid value
    });

    // Clear error
    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBe(null);
  });

  test('checks if data has changes', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    expect(result.current.hasChanges).toBe(false);

    act(() => {
      result.current.updateField('wattage', 350);
    });

    expect(result.current.hasChanges).toBe(true);
  });

  test('checks if data is complete', async () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    expect(result.current.isComplete).toBe(false);

    act(() => {
      result.current.updateField('wattage', 350);
      result.current.updateField('vmp', 40.5);
      result.current.updateField('imp', 8.6);
    });

    await waitFor(() => {
      expect(result.current.isComplete).toBe(true);
    });
  });

  test('provides validation summary', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    act(() => {
      result.current.updateField('wattage', 350);
      result.current.updateField('vmp', 40.5);
      result.current.updateField('imp', 1500); // Invalid
    });

    const summary = result.current.validationSummary;

    expect(summary.isValid).toBe(false);
    expect(summary.fields).toHaveLength(3);
    expect(summary.fields[0].isValid).toBe(true); // wattage
    expect(summary.fields[1].isValid).toBe(true); // vmp
    expect(summary.fields[2].isValid).toBe(false); // imp
  });

  test('provides validation rules', () => {
    const { result } = renderHook(() => useManualEntry(defaultProps));

    expect(result.current.validationRules).toBeDefined();
    expect(result.current.validationRules.wattage).toEqual({
      min: 0,
      max: 1000,
      precision: 1,
      unit: 'W',
      label: 'Wattage (Pmax)'
    });
  });
});
