import React, { useState, useEffect, useCallback } from 'react';
import {
  QueueListIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  XMarkIcon,
  ArrowPathIcon,
  TrashIcon,
  EyeIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  ChevronDownIcon,
  ChevronUpIcon
} from '@heroicons/react/24/outline';
import { useOfflineStorage } from '../hooks/useOfflineStorage';
import { useBackgroundSync } from '../hooks/useBackgroundSync';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { Button } from './ui/Button';
import { LoadingSpinner } from './ui/LoadingSpinner';
import { StatusIndicator } from './ui/StatusIndicator';
import { Card } from './ui/Card';

export interface OfflineDataQueueManagerProps {
  /** Show detailed queue information */
  showDetails?: boolean;
  /** Show management controls */
  showControls?: boolean;
  /** Show filtering options */
  showFilters?: boolean;
  /** Custom className for styling */
  className?: string;
  /** Callback when queue is updated */
  onQueueUpdate?: () => void;
}

export interface QueueItem {
  id: number;
  operation: 'create' | 'update' | 'delete';
  table: string;
  data: any;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  createdAt: string;
  retryCount: number;
  lastRetry?: string;
  error?: string;
}

export const OfflineDataQueueManager: React.FC<OfflineDataQueueManagerProps> = ({
  showDetails = true,
  showControls = true,
  showFilters = true,
  className = '',
  onQueueUpdate
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedItems, setSelectedItems] = useState<number[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'syncing' | 'synced' | 'failed'>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [filterTable, setFilterTable] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'createdAt' | 'priority' | 'status'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [showItemDetails, setShowItemDetails] = useState<number | null>(null);

  // Get offline storage functionality
  const { syncQueueOperations, loadingState } = useOfflineStorage({
    autoRefresh: true,
    refreshInterval: 10000 // Refresh every 10 seconds
  });

  // Get sync functionality
  const {
    isSyncing,
    progress,
    triggerSync,
    retryFailedItems,
    hasPendingItems,
    hasFailedItems
  } = useBackgroundSync();

  // Get network status
  const { isOnline } = useNetworkStatus();

  // State for queue items
  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [filteredItems, setFilteredItems] = useState<QueueItem[]>([]);
  const [availableTables, setAvailableTables] = useState<string[]>([]);

  // Load queue items - use getAll directly to avoid dependency on whole object
  const getAllQueueItems = syncQueueOperations.getAll;
  const loadQueueItems = useCallback(async () => {
    try {
      const items = await getAllQueueItems();
      setQueueItems(items);
      
      // Extract unique tables
      const tables = [...new Set(items.map(item => item.table))];
      setAvailableTables(tables);
      
      onQueueUpdate?.();
    } catch (error) {
      console.error('Failed to load queue items:', error);
    }
  }, [getAllQueueItems, onQueueUpdate]);

  // Filter and sort items
  useEffect(() => {
    let filtered = queueItems;

    // Filter by status
    if (filterStatus !== 'all') {
      filtered = filtered.filter(item => item.status === filterStatus);
    }

    // Filter by priority
    if (filterPriority !== 'all') {
      filtered = filtered.filter(item => item.priority === filterPriority);
    }

    // Filter by table
    if (filterTable !== 'all') {
      filtered = filtered.filter(item => item.table === filterTable);
    }

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(item =>
        item.table.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.operation.toLowerCase().includes(searchTerm.toLowerCase()) ||
        JSON.stringify(item.data).toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Sort items
    filtered.sort((a, b) => {
      let comparison = 0;
      
      switch (sortBy) {
        case 'createdAt':
          comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
        case 'priority':
          const priorityOrder = { high: 3, medium: 2, low: 1 };
          comparison = priorityOrder[a.priority] - priorityOrder[b.priority];
          break;
        case 'status':
          const statusOrder = { pending: 1, syncing: 2, synced: 3, failed: 4 };
          comparison = statusOrder[a.status] - statusOrder[b.status];
          break;
      }
      
      return sortOrder === 'asc' ? comparison : -comparison;
    });

    setFilteredItems(filtered);
  }, [queueItems, filterStatus, filterPriority, filterTable, searchTerm, sortBy, sortOrder]);

  // Load initial data
  useEffect(() => {
    loadQueueItems();
  }, [loadQueueItems]);

  // Auto-refresh when syncing
  useEffect(() => {
    if (isSyncing) {
      const interval = setInterval(loadQueueItems, 2000); // Refresh every 2 seconds during sync
      return () => clearInterval(interval);
    }
  }, [isSyncing, loadQueueItems]);

  // Handle item selection
  const handleItemSelect = (itemId: number) => {
    setSelectedItems(prev =>
      prev.includes(itemId)
        ? prev.filter(id => id !== itemId)
        : [...prev, itemId]
    );
  };

  // Handle select all
  const handleSelectAll = () => {
    if (selectedItems.length === filteredItems.length) {
      setSelectedItems([]);
    } else {
      setSelectedItems(filteredItems.map(item => item.id));
    }
  };

  // Handle retry selected items
  const handleRetrySelected = async () => {
    try {
      const failedItems = filteredItems.filter(item => 
        selectedItems.includes(item.id) && item.status === 'failed'
      );
      
      for (const item of failedItems) {
        await syncQueueOperations.markFailed(item.id, undefined); // Reset error
      }
      
      await loadQueueItems();
    } catch (error) {
      console.error('Failed to retry selected items:', error);
    }
  };

  // Handle delete selected items
  const handleDeleteSelected = async () => {
    try {
      for (const itemId of selectedItems) {
        await syncQueueOperations.markSynced(itemId); // Mark as synced to remove from queue
      }
      
      setSelectedItems([]);
      await loadQueueItems();
    } catch (error) {
      console.error('Failed to delete selected items:', error);
    }
  };

  // Handle manual sync
  const handleManualSync = async () => {
    try {
      await triggerSync();
      await loadQueueItems();
    } catch (error) {
      console.error('Manual sync failed:', error);
    }
  };

  // Get status color
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'synced': return 'success';
      case 'syncing': return 'warning';
      case 'failed': return 'error';
      default: return 'warning';
    }
  };

  // Get priority color
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'error';
      case 'medium': return 'warning';
      default: return 'success';
    }
  };

  // Format time ago
  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return 'Just now';
  };

  // Get queue statistics
  const getQueueStats = () => {
    const stats = {
      total: queueItems.length,
      pending: queueItems.filter(item => item.status === 'pending').length,
      syncing: queueItems.filter(item => item.status === 'syncing').length,
      synced: queueItems.filter(item => item.status === 'synced').length,
      failed: queueItems.filter(item => item.status === 'failed').length,
      high: queueItems.filter(item => item.priority === 'high').length,
      medium: queueItems.filter(item => item.priority === 'medium').length,
      low: queueItems.filter(item => item.priority === 'low').length
    };
    return stats;
  };

  const stats = getQueueStats();

  return (
    <div className={`offline-data-queue-manager ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 bg-white border border-gray-200 rounded-lg shadow-sm">
        <div className="flex items-center space-x-3">
          <QueueListIcon className="h-6 w-6 text-gray-600" />
          <div>
            <h3 className="text-lg font-medium text-gray-900">Offline Data Queue</h3>
            <p className="text-sm text-gray-600">
              {stats.total} items • {stats.pending} pending • {stats.failed} failed
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {/* Sync Status */}
          <StatusIndicator
            status={isSyncing ? 'warning' : hasFailedItems ? 'error' : hasPendingItems ? 'warning' : 'success'}
            size="sm"
          >
            {isSyncing ? 'Syncing...' : hasFailedItems ? 'Has Errors' : hasPendingItems ? 'Pending' : 'Synced'}
          </StatusIndicator>

          {/* Manual Sync Button */}
          {showControls && isOnline && (
            <Button
              size="sm"
              variant="primary"
              onClick={handleManualSync}
              disabled={isSyncing}
              className="flex items-center space-x-1"
            >
              {isSyncing ? (
                <>
                  <LoadingSpinner size="sm" />
                  <span>Syncing...</span>
                </>
              ) : (
                <>
                  <ArrowPathIcon className="h-4 w-4" />
                  <span>Sync All</span>
                </>
              )}
            </Button>
          )}

          {/* Expand/Collapse Button */}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1"
          >
            {isExpanded ? (
              <ChevronUpIcon className="h-4 w-4" />
            ) : (
              <ChevronDownIcon className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="mt-4 space-y-4">
          {/* Statistics Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="flex items-center space-x-2">
                <ClockIcon className="h-5 w-5 text-yellow-600" />
                <div>
                  <div className="text-2xl font-bold text-gray-900">{stats.pending}</div>
                  <div className="text-sm text-gray-600">Pending</div>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center space-x-2">
                <ExclamationTriangleIcon className="h-5 w-5 text-red-600" />
                <div>
                  <div className="text-2xl font-bold text-gray-900">{stats.failed}</div>
                  <div className="text-sm text-gray-600">Failed</div>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center space-x-2">
                <CheckCircleIcon className="h-5 w-5 text-green-600" />
                <div>
                  <div className="text-2xl font-bold text-gray-900">{stats.synced}</div>
                  <div className="text-sm text-gray-600">Synced</div>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center space-x-2">
                <QueueListIcon className="h-5 w-5 text-blue-600" />
                <div>
                  <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
                  <div className="text-sm text-gray-600">Total</div>
                </div>
              </div>
            </Card>
          </div>

          {/* Filters and Search */}
          {showFilters && (
            <Card className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Search */}
                <div className="relative">
                  <MagnifyingGlassIcon className="h-5 w-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search queue items..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                {/* Status Filter */}
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as any)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="all">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="syncing">Syncing</option>
                  <option value="synced">Synced</option>
                  <option value="failed">Failed</option>
                </select>

                {/* Priority Filter */}
                <select
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value as any)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="all">All Priority</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>

                {/* Table Filter */}
                <select
                  value={filterTable}
                  onChange={(e) => setFilterTable(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="all">All Tables</option>
                  {availableTables.map(table => (
                    <option key={table} value={table}>{table}</option>
                  ))}
                </select>
              </div>

              {/* Sort Options */}
              <div className="mt-4 flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <label className="text-sm text-gray-600">Sort by:</label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="px-3 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="createdAt">Created Date</option>
                    <option value="priority">Priority</option>
                    <option value="status">Status</option>
                  </select>
                </div>

                <div className="flex items-center space-x-2">
                  <label className="text-sm text-gray-600">Order:</label>
                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value as any)}
                    className="px-3 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="desc">Descending</option>
                    <option value="asc">Ascending</option>
                  </select>
                </div>
              </div>
            </Card>
          )}

          {/* Queue Items List */}
          <Card className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-lg font-medium text-gray-900">
                Queue Items ({filteredItems.length})
              </h4>

              {showControls && selectedItems.length > 0 && (
                <div className="flex items-center space-x-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleRetrySelected}
                    disabled={isSyncing}
                    className="flex items-center space-x-1"
                  >
                    <ArrowPathIcon className="h-4 w-4" />
                    <span>Retry Selected</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleDeleteSelected}
                    className="flex items-center space-x-1 text-red-600"
                  >
                    <TrashIcon className="h-4 w-4" />
                    <span>Delete Selected</span>
                  </Button>
                </div>
              )}
            </div>

            {/* Table Header */}
            <div className="grid grid-cols-12 gap-4 py-2 px-3 bg-gray-50 rounded-lg text-sm font-medium text-gray-600">
              <div className="col-span-1">
                <input
                  type="checkbox"
                  checked={selectedItems.length === filteredItems.length && filteredItems.length > 0}
                  onChange={handleSelectAll}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
              </div>
              <div className="col-span-2">Operation</div>
              <div className="col-span-2">Table</div>
              <div className="col-span-1">Priority</div>
              <div className="col-span-1">Status</div>
              <div className="col-span-2">Created</div>
              <div className="col-span-1">Retries</div>
              <div className="col-span-2">Actions</div>
            </div>

            {/* Queue Items */}
            <div className="space-y-2 mt-2">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 gap-4 py-3 px-3 border border-gray-200 rounded-lg hover:bg-gray-50"
                >
                  <div className="col-span-1 flex items-center">
                    <input
                      type="checkbox"
                      checked={selectedItems.includes(item.id)}
                      onChange={() => handleItemSelect(item.id)}
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                  </div>

                  <div className="col-span-2 flex items-center">
                    <span className="text-sm font-medium text-gray-900 capitalize">
                      {item.operation}
                    </span>
                  </div>

                  <div className="col-span-2 flex items-center">
                    <span className="text-sm text-gray-600">{item.table}</span>
                  </div>

                  <div className="col-span-1 flex items-center">
                    <StatusIndicator
                      status={getPriorityColor(item.priority)}
                      size="sm"
                    >
                      {item.priority}
                    </StatusIndicator>
                  </div>

                  <div className="col-span-1 flex items-center">
                    <StatusIndicator
                      status={getStatusColor(item.status)}
                      size="sm"
                    >
                      {item.status}
                    </StatusIndicator>
                  </div>

                  <div className="col-span-2 flex items-center">
                    <span className="text-sm text-gray-600">
                      {formatTimeAgo(item.createdAt)}
                    </span>
                  </div>

                  <div className="col-span-1 flex items-center">
                    <span className="text-sm text-gray-600">{item.retryCount}</span>
                  </div>

                  <div className="col-span-2 flex items-center space-x-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowItemDetails(showItemDetails === item.id ? null : item.id)}
                      className="p-1"
                    >
                      <EyeIcon className="h-4 w-4" />
                    </Button>
                    
                    {item.status === 'failed' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => syncQueueOperations.markFailed(item.id, undefined)}
                        className="p-1"
                      >
                        <ArrowPathIcon className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}

              {filteredItems.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  No queue items found matching your filters.
                </div>
              )}
            </div>
          </Card>

          {/* Item Details Modal */}
          {showItemDetails && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
              <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-96 overflow-y-auto">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-medium text-gray-900">Queue Item Details</h3>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowItemDetails(null)}
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </Button>
                </div>
                
                {(() => {
                  const item = queueItems.find(i => i.id === showItemDetails);
                  if (!item) return null;
                  
                  return (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-sm font-medium text-gray-600">Operation</label>
                          <div className="text-sm text-gray-900 capitalize">{item.operation}</div>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-600">Table</label>
                          <div className="text-sm text-gray-900">{item.table}</div>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-600">Priority</label>
                          <div className="text-sm text-gray-900 capitalize">{item.priority}</div>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-600">Status</label>
                          <div className="text-sm text-gray-900 capitalize">{item.status}</div>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-600">Created</label>
                          <div className="text-sm text-gray-900">{new Date(item.createdAt).toLocaleString()}</div>
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-600">Retry Count</label>
                          <div className="text-sm text-gray-900">{item.retryCount}</div>
                        </div>
                      </div>
                      
                      <div>
                        <label className="text-sm font-medium text-gray-600">Data</label>
                        <pre className="text-xs text-gray-800 bg-gray-50 p-3 rounded mt-1 overflow-auto">
                          {JSON.stringify(item.data, null, 2)}
                        </pre>
                      </div>
                      
                      {item.error && (
                        <div>
                          <label className="text-sm font-medium text-gray-600">Error</label>
                          <div className="text-sm text-red-600 bg-red-50 p-3 rounded mt-1">
                            {item.error}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default OfflineDataQueueManager;
