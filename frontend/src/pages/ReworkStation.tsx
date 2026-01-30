/**
 * Rework Station Interface Component
 * Operator interface for rework station workflow with queue management,
 * action logging, and QC verification
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  WrenchScrewdriverIcon,
  QueueListIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  CurrencyDollarIcon,
  PhotoIcon,
  DocumentTextIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  ChartBarIcon
} from '@heroicons/react/24/outline';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { StationThemeProvider } from '../contexts/StationThemeContext';
import { useAuth } from '../contexts/AuthContext';
import ReworkQueueList from '../components/ReworkQueueList';
import ReworkActionForm from '../components/ReworkActionForm';
import ReworkHistoryTimeline from '../components/ReworkHistoryTimeline';
import BarcodeScanner from '../components/BarcodeScanner';
import { useReworkEvents } from '../hooks/useReworkEvents';

interface ReworkQueueItem {
  id: number;
  panel_id: string;
  barcode: string;
  panel_type: string;
  failure_reason_code: string;
  failure_description: string;
  failure_category: string;
  severity: string;
  priority: number;
  status: string;
  re_entry_station_id: number;
  estimated_time: number;
  hours_in_queue: number;
  assigned_operator_name?: string;
}

interface ReworkAction {
  id: number;
  action_type: string;
  action_description: string;
  performed_by: string;
  operator_name: string;
  time_spent_minutes: number;
  total_parts_cost: string;
  verification_result: string;
  action_started_at: string;
}

interface ReworkHistory {
  cycles: any[];
  summary: {
    totalCycles: number;
    reworkCount: number;
    totalProcessingTime: number;
    firstPassYield: boolean;
  };
  actions: ReworkAction[];
  costAnalysis: {
    totals: {
      partsCost: number;
      laborMinutes: number;
      totalCost: number;
    };
  };
}

export default function ReworkStation() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // State management
  const [reworkQueue, setReworkQueue] = useState<ReworkQueueItem[]>([]);
  const [selectedPanel, setSelectedPanel] = useState<ReworkQueueItem | null>(null);
  const [panelHistory, setPanelHistory] = useState<ReworkHistory | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal states
  const [showQueueModal, setShowQueueModal] = useState(false);
  const [showActionModal, setShowActionModal] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showScanner, setShowScanner] = useState(false);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  // Timer state
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [timerInterval, setTimerInterval] = useState<NodeJS.Timeout | null>(null);

  // Track loading state to prevent concurrent calls
  const isLoadingQueueRef = useRef(false);
  const lastLoadTimeRef = useRef(0);
  const rateLimitBackoffRef = useRef(0);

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

      if (categoryFilter !== 'all') {
        params.append('category', categoryFilter);
      }

      if (priorityFilter !== 'all') {
        params.append('priority', priorityFilter);
      }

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
  }, [categoryFilter, priorityFilter]);
  
  // Reload queue when filters change - force reload to bypass rate limiting
  useEffect(() => {
    loadReworkQueue(true); // Force reload when filter changes
  }, [categoryFilter, priorityFilter, loadReworkQueue]);

  // Load panel history and rework queue details
  const loadPanelHistory = useCallback(async (panelId: string) => {
    try {
      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      // Load both history and rework queue details
      const [historyResponse, queueResponse] = await Promise.all([
        fetch(`/api/v1/rework/${panelId}/history`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }),
        fetch(`/api/v1/rework/queue/${panelId}`, {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        })
      ]);

      if (!historyResponse.ok) {
        throw new Error('Failed to load panel history');
      }

      const historyData = await historyResponse.json();
      let history = historyData.data;

      // If queue details available, enrich history with operator/supervisor notes
      if (queueResponse.ok) {
        const queueData = await queueResponse.json();
        const queueDetails = queueData.data;

        // Add operator and supervisor notes to history summary
        if (!history.summary) {
          history.summary = {};
        }
        history.summary.operatorNotes = queueDetails.operator_notes;
        history.summary.supervisorNotes = queueDetails.supervisor_notes;
        history.summary.operatorFailureType = queueDetails.operator_failure_type;
        history.summary.operatorJboxOption = queueDetails.operator_jbox_option;
        history.summary.operatorGridLocation = queueDetails.operator_grid_location;
        
        // Use supervisor checklist if available, otherwise operator checklist
        history.summary.failureChecklist = queueDetails.supervisor_failure_checklist || 
                                          queueDetails.operator_failure_checklist || 
                                          [];
      }

      setPanelHistory(history);

    } catch (err: any) {
      console.error('Error loading panel history:', err);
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

      // Load panel details
      await loadPanelHistory(panelId);

      // Reload queue
      await loadReworkQueue();

      // Start timer
      startTimer();

    } catch (err: any) {
      console.error('Error assigning panel:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [user, loadReworkQueue, loadPanelHistory]);

  // Start timer
  const startTimer = () => {
    setElapsedTime(0);
    setIsTimerRunning(true);

    const interval = setInterval(() => {
      setElapsedTime(prev => prev + 1);
    }, 1000);

    setTimerInterval(interval);
  };

  // Stop timer
  const stopTimer = () => {
    setIsTimerRunning(false);
    if (timerInterval) {
      clearInterval(timerInterval);
      setTimerInterval(null);
    }
    return Math.floor(elapsedTime / 60); // Return minutes
  };

  // Log rework action
  const logAction = useCallback(async (actionData: any) => {
    if (!selectedPanel) {
      setError('No panel selected');
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      if (!accessToken) {
        throw new Error('Authentication token not found');
      }

      const response = await fetch(`/api/v1/rework/${selectedPanel.panel_id}/action`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(actionData)
      });

      const responseData = await response.json();

      if (!response.ok) {
        throw new Error(responseData.error || 'Failed to log action');
      }

      // Reload history
      await loadPanelHistory(selectedPanel.panel_id);

      setShowActionModal(false);

    } catch (err: any) {
      console.error('Error logging action:', err);
      setError(err.message || 'Failed to log action. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedPanel, loadPanelHistory]);

  // Complete rework
  const completeRework = useCallback(async (outcome: 'FIXED' | 'NOT_FIXED', notes: string) => {
    if (!selectedPanel) return;

    try {
      setIsLoading(true);

      const timeSpent = stopTimer();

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
        ? 'Panel marked as Fixed! Panel can now be scanned at any station.'
        : 'Panel marked as Not Fixed. Panel sent back to review queue in admin dashboard.'
      );

      // Clear selected panel and reload queue
      setSelectedPanel(null);
      setPanelHistory(null);
      await loadReworkQueue();

      setShowCompleteModal(false);

    } catch (err: any) {
      console.error('Error completing rework:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [selectedPanel, loadReworkQueue, stopTimer]);

  // Handle panel selection from queue
  const handlePanelSelect = useCallback(async (panel: ReworkQueueItem) => {
    setSelectedPanel(panel);
    await loadPanelHistory(panel.panel_id);

    // If panel is QUEUED, assign it
    if (panel.status === 'QUEUED') {
      await assignPanel(panel.panel_id);
    }

    // If panel is ASSIGNED, start timer
    if (panel.status === 'ASSIGNED') {
      startTimer();
    }

    setShowQueueModal(false);
  }, [loadPanelHistory, assignPanel]);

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

  // Timer cleanup
  useEffect(() => {
    return () => {
      if (timerInterval) {
        clearInterval(timerInterval);
      }
    };
  }, [timerInterval]);

  // Format time display
  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Priority color
  const getPriorityColor = (priority: number) => {
    if (priority >= 8) return 'text-red-600 bg-red-50';
    if (priority >= 4) return 'text-yellow-600 bg-yellow-50';
    return 'text-green-600 bg-green-50';
  };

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
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/dashboard')}
              >
                Dashboard
              </Button>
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
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">High Priority:</span>
                    <span className="font-semibold text-red-600">
                      {reworkQueue.filter(q => q.priority >= 8).length}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">My Assigned:</span>
                    <span className="font-semibold text-blue-600">
                      {reworkQueue.filter(q => q.status === 'ASSIGNED').length}
                    </span>
                  </div>
                </div>

                {/* Category Filters */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Filter by Category
                  </label>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="w-full rounded-lg border-gray-300 text-sm"
                  >
                    <option value="all">All Categories</option>
                    <option value="COSMETIC">Cosmetic</option>
                    <option value="FUNCTIONAL">Functional</option>
                    <option value="ELECTRICAL">Electrical</option>
                    <option value="STRUCTURAL">Structural</option>
                  </select>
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
                      <div className="flex items-center space-x-2">
                        <span className={`px-3 py-1 rounded-full text-sm font-medium ${getPriorityColor(selectedPanel.priority)}`}>
                          Priority {selectedPanel.priority}/10
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            stopTimer();
                            setSelectedPanel(null);
                            setPanelHistory(null);
                          }}
                        >
                          Release
                        </Button>
                      </div>
                    </div>

                    {/* Failure Info */}
                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div>
                        <p className="text-sm text-gray-600">Failure Type</p>
                        <p className="font-medium text-gray-900">{selectedPanel.failure_description}</p>
                        <p className="text-xs text-gray-500 mt-1">
                          {selectedPanel.failure_category} - {selectedPanel.severity}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Re-entry Station</p>
                        <p className="font-medium text-gray-900">Station {selectedPanel.re_entry_station_id}</p>
                        <p className="text-xs text-gray-500 mt-1">
                          Est. Time: {selectedPanel.estimated_time} min
                        </p>
                      </div>
                    </div>

                    {/* Previous Notes and Failure Data */}
                    {panelHistory && (
                      <div className="mb-4 space-y-3">
                        {/* Operator Failure Details */}
                        {(panelHistory.summary?.operatorFailureType || 
                          panelHistory.summary?.operatorJboxOption || 
                          panelHistory.summary?.operatorGridLocation) && (
                          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                            <p className="text-xs font-medium text-blue-900 mb-2">Operator Failure Details</p>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                              {panelHistory.summary.operatorFailureType && (
                                <div>
                                  <span className="text-gray-600">Failure Type: </span>
                                  <span className="font-medium text-gray-900">
                                    {panelHistory.summary.operatorFailureType === 'investigate_framed' ? 'Investigate Framed' :
                                     panelHistory.summary.operatorFailureType === 'investigate_unframed' ? 'Investigate Unframed' :
                                     panelHistory.summary.operatorFailureType === 'rework' ? 'Rework' :
                                     panelHistory.summary.operatorFailureType}
                                  </span>
                                </div>
                              )}
                              {panelHistory.summary.operatorJboxOption && (
                                <div>
                                  <span className="text-gray-600">JBOX: </span>
                                  <span className="font-medium text-gray-900">
                                    {panelHistory.summary.operatorJboxOption === 'jboxed' ? 'Jboxed' :
                                     panelHistory.summary.operatorJboxOption === 'not_jboxed' ? 'Not Jboxed' :
                                     panelHistory.summary.operatorJboxOption}
                                  </span>
                                </div>
                              )}
                              {panelHistory.summary.operatorGridLocation && (
                                <div className="col-span-2">
                                  <span className="text-gray-600">Grid Location: </span>
                                  <span className="font-medium text-gray-900">
                                    {panelHistory.summary.operatorGridLocation}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Failure Checklist */}
                        {panelHistory.summary?.failureChecklist && 
                         Array.isArray(panelHistory.summary.failureChecklist) && 
                         panelHistory.summary.failureChecklist.length > 0 && (
                          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                            <p className="text-xs font-medium text-gray-900 mb-2">Failure Checklist</p>
                            <div className="flex flex-wrap gap-2">
                              {panelHistory.summary.failureChecklist.map((item: string, idx: number) => (
                                <span key={idx} className="px-2 py-1 bg-red-100 text-red-800 rounded text-xs">
                                  {item}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Operator Notes */}
                        {panelHistory.summary?.operatorNotes && (
                          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                            <p className="text-xs font-medium text-blue-900 mb-1">Operator Notes</p>
                            <p className="text-sm text-gray-900 whitespace-pre-wrap">
                              {panelHistory.summary.operatorNotes}
                            </p>
                          </div>
                        )}

                        {/* Supervisor Notes */}
                        {panelHistory.summary?.supervisorNotes && (
                          <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                            <p className="text-xs font-medium text-purple-900 mb-1">Supervisor Notes</p>
                            <p className="text-sm text-gray-900 whitespace-pre-wrap">
                              {panelHistory.summary.supervisorNotes}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Timer */}
                    {isTimerRunning && (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-blue-900">Time Elapsed:</span>
                          <span className="text-2xl font-bold text-blue-600 font-mono">
                            {formatTime(elapsedTime)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="grid grid-cols-3 gap-3">
                      <Button
                        variant="primary"
                        onClick={() => setShowActionModal(true)}
                      >
                        <DocumentTextIcon className="h-4 w-4 mr-2" />
                        Log Action
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={async () => {
                          if (selectedPanel && !panelHistory) {
                            await loadPanelHistory(selectedPanel.panel_id);
                          }
                          setShowHistoryModal(true);
                        }}
                      >
                        <ClockIcon className="h-4 w-4 mr-2" />
                        History
                      </Button>
                      <Button
                        variant="success"
                        onClick={() => setShowCompleteModal(true)}
                      >
                        <CheckCircleIcon className="h-4 w-4 mr-2" />
                        Complete
                      </Button>
                    </div>
                  </div>
                </Card>

                {/* Panel History Summary */}
                {panelHistory && (
                  <Card>
                    <div className="p-6">
                      <h3 className="text-md font-semibold text-gray-900 mb-4">Panel History Summary</h3>
                      <div className="grid grid-cols-4 gap-4">
                        <div className="text-center">
                          <p className="text-2xl font-bold text-gray-900">{panelHistory.summary.totalCycles}</p>
                          <p className="text-xs text-gray-600">Total Cycles</p>
                        </div>
                        <div className="text-center">
                          <p className="text-2xl font-bold text-orange-600">{panelHistory.summary.reworkCount}</p>
                          <p className="text-xs text-gray-600">Rework Count</p>
                        </div>
                        <div className="text-center">
                          <p className="text-2xl font-bold text-blue-600">{panelHistory.actions.length}</p>
                          <p className="text-xs text-gray-600">Actions Taken</p>
                        </div>
                        <div className="text-center">
                          <p className="text-2xl font-bold text-green-600">
                            ${panelHistory.costAnalysis.totals.totalCost.toFixed(2)}
                          </p>
                          <p className="text-xs text-gray-600">Total Cost</p>
                        </div>
                      </div>
                    </div>
                  </Card>
                )}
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

        {/* Action Logging Modal */}
        <Modal
          isOpen={showActionModal}
          onClose={() => setShowActionModal(false)}
          title="Log Rework Action"
          size="xl"
        >
          <ReworkActionForm
            onSubmit={logAction}
            onCancel={() => setShowActionModal(false)}
          />
        </Modal>

        {/* Complete Rework Modal */}
        <Modal
          isOpen={showCompleteModal}
          onClose={() => setShowCompleteModal(false)}
          title="Complete Rework"
          size="lg"
        >
          <div className="p-6">
            <p className="text-gray-700 mb-6">
              Has the panel been fixed successfully? If fixed, it can be scanned at any station. If not fixed, it will be sent back to review queue.
            </p>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes
                </label>
                <textarea
                  id="qc-notes"
                  className="w-full rounded-lg border-gray-300"
                  rows={4}
                  placeholder="Enter notes about the rework..."
                />
              </div>
            </div>

            <div className="flex space-x-3">
              <Button
                variant="success"
                fullWidth
                onClick={() => {
                  const notes = (document.getElementById('qc-notes') as HTMLTextAreaElement)?.value || '';
                  completeRework('FIXED', notes);
                }}
              >
                <CheckCircleIcon className="h-5 w-5 mr-2" />
                Fixed - Can Scan at Any Station
              </Button>
              <Button
                variant="danger"
                fullWidth
                onClick={() => {
                  const notes = (document.getElementById('qc-notes') as HTMLTextAreaElement)?.value || '';
                  completeRework('NOT_FIXED', notes);
                }}
              >
                <XCircleIcon className="h-5 w-5 mr-2" />
                Not Fixed - Send to Review
              </Button>
            </div>
          </div>
        </Modal>

        {/* History Modal */}
        <Modal
          isOpen={showHistoryModal}
          onClose={() => setShowHistoryModal(false)}
          title={`Rework History - ${selectedPanel?.barcode || ''}`}
          size="xl"
        >
          {panelHistory ? (
            <ReworkHistoryTimeline history={panelHistory} />
          ) : (
            <div className="p-6 text-center">
              <p className="text-gray-600">Loading history...</p>
              {isLoading && (
                <div className="mt-4">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                </div>
              )}
              {!isLoading && (
                <p className="text-sm text-gray-500 mt-2">No history available for this panel</p>
              )}
            </div>
          )}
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

