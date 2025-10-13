/**
 * Rework Action Form Component
 * Form for logging rework actions with parts, photos, and details
 */

import React, { useState } from 'react';
import {
  WrenchScrewdriverIcon,
  PlusIcon,
  XMarkIcon,
  PhotoIcon
} from '@heroicons/react/24/outline';
import { Button } from './ui/Button';

interface Part {
  partNumber: string;
  description: string;
  quantity: number;
  unitCost: number;
}

interface ReworkActionFormProps {
  onSubmit: (actionData: any) => void;
  onCancel: () => void;
}

export default function ReworkActionForm({ onSubmit, onCancel }: ReworkActionFormProps) {
  const [actionType, setActionType] = useState('REPAIR');
  const [description, setDescription] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [parts, setParts] = useState<Part[]>([]);
  const [workInstructions, setWorkInstructions] = useState('');

  // Add part to list
  const addPart = () => {
    setParts([...parts, { partNumber: '', description: '', quantity: 1, unitCost: 0 }]);
  };

  // Remove part from list
  const removePart = (index: number) => {
    setParts(parts.filter((_, i) => i !== index));
  };

  // Update part field
  const updatePart = (index: number, field: keyof Part, value: any) => {
    const newParts = [...parts];
    newParts[index] = { ...newParts[index], [field]: value };
    setParts(newParts);
  };

  // Calculate total cost
  const totalCost = parts.reduce((sum, part) => sum + (part.quantity * part.unitCost), 0);

  // Handle submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!description.trim()) {
      alert('Please enter a description');
      return;
    }

    const actionData = {
      actionType,
      description: description.trim(),
      rootCauseAnalysis: rootCause.trim() || null,
      workInstructions: workInstructions.trim() || null,
      partsUsed: parts.filter(p => p.partNumber.trim()),
      beforePhotos: [],
      afterPhotos: []
    };

    onSubmit(actionData);
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-6">
      {/* Action Type */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Action Type *
        </label>
        <select
          value={actionType}
          onChange={(e) => setActionType(e.target.value)}
          className="w-full rounded-lg border-gray-300"
          required
        >
          <option value="REPAIR">Repair - Fix existing component</option>
          <option value="REPLACE">Replace - Swap with new component</option>
          <option value="ADJUST">Adjust - Calibration or alignment</option>
          <option value="CLEAN">Clean - Cleaning or preparation</option>
          <option value="TEST">Test - Verification testing</option>
          <option value="REWORK_ASSEMBLY">Rework Assembly - Redo assembly steps</option>
          <option value="INSPECT">Inspect - Additional inspection</option>
          <option value="OTHER">Other - Custom action</option>
        </select>
      </div>

      {/* Description */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Detailed Description *
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border-gray-300"
          rows={3}
          placeholder="Describe the work performed in detail..."
          required
        />
      </div>

      {/* Root Cause Analysis */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Root Cause Analysis
        </label>
        <textarea
          value={rootCause}
          onChange={(e) => setRootCause(e.target.value)}
          className="w-full rounded-lg border-gray-300"
          rows={2}
          placeholder="What caused the original failure? (optional)"
        />
      </div>

      {/* Work Instructions */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Work Instructions Reference
        </label>
        <input
          type="text"
          value={workInstructions}
          onChange={(e) => setWorkInstructions(e.target.value)}
          className="w-full rounded-lg border-gray-300"
          placeholder="e.g., WI-JB-001"
        />
      </div>

      {/* Parts Used */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-medium text-gray-700">
            Parts Used
          </label>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={addPart}
          >
            <PlusIcon className="h-4 w-4 mr-1" />
            Add Part
          </Button>
        </div>

        {parts.length === 0 ? (
          <p className="text-sm text-gray-500 italic">No parts added yet</p>
        ) : (
          <div className="space-y-3">
            {parts.map((part, index) => (
              <div key={index} className="border rounded-lg p-3 bg-gray-50">
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-3">
                    <input
                      type="text"
                      value={part.partNumber}
                      onChange={(e) => updatePart(index, 'partNumber', e.target.value)}
                      className="w-full text-sm rounded border-gray-300"
                      placeholder="Part #"
                    />
                  </div>
                  <div className="col-span-4">
                    <input
                      type="text"
                      value={part.description}
                      onChange={(e) => updatePart(index, 'description', e.target.value)}
                      className="w-full text-sm rounded border-gray-300"
                      placeholder="Description"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={part.quantity}
                      onChange={(e) => updatePart(index, 'quantity', parseFloat(e.target.value) || 0)}
                      className="w-full text-sm rounded border-gray-300"
                      placeholder="Qty"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={part.unitCost}
                      onChange={(e) => updatePart(index, 'unitCost', parseFloat(e.target.value) || 0)}
                      className="w-full text-sm rounded border-gray-300"
                      placeholder="Cost"
                    />
                  </div>
                  <div className="col-span-1 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => removePart(index)}
                      className="text-red-600 hover:text-red-800"
                    >
                      <XMarkIcon className="h-5 w-5" />
                    </button>
                  </div>
                </div>
                <div className="mt-2 text-right">
                  <span className="text-sm text-gray-600">
                    Subtotal: <span className="font-semibold">${(part.quantity * part.unitCost).toFixed(2)}</span>
                  </span>
                </div>
              </div>
            ))}

            {/* Total Cost */}
            <div className="border-t pt-3 text-right">
              <span className="text-base font-semibold text-gray-900">
                Total Parts Cost: ${totalCost.toFixed(2)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Photo Upload Placeholder */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Photo Evidence
        </label>
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
          <PhotoIcon className="h-12 w-12 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-600 mb-2">Photo upload coming soon</p>
          <p className="text-xs text-gray-500">Will support before/after photos with drag & drop</p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex space-x-3 pt-4 border-t">
        <Button
          type="button"
          variant="secondary"
          fullWidth
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          fullWidth
        >
          <WrenchScrewdriverIcon className="h-5 w-5 mr-2" />
          Log Action
        </Button>
      </div>
    </form>
  );
}

