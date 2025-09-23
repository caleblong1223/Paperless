/**
 * Station 3 Operation Modal Component
 * Modal for recording individual Station 3 operations
 */

import React, { useState, useEffect } from 'react';
import {
  WrenchScrewdriverIcon,
  BoltIcon,
  CpuChipIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  InformationCircleIcon,
  XCircleIcon
} from '@heroicons/react/24/outline';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Textarea } from '../ui/Textarea';
import { Radio } from '../ui/Radio';

interface Station3OperationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRecord: (operationType: string, result: 'pass' | 'fail', data?: any) => void;
  operationType: string;
  panelBarcode?: string;
}

export default function Station3OperationModal({
  isOpen,
  onClose,
  onRecord,
  operationType,
  panelBarcode
}: Station3OperationModalProps) {
  const [result, setResult] = useState<'pass' | 'fail' | null>(null);
  const [notes, setNotes] = useState('');
  const [operationData, setOperationData] = useState<any>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setResult(null);
      setNotes('');
      setOperationData({});
    }
  }, [isOpen, operationType]);

  const getOperationIcon = (type: string) => {
    switch (type) {
      case 'potting_gel': return <WrenchScrewdriverIcon className="h-8 w-8 text-blue-600" />;
      case 'soldering': return <BoltIcon className="h-8 w-8 text-yellow-600" />;
      case 'capping': return <CpuChipIcon className="h-8 w-8 text-green-600" />;
      case 'el_test': return <CheckCircleIcon className="h-8 w-8 text-purple-600" />;
      case 'barcode_check': return <DocumentTextIcon className="h-8 w-8 text-indigo-600" />;
      case 'alignment': return <InformationCircleIcon className="h-8 w-8 text-pink-600" />;
      default: return <InformationCircleIcon className="h-8 w-8 text-gray-600" />;
    }
  };

  const getOperationLabel = (type: string) => {
    switch (type) {
      case 'potting_gel': return 'Potting Gel Application';
      case 'soldering': return 'Junction Box Soldering';
      case 'capping': return 'Junction Box Capping';
      case 'el_test': return 'EL Testing';
      case 'barcode_check': return 'Barcode Verification';
      case 'alignment': return 'EVA and Backsheet Alignment';
      default: return type;
    }
  };

  const getOperationDescription = (type: string) => {
    switch (type) {
      case 'potting_gel':
        return 'Apply potting gel to junction box area with correct coverage and thickness. Check for proper adhesion and no air bubbles.';
      case 'soldering':
        return 'Solder junction box connections with good joint integrity. Verify solder quality, temperature, and connection strength.';
      case 'capping':
        return 'Secure junction box with proper cap and sealing. Ensure watertight seal and proper mechanical connection.';
      case 'el_test':
        return 'Perform electroluminescence testing with no defects detected. Check for hot spots, cracks, or electrical issues.';
      case 'barcode_check':
        return 'Verify barcode readability and positioning. Ensure barcode is clear, properly positioned, and scannable.';
      case 'alignment':
        return 'Check EVA and backsheet alignment within tolerance. Verify proper overlap and edge alignment.';
      default:
        return 'Complete the operation according to specifications.';
    }
  };

  const getOperationSpecificFields = (type: string) => {
    switch (type) {
      case 'potting_gel':
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Gel Coverage (%)
              </label>
              <Input
                type="number"
                min="0"
                max="100"
                value={operationData.coverage || ''}
                onChange={(e) => setOperationData({ ...operationData, coverage: e.target.value })}
                placeholder="Enter coverage percentage"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Gel Thickness (mm)
              </label>
              <Input
                type="number"
                min="0"
                step="0.1"
                value={operationData.thickness || ''}
                onChange={(e) => setOperationData({ ...operationData, thickness: e.target.value })}
                placeholder="Enter thickness"
              />
            </div>
          </div>
        );
      case 'soldering':
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Soldering Temperature (°C)
              </label>
              <Input
                type="number"
                min="0"
                value={operationData.temperature || ''}
                onChange={(e) => setOperationData({ ...operationData, temperature: e.target.value })}
                placeholder="Enter temperature"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Joint Quality
              </label>
              <select
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={operationData.jointQuality || ''}
                onChange={(e) => setOperationData({ ...operationData, jointQuality: e.target.value })}
              >
                <option value="">Select quality</option>
                <option value="excellent">Excellent</option>
                <option value="good">Good</option>
                <option value="acceptable">Acceptable</option>
              </select>
            </div>
          </div>
        );
      case 'el_test':
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Test Voltage (V)
              </label>
              <Input
                type="number"
                min="0"
                step="0.1"
                value={operationData.testVoltage || ''}
                onChange={(e) => setOperationData({ ...operationData, testVoltage: e.target.value })}
                placeholder="Enter test voltage"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Test Duration (seconds)
              </label>
              <Input
                type="number"
                min="0"
                value={operationData.testDuration || ''}
                onChange={(e) => setOperationData({ ...operationData, testDuration: e.target.value })}
                placeholder="Enter test duration"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Defects Detected
              </label>
              <select
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={operationData.defects || ''}
                onChange={(e) => setOperationData({ ...operationData, defects: e.target.value })}
              >
                <option value="">Select defects</option>
                <option value="none">None</option>
                <option value="minor">Minor</option>
                <option value="major">Major</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  const handleSubmit = async () => {
    if (!result) return;

    setIsSubmitting(true);
    try {
      await onRecord(operationType, result, {
        ...operationData,
        notes: notes.trim() || undefined,
        timestamp: new Date().toISOString()
      });
      onClose();
    } catch (error) {
      console.error('Failed to record operation:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSubmit = result !== null && !isSubmitting;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Record ${getOperationLabel(operationType)}`}
      size="lg"
    >
      <div className="space-y-6">
        {/* Operation Header */}
        <div className="flex items-center space-x-4 p-4 bg-gray-50 rounded-lg">
          {getOperationIcon(operationType)}
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {getOperationLabel(operationType)}
            </h3>
            {panelBarcode && (
              <p className="text-sm text-gray-600 font-mono">
                Panel: {panelBarcode}
              </p>
            )}
          </div>
        </div>

        {/* Operation Description */}
        <div className="p-4 bg-blue-50 rounded-lg">
          <p className="text-sm text-blue-800">
            {getOperationDescription(operationType)}
          </p>
        </div>

        {/* Operation-Specific Fields */}
        {getOperationSpecificFields(operationType) && (
          <div>
            <h4 className="text-md font-medium text-gray-900 mb-3">Operation Details</h4>
            {getOperationSpecificFields(operationType)}
          </div>
        )}

        {/* Pass/Fail Selection */}
        <div>
          <h4 className="text-md font-medium text-gray-900 mb-3">Result</h4>
          <div className="space-y-3">
            <Radio
              id="pass"
              name="result"
              value="pass"
              checked={result === 'pass'}
              onChange={() => setResult('pass')}
              label={
                <div className="flex items-center">
                  <CheckCircleIcon className="h-5 w-5 text-green-500 mr-2" />
                  <span className="text-green-700 font-medium">Pass</span>
                </div>
              }
            />
            <Radio
              id="fail"
              name="result"
              value="fail"
              checked={result === 'fail'}
              onChange={() => setResult('fail')}
              label={
                <div className="flex items-center">
                  <XCircleIcon className="h-5 w-5 text-red-500 mr-2" />
                  <span className="text-red-700 font-medium">Fail</span>
                </div>
              }
            />
          </div>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notes (Optional)
          </label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add any additional notes or observations..."
            rows={3}
          />
        </div>

        {/* Submit Buttons */}
        <div className="flex space-x-3 pt-4 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="flex-1"
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="flex-1"
          >
            {isSubmitting ? 'Recording...' : 'Record Operation'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
