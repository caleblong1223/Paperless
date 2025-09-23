/**
 * Manual Entry Hook
 * Manages state and logic for manual entry fields
 */

import { useState, useCallback, useEffect } from 'react';
import stationWorkflowService from '../services/stationWorkflowService';

interface ElectricalMeasurements {
  wattage: number | null;
  vmp: number | null;
  imp: number | null;
  timestamp?: string;
}

interface ValidationState {
  wattage: { isValid: boolean; message: string };
  vmp: { isValid: boolean; message: string };
  imp: { isValid: boolean; message: string };
}

interface UseManualEntryProps {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  panelId: string;
  onDataChange?: (data: ElectricalMeasurements) => void;
  onValidationChange?: (isValid: boolean) => void;
  initialData?: ElectricalMeasurements;
}

const VALIDATION_RULES = {
  wattage: {
    min: 0,
    max: 1000,
    precision: 1,
    unit: 'W',
    label: 'Wattage (Pmax)'
  },
  vmp: {
    min: 0,
    max: 100,
    precision: 2,
    unit: 'V',
    label: 'Vmp'
  },
  imp: {
    min: 0,
    max: 20,
    precision: 2,
    unit: 'A',
    label: 'Imp'
  }
};

export const useManualEntry = ({
  stationId,
  line,
  panelId,
  onDataChange,
  onValidationChange,
  initialData
}: UseManualEntryProps) => {
  const [data, setData] = useState<ElectricalMeasurements>({
    wattage: null,
    vmp: null,
    imp: null,
    timestamp: new Date().toISOString()
  });

  const [validation, setValidation] = useState<ValidationState>({
    wattage: { isValid: true, message: '' },
    vmp: { isValid: true, message: '' },
    imp: { isValid: true, message: '' }
  });

  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize data
  useEffect(() => {
    if (initialData) {
      setData(initialData);
    }
  }, [initialData]);

  // Validate a single field
  const validateField = useCallback((field: keyof ElectricalMeasurements, value: number | null): ValidationState[typeof field] => {
    if (value === null || value === undefined) {
      return { isValid: true, message: '' };
    }

    const rules = VALIDATION_RULES[field];
    
    if (isNaN(value)) {
      return { isValid: false, message: 'Invalid number' };
    }

    if (value < rules.min) {
      return { isValid: false, message: `Must be at least ${rules.min}${rules.unit}` };
    }

    if (value > rules.max) {
      return { isValid: false, message: `Must be no more than ${rules.max}${rules.unit}` };
    }

    return { isValid: true, message: '' };
  }, []);

  // Update data and validation
  const updateField = useCallback((field: keyof ElectricalMeasurements, value: number | null) => {
    const newData = { ...data, [field]: value, timestamp: new Date().toISOString() };
    setData(newData);

    const fieldValidation = validateField(field, value);
    setValidation(prev => ({ ...prev, [field]: fieldValidation }));

    onDataChange?.(newData);
  }, [data, validateField, onDataChange]);

  // Check overall validation
  useEffect(() => {
    const isValid = Object.values(validation).every(v => v.isValid);
    onValidationChange?.(isValid);
  }, [validation, onValidationChange]);

  // Format number for display
  const formatNumber = useCallback((value: number | null, field: keyof ElectricalMeasurements): string => {
    if (value === null || value === undefined) return '';
    const rules = VALIDATION_RULES[field];
    return value.toFixed(rules.precision);
  }, []);

  // Parse input value
  const parseInput = useCallback((input: string, field: keyof ElectricalMeasurements): number | null => {
    if (input === '' || input === '.') return null;
    const parsed = parseFloat(input);
    return isNaN(parsed) ? null : parsed;
  }, []);

  // Handle input change
  const handleInputChange = useCallback((field: keyof ElectricalMeasurements, input: string) => {
    const value = parseInput(input, field);
    updateField(field, value);
  }, [parseInput, updateField]);

  // Save data to backend
  const saveData = useCallback(async () => {
    setIsSaving(true);
    setError(null);

    try {
      // Here you would call the actual API endpoint
      // For now, we'll simulate the save
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // In a real implementation, you would call:
      // await stationWorkflowService.saveManualEntryData(stationId, line, panelId, data);
      
      setLastSaved(new Date().toLocaleTimeString());
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save data';
      setError(errorMessage);
      throw error;
    } finally {
      setIsSaving(false);
    }
  }, [stationId, line, panelId, data]);

  // Load data from backend
  const loadData = useCallback(async () => {
    try {
      // Here you would call the actual API endpoint
      // For now, we'll simulate the load
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // In a real implementation, you would call:
      // const loadedData = await stationWorkflowService.getManualEntryData(stationId, line, panelId);
      // setData(loadedData);
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to load data';
      setError(errorMessage);
    }
  }, [stationId, line, panelId]);

  // Reset data
  const resetData = useCallback(() => {
    const resetData = {
      wattage: null,
      vmp: null,
      imp: null,
      timestamp: new Date().toISOString()
    };
    setData(resetData);
    setValidation({
      wattage: { isValid: true, message: '' },
      vmp: { isValid: true, message: '' },
      imp: { isValid: true, message: '' }
    });
    setError(null);
    onDataChange?.(resetData);
  }, [onDataChange]);

  // Clear error
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Check if data has been modified
  const hasChanges = useCallback(() => {
    return data.wattage !== null || data.vmp !== null || data.imp !== null;
  }, [data]);

  // Check if all required fields are filled
  const isComplete = useCallback(() => {
    return data.wattage !== null && data.vmp !== null && data.imp !== null;
  }, [data]);

  // Get validation summary
  const getValidationSummary = useCallback(() => {
    const summary = Object.entries(validation).map(([field, validation]) => ({
      field,
      label: VALIDATION_RULES[field as keyof ElectricalMeasurements].label,
      isValid: validation.isValid,
      message: validation.message
    }));

    return {
      isValid: summary.every(s => s.isValid),
      fields: summary
    };
  }, [validation]);

  return {
    // State
    data,
    validation,
    isSaving,
    lastSaved,
    error,
    isComplete: isComplete(),
    hasChanges: hasChanges(),
    validationSummary: getValidationSummary(),

    // Actions
    updateField,
    handleInputChange,
    saveData,
    loadData,
    resetData,
    clearError,

    // Utilities
    formatNumber,
    parseInput,
    validateField,
    validationRules: VALIDATION_RULES
  };
};

export default useManualEntry;
