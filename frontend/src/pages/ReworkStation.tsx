/**
 * Rework Station Interface Component
 * Operator interface for rework station workflow with queue management,
 * action logging, and QC verification
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  WrenchScrewdriverIcon,
  QueueListIcon,
  CheckCircleIcon,
  XCircleIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { StationThemeProvider } from '../contexts/StationThemeContext';
import { useAuth } from '../contexts/AuthContext';
import ReworkQueueList from '../components/ReworkQueueList';
import BarcodeScanner from '../components/BarcodeScanner';
import { useReworkEvents } from '../hooks/useReworkEvents';

interface ReworkQueueItem {
  id: number;
  panel_id: string;
  barcode: string;
  panel_type: string;
  failure_reason_code: string;
  failure_description: string;
  status: string;
  re_entry_station_id: number;
  estimated_time: number;
  hours_in_queue: number;
  assigned_operator_name?: string;
  operator_grid_location?: string | null;
  operator_notes?: string | null;
  operator_failure_checklist?: string[] | string | null;
  failure_notes?: string | null;
}

export default function ReworkStation() {
  const { user } = useAuth();
  const ACTIVE_REWORK_PANEL_KEY = 'active_rework_panel_id';

  // State management
  const [reworkQueue, setReworkQueue] = useState<ReworkQueueItem[]>([]);
  const [selectedPanel, setSelectedPanel] = useState<ReworkQueueItem | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal states
  const [showQueueModal, setShowQueueModal] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  // Track loading state to prevent concurrent calls
  const isLoadingQueueRef = useRef(false);
  const lastLoadTimeRef = useRef(0);
  const rateLimitBackoffRef = useRef(0);

  const getChecklistItems = useCallback((panel: ReworkQueueItem | null): string[] => {
    if (!panel?.operator_failure_checklist) return [];
    if (Array.isArray(panel.operator_failure_checklist)) {
      return panel.operator_failure_checklist;
    }
    if (typeof panel.operator_failure_checklist === 'string') {
      try {
        const parsed = JSON.parse(panel.operator_failure_checklist);
        return Array.isArray(parsed) ? parsed : [panel.operator_failure_checklist];
      } catch {
        return [panel.operator_failure_checklist];
      }
    }
    return [];
  }, []);

  // Load rework queue
  const loadReworkQueue = useCallback(async (force = false) => {
    // Prevent concurrent calls
    if (isLoadingQueueRef.current) {
      console.log('[loadReworkQueue] Already loading, skipping duplicate call');
      return;
    }

    // Rate limiting: don't load more than once per 2 seconds
    // But allow force reloads (e.g., when filter changes)
    const now = Date.now();
    const timeSinceLastLoad = now - lastLoadTimeRef.current;
    const minInterval = 2000 + rateLimitBackoffRef.current; // 2 seconds + backoff

    if (!force && timeSinceLastLoad < minInterval) {
      console.log(`[loadReworkQueue] Rate limiting: ${minInterval - timeSinceLastLoad}ms remaining`);
      return;
    }

    // If forcing, reset rate limiting backoff to allow immediate reload
    if (force) {
      rateLimitBackoffRef.current = 0;
      console.log('[loadReworkQueue] Force reload - bypassing rate limit');
    }

    try {
      isLoadingQueueRef.current = true;
      setIsLoading(true);
      setError(null);

      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      // Build query params
      // Rework station should only show panels marked for rework by admin (supervisor_decision='R')
      const params = new URLSearchParams();
      params.append('status', 'QUEUED,ASSIGNED,IN_PROGRESS');
      params.append('limit', '50');
      params.append('forAdmin', 'false'); // Rework station view

      if (!accessToken) {
        throw new Error('No access token available. Please log in again.');
      }

      const response = await fetch(`/api/v1/rework/queue?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Authentication failed. Please refresh the page or log in again.');
        }
        if (response.status === 429) {
          // Rate limited - increase backoff and retry after delay
          const retryAfter = parseInt(response.headers.get('Retry-After') || '60', 10);
          rateLimitBackoffRef.current = Math.min(retryAfter * 1000, 60000); // Max 60 seconds
          throw new Error(`Rate limit exceeded. Please wait ${retryAfter} seconds before trying again.`);
        }
        throw new Error('Failed to load rework queue');
      }

      // Success - reset backoff
      rateLimitBackoffRef.current = 0;
      lastLoadTimeRef.current = now;

      const data = await response.json();
      setReworkQueue(data.data || []);

    } catch (err: any) {
      console.error('Error loading rework queue:', err);
      // Don't show error for rate limiting - it will be handled by backoff
      if (err.message && !err.message.includes('Rate limit')) {
        setError(err.message);
      }
    } finally {
      isLoadingQueueRef.current = false;
      setIsLoading(false);
    }
  }, []);

  // Assign panel to current operator
  const assignPanel = useCallback(async (panelId: string) => {
    try {
      setIsLoading(true);

      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      const response = await fetch('/api/v1/rework/assign', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          panelId,
          operatorId: user?.id,
          reworkStationId: null // Auto-determine
        })
      });

      if (!response.ok) {
        throw new Error('Failed to assign panel');
      }

      // Start rework
      await fetch(`/api/v1/rework/${panelId}/start-rework`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      // Reload queue
      await loadReworkQueue();

    } catch (err: any) {
      console.error('Error assigning panel:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [user, loadReworkQueue]);

  // Complete rework
  const completeRework = useCallback(async (outcome: 'FIXED' | 'NOT_FIXED', notes: string) => {
    if (!selectedPanel) return;

    try {
      setIsLoading(true);

      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      const response = await fetch(`/api/v1/rework/${selectedPanel.panel_id}/complete`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          outcome,
          notes
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to complete rework');
      }

      // Show success message
      alert(outcome === 'FIXED' 
        ? `Panel repaired. Returned to line at Station ${selectedPanel.re_entry_station_id}.`
        : 'Panel not repairable. Sent to Rework Dashboard review queue.'
      );

      // Clear selected panel and reload queue
      setSelectedPanel(null);
      localStorage.removeItem(ACTIVE_REWORK_PANEL_KEY);
      await loadReworkQueue();

    } catch (err: any) {
      console.error('Error completing rework:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [selectedPanel, loadReworkQueue]);

  // Handle panel selection from queue
  const handlePanelSelect = useCallback(async (panel: ReworkQueueItem) => {
    setSelectedPanel(panel);
    localStorage.setItem(ACTIVE_REWORK_PANEL_KEY, panel.panel_id);

    // If panel is QUEUED, assign it
    if (panel.status === 'QUEUED') {
      await assignPanel(panel.panel_id);
    }

    setShowQueueModal(false);
  }, [assignPanel]);

  // Restore active panel after navigation/reload.
  useEffect(() => {
    const restoreSelectedPanel = async () => {
      if (selectedPanel) return;

      const panelId = localStorage.getItem(ACTIVE_REWORK_PANEL_KEY);
      if (!panelId) return;

      try {
        const token = localStorage.getItem('auth_tokens');
        const parsedTokens = token ? JSON.parse(token) : null;
        const accessToken = parsedTokens?.accessToken;
        if (!accessToken) return;

        const response = await fetch(`/api/v1/rework/queue/${panelId}`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          localStorage.removeItem(ACTIVE_REWORK_PANEL_KEY);
          return;
        }

        const data = await response.json();
        if (data?.data) {
          setSelectedPanel(data.data);
        }
      } catch (err) {
        console.error('Failed to restore active rework panel:', err);
      }
    };

    restoreSelectedPanel();
  }, [selectedPanel]);

  // Handle barcode scan success (from camera or USB scanner)
  const handleScanSuccess = useCallback(async (barcode: string) => {
    try {
      setIsLoading(true);
      setError(null);
      
      // Normalize barcode (trim and uppercase)
      const normalizedBarcode = barcode.trim().toUpperCase();
      
      // Refresh queue first to ensure we have latest data
      await loadReworkQueue();
      
      // Find panel in queue by barcode (case-insensitive)
      const panel = reworkQueue.find(item => 
        item.barcode.trim().toUpperCase() === normalizedBarcode
      );

      if (panel) {
        await handlePanelSelect(panel);
        setShowScanner(false);
      } else {
        // Try fetching fresh queue data one more time
        const token = localStorage.getItem('auth_tokens');
        const parsedTokens = token ? JSON.parse(token) : null;
        const accessToken = parsedTokens?.accessToken;
        
        const checkResponse = await fetch(`/api/v1/rework/queue?limit=1000&forAdmin=false`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        });
        
        if (checkResponse.ok) {
          const checkData = await checkResponse.json();
          const freshPanels = checkData.data || [];
          const foundPanel = freshPanels.find((item: ReworkQueueItem) => 
            item.barcode.trim().toUpperCase() === normalizedBarcode
          );
          
          if (foundPanel) {
            setReworkQueue(freshPanels);
            await handlePanelSelect(foundPanel);
            setShowScanner(false);
            return;
          }
        }
        
        setError(`Panel ${normalizedBarcode} not found in rework queue. Make sure the panel is marked for rework by admin.`);
      }

    } catch (err: any) {
      console.error('Error processing barcode:', err);
      setError(err.message || 'Failed to process barcode scan');
    } finally {
      setIsLoading(false);
    }
  }, [reworkQueue, handlePanelSelect, loadReworkQueue]);

  // Handle manual barcode entry
  const handleManualEntry = useCallback(async (barcode: string) => {
    try {
      setIsLoading(true);
      setError(null);
      
      // Normalize barcode (trim and uppercase)
      const normalizedBarcode = barcode.trim().toUpperCase();
      
      // Refresh queue first to ensure we have latest data
      await loadReworkQueue();
      
      // Find panel in queue by barcode (case-insensitive)
      const panel = reworkQueue.find(item => 
        item.barcode.trim().toUpperCase() === normalizedBarcode
      );

      if (panel) {
        await handlePanelSelect(panel);
        setShowScanner(false);
      } else {
        // Try fetching fresh queue data one more time
        const token = localStorage.getItem('auth_tokens');
        const parsedTokens = token ? JSON.parse(token) : null;
        const accessToken = parsedTokens?.accessToken;
        
        const checkResponse = await fetch(`/api/v1/rework/queue?limit=1000&forAdmin=false`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        });
        
        if (checkResponse.ok) {
          const checkData = await checkResponse.json();
          const freshPanels = checkData.data || [];
          const foundPanel = freshPanels.find((item: ReworkQueueItem) => 
            item.barcode.trim().toUpperCase() === normalizedBarcode
          );
          
          if (foundPanel) {
            setReworkQueue(freshPanels);
            await handlePanelSelect(foundPanel);
            setShowScanner(false);
            return;
          }
        }
        
        setError(`Panel ${normalizedBarcode} not found in rework queue. Make sure the panel is marked for rework by admin.`);
      }

    } catch (err: any) {
      console.error('Error processing barcode:', err);
      setError(err.message || 'Failed to process barcode entry');
    } finally {
      setIsLoading(false);
    }
  }, [reworkQueue, handlePanelSelect, loadReworkQueue]);

  // SSE Integration for real-time updates
  const { isConnected } = useReworkEvents({
    onReworkQueued: (data) => {
      console.log('Panel added to rework queue:', data);
      loadReworkQueue(); // Refresh queue
    },
    onReworkAssigned: (data) => {
      console.log('Panel assigned:', data);
      loadReworkQueue(); // Refresh queue
    },
    onReworkCompleted: (data) => {
      console.log('Rework completed:', data);
      loadReworkQueue(); // Refresh queue
      // Show notification if it's the current panel
      if (selectedPanel && data.panelId === selectedPanel.panel_id) {
        alert(`Panel ${data.barcode} rework completed!`);
      }
    },
    onReworkReEntered: (data) => {
      console.log('Panel re-entered production:', data);
      loadReworkQueue(); // Refresh queue
    },
    onSnapshot: (data) => {
      console.log('Received queue snapshot:', data);
      if (data.queue) {
        setReworkQueue(data.queue);
      }
    },
    enabled: true
  });

  // Load queue on mount
  useEffect(() => {
    loadReworkQueue();
  }, [loadReworkQueue]);

  return (
    <StationThemeProvider stationId="rework">
      <div className="min-h-screen bg-gray-50 p-4">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <WrenchScrewdriverIcon className="h-8 w-8 text-orange-600" />
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Rework Station</h1>
                <p className="text-sm text-gray-600">Panel Repair & Quality Recovery</p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <StatusIndicator 
                status={selectedPanel ? 'active' : 'idle'} 
                label={selectedPanel ? 'Working' : 'Idle'}
              />
              <StatusIndicator
                status={isConnected ? 'active' : 'error'}
                label={isConnected ? 'Live' : 'Offline'}
              />
            </div>
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-center">
              <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mr-2" />
              <div>
                <p className="text-sm font-medium text-red-900">Error</p>
                <p className="text-sm text-red-700">{error}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setError(null)}
                className="ml-auto"
              >
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Queue Summary */}
          <div className="lg:col-span-1">
            <Card>
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                    <QueueListIcon className="h-5 w-5 mr-2" />
                    Rework Queue
                  </h2>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setShowQueueModal(true)}
                  >
                    View All
                  </Button>
                </div>

                {/* Queue Stats */}
                  <div className="space-y-3 mb-4">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Total in Queue:</span>
                      <span className="font-semibold">{reworkQueue.length}</span>
                    </div>
                </div>

                {/* Quick Actions */}
                <div className="space-y-2">
                  <Button
                    variant="primary"
                    fullWidth
                    onClick={() => setShowScanner(true)}
                    disabled={!!selectedPanel}
                  >
                    Scan Panel Barcode
                  </Button>
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={loadReworkQueue}
                  >
                    <ArrowPathIcon className="h-4 w-4 mr-2" />
                    Refresh Queue
                  </Button>
                </div>
              </div>
            </Card>
          </div>

          {/* Right Column - Current Work */}
          <div className="lg:col-span-2">
            {selectedPanel ? (
              <div className="space-y-6">
                {/* Panel Info Card */}
                <Card>
                  <div className="p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-lg font-semibold text-gray-900">
                        Current Panel: {selectedPanel.barcode}
                      </h2>
                    </div>

                    {/* Failure Info */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                      <div>
                        <p className="text-sm text-gray-600">Failure Type</p>
                        <p className="font-medium text-gray-900">{selectedPanel.failure_description}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Re-entry Station</p>
                        <p className="font-medium text-gray-900">Station {selectedPanel.re_entry_station_id}</p>
                      </div>
                    </div>

                    {/* Operator Context from failed inspection (when available) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                      <div>
                        <p className="text-sm text-gray-600">Grid Location</p>
                        <p className="font-medium text-gray-900">
                          {selectedPanel.operator_grid_location || 'Not provided'}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Operator Notes</p>
                        <p className="font-medium text-gray-900 whitespace-pre-wrap">
                          {selectedPanel.operator_notes || selectedPanel.failure_notes || 'Not provided'}
                        </p>
                      </div>
                    </div>

                    <div className="mb-5">
                      <p className="text-sm text-gray-600 mb-1">Failure Checklist</p>
                      {getChecklistItems(selectedPanel).length > 0 ? (
                        <ul className="list-disc pl-5 text-sm text-gray-900 space-y-1">
                          {getChecklistItems(selectedPanel).map((item, idx) => (
                            <li key={`${item}-${idx}`}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="font-medium text-gray-900">Not provided</p>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <Button
                        variant="success"
                        onClick={() => completeRework('FIXED', '')}
                      >
                        <CheckCircleIcon className="h-4 w-4 mr-2" />
                        Repaired - Return to Failed Station
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => completeRework('NOT_FIXED', '')}
                      >
                        <XCircleIcon className="h-4 w-4 mr-2" />
                        Not Repairable - Send to Rework Dashboard
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setSelectedPanel(null);
                          localStorage.removeItem(ACTIVE_REWORK_PANEL_KEY);
                        }}
                      >
                        Back Out - Clear Selection
                      </Button>
                    </div>
                  </div>
                </Card>

              </div>
            ) : (
              /* No Panel Selected State */
              <Card>
                <div className="p-12 text-center">
                  <QueueListIcon className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Panel Selected</h3>
                  <p className="text-gray-600 mb-6">
                    Select a panel from the rework queue or scan a barcode to begin
                  </p>
                  <div className="flex justify-center space-x-3">
                    <Button
                      variant="primary"
                      onClick={() => setShowQueueModal(true)}
                    >
                      <QueueListIcon className="h-5 w-5 mr-2" />
                      View Queue
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setShowScanner(true)}
                    >
                      Scan Barcode
                    </Button>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>

        {/* Modals */}

        {/* Queue Modal */}
        <Modal
          isOpen={showQueueModal}
          onClose={() => setShowQueueModal(false)}
          title="Rework Queue"
          size="xl"
        >
          <ReworkQueueList
            queue={reworkQueue}
            onSelectPanel={handlePanelSelect}
            isLoading={isLoading}
          />
        </Modal>

        {/* Barcode Scanner Modal */}
        <Modal
          isOpen={showScanner}
          onClose={() => setShowScanner(false)}
          title="Scan Panel Barcode"
          size="lg"
        >
          <div className="p-6">
            <BarcodeScanner
              onScanSuccess={handleScanSuccess}
              onManualEntry={handleManualEntry}
              onScanError={(err) => setError(err)}
            />
          </div>
        </Modal>
      </div>
    </StationThemeProvider>
  );
}
