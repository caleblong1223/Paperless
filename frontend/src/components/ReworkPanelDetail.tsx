/**
 * Rework Panel Detail Component
 * Displays operator selections and allows supervisor to edit checklist and add notes
 */

import React, { useState, useEffect } from 'react';
import {
  CheckCircleIcon,
  XCircleIcon,
  PencilIcon,
  UserIcon,
  ClipboardDocumentCheckIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { LoadingSpinner } from './ui/LoadingSpinner';

interface ReworkPanelDetailProps {
  panelId: string;
  onDecision: (decision: 'F' | 'B' | 'R' | 'L', supervisorNotes: string, supervisorChecklist: string[]) => Promise<void>;
  onClose?: () => void;
}

interface PanelDetails {
  barcode: string;
  panel_type: string;
  failure_station_name: string;
  failure_station_number: number;
  operator_failure_type: string | null;
  operator_jbox_option: string | null;
  operator_grid_location: string | null;
  operator_failure_checklist: string[];
  operator_notes: string | null;
  supervisor_failure_checklist: string[] | null;
  supervisor_notes: string | null;
  supervisor_decision: string | null;
  failure_description: string;
  failure_category: string;
  severity: string;
  priority: number;
  hours_in_queue: number;
}

// Common failure checklist (same as in StationWorkflow)
const COMMON_FAIL_CHECKLIST = [
  'String crossing string',
  'Strings misaligned (judgement call)',
  'Cells touching',
  'Cell on Cell',
  'Insulation not isolating busbars',
  'String/ribbon not welded to busbars',
  'Metal debris',
  'Other debris (ex, tabber belt or glove)',
  'Crack or chip',
  'Chip bridging cells',
  'Scratch',
  'Testing failures (EL/HiPOT/Sim)',
  'Broken panel',
  'Bubbles',
  'Busbars touching cells',
  'Frame or Jbox rework',
  'Other'
];

export default function ReworkPanelDetail({ panelId, onDecision, onClose }: ReworkPanelDetailProps) {
  const [panelDetails, setPanelDetails] = useState<PanelDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [supervisorChecklist, setSupervisorChecklist] = useState<Set<string>>(new Set());
  const [supervisorNotes, setSupervisorNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load panel details
  useEffect(() => {
    const loadPanelDetails = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const token = localStorage.getItem('auth_tokens');
        const parsedTokens = token ? JSON.parse(token) : null;
        const accessToken = parsedTokens?.accessToken;

        const response = await fetch(`/api/v1/rework/queue/${panelId}`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          throw new Error('Failed to load panel details');
        }

        const data = await response.json();
        const details = data.data;

        // Initialize supervisor checklist from existing or operator checklist
        const initialChecklist = details.supervisor_failure_checklist || details.operator_failure_checklist || [];
        setSupervisorChecklist(new Set(initialChecklist));
        setSupervisorNotes(details.supervisor_notes || '');

        setPanelDetails(details);
      } catch (err: any) {
        console.error('Error loading panel details:', err);
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };

    if (panelId) {
      loadPanelDetails();
    }
  }, [panelId]);

  const handleChecklistToggle = (item: string) => {
    const newSet = new Set(supervisorChecklist);
    if (newSet.has(item)) {
      newSet.delete(item);
    } else {
      newSet.add(item);
    }
    setSupervisorChecklist(newSet);
  };

  const handleDecision = async (decision: 'F' | 'B' | 'R' | 'L') => {
    if (isSubmitting) return;

    const decisionLabels = {
      'F': 'Fail (Final)',
      'B': 'Buyback',
      'R': 'Rework',
      'L': 'Back in Line'
    };

    const confirmMessage = `Are you sure you want to mark this panel as "${decisionLabels[decision]}"?`;
    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      setIsSubmitting(true);
      await onDecision(decision, supervisorNotes, Array.from(supervisorChecklist));
      setIsEditing(false);
    } catch (err: any) {
      alert(`Failed to submit decision: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center p-8">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error || !panelDetails) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-lg">
        <p className="text-red-900">Error loading panel details: {error || 'Unknown error'}</p>
      </div>
    );
  }

  const failureTypeLabels: { [key: string]: string } = {
    'investigate_framed': 'Investigate Framed',
    'investigate_unframed': 'Investigate Unframed',
    'rework': 'Rework'
  };

  const jboxLabels: { [key: string]: string } = {
    'jboxed': 'Jboxed',
    'not_jboxed': 'Not Jboxed'
  };

  return (
    <div className="space-y-6">
      {/* Panel Header */}
      <Card>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">{panelDetails.barcode}</h2>
              <p className="text-sm text-gray-600 mt-1">
                {panelDetails.panel_type} • Station {panelDetails.failure_station_number} • {panelDetails.failure_category}
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                panelDetails.priority >= 8 ? 'bg-red-100 text-red-800' :
                panelDetails.priority >= 4 ? 'bg-yellow-100 text-yellow-800' :
                'bg-green-100 text-green-800'
              }`}>
                Priority {panelDetails.priority}/10
              </span>
              {onClose && (
                <Button variant="ghost" size="sm" onClick={onClose}>
                  Close
                </Button>
              )}
            </div>
          </div>

          {/* Queue Time */}
          <div className="flex items-center text-sm text-gray-600">
            <ExclamationTriangleIcon className="h-4 w-4 mr-1" />
            <span>In queue for {(Number(panelDetails.hours_in_queue) || 0).toFixed(1)} hours</span>
          </div>
        </div>
      </Card>

      {/* Operator Selections */}
      <Card>
        <div className="p-6">
          <div className="flex items-center mb-4">
            <UserIcon className="h-5 w-5 text-blue-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">Operator Selections</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <p className="text-sm text-gray-600">Failure Type</p>
              <p className="font-medium text-gray-900">
                {panelDetails.operator_failure_type ? failureTypeLabels[panelDetails.operator_failure_type] || panelDetails.operator_failure_type : 'Not specified'}
              </p>
            </div>
            <div>
              <p className="text-sm text-gray-600">JBOX Option</p>
              <p className="font-medium text-gray-900">
                {panelDetails.operator_jbox_option ? jboxLabels[panelDetails.operator_jbox_option] || panelDetails.operator_jbox_option : 'Not specified'}
              </p>
            </div>
            {panelDetails.operator_grid_location && (
              <div>
                <p className="text-sm text-gray-600">Grid Location</p>
                <p className="font-medium text-gray-900">{panelDetails.operator_grid_location}</p>
              </div>
            )}
          </div>

          {/* Operator Failure Checklist */}
          <div className="mb-4">
            <p className="text-sm font-medium text-gray-700 mb-2">Operator Failure Checklist</p>
            {panelDetails.operator_failure_checklist && panelDetails.operator_failure_checklist.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {panelDetails.operator_failure_checklist.map((item, idx) => (
                  <span key={idx} className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-sm">
                    {item}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 italic">No checklist items selected</p>
            )}
          </div>

          {/* Operator Notes */}
          {panelDetails.operator_notes && (
            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Operator Notes</p>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-sm text-gray-900 whitespace-pre-wrap">{panelDetails.operator_notes}</p>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Supervisor Editing Section */}
      <Card>
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center">
              <ClipboardDocumentCheckIcon className="h-5 w-5 text-purple-600 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900">Supervisor Decision</h3>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsEditing(!isEditing)}
            >
              <PencilIcon className="h-4 w-4 mr-1" />
              {isEditing ? 'Cancel Edit' : 'Edit Checklist'}
            </Button>
          </div>

          {/* Failure Checklist Editor */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Failure Checklist {isEditing && '(Edit as needed)'}
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-64 overflow-y-auto border border-gray-200 rounded-lg p-3 bg-gray-50">
              {COMMON_FAIL_CHECKLIST.map(item => {
                const isSelected = supervisorChecklist.has(item);
                const wasOperatorSelected = panelDetails.operator_failure_checklist?.includes(item);
                
                return (
                  <label
                    key={item}
                    className={`flex items-start space-x-2 cursor-pointer p-1.5 rounded transition-colors ${
                      isSelected ? 'bg-purple-100 hover:bg-purple-200' : 'hover:bg-white'
                    } ${wasOperatorSelected && !isSelected ? 'opacity-60' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleChecklistToggle(item)}
                      disabled={!isEditing}
                      className="mt-0.5 h-4 w-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500"
                    />
                    <span className="text-sm text-gray-700">
                      {item}
                      {wasOperatorSelected && (
                        <span className="ml-2 text-xs text-blue-600">(operator)</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Supervisor Notes */}
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Supervisor Notes
            </label>
            <textarea
              value={supervisorNotes}
              onChange={(e) => setSupervisorNotes(e.target.value)}
              className="w-full rounded-lg border-gray-300 p-3 text-sm"
              rows={4}
              placeholder="Add supervisor notes (separate from operator notes)..."
            />
            <p className="text-xs text-gray-500 mt-1">
              These notes will be displayed separately from operator notes
            </p>
          </div>

          {/* Decision Buttons */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
            <Button
              variant="danger"
              onClick={() => handleDecision('F')}
              disabled={isSubmitting}
              className="flex items-center justify-center"
            >
              <XCircleIcon className="h-5 w-5 mr-2" />
              F - Fail
            </Button>
            <Button
              variant="warning"
              onClick={() => handleDecision('B')}
              disabled={isSubmitting}
              className="flex items-center justify-center"
            >
              <ExclamationTriangleIcon className="h-5 w-5 mr-2" />
              B - Buyback
            </Button>
            <Button
              variant="primary"
              onClick={() => handleDecision('R')}
              disabled={isSubmitting}
              className="flex items-center justify-center"
            >
              <ClipboardDocumentCheckIcon className="h-5 w-5 mr-2" />
              R - Rework
            </Button>
            <Button
              variant="success"
              onClick={() => handleDecision('L')}
              disabled={isSubmitting}
              className="flex items-center justify-center"
            >
              <CheckCircleIcon className="h-5 w-5 mr-2" />
              L - Back in Line
            </Button>
          </div>

          {isSubmitting && (
            <div className="mt-4 flex items-center justify-center">
              <LoadingSpinner size="sm" />
              <span className="ml-2 text-sm text-gray-600">Processing decision...</span>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

