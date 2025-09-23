/**
 * Criteria Selection Modal (15.5)
 * - Line-specific criteria display
 * - N/A handling
 * - Search & filtering
 * - Multi-select with validation
 * - Descriptions/help text and grouping
 */

import React, { useEffect, useMemo, useState } from 'react';
import { MagnifyingGlassIcon, XMarkIcon, InformationCircleIcon } from '@heroicons/react/24/outline';
import Modal from './ui/Modal';
import Button from './ui/Button';
import { LineType, StationId } from '../types/stationTypes';
import { getCriteriaForStation } from '../services/criteriaService';
import { cn } from '../lib/utils';

type CriteriaItem = { id: string; label: string; required: boolean; group?: string; help?: string };

interface CriteriaSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  stationId: StationId;
  line: LineType;
  selected: string[];
  onChange: (next: string[]) => void;
  onConfirm: () => void;
  allowNA?: boolean;
  naSelected?: boolean;
  onToggleNA?: (value: boolean) => void;
  className?: string;
}

export default function CriteriaSelectionModal({
  isOpen,
  onClose,
  stationId,
  line,
  selected,
  onChange,
  onConfirm,
  allowNA = true,
  naSelected = false,
  onToggleNA,
  className = ''
}: CriteriaSelectionModalProps) {
  const [query, setQuery] = useState('');
  const [showRequiredOnly, setShowRequiredOnly] = useState(false);

  const allCriteria: CriteriaItem[] = useMemo(() => {
    // Map criteria service to extended items with simple grouping/help
    const source = getCriteriaForStation(line, stationId);
    return source.map(c => ({
      ...c,
      group: c.required ? 'Required' : 'Optional',
      help: c.id === 'el_test' ? 'Minimum electrical threshold must be met' : undefined
    }));
  }, [line, stationId]);

  const filtered = useMemo(() => {
    return allCriteria.filter(c => {
      if (showRequiredOnly && !c.required) return false;
      if (!query) return true;
      const q = query.toLowerCase();
      return c.label.toLowerCase().includes(q) || (c.help?.toLowerCase().includes(q) ?? false);
    });
  }, [allCriteria, query, showRequiredOnly]);

  const requiredIds = useMemo(() => allCriteria.filter(c => c.required).map(c => c.id), [allCriteria]);
  const isValid = useMemo(() => requiredIds.every(id => selected.includes(id)) || (allowNA && naSelected), [requiredIds, selected, allowNA, naSelected]);

  useEffect(() => {
    // If N/A selected, clear specific selections
    if (naSelected && selected.length) {
      onChange([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [naSelected]);

  const toggle = (id: string) => {
    if (naSelected) return; // locked out when N/A
    if (selected.includes(id)) onChange(selected.filter(x => x !== id));
    else onChange([...selected, id]);
  };

  const groups = useMemo(() => {
    const map = new Map<string, CriteriaItem[]>();
    for (const item of filtered) {
      const key = item.group || 'Other';
      map.set(key, [...(map.get(key) || []), item]);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Select Criteria" size="lg" className={className}>
      <div className="space-y-4">
        {/* Controls */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search criteria..."
              className="w-full pl-10 pr-10 py-3 border border-gray-300 rounded-lg text-lg focus:ring-blue-500 focus:border-blue-500"
            />
            {query && (
              <button className="absolute right-3 top-1/2 -translate-y-1/2" onClick={() => setQuery('')}>
                <XMarkIcon className="h-5 w-5 text-gray-400" />
              </button>
            )}
          </div>
          <label className="inline-flex items-center space-x-2 text-sm">
            <input type="checkbox" checked={showRequiredOnly} onChange={e => setShowRequiredOnly(e.target.checked)} />
            <span>Required only</span>
          </label>
          {allowNA && (
            <label className={cn('inline-flex items-center space-x-2 text-sm', naSelected && 'text-blue-700')}
              title="Mark entire set as Not Applicable">
              <input type="checkbox" checked={naSelected} onChange={e => onToggleNA?.(e.target.checked)} />
              <span>N/A (Not Applicable)</span>
            </label>
          )}
        </div>

        {/* Groups */}
        <div className="space-y-4 max-h-80 overflow-auto pr-1">
          {groups.map(([group, items]) => (
            <div key={group}>
              <div className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">{group}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {items.map(item => {
                  const checked = selected.includes(item.id);
                  return (
                    <label key={item.id} className={cn('flex items-start space-x-2 p-3 rounded-lg border cursor-pointer',
                      checked ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200 hover:border-gray-300',
                      naSelected && 'opacity-60 cursor-not-allowed')}
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={checked}
                        disabled={naSelected}
                        onChange={() => toggle(item.id)}
                      />
                      <div>
                        <div className="text-sm font-medium text-gray-900 flex items-center">
                          {item.label}
                          {item.required && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700">Required</span>}
                        </div>
                        {item.help && (
                          <div className="text-xs text-gray-500 mt-0.5 flex items-center">
                            <InformationCircleIcon className="h-3.5 w-3.5 mr-1" />
                            {item.help}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Validation */}
        {!isValid && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
            Please select all required criteria or mark as N/A.
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-end space-x-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={onConfirm} disabled={!isValid}>Confirm</Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Criteria Selection Modal Component
 * Modal for selecting failed criteria when Fail button is pressed
 */

import React, { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import stationWorkflowService from '../services/stationWorkflowService';

interface CriteriaSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (selectedCriteria: string[]) => void;
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  criteriaConfig: any;
}

const CriteriaSelectionModal: React.FC<CriteriaSelectionModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  stationId,
  line,
  criteriaConfig
}) => {
  const [selectedCriteria, setSelectedCriteria] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedCriteria([]);
    }
  }, [isOpen]);

  const handleCriterionToggle = (criterionId: string) => {
    setSelectedCriteria(prev => 
      prev.includes(criterionId)
        ? prev.filter(id => id !== criterionId)
        : [...prev, criterionId]
    );
  };

  const handleConfirm = async () => {
    if (selectedCriteria.length === 0) {
      return;
    }

    setIsLoading(true);
    try {
      // Create criteria data with selected failures
      const criteriaData: any = {};
      
      // Set all criteria to true first
      Object.keys(criteriaConfig.allCriteria).forEach(key => {
        const criterion = criteriaConfig.allCriteria[key];
        if (criterion.type === 'boolean') {
          criteriaData[key] = true;
        } else if (criterion.type === 'number') {
          criteriaData[key] = criterion.minValue || 0;
        } else if (criterion.type === 'string') {
          criteriaData[key] = 'Valid';
        }
      });

      // Set selected criteria to false/fail
      selectedCriteria.forEach(criterionId => {
        const criterion = criteriaConfig.allCriteria[criterionId];
        if (criterion.type === 'boolean') {
          criteriaData[criterionId] = false;
        } else if (criterion.type === 'number') {
          criteriaData[criterionId] = criterion.minValue ? criterion.minValue - 1 : -1;
        } else if (criterion.type === 'string') {
          criteriaData[criterionId] = '';
        }
      });

      const result = await stationWorkflowService.validateStationCriteria(
        stationId,
        line,
        criteriaData
      );

      onConfirm(selectedCriteria);
    } catch (error) {
      console.error('Error validating criteria:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-2xl font-bold text-gray-900">
            Select Failed Criteria
          </h2>
          <p className="text-gray-600 mt-2">
            Select which criteria failed for this panel
          </p>
        </div>

        <div className="p-6 max-h-96 overflow-y-auto">
          <div className="space-y-4">
            {Object.entries(criteriaConfig.allCriteria).map(([key, criterion]: [string, any]) => (
              <label
                key={key}
                className="flex items-start space-x-3 p-4 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedCriteria.includes(key)}
                  onChange={() => handleCriterionToggle(key)}
                  className="mt-1 h-5 w-5 text-red-600 border-gray-300 rounded focus:ring-red-500"
                />
                <div className="flex-1">
                  <div className="font-medium text-gray-900">
                    {criterion.label}
                  </div>
                  <div className="text-sm text-gray-500 mt-1">
                    {criterion.description}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    Weight: {criterion.weight} | Type: {criterion.type}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="p-6 border-t border-gray-200 flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            disabled={isLoading}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={selectedCriteria.length === 0 || isLoading}
            className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center space-x-2"
          >
            {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Confirm Fail ({selectedCriteria.length} selected)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default CriteriaSelectionModal;
