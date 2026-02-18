/**
 * Rework Queue List Component
 * Displays rework queue in chronological order with selection actions
 */

import React from 'react';
import {
  CheckCircleIcon,
  ArrowRightIcon
} from '@heroicons/react/24/outline';
import { Button } from './ui/Button';
import { LoadingSpinner } from './ui/LoadingSpinner';

interface ReworkQueueItem {
  id: number;
  panel_id: string;
  barcode: string;
  panel_type: string;
  failure_reason_code: string;
  failure_description: string;
  failure_category: string;
  severity: string;
  status: string;
  re_entry_station_id: number;
  estimated_time: number;
  hours_in_queue: number;
  assigned_operator_name?: string;
}

interface ReworkQueueListProps {
  queue: ReworkQueueItem[];
  // eslint-disable-next-line no-unused-vars
  onSelectPanel: (_panel: ReworkQueueItem) => void;
  isLoading?: boolean;
}

export default function ReworkQueueList({ queue, onSelectPanel, isLoading }: ReworkQueueListProps) {
  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'COSMETIC': return 'text-blue-600';
      case 'FUNCTIONAL': return 'text-purple-600';
      case 'ELECTRICAL': return 'text-red-600';
      case 'STRUCTURAL': return 'text-orange-600';
      default: return 'text-gray-600';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'QUEUED': return 'bg-gray-100 text-gray-800';
      case 'ASSIGNED': return 'bg-blue-100 text-blue-800';
      case 'IN_PROGRESS': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div className="text-center py-12">
        <CheckCircleIcon className="h-16 w-16 text-green-500 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">Queue is Empty</h3>
        <p className="text-gray-600">No panels currently in rework queue</p>
      </div>
    );
  }

  // Oldest first based on queue age.
  const chronologicalQueue = [...queue].sort((a, b) => {
    if (a.hours_in_queue !== b.hours_in_queue) {
      return b.hours_in_queue - a.hours_in_queue;
    }
    return a.id - b.id;
  });

  return (
    <div className="max-h-[70vh] overflow-y-auto p-4">
      <div className="space-y-3">
        {chronologicalQueue.map((item) => (
          <div
            key={item.id}
            className="border rounded-lg p-4 hover:bg-gray-50 transition-colors cursor-pointer"
            onClick={() => onSelectPanel(item)}
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <p className="font-semibold text-gray-900">{item.barcode}</p>
                <p className={`text-sm font-medium ${getCategoryColor(item.failure_category)}`}>
                  {item.failure_description}
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <span className={`px-2 py-1 rounded text-xs font-medium ${getStatusColor(item.status)}`}>
                  {item.status}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-gray-600">
              <div className="flex items-center space-x-4">
                <span className="flex items-center">
                  <ArrowRightIcon className="h-4 w-4 mr-1" />
                  Station {item.re_entry_station_id}
                </span>
              </div>
              {item.assigned_operator_name && (
                <span className="text-blue-600">
                  Assigned: {item.assigned_operator_name}
                </span>
              )}
            </div>

            <div className="mt-2">
              <Button
                variant="primary"
                size="sm"
                fullWidth
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPanel(item);
                }}
              >
                {item.status === 'QUEUED' ? 'Assign to Me' : 'Continue Work'}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
