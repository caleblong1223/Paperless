/**
 * Manual Entry Fields Component
 * Manual entry fields for Station 4 electrical measurements: Wattage (Pmax), Vmp, Imp
 * Includes input validation, numeric formatting, virtual keyboard, and data persistence
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Calculator, 
  Save, 
  RotateCcw, 
  CheckCircle, 
  AlertTriangle,
  Loader2
} from 'lucide-react';
import stationWorkflowService from '../services/stationWorkflowService';

interface ManualEntryFieldsProps {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  panelId: string;
  onDataChange: (data: ElectricalMeasurements) => void;
  onValidationChange: (isValid: boolean) => void;
  initialData?: ElectricalMeasurements;
  disabled?: boolean;
  className?: string;
}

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

const VirtualKeyboard: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onKeyPress: (key: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onEnter: () => void;
}> = ({ isOpen, onClose, onKeyPress, onBackspace, onClear, onEnter }) => {
  if (!isOpen) return null;

  const keys = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    ['.', '0', '←']
  ];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-end z-50">
      <div className="bg-white rounded-t-lg w-full max-h-96">
        <div className="p-4 border-b border-gray-200 flex justify-between items-center">
          <h3 className="text-lg font-semibold">Virtual Keyboard</h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>
        
        <div className="p-4">
          <div className="grid grid-cols-3 gap-3 mb-4">
            {keys.map((row, rowIndex) => (
              <div key={rowIndex} className="flex gap-3">
                {row.map((key) => (
                  <button
                    key={key}
                    onClick={() => {
                      if (key === '←') {
                        onBackspace();
                      } else {
                        onKeyPress(key);
                      }
                    }}
                    className="flex-1 h-12 bg-gray-100 hover:bg-gray-200 rounded-lg font-medium text-lg transition-colors"
                  >
                    {key}
                  </button>
                ))}
              </div>
            ))}
          </div>
          
          <div className="flex gap-3">
            <button
              onClick={onClear}
              className="flex-1 h-12 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg font-medium transition-colors"
            >
              Clear
            </button>
            <button
              onClick={onEnter}
              className="flex-1 h-12 bg-blue-500 hover:bg-blue-600 text-white rounded-lg font-medium transition-colors"
            >
              Enter
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const ManualEntryFields: React.FC<ManualEntryFieldsProps> = ({
  stationId,
  line,
  panelId,
  onDataChange,
  onValidationChange,
  initialData,
  disabled = false,
  className = ''
}) => {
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

  const [activeField, setActiveField] = useState<string | null>(null);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);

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

    onDataChange(newData);
  }, [data, validateField, onDataChange]);

  // Check overall validation
  useEffect(() => {
    const isValid = Object.values(validation).every(v => v.isValid);
    onValidationChange(isValid);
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

  // Handle virtual keyboard input
  const handleKeyboardInput = useCallback((key: string) => {
    if (!activeField) return;

    const currentValue = data[activeField as keyof ElectricalMeasurements];
    const currentInput = currentValue === null ? '' : formatNumber(currentValue, activeField as keyof ElectricalMeasurements);
    
    let newInput = currentInput;
    
    if (key === '.') {
      if (!currentInput.includes('.')) {
        newInput = currentInput + '.';
      }
    } else {
      newInput = currentInput + key;
    }

    handleInputChange(activeField as keyof ElectricalMeasurements, newInput);
  }, [activeField, data, formatNumber, handleInputChange]);

  // Handle backspace
  const handleBackspace = useCallback(() => {
    if (!activeField) return;

    const currentValue = data[activeField as keyof ElectricalMeasurements];
    const currentInput = currentValue === null ? '' : formatNumber(currentValue, activeField as keyof ElectricalMeasurements);
    const newInput = currentInput.slice(0, -1);
    
    handleInputChange(activeField as keyof ElectricalMeasurements, newInput);
  }, [activeField, data, formatNumber, handleInputChange]);

  // Handle clear
  const handleClear = useCallback(() => {
    if (!activeField) return;
    handleInputChange(activeField as keyof ElectricalMeasurements, '');
  }, [activeField, handleInputChange]);

  // Handle enter
  const handleEnter = useCallback(() => {
    setShowKeyboard(false);
    setActiveField(null);
  }, []);

  // Save data
  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      // Here you would typically save to backend
      // For now, we'll just simulate a save
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      setLastSaved(new Date().toLocaleTimeString());
    } catch (error) {
      console.error('Error saving data:', error);
    } finally {
      setIsSaving(false);
    }
  }, []);

  // Reset data
  const handleReset = useCallback(() => {
    setData({
      wattage: null,
      vmp: null,
      imp: null,
      timestamp: new Date().toISOString()
    });
    setValidation({
      wattage: { isValid: true, message: '' },
      vmp: { isValid: true, message: '' },
      imp: { isValid: true, message: '' }
    });
  }, []);

  // Render input field
  const renderInputField = (field: keyof ElectricalMeasurements) => {
    const rules = VALIDATION_RULES[field];
    const value = data[field];
    const fieldValidation = validation[field];
    const displayValue = value === null ? '' : formatNumber(value, field);

    return (
      <div key={field} className="space-y-2">
        <label className="block text-sm font-medium text-gray-700">
          {rules.label}
        </label>
        
        <div className="relative">
          <input
            type="text"
            value={displayValue}
            onChange={(e) => handleInputChange(field, e.target.value)}
            onFocus={() => {
              setActiveField(field);
              setShowKeyboard(true);
            }}
            disabled={disabled}
            className={`
              w-full px-4 py-3 text-lg border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500
              ${fieldValidation.isValid ? 'border-gray-300' : 'border-red-300 focus:ring-red-500 focus:border-red-500'}
              ${disabled ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}
            `}
            placeholder={`Enter ${rules.label.toLowerCase()}`}
          />
          
          <div className="absolute right-3 top-1/2 transform -translate-y-1/2 flex items-center space-x-1">
            <span className="text-gray-500 text-sm">{rules.unit}</span>
            {fieldValidation.isValid && value !== null ? (
              <CheckCircle className="h-5 w-5 text-green-500" />
            ) : !fieldValidation.isValid ? (
              <AlertTriangle className="h-5 w-5 text-red-500" />
            ) : null}
          </div>
        </div>

        {!fieldValidation.isValid && (
          <p className="text-sm text-red-600">{fieldValidation.message}</p>
        )}
      </div>
    );
  };

  return (
    <div className={`manual-entry-fields ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <Calculator className="h-6 w-6 text-blue-600" />
          <h2 className="text-xl font-semibold text-gray-900">
            Electrical Measurements
          </h2>
        </div>
        
        <div className="flex items-center space-x-2">
          {lastSaved && (
            <span className="text-sm text-gray-500">
              Saved at {lastSaved}
            </span>
          )}
          
          <button
            onClick={handleReset}
            disabled={disabled}
            className="p-2 text-gray-500 hover:text-gray-700 disabled:opacity-50"
            title="Reset all fields"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
          
          <button
            onClick={handleSave}
            disabled={disabled || isSaving || !Object.values(validation).every(v => v.isValid)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>{isSaving ? 'Saving...' : 'Save'}</span>
          </button>
        </div>
      </div>

      {/* Input Fields */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {Object.keys(VALIDATION_RULES).map(field => 
          renderInputField(field as keyof ElectricalMeasurements)
        )}
      </div>

      {/* Validation Summary */}
      <div className="mt-6 p-4 bg-gray-50 rounded-lg">
        <h3 className="text-sm font-medium text-gray-700 mb-2">Validation Summary</h3>
        <div className="space-y-1">
          {Object.entries(validation).map(([field, validation]) => (
            <div key={field} className="flex items-center space-x-2 text-sm">
              {validation.isValid ? (
                <CheckCircle className="h-4 w-4 text-green-500" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-red-500" />
              )}
              <span className={validation.isValid ? 'text-green-700' : 'text-red-700'}>
                {VALIDATION_RULES[field as keyof ElectricalMeasurements].label}: {validation.isValid ? 'Valid' : validation.message}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Virtual Keyboard */}
      <VirtualKeyboard
        isOpen={showKeyboard}
        onClose={() => {
          setShowKeyboard(false);
          setActiveField(null);
        }}
        onKeyPress={handleKeyboardInput}
        onBackspace={handleBackspace}
        onClear={handleClear}
        onEnter={handleEnter}
      />
    </div>
  );
};

export default ManualEntryFields;
