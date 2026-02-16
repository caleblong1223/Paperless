/**
 * Performance Data Entry Component
 * Enhanced manual entry system for Station 4 performance data with validation and virtual keyboard
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  CalculatorIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  InformationCircleIcon
} from '@heroicons/react/24/outline';
import VirtualKeyboard from '../ui/VirtualKeyboard';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { getSpecKeyForPanelType } from '../../utils/panelTypeRules';

export interface PerformanceData {
  wattage: number;
  vmp: number;
  imp: number;
}

export interface ValidationRules {
  wattage: { min: number; max: number; unit: string };
  vmp: { min: number; max: number; unit: string };
  imp: { min: number; max: number; unit: string };
}

interface PerformanceDataEntryProps {
  initialData?: PerformanceData;
  panelType: string;
  onSave: (data: PerformanceData) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  className?: string;
}

// Validation rules based on panel type - wattage ranges from PANEL_SPECIFICATION_CONFIG
const getValidationRules = (panelType: string): ValidationRules => {
  // Wattage ranges from panel specification config
  const wattageRanges: Record<string, { min: number; max: number }> = {
    '200WT': { min: 195, max: 206 },
    '220WT': { min: 214, max: 227 },
    '220M6': { min: 214, max: 227 },
    '330WT': { min: 320, max: 340 },
    '450WT': { min: 439, max: 463.5 },
    '450BT': { min: 439, max: 463.5 }
  };

  const normalizedPanelType = getSpecKeyForPanelType(panelType);
  const wattageRange = normalizedPanelType ? wattageRanges[normalizedPanelType] : null;
  
  if (!wattageRange) {
    // Fallback for unknown panel types - use wide ranges but still validate
    return {
      wattage: { min: 100, max: 1000, unit: 'W' },
      vmp: { min: 5, max: 100, unit: 'V' },
      imp: { min: 0.1, max: 20, unit: 'A' }
    };
  }

  // Return validation rules with actual wattage range for the panel type
  // Vmp and Imp ranges are kept generic as they vary by panel construction
  return {
    wattage: { min: wattageRange.min, max: wattageRange.max, unit: 'W' },
    vmp: { min: 5, max: 100, unit: 'V' },
    imp: { min: 0.1, max: 20, unit: 'A' }
  };
};

interface ValidationError {
  field: keyof PerformanceData;
  message: string;
}

export default function PerformanceDataEntry({
  initialData,
  panelType,
  onSave,
  onCancel,
  isLoading = false,
  className = ''
}: PerformanceDataEntryProps) {
  const [data, setData] = useState<PerformanceData>(initialData || { wattage: 0, vmp: 0, imp: 0 });
  const [rawData, setRawData] = useState({
    wattage: initialData?.wattage.toString() || '',
    vmp: initialData?.vmp.toString() || '',
    imp: initialData?.imp.toString() || ''
  });
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [activeField, setActiveField] = useState<keyof PerformanceData | null>(null);
  const [showVirtualKeyboard, setShowVirtualKeyboard] = useState(false);
  const [calculatedEfficiency, setCalculatedEfficiency] = useState<number | null>(null);

  const validationRules = getValidationRules(panelType);

  // Auto-calculate efficiency (P = V × I)
  useEffect(() => {
    if (data.vmp > 0 && data.imp > 0) {
      const calculated = data.vmp * data.imp;
      setCalculatedEfficiency(calculated);
    } else {
      setCalculatedEfficiency(null);
    }
  }, [data.vmp, data.imp]);

  // Validate data against rules
  const validateData = useCallback((testData: PerformanceData): ValidationError[] => {
    const validationErrors: ValidationError[] = [];

    // Validate wattage against panel type acceptable range
    if (testData.wattage < validationRules.wattage.min || testData.wattage > validationRules.wattage.max) {
      validationErrors.push({
        field: 'wattage',
        message: `Wattage ${testData.wattage}W is outside acceptable range (${validationRules.wattage.min}-${validationRules.wattage.max}W) for ${panelType} panel. Please verify the measurement.`
      });
    }

    // Validate Vmp
    if (testData.vmp < validationRules.vmp.min || testData.vmp > validationRules.vmp.max) {
      validationErrors.push({
        field: 'vmp',
        message: `Vmp must be between ${validationRules.vmp.min}-${validationRules.vmp.max}${validationRules.vmp.unit}`
      });
    }

    // Validate Imp
    if (testData.imp < validationRules.imp.min || testData.imp > validationRules.imp.max) {
      validationErrors.push({
        field: 'imp',
        message: `Imp must be between ${validationRules.imp.min}-${validationRules.imp.max}${validationRules.imp.unit}`
      });
    }

    // Check if calculated efficiency matches declared wattage (within 5% tolerance)
    if (calculatedEfficiency && testData.wattage > 0) {
      const tolerance = 0.05; // 5%
      const difference = Math.abs(calculatedEfficiency - testData.wattage) / testData.wattage;
      if (difference > tolerance) {
        validationErrors.push({
          field: 'wattage',
          message: `Declared wattage (${testData.wattage}W) doesn't match calculated (${calculatedEfficiency.toFixed(1)}W). Check values.`
        });
      }
    }

    return validationErrors;
  }, [validationRules, calculatedEfficiency]);

  // Update data when raw input changes
  const updateData = useCallback((field: keyof PerformanceData, value: string) => {
    setRawData(prev => ({ ...prev, [field]: value }));
    
    const numericValue = parseFloat(value) || 0;
    const newData = { ...data, [field]: numericValue };
    setData(newData);
    
    // Validate new data
    const validationErrors = validateData(newData);
    setErrors(validationErrors);
  }, [data, validateData]);

  // Handle virtual keyboard input
  const handleKeyboardInput = useCallback((value: string) => {
    if (activeField) {
      updateData(activeField, value);
    }
  }, [activeField, updateData]);

  // Handle field focus for virtual keyboard
  const handleFieldFocus = useCallback((field: keyof PerformanceData) => {
    setActiveField(field);
    setShowVirtualKeyboard(true);
  }, []);

  // Handle save
  const handleSave = useCallback(async () => {
    const validationErrors = validateData(data);
    
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    try {
      await onSave(data);
    } catch (error) {
      console.error('Error saving performance data:', error);
    }
  }, [data, validateData, onSave]);

  // Handle enter key from virtual keyboard
  const handleEnter = useCallback(() => {
    if (activeField) {
      setShowVirtualKeyboard(false);
      setActiveField(null);
    }
  }, [activeField]);

  const hasErrors = errors.length > 0;
  const isDataComplete = data.wattage > 0 && data.vmp > 0 && data.imp > 0;

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="text-center">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Performance Data Entry</h2>
        <p className="text-sm text-gray-600">Panel Type: {panelType}W</p>
      </div>

      {/* Data Entry Fields */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Wattage */}
        <Card className="p-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Wattage (Pmax) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type="number"
              value={rawData.wattage}
              onChange={(e) => updateData('wattage', e.target.value)}
              onFocus={() => handleFieldFocus('wattage')}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                errors.some(e => e.field === 'wattage') ? 'border-red-500' : 'border-gray-300'
              }`}
              placeholder={`${validationRules.wattage.min}-${validationRules.wattage.max}${validationRules.wattage.unit}`}
            />
            <span className="absolute right-3 top-2 text-sm text-gray-500">
              {validationRules.wattage.unit}
            </span>
          </div>
          {errors.some(e => e.field === 'wattage') && (
            <p className="text-red-500 text-xs mt-1">
              {errors.find(e => e.field === 'wattage')?.message}
            </p>
          )}
        </Card>

        {/* Vmp */}
        <Card className="p-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Vmp (Voltage) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type="number"
              value={rawData.vmp}
              onChange={(e) => updateData('vmp', e.target.value)}
              onFocus={() => handleFieldFocus('vmp')}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                errors.some(e => e.field === 'vmp') ? 'border-red-500' : 'border-gray-300'
              }`}
              placeholder={`${validationRules.vmp.min}-${validationRules.vmp.max}${validationRules.vmp.unit}`}
            />
            <span className="absolute right-3 top-2 text-sm text-gray-500">
              {validationRules.vmp.unit}
            </span>
          </div>
          {errors.some(e => e.field === 'vmp') && (
            <p className="text-red-500 text-xs mt-1">
              {errors.find(e => e.field === 'vmp')?.message}
            </p>
          )}
        </Card>

        {/* Imp */}
        <Card className="p-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Imp (Current) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              type="number"
              value={rawData.imp}
              onChange={(e) => updateData('imp', e.target.value)}
              onFocus={() => handleFieldFocus('imp')}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                errors.some(e => e.field === 'imp') ? 'border-red-500' : 'border-gray-300'
              }`}
              placeholder={`${validationRules.imp.min}-${validationRules.imp.max}${validationRules.imp.unit}`}
            />
            <span className="absolute right-3 top-2 text-sm text-gray-500">
              {validationRules.imp.unit}
            </span>
          </div>
          {errors.some(e => e.field === 'imp') && (
            <p className="text-red-500 text-xs mt-1">
              {errors.find(e => e.field === 'imp')?.message}
            </p>
          )}
        </Card>
      </div>

      {/* Calculated Efficiency */}
      {calculatedEfficiency && (
        <Card className="p-4 bg-blue-50 border-blue-200">
          <div className="flex items-center space-x-2">
            <CalculatorIcon className="h-5 w-5 text-blue-600" />
            <span className="text-sm font-medium text-blue-800">Calculated Efficiency:</span>
            <span className="text-lg font-mono text-blue-900">
              {calculatedEfficiency.toFixed(1)}W
            </span>
          </div>
          <p className="text-xs text-blue-700 mt-1">
            (Vmp × Imp = {data.vmp}V × {data.imp}A)
          </p>
        </Card>
      )}

      {/* Validation Summary */}
      {hasErrors && (
        <Card className="p-4 bg-red-50 border-red-200">
          <div className="flex items-start space-x-2">
            <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mt-0.5" />
            <div>
              <h4 className="text-sm font-medium text-red-800">Validation Errors</h4>
              <ul className="mt-1 text-sm text-red-700 list-disc list-inside">
                {errors.map((error, index) => (
                  <li key={index}>{error.message}</li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      )}

      {/* Success Message */}
      {!hasErrors && isDataComplete && (
        <Card className="p-4 bg-green-50 border-green-200">
          <div className="flex items-center space-x-2">
            <CheckCircleIcon className="h-5 w-5 text-green-600" />
            <span className="text-sm font-medium text-green-800">
              All performance data is valid and ready to save
            </span>
          </div>
        </Card>
      )}

      {/* Virtual Keyboard */}
      {showVirtualKeyboard && activeField && (
        <VirtualKeyboard
          value={rawData[activeField]}
          onChange={handleKeyboardInput}
          onEnter={handleEnter}
          onClose={() => {
            setShowVirtualKeyboard(false);
            setActiveField(null);
          }}
          type="number"
          maxLength={10}
          className="max-w-md mx-auto"
        />
      )}

      {/* Action Buttons */}
      <div className="flex justify-end space-x-3">
        <Button variant="outline" onClick={onCancel} disabled={isLoading}>
          Cancel
        </Button>
        <Button 
          onClick={handleSave} 
          disabled={!isDataComplete || hasErrors || isLoading}
          className="min-w-[120px]"
        >
          {isLoading ? 'Saving...' : 'Save Data'}
        </Button>
      </div>

      {/* Info Panel */}
      <Card className="p-4 bg-gray-50">
        <div className="flex items-start space-x-2">
          <InformationCircleIcon className="h-5 w-5 text-gray-600 mt-0.5" />
          <div className="text-sm text-gray-700">
            <p className="font-medium mb-1">Expected Ranges for {panelType}W Panel:</p>
            <ul className="space-y-1 text-xs">
              <li>• Wattage: {validationRules.wattage.min}-{validationRules.wattage.max}W</li>
              <li>• Vmp: {validationRules.vmp.min}-{validationRules.vmp.max}V</li>
              <li>• Imp: {validationRules.imp.min}-{validationRules.imp.max}A</li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}
