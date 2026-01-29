/**
 * Rework Dashboard - Admin Monitoring Interface
 * Comprehensive analytics and monitoring for rework operations
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ChartBarIcon,
  ClockIcon,
  CurrencyDollarIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  XCircleIcon,
  QueueListIcon,
  UserGroupIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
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
    byCategory: any[];
    total: number;
  };
  cycles: {
    statistics: any[];
  };
  actions: {
    statistics: any[];
    total: number;
  };
  currentQueue: {
    total: number;
    byPriority: {
      high: number;
      medium: number;
      low: number;
    };
    byCategory: {
      COSMETIC: number;
      FUNCTIONAL: number;
      ELECTRICAL: number;
      STRUCTURAL: number;
    };
  };
}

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

      {/* KPI Cards Row 1 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Queue Depth */}
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Current Queue</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">
                  {stats.currentQueue.total}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  {agedItems} aged (&gt;24h)
                </p>
              </div>
              <div className="bg-orange-100 p-3 rounded-lg">
                <QueueListIcon className="h-8 w-8 text-orange-600" />
              </div>
            </div>
          </div>
        </Card>

        {/* High Priority Count */}
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">High Priority</p>
                <p className="text-3xl font-bold text-red-600 mt-2">
                  {stats.currentQueue.byPriority.high}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  Priority 8-10
                </p>
              </div>
              <div className="bg-red-100 p-3 rounded-lg">
                <ExclamationTriangleIcon className="h-8 w-8 text-red-600" />
              </div>
            </div>
          </div>
        </Card>

        {/* Total Actions */}
        <Card>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Actions</p>
                <p className="text-3xl font-bold text-blue-600 mt-2">
                  {stats.actions.total}
                </p>
                <p className="text-sm text-gray-500 mt-1">
                  Logged repairs
                </p>
              </div>
              <div className="bg-blue-100 p-3 rounded-lg">
                <ChartBarIcon className="h-8 w-8 text-blue-600" />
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
      </div>

      {/* Row 2: Queue Overview & Priority Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Queue by Category */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Queue by Category</h3>
            <div className="space-y-3">
              {Object.entries(stats.currentQueue.byCategory).map(([category, count]) => {
                const total = stats.currentQueue.total;
                const percentage = total > 0 ? ((count as number) / total) * 100 : 0;
                const color = {
                  COSMETIC: 'bg-blue-500',
                  FUNCTIONAL: 'bg-purple-500',
                  ELECTRICAL: 'bg-red-500',
                  STRUCTURAL: 'bg-orange-500'
                }[category] || 'bg-gray-500';

                return (
                  <div key={category}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-gray-700">{category}</span>
                      <span className="text-gray-600">{count} ({percentage.toFixed(0)}%)</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${color}`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Priority Distribution */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Priority Distribution</h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className="h-12 w-12 rounded-lg bg-red-100 flex items-center justify-center mr-3">
                    <span className="text-xl font-bold text-red-600">H</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">High Priority</p>
                    <p className="text-sm text-gray-600">Priority 8-10</p>
                  </div>
                </div>
                <span className="text-2xl font-bold text-red-600">
                  {stats.currentQueue.byPriority.high}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className="h-12 w-12 rounded-lg bg-yellow-100 flex items-center justify-center mr-3">
                    <span className="text-xl font-bold text-yellow-600">M</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Medium Priority</p>
                    <p className="text-sm text-gray-600">Priority 4-7</p>
                  </div>
                </div>
                <span className="text-2xl font-bold text-yellow-600">
                  {stats.currentQueue.byPriority.medium}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className="h-12 w-12 rounded-lg bg-green-100 flex items-center justify-center mr-3">
                    <span className="text-xl font-bold text-green-600">L</span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900">Low Priority</p>
                    <p className="text-sm text-gray-600">Priority 1-3</p>
                  </div>
                </div>
                <span className="text-2xl font-bold text-green-600">
                  {stats.currentQueue.byPriority.low}
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Row 3: Current Queue Details */}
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
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Priority</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Wait Time</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Re-entry</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {queue.slice(0, 10).map((item) => {
                    const priorityColor = item.priority >= 8 ? 'text-red-600' : item.priority >= 4 ? 'text-yellow-600' : 'text-green-600';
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
                          <span className="text-xs font-medium px-2 py-1 rounded bg-gray-100">
                            {item.failure_category}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm">
                          <span className={`font-bold ${priorityColor}`}>{item.priority}</span>
                        </td>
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

      {/* Row 4: Failure Reasons & Action Statistics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Failure Reasons */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Failure Categories</h3>
            <div className="space-y-4">
              {stats.failure.byCategory.map((category: any) => (
                <div key={category.category} className="border-b border-gray-200 pb-3 last:border-0">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="font-medium text-gray-900">{category.category}</p>
                      <p className="text-sm text-gray-600">
                        {category.count} failure codes | 
                        {' '}Avg rework: {Math.round(parseFloat(category.avg_rework_time))} min
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-gray-900">
                      {category.total_occurrences || 0} occurrences
                    </span>
                  </div>
                  <div className="flex items-center space-x-2 text-xs text-gray-600">
                    <span className="bg-red-100 text-red-800 px-2 py-1 rounded">
                      Critical: {category.critical_count}
                    </span>
                    <span className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
                      Major: {category.major_count}
                    </span>
                    <span className="bg-green-100 text-green-800 px-2 py-1 rounded">
                      Minor: {category.minor_count}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* Action Type Statistics */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Action Types</h3>
            <div className="space-y-3">
              {stats.actions.statistics.map((stat: any) => {
                const isPass = stat.verification_result === 'PASS';
                return (
                  <div key={`${stat.action_type}-${stat.verification_result}`} className="flex items-center justify-between">
                    <div className="flex items-center">
                      {isPass ? (
                        <CheckCircleIcon className="h-5 w-5 text-green-600 mr-2" />
                      ) : stat.verification_result === 'FAIL' ? (
                        <XCircleIcon className="h-5 w-5 text-red-600 mr-2" />
                      ) : (
                        <ClockIcon className="h-5 w-5 text-gray-400 mr-2" />
                      )}
                      <div>
                        <p className="text-sm font-medium text-gray-900">{stat.action_type}</p>
                        <p className="text-xs text-gray-600">
                          {stat.verification_result}
                          {stat.avg_time_minutes && ` • ${Math.round(parseFloat(stat.avg_time_minutes))} min avg`}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-gray-900">{stat.count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>

      {/* Row 5: Cycle Statistics */}
      {stats.cycles.statistics.length > 0 && (
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Cycle Statistics</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {stats.cycles.statistics.map((stat: any) => (
                <div key={`${stat.cycle_type}-${stat.cycle_status}`} className="border rounded-lg p-4">
                  <p className="text-sm font-medium text-gray-700">
                    {stat.cycle_type} - {stat.cycle_status}
                  </p>
                  <p className="text-2xl font-bold text-gray-900 mt-2">{stat.count}</p>
                  {stat.avg_cycle_time && (
                    <p className="text-xs text-gray-600 mt-1">
                      Avg: {Math.round(parseFloat(stat.avg_cycle_time))} min
                    </p>
                  )}
                  {stat.first_pass_count > 0 && (
                    <p className="text-xs text-green-600 mt-1">
                      ✓ {stat.first_pass_count} first pass
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* Row 6: Alerts & Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Aged Items Alert */}
        {agedItems > 0 && (
          <Card>
            <div className="p-6 bg-red-50 border-l-4 border-red-500">
              <div className="flex items-center">
                <ExclamationTriangleIcon className="h-8 w-8 text-red-600 mr-3" />
                <div>
                  <h4 className="text-lg font-semibold text-red-900">Aged Items Alert</h4>
                  <p className="text-sm text-red-700 mt-1">
                    {agedItems} panel{agedItems !== 1 ? 's have' : ' has'} been in queue for over 24 hours
                  </p>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Quick Stats */}
        <Card>
          <div className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Stats</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-600">Total Failures</p>
                <p className="text-2xl font-bold text-gray-900">{stats.failure.total}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Total Actions</p>
                <p className="text-2xl font-bold text-blue-600">{stats.actions.total}</p>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Refresh Note */}
      <div className="text-center text-sm text-gray-500">
        Dashboard updates in real-time via SSE {isConnected && '✓'}
      </div>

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

