/**
 * Decided Non-Spec Panels Admin Page
 * View panels marked as F (Failed) or B (Buyback)
 */

import React, { useState, useEffect } from 'react';
import {
  XCircleIcon,
  CurrencyDollarIcon,
  FunnelIcon,
  ArrowPathIcon
} from '@heroicons/react/24/outline';
import { Card } from '../components/ui/Card';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { requestDeduplication } from '../utils/requestDeduplication';

interface FinalizedPanel {
  panel_id: string;
  barcode: string;
  panel_type: string;
  status: string;
  quality_notes: string | null;
  panel_created_at: string;
  supervisor_decision: 'F' | 'B';
  supervisor_notes: string | null;
  supervisor_decided_at: string;
  supervisor_name: string | null;
  failure_reason_code: string;
  failure_category: string;
  severity: string;
  priority: number;
  queued_at: string;
  failure_description: string;
  failure_station_name: string;
  failure_station_number: number;
  mo_order_number: string;
}

export default function FinalizedPanels() {
  const { user } = useAuth();
  const [panels, setPanels] = useState<FinalizedPanel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'F' | 'B'>('all');
  const [pagination, setPagination] = useState({
    total: 0,
    limit: 100,
    offset: 0,
    hasMore: false
  });

  const loadPanels = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      if (!accessToken) {
        throw new Error('Authentication required. Please log in again.');
      }

      const decisionParam = filter === 'all' ? '' : `&decision=${filter}`;
      const queryString = `limit=${pagination.limit}&offset=${pagination.offset}${decisionParam}`;
      const cacheKey = `finalized_panels_${filter}_${pagination.limit}_${pagination.offset}`;
      
      const response = await requestDeduplication.execute(
        cacheKey,
        async () => {
          const res = await fetch(`/api/v1/rework/finalized-panels?${queryString}`, {
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            }
          });
          
          // Handle 429 errors
          if (res.status === 429) {
            const retryAfter = parseInt(res.headers.get('Retry-After') || '60', 10);
            const error: any = new Error(`Rate limited: ${retryAfter}s`);
            error.status = 429;
            throw error;
          }
          
          return res;
        },
        { ttl: 2000 } // 2 second deduplication window
      );

      if (!response.ok) {
        // Handle 429 rate limit errors silently
        if (response.status === 429) {
          const retryAfter = parseInt(response.headers.get('Retry-After') || '60', 10);
          console.warn(`Rate limited on finalized-panels endpoint. Backing off for ${retryAfter}s`);
          // Don't throw error for rate limits - just return early
          return;
        }
        
        // Try to parse error response
        let errorMessage = 'Failed to load Decided Non-Spec Panels';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error || errorData.message || errorMessage;
          
          // Provide more specific error messages
          if (response.status === 401) {
            errorMessage = 'Authentication failed. Please log in again.';
          } else if (response.status === 403) {
            errorMessage = 'Access denied. You need SYSTEM_ADMIN or SUPERVISOR role to view this page.';
          } else if (response.status === 500) {
            errorMessage = errorData.details || 'Server error. Please try again later.';
          }
        } catch (parseError) {
          // If JSON parsing fails, use status text
          errorMessage = response.statusText || errorMessage;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to load Decided Non-Spec Panels');
      }

      setPanels(data.data || []);
      setPagination(data.pagination || pagination);

    } catch (err: any) {
      // Check if this is a 429 error
      const is429 = err?.message?.includes('Rate limited') || err?.status === 429;
      if (!is429) {
        console.error('Error loading Decided Non-Spec Panels:', err);
        setError(err.message || 'Failed to load Decided Non-Spec Panels');
      }
      // Silently handle 429 errors - they're already logged in the request function
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPanels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const getDecisionBadge = (decision: 'F' | 'B') => {
    if (decision === 'F') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
          <XCircleIcon className="h-3 w-3 mr-1" />
          Failed (Final)
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
          <CurrencyDollarIcon className="h-3 w-3 mr-1" />
          Buyback
        </span>
      );
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return 'text-red-600 bg-red-50';
      case 'MAJOR':
        return 'text-orange-600 bg-orange-50';
      case 'MINOR':
        return 'text-yellow-600 bg-yellow-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  if (isLoading && panels.length === 0) {
    return (
      <div className="flex justify-center items-center p-8">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Decided Non-Spec Panels</h1>
          <p className="text-sm text-gray-600 mt-1">
            View panels marked as Failed (Final) or Buyback
          </p>
        </div>
        <button
          onClick={loadPanels}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          <ArrowPathIcon className="h-4 w-4 mr-2" />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <Card>
        <div className="p-4">
          <div className="flex items-center space-x-4">
            <FunnelIcon className="h-5 w-5 text-gray-500" />
            <span className="text-sm font-medium text-gray-700">Filter by:</span>
            <button
              onClick={() => setFilter('all')}
              className={`px-4 py-2 rounded text-sm font-medium ${
                filter === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              All ({pagination.total})
            </button>
            <button
              onClick={() => setFilter('F')}
              className={`px-4 py-2 rounded text-sm font-medium ${
                filter === 'F'
                  ? 'bg-red-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Failed ({panels.filter(p => p.supervisor_decision === 'F').length})
            </button>
            <button
              onClick={() => setFilter('B')}
              className={`px-4 py-2 rounded text-sm font-medium ${
                filter === 'B'
                  ? 'bg-yellow-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Buyback ({panels.filter(p => p.supervisor_decision === 'B').length})
            </button>
          </div>
        </div>
      </Card>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded">
          {error}
        </div>
      )}

      {/* Panels Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Barcode</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Decision</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Failure</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Severity</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Station</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Supervisor</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Decided At</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">MO</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {panels.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-500">
                    No Decided Non-Spec Panels found
                  </td>
                </tr>
              ) : (
                panels.map((panel) => (
                  <tr key={panel.panel_id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                      {panel.barcode}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {getDecisionBadge(panel.supervisor_decision)}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {panel.failure_description}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className="text-xs font-medium px-2 py-1 rounded bg-gray-100">
                        {panel.failure_category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`text-xs font-medium px-2 py-1 rounded ${getSeverityColor(panel.severity)}`}>
                        {panel.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      Station {panel.failure_station_number}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {panel.supervisor_name || 'N/A'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {panel.supervisor_decided_at 
                        ? new Date(panel.supervisor_decided_at).toLocaleString()
                        : 'N/A'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {panel.mo_order_number || 'N/A'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pagination.hasMore && (
          <div className="px-4 py-3 bg-gray-50 border-t border-gray-200">
            <button
              onClick={() => {
                setPagination({ ...pagination, offset: pagination.offset + pagination.limit });
                loadPanels();
              }}
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              Load More
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}

