/**
 * Rework Flow Interface Component
 * Interface for managing rework flow, queue management, and failure reason tracking
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  RotateCcw, 
  Clock, 
  User, 
  AlertTriangle, 
  CheckCircle, 
  XCircle,
  Play,
  Pause,
  Square,
  Filter,
  Search,
  RefreshCw
} from 'lucide-react';
import reworkFlowService from '../services/reworkFlowService';

interface ReworkFlowInterfaceProps {
  stationId: string;
  line: 'LINE_1' | 'LINE_2';
  onReworkSelect: (reworkId: string) => void;
  onReworkComplete: (reworkId: string, success: boolean) => void;
  className?: string;
}

interface ReworkEntry {
  reworkId: string;
  panelId: string;
  failureStationId: string;
  line: string;
  failureReasons: string[];
  operatorId: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  createdAt: string;
  reworkStationId: string;
  estimatedDuration: number;
  actualDuration?: number;
  reworkCount: number;
  assignedOperator?: string;
  startedAt?: string;
  completedAt?: string;
  notes: string[];
}

const ReworkFlowInterface: React.FC<ReworkFlowInterfaceProps> = ({
  stationId,
  line,
  onReworkSelect,
  onReworkComplete,
  className = ''
}) => {
  const [reworkQueue, setReworkQueue] = useState<ReworkEntry[]>([]);
  const [selectedRework, setSelectedRework] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load rework queue
  const loadReworkQueue = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const queue = await reworkFlowService.getReworkQueue(stationId);
      setReworkQueue(queue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load rework queue');
    } finally {
      setIsLoading(false);
    }
  }, [stationId]);

  // Load queue on mount and when station changes
  useEffect(() => {
    loadReworkQueue();
  }, [loadReworkQueue]);

  // Filter rework entries
  const filteredRework = (reworkQueue ?? []).filter(entry => {
    const matchesFilter = filter === 'ALL' || entry.status === filter;
    const matchesSearch = searchTerm === '' || 
      entry.panelId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      entry.failureReasons.some(reason => 
        reason.toLowerCase().includes(searchTerm.toLowerCase())
      );
    return matchesFilter && matchesSearch;
  });

  // Handle rework selection
  const handleReworkSelect = useCallback((reworkId: string) => {
    setSelectedRework(reworkId);
    onReworkSelect(reworkId);
  }, [onReworkSelect]);

  // Handle rework assignment
  const handleReworkAssign = useCallback(async (reworkId: string, operatorId: string) => {
    try {
      await reworkFlowService.assignRework(reworkId, operatorId);
      await loadReworkQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign rework');
    }
  }, [loadReworkQueue]);

  // Handle rework completion
  const handleReworkComplete = useCallback(async (reworkId: string, success: boolean) => {
    try {
      await reworkFlowService.completeRework(reworkId, success, 'current-operator');
      await loadReworkQueue();
      onReworkComplete(reworkId, success);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete rework');
    }
  }, [loadReworkQueue, onReworkComplete]);

  // Handle rework cancellation
  const handleReworkCancel = useCallback(async (reworkId: string, reason: string) => {
    try {
      await reworkFlowService.cancelRework(reworkId, reason);
      await loadReworkQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel rework');
    }
  }, [loadReworkQueue]);

  // Get priority color
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'URGENT': return 'bg-red-100 text-red-800 border-red-200';
      case 'HIGH': return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'NORMAL': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'LOW': return 'bg-gray-100 text-gray-800 border-gray-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Get status color
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING': return 'bg-yellow-100 text-yellow-800';
      case 'IN_PROGRESS': return 'bg-blue-100 text-blue-800';
      case 'COMPLETED': return 'bg-green-100 text-green-800';
      case 'FAILED': return 'bg-red-100 text-red-800';
      case 'CANCELLED': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'PENDING': return <Clock className="h-4 w-4" />;
      case 'IN_PROGRESS': return <Play className="h-4 w-4" />;
      case 'COMPLETED': return <CheckCircle className="h-4 w-4" />;
      case 'FAILED': return <XCircle className="h-4 w-4" />;
      case 'CANCELLED': return <Square className="h-4 w-4" />;
      default: return <Clock className="h-4 w-4" />;
    }
  };

  // Format duration
  const formatDuration = (minutes: number) => {
    if (minutes < 60) {
      return `${minutes}m`;
    }
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m`;
  };

  return (
    <div className={`rework-flow-interface ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <RotateCcw className="h-6 w-6 text-blue-600" />
          <h2 className="text-xl font-semibold text-gray-900">
            Rework Flow - {stationId}
          </h2>
        </div>
        
        <div className="flex items-center space-x-2">
          <button
            onClick={loadReworkQueue}
            disabled={isLoading}
            className="p-2 text-gray-500 hover:text-gray-700 disabled:opacity-50"
            title="Refresh queue"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="mb-6 flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by panel ID or failure reason..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>
        
        <div className="flex space-x-2">
          {['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'FAILED'].map((status) => (
            <button
              key={status}
              onClick={() => setFilter(status as any)}
              className={`px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                filter === status
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {status.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <div className="flex items-center space-x-2">
            <AlertTriangle className="h-4 w-4 text-red-500" />
            <span className="text-sm text-red-700">{error}</span>
            <button
              onClick={() => setError(null)}
              className="ml-auto text-red-400 hover:text-red-600"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Rework Queue */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
            <span className="ml-2 text-gray-600">Loading rework queue...</span>
          </div>
        ) : filteredRework.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No rework entries found
          </div>
        ) : (
          filteredRework.map((entry) => (
            <div
              key={entry.reworkId}
              data-testid="rework-entry"
              className={`p-4 border rounded-lg transition-all duration-200 ${
                selectedRework === entry.reworkId
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 bg-white hover:shadow-md'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center space-x-3 mb-2">
                    <h3 className="font-medium text-gray-900">
                      {entry.panelId}
                    </h3>
                    
                    <span className={`px-2 py-1 text-xs font-medium rounded border ${getPriorityColor(entry.priority)}`}>
                      {entry.priority}
                    </span>
                    
                    <span
                      data-testid="rework-status"
                      className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(entry.status)}`}
                    >
                      <div className="flex items-center space-x-1">
                        {getStatusIcon(entry.status)}
                        <span>{entry.status.replace('_', ' ')}</span>
                      </div>
                    </span>
                  </div>
                  
                  <div className="text-sm text-gray-600 mb-2">
                    <div className="flex items-center space-x-4">
                      <span>Rework #{entry.reworkCount}</span>
                      <span>•</span>
                      <span>Est: {formatDuration(entry.estimatedDuration)}</span>
                      {entry.actualDuration && (
                        <>
                          <span>•</span>
                          <span>Actual: {formatDuration(entry.actualDuration)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  
                  <div className="text-sm text-gray-600 mb-3">
                    <div className="font-medium">Failure Reasons:</div>
                    <ul className="list-disc list-inside mt-1">
                      {entry.failureReasons.map((reason, index) => (
                        <li key={index}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                  
                  {entry.assignedOperator && (
                    <div className="text-sm text-gray-600 mb-2">
                      <div className="flex items-center space-x-1">
                        <User className="h-4 w-4" />
                        <span>Assigned to: {entry.assignedOperator}</span>
                      </div>
                    </div>
                  )}
                  
                  <div className="text-xs text-gray-500">
                    Created: {new Date(entry.createdAt).toLocaleString()}
                    {entry.startedAt && (
                      <span> • Started: {new Date(entry.startedAt).toLocaleString()}</span>
                    )}
                    {entry.completedAt && (
                      <span> • Completed: {new Date(entry.completedAt).toLocaleString()}</span>
                    )}
                  </div>
                </div>
                
                <div className="flex flex-col space-y-2 ml-4">
                  {entry.status === 'PENDING' && (
                    <button
                      onClick={() => handleReworkSelect(entry.reworkId)}
                      className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                    >
                      Select
                    </button>
                  )}
                  
                  {entry.status === 'IN_PROGRESS' && (
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleReworkComplete(entry.reworkId, true)}
                        className="px-3 py-1 text-sm bg-green-600 text-white rounded hover:bg-green-700 transition-colors"
                      >
                        Complete
                      </button>
                      <button
                        onClick={() => handleReworkComplete(entry.reworkId, false)}
                        className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                      >
                        Fail
                      </button>
                    </div>
                  )}
                  
                  {(entry.status === 'PENDING' || entry.status === 'IN_PROGRESS') && (
                    <button
                      onClick={() => handleReworkCancel(entry.reworkId, 'Cancelled by operator')}
                      className="px-3 py-1 text-sm bg-gray-600 text-white rounded hover:bg-gray-700 transition-colors"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default ReworkFlowInterface;
