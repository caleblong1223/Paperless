/**
 * Rework History Timeline Component
 * Displays complete rework history with cycles, actions, and costs
 */

import React from 'react';
import {
  ClockIcon,
  WrenchScrewdriverIcon,
  CheckCircleIcon,
  XCircleIcon,
  CurrencyDollarIcon,
  ArrowPathIcon
} from '@heroicons/react/24/outline';

interface ReworkHistory {
  panel: {
    barcode: string;
    panel_type: string;
  };
  cycles: Array<{
    cycle_number: number;
    cycle_type: string;
    cycle_status: string;
    started_at: string;
    completed_at: string | null;
    total_cycle_time_minutes: number | null;
    stations_visited: any[];
    failure_points: any[];
    rework_actions_summary: any[];
  }>;
  summary: {
    totalCycles: number;
    reworkCount: number;
    totalProcessingTime: number;
    firstPassYield: boolean;
    totalStationsVisited: number;
    totalFailurePoints: number;
  };
  actions: Array<{
    id: number;
    action_type: string;
    action_description: string;
    operator_name: string;
    time_spent_minutes: number | null;
    total_parts_cost: string;
    verification_result: string;
    action_started_at: string;
    cycle_number: number;
  }>;
  costAnalysis: {
    totals: {
      partsCost: number;
      laborMinutes: number;
      laborCost: number;
      totalCost: number;
    };
  };
}

interface ReworkHistoryTimelineProps {
  history: ReworkHistory;
}

export default function ReworkHistoryTimeline({ history }: ReworkHistoryTimelineProps) {
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  const getCycleStatusColor = (status: string) => {
    switch (status) {
      case 'COMPLETED': return 'bg-green-100 text-green-800 border-green-300';
      case 'IN_PROGRESS': return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'FAILED': return 'bg-red-100 text-red-800 border-red-300';
      default: return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getActionTypeIcon = (type: string) => {
    return <WrenchScrewdriverIcon className="h-5 w-5" />;
  };

  return (
    <div className="p-6 max-h-[70vh] overflow-y-auto">
      {/* Summary Header */}
      <div className="mb-6 bg-gray-50 rounded-lg p-4">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Panel: {history.panel.barcode}
        </h3>
        
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-sm text-gray-600">Total Cycles</p>
            <p className="text-2xl font-bold text-gray-900">{history.summary.totalCycles}</p>
          </div>
          <div>
            <p className="text-sm text-gray-600">Rework Attempts</p>
            <p className="text-2xl font-bold text-orange-600">{history.summary.reworkCount}</p>
          </div>
          <div>
            <p className="text-sm text-gray-600">Total Actions</p>
            <p className="text-2xl font-bold text-blue-600">{history.actions.length}</p>
          </div>
          <div>
            <p className="text-sm text-gray-600">Total Cost</p>
            <p className="text-2xl font-bold text-green-600">
              ${history.costAnalysis.totals.totalCost.toFixed(2)}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-gray-600">Processing Time</p>
            <p className="font-medium">{history.summary.totalProcessingTime} minutes</p>
          </div>
          <div>
            <p className="text-gray-600">First Pass Yield</p>
            <p className="font-medium">
              {history.summary.firstPassYield ? (
                <span className="text-green-600">✓ Yes</span>
              ) : (
                <span className="text-red-600">✗ No</span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div className="space-y-6">
        {history.cycles.map((cycle, cycleIndex) => (
          <div key={cycle.cycle_number} className="relative">
            {/* Cycle Header */}
            <div className={`border-2 rounded-lg p-4 ${getCycleStatusColor(cycle.cycle_status)}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center space-x-2">
                  <ArrowPathIcon className="h-5 w-5" />
                  <h4 className="font-semibold">
                    Cycle {cycle.cycle_number} - {cycle.cycle_type}
                  </h4>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-white border">
                  {cycle.cycle_status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm mt-3">
                <div>
                  <p className="text-gray-700">Started:</p>
                  <p className="font-medium">{formatDate(cycle.started_at)}</p>
                </div>
                {cycle.completed_at && (
                  <div>
                    <p className="text-gray-700">Completed:</p>
                    <p className="font-medium">{formatDate(cycle.completed_at)}</p>
                  </div>
                )}
                {cycle.total_cycle_time_minutes !== null && (
                  <div>
                    <p className="text-gray-700">Duration:</p>
                    <p className="font-medium">{cycle.total_cycle_time_minutes} minutes</p>
                  </div>
                )}
                <div>
                  <p className="text-gray-700">Stations Visited:</p>
                  <p className="font-medium">{cycle.stations_visited.length}</p>
                </div>
              </div>

              {/* Failure Points */}
              {cycle.failure_points && cycle.failure_points.length > 0 && (
                <div className="mt-3 bg-white bg-opacity-50 rounded p-3">
                  <p className="text-sm font-medium text-gray-900 mb-2">Failure Points:</p>
                  {cycle.failure_points.map((failure: any, idx: number) => (
                    <div key={idx} className="text-sm text-gray-700">
                      • Station {failure.station_id}: {failure.failure_reason_code} ({failure.severity})
                      {failure.notes && <p className="ml-4 text-xs text-gray-600">{failure.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Actions for this cycle */}
            {cycle.cycle_type === 'REWORK' && (
              <div className="ml-8 mt-4 space-y-3">
                {history.actions
                  .filter(action => action.cycle_number === cycle.cycle_number)
                  .map((action) => (
                    <div key={action.id} className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start space-x-3 flex-1">
                          <div className="bg-orange-100 p-2 rounded">
                            {getActionTypeIcon(action.action_type)}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center space-x-2 mb-1">
                              <span className="font-semibold text-gray-900">{action.action_type}</span>
                              {action.verification_result === 'PASS' && (
                                <CheckCircleIcon className="h-5 w-5 text-green-600" />
                              )}
                              {action.verification_result === 'FAIL' && (
                                <XCircleIcon className="h-5 w-5 text-red-600" />
                              )}
                            </div>
                            <p className="text-sm text-gray-700">{action.action_description}</p>
                            <div className="flex items-center space-x-4 mt-2 text-xs text-gray-600">
                              <span>Operator: {action.operator_name}</span>
                              {action.time_spent_minutes !== null && (
                                <span className="flex items-center">
                                  <ClockIcon className="h-4 w-4 mr-1" />
                                  {action.time_spent_minutes} min
                                </span>
                              )}
                              {parseFloat(action.total_parts_cost) > 0 && (
                                <span className="flex items-center">
                                  <CurrencyDollarIcon className="h-4 w-4 mr-1" />
                                  ${parseFloat(action.total_parts_cost).toFixed(2)}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                              {formatDate(action.action_started_at)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {/* Connector line to next cycle */}
            {cycleIndex < history.cycles.length - 1 && (
              <div className="ml-4 h-8 w-0.5 bg-gray-300" />
            )}
          </div>
        ))}
      </div>

      {/* Cost Summary Footer */}
      <div className="mt-6 bg-green-50 border border-green-200 rounded-lg p-4">
        <h4 className="font-semibold text-gray-900 mb-3">Cost Summary</h4>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-gray-600">Parts</p>
            <p className="font-semibold text-gray-900">
              ${history.costAnalysis.totals.partsCost.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-gray-600">Labor ({history.costAnalysis.totals.laborMinutes} min)</p>
            <p className="font-semibold text-gray-900">
              ${history.costAnalysis.totals.laborCost.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-gray-600">Total Cost</p>
            <p className="font-bold text-green-600 text-lg">
              ${history.costAnalysis.totals.totalCost.toFixed(2)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

