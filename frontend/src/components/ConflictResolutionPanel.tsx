/**
 * Conflict Resolution Panel
 * 
 * Admin interface for manually resolving data conflicts during synchronization.
 * Provides detailed conflict information and resolution options.
 */

import React, { useState, useEffect } from 'react';
import type { ConflictRecord, ConflictResolutionStrategy, InspectionData } from '../types/offline';
import { conflictResolutionService, ConflictResolutionResult } from '../services/conflictResolutionService';

interface ConflictResolutionPanelProps {
  conflicts: ConflictRecord[];
  onConflictResolved: (conflictId: string, resolution: ConflictResolutionResult) => void;
  onClose: () => void;
}

interface ConflictResolutionFormData {
  strategy: ConflictResolutionStrategy;
  notes: string;
  customResolution?: InspectionData;
}

export const ConflictResolutionPanel: React.FC<ConflictResolutionPanelProps> = ({
  conflicts,
  onConflictResolved,
  onClose
}) => {
  const [selectedConflict, setSelectedConflict] = useState<ConflictRecord | null>(null);
  const [formData, setFormData] = useState<ConflictResolutionFormData>({
    strategy: 'timestamp',
    notes: ''
  });
  const [isResolving, setIsResolving] = useState(false);
  const [resolutionResults, setResolutionResults] = useState<ConflictResolutionResult[]>([]);

  // Auto-select first conflict if none selected
  useEffect(() => {
    if (!selectedConflict && conflicts.length > 0) {
      setSelectedConflict(conflicts[0]);
    }
  }, [conflicts, selectedConflict]);

  const handleConflictSelect = (conflict: ConflictRecord) => {
    setSelectedConflict(conflict);
    setFormData({
      strategy: 'timestamp',
      notes: ''
    });
  };

  const handleStrategyChange = (strategy: ConflictResolutionStrategy) => {
    setFormData(prev => ({ ...prev, strategy }));
  };

  const handleNotesChange = (notes: string) => {
    setFormData(prev => ({ ...prev, notes }));
  };

  const handleResolveConflict = async () => {
    if (!selectedConflict) return;

    setIsResolving(true);
    try {
      const results = await conflictResolutionService.resolveConflicts(
        [selectedConflict],
        formData.strategy
      );

      if (results.length > 0) {
        const result = results[0];
        setResolutionResults(prev => [...prev, result]);
        onConflictResolved(selectedConflict.id, result);
        
        // Move to next unresolved conflict
        const nextConflict = conflicts.find(c => 
          c.id !== selectedConflict.id && !c.resolved
        );
        setSelectedConflict(nextConflict || null);
      }
    } catch (error) {
      console.error('Error resolving conflict:', error);
      alert('Failed to resolve conflict. Please try again.');
    } finally {
      setIsResolving(false);
    }
  };

  const handleBulkResolve = async (strategy: ConflictResolutionStrategy) => {
    const unresolvedConflicts = conflicts.filter(c => !c.resolved);
    if (unresolvedConflicts.length === 0) return;

    setIsResolving(true);
    try {
      const results = await conflictResolutionService.resolveConflicts(
        unresolvedConflicts,
        strategy
      );
      
      setResolutionResults(prev => [...prev, ...results]);
      
      // Notify parent of all resolved conflicts
      results.forEach((result, index) => {
        onConflictResolved(unresolvedConflicts[index].id, result);
      });
    } catch (error) {
      console.error('Error bulk resolving conflicts:', error);
      alert('Failed to bulk resolve conflicts. Please try again.');
    } finally {
      setIsResolving(false);
    }
  };

  const getConflictSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'text-red-600 bg-red-50';
      case 'high': return 'text-orange-600 bg-orange-50';
      case 'medium': return 'text-yellow-600 bg-yellow-50';
      case 'low': return 'text-blue-600 bg-blue-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getConflictTypeIcon = (type: string) => {
    switch (type) {
      case 'id_mismatch': return '🔍';
      case 'version_conflict': return '📝';
      case 'timestamp_conflict': return '⏰';
      case 'checksum_conflict': return '🔒';
      case 'field_conflict': return '📊';
      default: return '⚠️';
    }
  };

  if (conflicts.length === 0) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
          <div className="text-center">
            <div className="text-green-500 text-4xl mb-4">✅</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              No Conflicts Found
            </h3>
            <p className="text-gray-600 mb-4">
              All data is synchronized and there are no conflicts to resolve.
            </p>
            <button
              onClick={onClose}
              className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg max-w-6xl w-full mx-4 max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="border-b border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                Conflict Resolution
              </h2>
              <p className="text-gray-600 mt-1">
                {conflicts.filter(c => !c.resolved).length} unresolved conflicts
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <span className="sr-only">Close</span>
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex h-[calc(90vh-120px)]">
          {/* Conflict List */}
          <div className="w-1/3 border-r border-gray-200 overflow-y-auto">
            <div className="p-4">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Conflicts</h3>
              <div className="space-y-2">
                {conflicts.map((conflict) => (
                  <div
                    key={conflict.id}
                    onClick={() => handleConflictSelect(conflict)}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedConflict?.id === conflict.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    } ${conflict.resolved ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-900">
                        {getConflictTypeIcon(conflict.type)} {conflict.type.replace('_', ' ')}
                      </span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getConflictSeverityColor(conflict.severity)}`}>
                        {conflict.severity}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mb-1">
                      {conflict.description}
                    </p>
                    <p className="text-xs text-gray-500">
                      {conflict.detectedAt.toLocaleString()}
                    </p>
                    {conflict.resolved && (
                      <div className="mt-2 text-xs text-green-600">
                        ✅ Resolved
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Conflict Details and Resolution */}
          <div className="flex-1 flex flex-col">
            {selectedConflict ? (
              <>
                {/* Conflict Details */}
                <div className="p-6 border-b border-gray-200">
                  <h3 className="text-lg font-medium text-gray-900 mb-4">
                    Conflict Details
                  </h3>
                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Local Data</h4>
                      <div className="bg-gray-50 p-3 rounded-md">
                        <pre className="text-xs text-gray-600 overflow-auto max-h-32">
                          {JSON.stringify(selectedConflict.localData, null, 2)}
                        </pre>
                      </div>
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Server Data</h4>
                      <div className="bg-gray-50 p-3 rounded-md">
                        <pre className="text-xs text-gray-600 overflow-auto max-h-32">
                          {JSON.stringify(selectedConflict.serverData, null, 2)}
                        </pre>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resolution Options */}
                <div className="p-6 flex-1">
                  <h3 className="text-lg font-medium text-gray-900 mb-4">
                    Resolution Options
                  </h3>
                  
                  <div className="space-y-4">
                    {/* Strategy Selection */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Resolution Strategy
                      </label>
                      <select
                        value={formData.strategy}
                        onChange={(e) => handleStrategyChange(e.target.value as ConflictResolutionStrategy)}
                        className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="timestamp">Timestamp Priority</option>
                        <option value="server_wins">Server Wins</option>
                        <option value="client_wins">Client Wins</option>
                        <option value="merge">Field-level Merge</option>
                        <option value="manual">Manual Resolution</option>
                      </select>
                    </div>

                    {/* Notes */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Resolution Notes
                      </label>
                      <textarea
                        value={formData.notes}
                        onChange={(e) => handleNotesChange(e.target.value)}
                        placeholder="Add notes about this resolution..."
                        className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        rows={3}
                      />
                    </div>

                    {/* Action Buttons */}
                    <div className="flex space-x-3">
                      <button
                        onClick={handleResolveConflict}
                        disabled={isResolving || selectedConflict.resolved}
                        className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isResolving ? 'Resolving...' : 'Resolve Conflict'}
                      </button>
                      
                      <button
                        onClick={() => handleBulkResolve('timestamp')}
                        disabled={isResolving}
                        className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Resolve All (Timestamp)
                      </button>
                      
                      <button
                        onClick={() => handleBulkResolve('server_wins')}
                        disabled={isResolving}
                        className="bg-orange-600 text-white px-4 py-2 rounded-md hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Resolve All (Server Wins)
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-6 text-center text-gray-500">
                Select a conflict to view details and resolution options
              </div>
            )}
          </div>
        </div>

        {/* Resolution Results */}
        {resolutionResults.length > 0 && (
          <div className="border-t border-gray-200 p-4 bg-gray-50">
            <h3 className="text-sm font-medium text-gray-700 mb-2">Recent Resolutions</h3>
            <div className="space-y-1">
              {resolutionResults.slice(-5).map((result, index) => (
                <div key={index} className="text-xs text-gray-600">
                  {result.resolved ? '✅' : '⚠️'} {result.resolutionNotes}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ConflictResolutionPanel;
