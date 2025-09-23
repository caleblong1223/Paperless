/**
 * Station 3 Criteria Validation Modal Component
 * Modal for validating all Station 3 junction box criteria
 */

import React, { useState, useEffect } from 'react';
import {
  CheckCircleIcon,
  XCircleIcon,
  InformationCircleIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { Textarea } from '../ui/Textarea';

interface Station3Criteria {
  pottingGelApplied: boolean;
  jboxSoldered: boolean;
  jboxCapped: boolean;
  elTested: boolean;
  barcodeVerified: boolean;
  evaBacksheetAlignment: boolean;
}

interface Station3CriteriaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (criteria: Station3Criteria, result: 'pass' | 'fail', notes?: string) => void;
  panelBarcode?: string;
  lineNumber?: number;
}

export default function Station3CriteriaModal({
  isOpen,
  onClose,
  onSubmit,
  panelBarcode,
  lineNumber = 1
}: Station3CriteriaModalProps) {
  const [criteria, setCriteria] = useState<Station3Criteria>({
    pottingGelApplied: false,
    jboxSoldered: false,
    jboxCapped: false,
    elTested: false,
    barcodeVerified: false,
    evaBacksheetAlignment: false
  });
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setCriteria({
        pottingGelApplied: false,
        jboxSoldered: false,
        jboxCapped: false,
        elTested: false,
        barcodeVerified: false,
        evaBacksheetAlignment: false
      });
      setNotes('');
    }
  }, [isOpen]);

  const criteriaList = [
    {
      key: 'pottingGelApplied' as keyof Station3Criteria,
      label: 'Potting Gel Applied',
      description: 'Potting gel is properly applied to junction box area with correct coverage and thickness',
      weight: 20
    },
    {
      key: 'jboxSoldered' as keyof Station3Criteria,
      label: 'J-Box Soldered',
      description: 'Junction box connections are properly soldered with good joint integrity',
      weight: 25
    },
    {
      key: 'jboxCapped' as keyof Station3Criteria,
      label: 'J-Box Capped',
      description: 'Junction box is properly capped and sealed',
      weight: 15
    },
    {
      key: 'elTested' as keyof Station3Criteria,
      label: 'EL Tested',
      description: 'Electroluminescence test completed with no defects detected',
      weight: 20
    },
    {
      key: 'barcodeVerified' as keyof Station3Criteria,
      label: 'Barcode Verified',
      description: 'Barcode is readable and positioned correctly',
      weight: 10
    },
    {
      key: 'evaBacksheetAlignment' as keyof Station3Criteria,
      label: 'EVA and Backsheet Alignment',
      description: 'EVA and backsheet alignment is correct and within tolerance',
      weight: 10
    }
  ];

  const handleCriteriaChange = (key: keyof Station3Criteria, checked: boolean) => {
    setCriteria(prev => ({
      ...prev,
      [key]: checked
    }));
  };

  const calculateScore = () => {
    const totalWeight = criteriaList.reduce((sum, item) => sum + item.weight, 0);
    const achievedWeight = criteriaList.reduce((sum, item) => {
      return sum + (criteria[item.key] ? item.weight : 0);
    }, 0);
    return (achievedWeight / totalWeight) * 100;
  };

  const getResult = () => {
    const score = calculateScore();
    return score >= 95 ? 'pass' : 'fail';
  };

  const getScoreColor = () => {
    const score = calculateScore();
    if (score >= 95) return 'text-green-600';
    if (score >= 80) return 'text-yellow-600';
    return 'text-red-600';
  };

  const handleSubmit = async () => {
    const result = getResult();
    setIsSubmitting(true);
    
    try {
      await onSubmit(criteria, result, notes.trim() || undefined);
      onClose();
    } catch (error) {
      console.error('Failed to submit criteria:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const allCriteriaMet = Object.values(criteria).every(value => value);
  const canSubmit = !isSubmitting;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Station 3 - Junction Box Inspection"
      size="lg"
    >
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center space-x-4 p-4 bg-blue-50 rounded-lg">
          <InformationCircleIcon className="h-8 w-8 text-blue-600" />
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Junction Box Quality Inspection
            </h3>
            {panelBarcode && (
              <p className="text-sm text-gray-600 font-mono">
                Panel: {panelBarcode} | Line: {lineNumber}
              </p>
            )}
          </div>
        </div>

        {/* Criteria List */}
        <div className="space-y-4">
          <h4 className="text-md font-medium text-gray-900">Inspection Criteria</h4>
          {criteriaList.map((item) => (
            <div key={item.key} className="flex items-start space-x-3 p-4 border border-gray-200 rounded-lg">
              <Checkbox
                id={item.key}
                checked={criteria[item.key]}
                onChange={(checked) => handleCriteriaChange(item.key, checked)}
                className="mt-1"
              />
              <div className="flex-1">
                <label htmlFor={item.key} className="block text-sm font-medium text-gray-900 cursor-pointer">
                  {item.label}
                  <span className="text-xs text-gray-500 ml-2">(Weight: {item.weight}%)</span>
                </label>
                <p className="text-sm text-gray-600 mt-1">{item.description}</p>
              </div>
              <div className="flex-shrink-0">
                {criteria[item.key] ? (
                  <CheckCircleIcon className="h-5 w-5 text-green-500" />
                ) : (
                  <div className="h-5 w-5 border-2 border-gray-300 rounded-full" />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Score Display */}
        <div className="p-4 bg-gray-50 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-md font-medium text-gray-900">Quality Score</h4>
              <p className="text-sm text-gray-600">
                {criteriaList.filter(item => criteria[item.key]).length} of {criteriaList.length} criteria met
              </p>
            </div>
            <div className="text-right">
              <p className={`text-2xl font-bold ${getScoreColor()}`}>
                {calculateScore().toFixed(1)}%
              </p>
              <p className={`text-sm font-medium ${getScoreColor()}`}>
                {getResult().toUpperCase()}
              </p>
            </div>
          </div>
          
          {/* Progress Bar */}
          <div className="mt-3 w-full bg-gray-200 rounded-full h-2">
            <div 
              className={`h-2 rounded-full transition-all duration-300 ${
                calculateScore() >= 95 ? 'bg-green-500' : 
                calculateScore() >= 80 ? 'bg-yellow-500' : 'bg-red-500'
              }`}
              style={{ width: `${calculateScore()}%` }}
            />
          </div>
        </div>

        {/* Quality Threshold Info */}
        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <div className="flex items-start">
            <ExclamationTriangleIcon className="h-5 w-5 text-yellow-600 mt-0.5 mr-2" />
            <div>
              <p className="text-sm text-yellow-800">
                <strong>Quality Threshold:</strong> 95% minimum score required for PASS
              </p>
              <p className="text-xs text-yellow-700 mt-1">
                All critical criteria must be met for production quality standards
              </p>
            </div>
          </div>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Inspection Notes (Optional)
          </label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add any additional notes, observations, or quality comments..."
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
            variant={getResult() === 'pass' ? 'primary' : 'danger'}
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="flex-1"
          >
            {isSubmitting ? 'Submitting...' : `Submit as ${getResult().toUpperCase()}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
