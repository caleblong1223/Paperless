/**
 * Rework Dashboard - Admin Monitoring Interface
 * Comprehensive analytics and monitoring for rework operations
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ClockIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  QueueListIcon,
  ExclamationCircleIcon,
  ArrowDownTrayIcon
} from '@heroicons/react/24/outline';
import { Card } from '../components/ui/Card';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { useReworkEvents } from '../hooks/useReworkEvents';
import ReworkPanelDetail from '../components/ReworkPanelDetail';
import { Modal } from '../components/ui/Modal';

interface ReworkStats {
  failure: {
    total: number;
    totalPast7Days?: number;
  };
  currentQueue: {
    total: number;
  };
}

const DASHBOARD_CONFIG = {
  showQueueAgedCount: true,
  showQueueTable: true
} as const;

export default function ReworkDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<ReworkStats | null>(null);
  const [queue, setQueue] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Track loading state and rate limiting
  const isLoadingRef = useRef(false);
  const lastLoadTimeRef = useRef(0);
  const rateLimitBackoffRef = useRef(0);

  // Load dashboard data
  const loadDashboardData = useCallback(async () => {
    // Prevent concurrent calls
    if (isLoadingRef.current) {
      console.log('[loadDashboardData] Already loading, skipping duplicate call');
      return;
    }

    // Rate limiting: don't load more than once per 5 seconds
    const now = Date.now();
    const timeSinceLastLoad = now - lastLoadTimeRef.current;
    const minInterval = 5000 + rateLimitBackoffRef.current; // 5 seconds + backoff

    if (timeSinceLastLoad < minInterval) {
      console.log(`[loadDashboardData] Rate limiting: ${minInterval - timeSinceLastLoad}ms remaining`);
      return;
    }

    try {
      isLoadingRef.current = true;
      setIsLoading(true);
      setError(null);

      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      if (!accessToken) {
        throw new Error('No access token available. Please log in again.');
      }

      // Load statistics
      const statsResponse = await fetch('/api/v1/rework/stats', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (statsResponse.ok) {
        const statsData = await statsResponse.json();
        setStats(statsData.data);
      } else if (statsResponse.status === 429) {
        const retryAfter = parseInt(statsResponse.headers.get('Retry-After') || '60', 10);
        rateLimitBackoffRef.current = Math.min(retryAfter * 1000, 60000);
        console.warn(`Rate limited on stats endpoint. Backing off for ${retryAfter}s`);
      }

      // Load current queue (admin dashboard - only panels waiting for review, not marked for rework)
      const queueResponse = await fetch('/api/v1/rework/queue?limit=100&forAdmin=true', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      });

      if (queueResponse.ok) {
        const queueData = await queueResponse.json();
        setQueue(queueData.data || []);
        // Success - reset backoff
        rateLimitBackoffRef.current = 0;
        lastLoadTimeRef.current = now;
      } else if (queueResponse.status === 429) {
        const retryAfter = parseInt(queueResponse.headers.get('Retry-After') || '60', 10);
        rateLimitBackoffRef.current = Math.min(retryAfter * 1000, 60000);
        console.warn(`Rate limited on queue endpoint. Backing off for ${retryAfter}s`);
      }

    } catch (err: any) {
      console.error('Error loading dashboard:', err);
      // Don't show error for rate limiting
      if (err.message && !err.message.includes('Rate limit')) {
        setError(err.message);
      }
    } finally {
      isLoadingRef.current = false;
      setIsLoading(false);
    }
  }, []);

  // SSE Integration for real-time updates
  // Use snapshot to update queue instead of calling loadDashboardData on every event
  // This reduces API calls and prevents rate limiting
  const { isConnected } = useReworkEvents({
    onReworkQueued: () => {
      // Debounce: wait 2 seconds before refreshing to batch multiple events
      setTimeout(() => loadDashboardData(), 2000);
    },
    onReworkAssigned: () => {
      setTimeout(() => loadDashboardData(), 2000);
    },
    onReworkCompleted: () => {
      setTimeout(() => loadDashboardData(), 2000);
    },
    onReworkReEntered: () => {
      setTimeout(() => loadDashboardData(), 2000);
    },
    onReworkQuarantined: () => {
      setTimeout(() => loadDashboardData(), 2000);
    },
    onSnapshot: (data) => {
      // Use snapshot data directly to avoid API call
      if (data.queue && Array.isArray(data.queue)) {
        setQueue(data.queue);
        lastLoadTimeRef.current = Date.now(); // Update last load time
      }
    },
    enabled: true
  });

  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);

  // Handle rework decision with supervisor notes and checklist
  const handleReworkDecision = async (
    panelId: string, 
    decision: 'F' | 'B' | 'R' | 'L',
    supervisorNotes: string,
    supervisorChecklist: string[]
  ) => {
    try {
      setIsLoading(true);
      setError(null);

      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      const response = await fetch(`/api/v1/rework/${panelId}/decision`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          decision,
          decidedBy: user?.username || 'admin',
          notes: supervisorNotes || '',
          supervisorNotes,
          supervisorChecklist
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.error || 'Failed to process rework decision');
      }

      const result = await response.json();
      
      const decisionMessages = {
        'F': 'Panel marked as Failed (Final)',
        'B': 'Panel marked as Buyback',
        'R': 'Panel marked for rework. Panel can only be scanned at rework station.',
        'L': `Panel sent back to line at Station ${result.data.reEntryStationNumber || 'original station'}`
      };

      alert(decisionMessages[decision] || 'Decision processed successfully');

      // Reload dashboard data
      await loadDashboardData();
      setSelectedPanelId(null); // Close detail view

    } catch (err: any) {
      console.error('Error processing rework decision:', err);
      setError(err.message || 'Failed to process rework decision');
      throw err; // Re-throw so component can handle it
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
    
    // Refresh every 30 seconds as backup (SSE should handle most updates)
    const interval = setInterval(loadDashboardData, 30000);
    return () => clearInterval(interval);
  }, []);

  if (isLoading && !stats) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-900">Error loading dashboard: {error}</p>
        </div>
      </div>
    );
  }

  if (!stats) return null;

  // Calculate metrics
  const agedItems = queue.filter(item => (Number(item.hours_in_queue) || 0) > 24).length;
  const avgWaitTime = queue.length > 0
    ? queue.reduce((sum, item) => sum + (Number(item.hours_in_queue) || 0), 0) / queue.length
    : 0;
  const totalFailuresPast7Days = stats.failure.totalPast7Days ?? stats.failure.total;

  // Export rework data to CSV
  const handleExportRework = () => {
    window.open('/api/v1/exports/rework.csv', '_blank');
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Rework Dashboard</h1>
          <p className="text-gray-600 mt-1">Analytics & Monitoring</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button onClick={handleExportRework} variant="secondary" size="sm">
            <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
          <span className={`flex items-center ${isConnected ? 'text-green-600' : 'text-gray-400'}`}>
            <span className={`h-2 w-2 rounded-full mr-2 ${isConnected ? 'bg-green-600 animate-pulse' : 'bg-gray-400'}`}></span>
            {isConnected ? 'Live' : 'Connecting...'}
          </span>
          <span className="text-sm text-gray-600">
            Last updated: {new Date().toLocaleTimeString()}
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Queue Depth */}
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Current Queue</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">
                  {stats.currentQueue.total}
                </p>
                {DASHBOARD_CONFIG.showQueueAgedCount && (
                  <p className="text-sm text-gray-500 mt-1">
                    {agedItems} aged (&gt;24h)
                  </p>
                )}
              </div>
              <div className="bg-orange-100 p-3 rounded-lg">
                <QueueListIcon className="h-8 w-8 text-orange-600" />
              </div>
            </div>
          </div>
        </Card>

        {/* Avg Wait Time */}
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Avg Wait Time</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">
                  {avgWaitTime.toFixed(1)}h
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  Queue time
                </p>
              </div>
              <div className="bg-purple-100 p-3 rounded-lg">
                <ClockIcon className="h-8 w-8 text-purple-600" />
              </div>
            </div>
          </div>
        </Card>

        {/* Total Failures (7 days) */}
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Failures</p>
                <p className="text-3xl font-bold text-red-600 mt-2">
                  {totalFailuresPast7Days}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  Past 7 days
                </p>
              </div>
              <div className="bg-red-100 p-3 rounded-lg">
                <ExclamationCircleIcon className="h-8 w-8 text-red-600" />
              </div>
            </div>
          </div>
        </Card>
      </div>

      {DASHBOARD_CONFIG.showQueueTable && (
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Current Queue Details</h3>
              <span className="text-sm text-gray-600">
                {queue.length} items
              </span>
            </div>

            {queue.length === 0 ? (
              <div className="text-center py-12">
                <CheckCircleIcon className="h-16 w-16 text-green-500 mx-auto mb-3" />
                <p className="text-gray-600">Queue is empty - great work!</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Barcode</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Failure</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Wait Time</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Re-entry</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {queue.slice(0, 10).map((item) => {
                      const statusColor = {
                        QUEUED: 'bg-gray-100 text-gray-800',
                        ASSIGNED: 'bg-blue-100 text-blue-800',
                        IN_PROGRESS: 'bg-green-100 text-green-800'
                      }[item.status] || 'bg-gray-100 text-gray-800';

                      return (
                        <tr key={item.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-sm font-medium text-gray-900">{item.barcode}</td>
                          <td className="px-4 py-3 text-sm text-gray-600">{item.failure_description}</td>
                          <td className="px-4 py-3 text-sm">
                            <span className={`text-xs px-2 py-1 rounded ${statusColor}`}>
                              {item.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
                            {(() => {
                              const hours = Number(item.hours_in_queue) || 0;
                              return (
                                <>
                                  {hours.toFixed(1)}h
                                  {hours > 24 && (
                                    <ExclamationTriangleIcon className="h-4 w-4 text-red-600 inline ml-1" />
                                  )}
                                </>
                              );
                            })()}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600">
                            Station {item.re_entry_station_id}
                          </td>
                          <td className="px-4 py-3 text-sm">
                            <button
                              onClick={() => setSelectedPanelId(item.panel_id)}
                              className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm font-medium"
                              title="View details and make decision"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {queue.length > 10 && (
                  <div className="text-center py-3 text-sm text-gray-600">
                    Showing 10 of {queue.length} items
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Panel Detail Modal */}
      {selectedPanelId && (
        <Modal
          isOpen={!!selectedPanelId}
          onClose={() => setSelectedPanelId(null)}
          title="Panel Review & Decision"
          size="xl"
        >
          <ReworkPanelDetail
            panelId={selectedPanelId!}
            onDecision={(decision, supervisorNotes, supervisorChecklist) => 
              handleReworkDecision(selectedPanelId!, decision, supervisorNotes, supervisorChecklist)
            }
            onClose={() => setSelectedPanelId(null)}
          />
        </Modal>
      )}
    </div>
  );
}
