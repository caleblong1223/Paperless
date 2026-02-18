import React, { useState, useEffect, useCallback, useRef } from 'react'
import { PlusIcon, PencilIcon, TrashIcon, CheckCircleIcon, ClockIcon, QrCodeIcon, ArrowDownTrayIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
// @ts-ignore - apiClient is a JavaScript file without type declarations
import apiClient from '../services/apiClient'
// @ts-ignore - labelPrintingApi is a TypeScript file
import { labelPrintingApi } from '../services/labelPrintingApi'

// Helper to get access token from localStorage
const getAccessToken = () => {
  try {
    const tokens = localStorage.getItem('auth_tokens');
    if (tokens) {
      const parsed = JSON.parse(tokens);
      return parsed.accessToken;
    }
  } catch (e) {
    console.error('Failed to get access token:', e);
  }
  return null;
}
import { useAuth } from '../contexts/AuthContext'
import Button from '../components/ui/Button'
import Modal from '../components/ui/Modal'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import MOBarcodeManagement from '../components/barcode/MOBarcodeManagement'
import { PANEL_TYPE_OPTIONS, getInternalValue, getDisplayValue } from '../utils/panelTypeMapping'
import { mapPanelTypeToEnum as mapPanelTypeToCanonicalEnum } from '../utils/panelTypeRules'

// Interfaces
interface ManufacturingOrder {
  id: number
  orderNumber: string
  panelType: string
  targetQuantity: number
  completedQuantity: number
  customerId?: number
  customerName?: string
  customerBusiness?: string | null
  customerPO?: string
  status: string
  createdAt: string
  updatedAt: string
  frameType?: string
  backsheetType?: string
  defaultTemplateId?: number | string
}

interface MOStatistics {
  totalOrders: number
  activeOrders: number
  completedOrders: number
  totalTargetQuantity: number
  totalCompletedQuantity: number
}

interface FailedPanel {
  id: number
  barcode: string
  panel_type: string
  line_assignment: string
  status: string
  rework_count: number
  rework_reason: string | null
  quality_notes: string | null
  current_station_name: string | null
  created_at: string
  updated_at: string
}

interface FailedPanelsReport {
  manufacturingOrder: {
    id: number
    order_number: string
    panel_type: string
    target_quantity: number
    failed_quantity: number
  }
  failedPanels: FailedPanel[]
  statistics: {
    counts: {
      totalFailed: number
      withRework: number
      totalReworks: number
    }
    stationFailures: Record<string, number>
    reworkReasons: Record<string, number>
  }
}

interface Customer {
  id: number
  name: string
  business: string | null
  displayName: string
}

export default function ManufacturingOrders() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const [orders, setOrders] = useState<ManufacturingOrder[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [statistics, setStatistics] = useState<MOStatistics>({
    totalOrders: 0,
    activeOrders: 0,
    completedOrders: 0,
    totalTargetQuantity: 0,
    totalCompletedQuantity: 0
  })
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showBarcodeManagement, setShowBarcodeManagement] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<ManufacturingOrder | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [showFailedPanelsModal, setShowFailedPanelsModal] = useState(false)
  const [failedPanelsReport, setFailedPanelsReport] = useState<FailedPanelsReport | null>(null)
  const [isLoadingFailedPanels, setIsLoadingFailedPanels] = useState(false)
  const previousFilterStatusRef = useRef<string | null>(null)
  const isLoadingRef = useRef<boolean>(false)
  const hasLoadedRef = useRef<boolean>(false)
  const isLoadingCustomersRef = useRef<boolean>(false)

  // Load manufacturing orders
  const loadOrders = useCallback(async (forceRefresh: boolean = false) => {
    console.log('📞 [loadOrders] Function called', { forceRefresh })

    // Prevent concurrent loads
    if (isLoadingRef.current) {
      console.log('⏸️ [loadOrders] Already loading, skipping duplicate call')
      return
    }

    try {
      console.log('⏳ [loadOrders] Setting loading flag')
      isLoadingRef.current = true
      setIsLoading(true)
      
      console.log('📊 [loadOrders] Preparing filters', { filterStatus })
      
      let filters = undefined
      if (filterStatus === 'active_only') {
        filters = { status: 'ACTIVE,DRAFT' } // Show only active and draft orders
      } else if (filterStatus !== 'all') {
        filters = { status: filterStatus }
      }
      
      console.log('📡 [loadOrders] Calling API with filters:', filters, 'forceRefresh:', forceRefresh)
      const pageSize = 100
      const maxPages = 50 // Safety guard: up to 5,000 orders
      const allOrdersRaw: any[] = []

      for (let page = 0; page < maxPages; page += 1) {
        const offset = page * pageSize
        const pageFilters = {
          ...(filters || {}),
          limit: String(pageSize),
          offset: String(offset)
        }
        const response = await apiClient.getManufacturingOrders(pageFilters, forceRefresh && page === 0)
        console.log('✅ [loadOrders] API page response received:', {
          page: page + 1,
          offset,
          count: response?.data?.length || 0
        })

        if (!response?.success || !Array.isArray(response.data)) {
          console.warn('⚠️ [loadOrders] Invalid response page:', response)
          break
        }

        allOrdersRaw.push(...response.data)

        if (response.data.length < pageSize) {
          break
        }
      }

      if (allOrdersRaw.length > 0) {
        console.log('📦 [loadOrders] Processing', allOrdersRaw.length, 'orders')
        const ordersData = allOrdersRaw.map((order: any) => ({
          id: order.id,
          orderNumber: order.order_number,
          panelType: order.panel_type,
          targetQuantity: order.target_quantity,
          completedQuantity: order.completed_quantity || 0,
          customerId: order.customer_id,
          customerName: order.customer_name,
          customerBusiness: order.customer_business,
          customerPO: order.customer_po,
          status: order.status,
          createdAt: order.created_at,
          updatedAt: order.updated_at,
          frameType: order.frame_type,
          backsheetType: order.backsheet_type,
          defaultTemplateId: order.default_template_id
        }))
        
          console.log('🔄 [loadOrders] Updating state with', ordersData.length, 'orders')
        // Update state - this will trigger a re-render
        setOrders(ordersData)
        
        // Calculate statistics
        const stats = ordersData.reduce((acc: MOStatistics, order: ManufacturingOrder) => {
          acc.totalOrders++
          if (order.status === 'ACTIVE' || order.status === 'DRAFT') acc.activeOrders++
          if (order.status === 'COMPLETED') acc.completedOrders++
          if (order.status === 'ACTIVE') {
            acc.totalTargetQuantity += order.targetQuantity
          }

          acc.totalCompletedQuantity += order.completedQuantity
          return acc
        }, {
          totalOrders: 0,
          activeOrders: 0,
          completedOrders: 0,
          totalTargetQuantity: 0,
          totalCompletedQuantity: 0
        })
        
        setStatistics(stats)
        console.log('📈 [loadOrders] Statistics updated:', stats)
      } else {
        console.warn('⚠️ [loadOrders] No data in response')
        setOrders([])
      }
    } catch (error) {
      console.error('❌ [loadOrders] Failed to load manufacturing orders:', error)
    } finally {
      console.log('🏁 [loadOrders] Cleaning up loading flag')
      isLoadingRef.current = false
      setIsLoading(false)
    }
  }, [filterStatus])

  // Load customers
  const loadCustomers = useCallback(async () => {
    // Prevent concurrent loads
    if (isLoadingCustomersRef.current) {
      return
    }
    try {
      isLoadingCustomersRef.current = true
      setIsLoadingCustomers(true)
      const token = getAccessToken()
      const response = await fetch('/api/v1/customers', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const text = await response.text().catch(() => '')
        let detail: any = null
        if (text?.trim()) {
          try {
            detail = JSON.parse(text)
          } catch {
            detail = text
          }
        }
        throw new Error(
          `HTTP error! status: ${response.status}${detail ? ` – ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`
        )
      }

      const data = await response.json()
      if (data.success) {
        setCustomers(data.data)
      }
    } catch (error: any) {
      console.error('Failed to load customers:', error)
      // Handle rate limiting - don't clear the flag immediately so we don't retry too quickly
      if (error?.status === 429) {
        const retryAfter = error?.response?.headers?.get('Retry-After') || '60'
        const retrySeconds = parseInt(retryAfter, 10) || 60
        console.warn(`Rate limited on customers endpoint. Will retry after ${retrySeconds}s`)
        // Don't clear the flag immediately - let it expire naturally
        setTimeout(() => {
          isLoadingCustomersRef.current = false
        }, retrySeconds * 1000)
        return
      }
    } finally {
      isLoadingCustomersRef.current = false
      setIsLoadingCustomers(false)
    }
  }, [])

  // Simple refresh function
  const forceRefresh = useCallback(async () => {
    setIsRefreshing(true)
    
    try {
      await loadOrders()
    } finally {
      setIsRefreshing(false)
    }
  }, [loadOrders])

  // Load orders when filter changes and when authentication becomes ready
  useEffect(() => {
    console.log('🔍 [MO useEffect] Triggered', { isAuthenticated, authLoading, filterStatus })

    // Only attempt to load when user is authenticated.
    // We intentionally do NOT gate on authLoading here so that once auth flips
    // to authenticated, we always run at least one load without requiring a
    // manual refresh.
    if (!isAuthenticated) {
      console.log('🟡 [MO useEffect] User not authenticated, skipping load')
      hasLoadedRef.current = false // Reset on logout
      previousFilterStatusRef.current = null
      return
    }

    // Prevent duplicate loads on initial mount (React StrictMode causes double renders)
    // Use a combination of hasLoadedRef and checking if we're already loading
    const isInitialLoad = !hasLoadedRef.current
    const filterChanged = previousFilterStatusRef.current !== filterStatus
    const shouldLoad = isInitialLoad || filterChanged
    
    if (shouldLoad && !isLoadingRef.current) {
      console.log('🟢 [MO useEffect] Auth ready, calling loadOrders() and loadCustomers()', { 
        isInitialLoad, 
        filterChanged 
      })
      hasLoadedRef.current = true
      previousFilterStatusRef.current = filterStatus
      loadOrders()
      // Only load customers once on initial mount, not on every filter change
      if (isInitialLoad) {
        loadCustomers()
      }
    } else {
      console.log('⏸️ [MO useEffect] Skipping duplicate load', { shouldLoad, isLoading: isLoadingRef.current })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterStatus, isAuthenticated])


  const handleCreateOrder = () => {
    setShowCreateModal(true)
  }

  const handleEditOrder = (order: ManufacturingOrder) => {
    setSelectedOrder(order)
    setShowEditModal(true)
  }

  const handleDeleteOrder = async (order: ManufacturingOrder) => {
    const isCancelled = order.status === 'CANCELLED'
    const confirmMessage = isCancelled
      ? 'Are you sure you want to permanently delete this cancelled manufacturing order? Any unused barcodes will be released for reuse in future orders. This action cannot be undone.'
      : 'Are you sure you want to cancel this manufacturing order? It will be marked as cancelled. You can permanently delete it later, and any unused barcodes will be released for reuse.'
    
    if (!window.confirm(confirmMessage)) {
      return
    }
    
    try {
      console.log('🗑️ Attempting to delete manufacturing order:', order.id, { status: order.status })
      const response = await apiClient.deleteManufacturingOrder(order.id.toString())
      console.log('✅ Delete response:', response)
      
      if (response.success) {
        // Use the message from the backend which includes barcode release information
        const message = response.data?.message || 
          (response.data?.deleted 
            ? 'Manufacturing order permanently deleted from the system.'
            : 'Manufacturing order cancelled successfully!')
        
        console.log('✅ Manufacturing order deleted successfully', { deleted: response.data?.deleted })
        alert(message)
        // Refresh the list after deletion
        await loadOrders()
      } else {
        console.error('❌ Delete failed:', response.message)
        alert(`Failed to delete manufacturing order: ${response.message}`)
      }
    } catch (error: any) {
      console.error('❌ Failed to delete manufacturing order:', error)
      
      // Check for specific error types
      const errorMessage = error?.data?.message || error?.message || 'Unknown error'
      
      if (errorMessage.includes('already cancelled')) {
        alert('This manufacturing order is already cancelled. You can permanently delete it now.')
        await loadOrders()
      } else {
        alert(`Failed to delete manufacturing order: ${errorMessage}`)
      }
    }
  }

  const handleManageBarcodes = (order: ManufacturingOrder) => {
    setSelectedOrder(order)
    setShowBarcodeManagement(true)
  }

  const handleViewFailedPanels = async (order: ManufacturingOrder) => {
    setSelectedOrder(order)
    setShowFailedPanelsModal(true)
    setIsLoadingFailedPanels(true)
    setFailedPanelsReport(null)

    try {
      const token = getAccessToken()
      const response = await fetch(`/api/v1/manufacturing-orders/${order.id}/failed-panels`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        throw new Error('Failed to load failed panels')
      }

      const data = await response.json()
      if (data.success) {
        setFailedPanelsReport(data.data)
      }
    } catch (error) {
      console.error('Error loading failed panels:', error)
    } finally {
      setIsLoadingFailedPanels(false)
    }
  }

  // Export Manufacturing Orders to CSV
  const handleExportCSV = () => {
    // Build query params for current filter
    const params = new URLSearchParams()
    if (filterStatus && filterStatus !== 'all') {
      params.set('status', filterStatus === 'active_only' ? 'ACTIVE,DRAFT' : filterStatus)
    }
    
    // Force download by navigating to the CSV URL
    const url = `/api/v1/exports/manufacturing-orders.csv?${params.toString()}`
    console.log('Exporting CSV from:', url)
    
    // Create a hidden link and click it
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `manufacturing-orders-${new Date().toISOString().split('T')[0]}.csv`)
    link.setAttribute('target', '_blank')
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">Draft</span>
      case 'ACTIVE':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">Active</span>
      case 'PAUSED':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">Paused</span>
      case 'COMPLETED':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">Completed</span>
      case 'CANCELLED':
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">Cancelled</span>
      default:
        return <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">{status}</span>
    }
  }

  const getProgressPercentage = (completed: number, target: number) => {
    if (target === 0) return 0
    return Math.min(100, Math.round((completed / target) * 100))
  }

  // ProtectedRoute already handles authentication checks and redirects
  // Only show loading while auth is initializing
  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <LoadingSpinner size="lg" />
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-full mx-auto space-y-4">
      
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manufacturing Orders</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage production orders and track progress
          </p>
        </div>
        <Button onClick={handleCreateOrder} variant="primary">
          <PlusIcon className="h-5 w-5 mr-2" />
          Create Order
        </Button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <ClockIcon className="h-5 w-5 text-primary-400" />
              </div>
              <div className="ml-3 w-0 flex-1">
                <dl>
                  <dt className="text-xs font-medium text-gray-500 truncate">Total Orders</dt>
                  <dd className="text-lg font-medium text-gray-900">{statistics.totalOrders}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <CheckCircleIcon className="h-5 w-5 text-primary-400" />
              </div>
              <div className="ml-3 w-0 flex-1">
                <dl>
                  <dt className="text-xs font-medium text-gray-500 truncate">Active Orders</dt>
                  <dd className="text-lg font-medium text-gray-900">{statistics.activeOrders}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <CheckCircleIcon className="h-5 w-5 text-primary-400" />
              </div>
              <div className="ml-3 w-0 flex-1">
                <dl>
                  <dt className="text-xs font-medium text-gray-500 truncate">Target Panels</dt>
                  <dd className="text-lg font-medium text-gray-900">{statistics.totalTargetQuantity.toLocaleString()}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Refresh */}
      <div className="flex justify-between items-center">
        <div className="flex space-x-3">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="block w-40 pl-3 pr-8 py-2 text-sm border-gray-300 focus:outline-none focus:ring-primary-500 focus:border-primary-500 rounded-md"
          >
            <option value="all">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="active_only">Active Only</option>
          </select>
          <Button onClick={forceRefresh} variant="secondary" disabled={isRefreshing} size="sm">
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
        <Button onClick={handleExportCSV} variant="secondary" size="sm">
          <ArrowDownTrayIcon className="h-4 w-4 mr-2" />
          Export CSV
        </Button>
      </div>

      {/* Orders Table */}
      <div className="bg-white shadow rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
        {(isLoading && orders.length === 0) ? (
          <div className="flex justify-center items-center py-12">
            <LoadingSpinner size="lg" />
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">No manufacturing orders found</p>
            <Button
              onClick={handleCreateOrder}
              variant="primary"
              className="mt-4"
            >
              Create First Order
            </Button>
          </div>
        ) : (
          <table className="w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Order #
                </th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Panel
                </th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Customer
                </th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Target
                </th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Done
                </th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Progress
                </th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-3 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {orders.map((order) => {
                  const progress = getProgressPercentage(order.completedQuantity, order.targetQuantity)
                  return (
                    <tr key={order.id} className="hover:bg-gray-50">
                    <td className="px-3 py-3 text-sm font-medium text-gray-900">
                      <div className="truncate max-w-[120px]" style={{ overflow: 'visible' }} title={order.orderNumber}>
                        {order.orderNumber}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-500">
                      <div className="truncate max-w-[100px]" title={order.panelType}>
                        {order.panelType}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-500">
                      <div className="truncate max-w-[150px]" title={
                        order.customerName && order.customerBusiness
                          ? `${order.customerName} | ${order.customerBusiness}`
                          : order.customerName || 'No customer'
                      }>
                        {order.customerName && order.customerBusiness
                          ? `${order.customerName} | ${order.customerBusiness}`
                          : order.customerName || '—'
                        }
                      </div>
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-500">
                      {order.targetQuantity.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-500">
                      {order.completedQuantity.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-500">
                      <div className="flex items-center space-x-2">
                        <div className="w-20 bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-primary-600 h-2 rounded-full"
                            style={{ width: `${progress}%` }}
                          ></div>
                        </div>
                        <span className="text-xs text-gray-600 w-8">{progress}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-500">
                      {getStatusBadge(order.status)}
                    </td>
                    <td className="px-3 py-3 text-sm text-gray-500">
                      {new Date(order.createdAt).toLocaleDateString('en-US', { 
                        month: 'short', 
                        day: 'numeric' 
                      })}
                    </td>
                    <td className="px-3 py-3 text-right text-sm font-medium">
                      <div className="flex items-center justify-end space-x-1">
                        <Button
                          onClick={() => handleViewFailedPanels(order)}
                          variant="ghost"
                          size="sm"
                          title="View Failed Panels"
                          className="p-1 text-amber-600 hover:text-amber-800"
                        >
                          <ExclamationTriangleIcon className="h-3 w-3" />
                        </Button>
                        <Button
                          onClick={() => handleManageBarcodes(order)}
                          variant="ghost"
                          size="sm"
                          title="Manage Barcodes"
                          className="p-1"
                        >
                          <QrCodeIcon className="h-3 w-3" />
                        </Button>
                        <Button
                          onClick={() => handleEditOrder(order)}
                          variant="ghost"
                          size="sm"
                          title="Edit Order"
                          className="p-1"
                        >
                          <PencilIcon className="h-3 w-3" />
                        </Button>
                        <Button
                          onClick={() => handleDeleteOrder(order)}
                          variant="secondary"
                          size="sm"
                          title={order.status === 'CANCELLED' ? 'Permanently Delete Order' : 'Cancel Order'}
                          className={`p-1 ${order.status === 'CANCELLED' ? 'text-red-600 hover:text-red-700' : ''}`}
                        >
                          <TrashIcon className="h-3 w-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                  )
              })}
            </tbody>
          </table>
        )}
        </div>
      </div>

      {/* Create Order Modal */}
      {showCreateModal && (
        <CreateOrderModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onOrderCreated={async () => {
            console.log('📋 [ManufacturingOrders] onOrderCreated callback triggered')
            setShowCreateModal(false)
            // Small delay to ensure backend transaction is committed
            await new Promise(resolve => setTimeout(resolve, 300))
            // Force refresh with cache-busting to get fresh data
            await loadOrders(true)
          }}
          customers={customers}
        />
      )}

      {/* Edit Order Modal */}
      {showEditModal && selectedOrder && (
        <EditOrderModal
          isOpen={showEditModal}
          order={selectedOrder}
          onClose={() => setShowEditModal(false)}
          onOrderUpdated={async (updatedOrder) => {
            console.log('🔄 [onOrderUpdated] Received updated order:', updatedOrder)

            // Close modal and clear selection
            setShowEditModal(false)
            setSelectedOrder(null)

            // Small delay to ensure backend transaction is committed
            await new Promise(resolve => setTimeout(resolve, 300))
            // Force refresh with cache-busting to get fresh data
            await loadOrders(true)
          }}
          customers={customers}
        />
      )}

      {/* Barcode Management Modal */}
      {showBarcodeManagement && selectedOrder && (
        <Modal
          isOpen={showBarcodeManagement}
          onClose={async () => {
            setShowBarcodeManagement(false)
            setSelectedOrder(null)
            // Refresh MO list to show updated barcode counts
            await loadOrders()
          }}
          title={`Barcode Management - ${selectedOrder.orderNumber}`}
          size="xl"
        >
          <MOBarcodeManagement
            moId={selectedOrder.id}
            moOrderNumber={selectedOrder.orderNumber}
            targetQuantity={selectedOrder.targetQuantity}
            // When barcodes change for this MO, immediately refresh orders
            // so progress/counts update without leaving the page.
            onBarcodesChanged={async () => {
              await loadOrders()
            }}
          />
        </Modal>
      )}

      {/* Failed Panels Modal */}
      {showFailedPanelsModal && selectedOrder && (
        <Modal
          isOpen={showFailedPanelsModal}
          onClose={() => {
            setShowFailedPanelsModal(false)
            setSelectedOrder(null)
            setFailedPanelsReport(null)
          }}
          title={`Failed Panels - ${selectedOrder.orderNumber}`}
          size="xl"
        >
          {isLoadingFailedPanels ? (
            <div className="flex items-center justify-center py-12">
              <LoadingSpinner size="lg" />
              <span className="ml-3 text-gray-600">Loading failed panels...</span>
            </div>
          ) : failedPanelsReport ? (
            <div className="space-y-6">
              {/* Summary Stats */}
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-red-50 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-red-600">
                    {failedPanelsReport.statistics.counts.totalFailed}
                  </div>
                  <div className="text-sm text-red-700">Total Failed</div>
                </div>
                <div className="bg-amber-50 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-amber-600">
                    {failedPanelsReport.statistics.counts.withRework}
                  </div>
                  <div className="text-sm text-amber-700">Sent to Rework</div>
                </div>
                <div className="bg-blue-50 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-blue-600">
                    {failedPanelsReport.statistics.counts.totalReworks}
                  </div>
                  <div className="text-sm text-blue-700">Total Rework Attempts</div>
                </div>
                <div className="bg-gray-50 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-gray-600">
                    {Object.keys(failedPanelsReport.statistics.stationFailures).length}
                  </div>
                  <div className="text-sm text-gray-700">Stations Affected</div>
                </div>
              </div>

              {/* Station Breakdown */}
              {Object.keys(failedPanelsReport.statistics.stationFailures).length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Failures by Station</h4>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(failedPanelsReport.statistics.stationFailures).map(([station, count]) => (
                      <span key={station} className="px-3 py-1 bg-gray-100 rounded-full text-sm">
                        {station}: <strong>{count}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Failed Panels Table */}
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">
                  Failed Panels List ({failedPanelsReport.failedPanels.length})
                </h4>
                {failedPanelsReport.failedPanels.length > 0 ? (
                  <div className="max-h-80 overflow-y-auto border rounded-lg">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-50 sticky top-0">
                        <tr>
                          <th className="text-left p-3 font-medium text-gray-600">Barcode</th>
                          <th className="text-left p-3 font-medium text-gray-600">Station</th>
                          <th className="text-left p-3 font-medium text-gray-600">Line</th>
                          <th className="text-center p-3 font-medium text-gray-600">Rework Count</th>
                          <th className="text-left p-3 font-medium text-gray-600">Reason</th>
                          <th className="text-left p-3 font-medium text-gray-600">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {failedPanelsReport.failedPanels.map((panel) => (
                          <tr key={panel.id} className="hover:bg-gray-50">
                            <td className="p-3 font-mono text-xs">{panel.barcode}</td>
                            <td className="p-3">{panel.current_station_name || 'Unknown'}</td>
                            <td className="p-3">
                              {panel.line_assignment?.replace('LINE_', 'Line ') || '-'}
                            </td>
                            <td className="p-3 text-center">
                              {panel.rework_count > 0 ? (
                                <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-xs font-medium">
                                  {panel.rework_count}
                                </span>
                              ) : (
                                <span className="text-gray-400">0</span>
                              )}
                            </td>
                            <td className="p-3 max-w-xs truncate" title={panel.rework_reason || ''}>
                              {panel.rework_reason || '-'}
                            </td>
                            <td className="p-3 max-w-xs truncate" title={panel.quality_notes || ''}>
                              {panel.quality_notes || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-8 bg-green-50 rounded-lg">
                    <CheckCircleIcon className="h-12 w-12 text-green-500 mx-auto mb-2" />
                    <p className="text-green-700 font-medium">No failed panels for this order!</p>
                    <p className="text-green-600 text-sm">All panels passed inspection.</p>
                  </div>
                )}
              </div>

              {/* Close Button */}
              <div className="pt-4 border-t">
                <Button
                  variant="primary"
                  className="w-full py-3"
                  onClick={() => {
                    setShowFailedPanelsModal(false)
                    setSelectedOrder(null)
                    setFailedPanelsReport(null)
                  }}
                >
                  Close
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              Failed to load data. Please try again.
            </div>
          )}
        </Modal>
      )}
      </div>
    </div>
  )
}

// Create Order Modal Component
interface CreateOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onOrderCreated: () => void
  customers: Customer[]
}

function CreateOrderModal({ isOpen, onClose, onOrderCreated, customers }: CreateOrderModalProps) {
  const [orderNumber, setOrderNumber] = useState('')
  const [panelType, setPanelType] = useState('')
  const [targetQuantity, setTargetQuantity] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [frameType, setFrameType] = useState('SILVER')
  const [backsheetType, setBacksheetType] = useState('TRANSPARENT')
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [availableTemplates, setAvailableTemplates] = useState<any[]>([])
  const [isCreating, setIsCreating] = useState(false)
  
  // Map MO panel types to database panel_type enum values
  const mapPanelTypeToEnum = (moPanelType: string): string | null => {
    // Convert display value to internal if needed
    const internalType = getInternalValue(moPanelType);
    return mapPanelTypeToCanonicalEnum(internalType);
  };
  
  // Load templates when panel type changes
  useEffect(() => {
    if (panelType) {
      loadTemplatesForPanelType(panelType);
    } else {
      setAvailableTemplates([]);
      setSelectedTemplateId('');
    }
  }, [panelType]);
  
  const loadTemplatesForPanelType = async (moPanelType: string) => {
    try {
      // Convert display value to internal format (e.g., "220 M6" -> "220M6")
      const internalPanelType = getInternalValue(moPanelType);
      
      // Get all templates for PANEL_LABEL type
      const allTemplates = await labelPrintingApi.getTemplates({
        label_type: 'PANEL_LABEL',
        is_active: true
      });
      
      // Filter: show templates that match panel type OR universal templates (no panel_type)
      // Templates store panel_type in internal format (e.g., "220M6", "220WT"), not database enum format
      const filtered = allTemplates.filter(t => 
        !t.panel_type || (internalPanelType && t.panel_type === internalPanelType)
      );
      
      setAvailableTemplates(filtered);
      
      // Auto-select if only one template matches
      if (filtered.length === 1) {
        setSelectedTemplateId(String(filtered[0].id));
      } else {
        setSelectedTemplateId('');
      }
    } catch (error) {
      console.error('Failed to load templates', error);
      setAvailableTemplates([]);
    }
  };

  const buildFallbackOrderNumber = () => {
    const now = new Date()
    const year = now.getFullYear()
    const randomSequence = Math.floor(Math.random() * 10000)
    return `MO-${year}-${String(randomSequence).padStart(4, '0')}`
  }

  const fetchNextOrderNumber = useCallback(async () => {
    try {
      const response = await apiClient.getNextManufacturingOrderNumber()
      const nextNumber =
        response?.data?.orderNumber ??
        response?.orderNumber ??
        null

      if (nextNumber) {
        setOrderNumber(nextNumber)
        return
      }
    } catch (error) {
      console.error('⚠️ [CreateOrderModal] Failed to fetch next manufacturing order number:', error)
    }

    setOrderNumber(buildFallbackOrderNumber())
  }, [])

  // Auto-fetch order number when modal opens
  useEffect(() => {
    if (isOpen) {
      void fetchNextOrderNumber()
    }
  }, [isOpen, fetchNextOrderNumber])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    console.log('🚀 [CreateOrderModal] Form submitted')
    const quantity = parseInt(targetQuantity)

    if (!orderNumber || !panelType || isNaN(quantity) || quantity <= 0 || !selectedCustomerId || !frameType || !backsheetType || !selectedTemplateId) {
      console.error('❌ [CreateOrderModal] Validation failed:', { orderNumber, panelType, quantity, selectedCustomerId, frameType, backsheetType, selectedTemplateId })
      alert('Please fill in all required fields correctly. All fields are necessary for correct serial number generation.')
      return
    }

    try {
      setIsCreating(true)
      // Get current year for year_code
      const currentYear = new Date().getFullYear().toString().slice(-2)
      
      const customerId = selectedCustomerId ? parseInt(selectedCustomerId) : null

      console.log('📤 [CreateOrderModal] Sending create request:', {
        order_number: orderNumber,
        panel_type: panelType,
        target_quantity: quantity,
        customer_id: customerId,
        frame_type: frameType,
        backsheet_type: backsheetType,
        year_code: currentYear
      })

      // For 450W panels, determine 450WT vs 450BT based on frame type
      const resolvedPanelType = getInternalValue(panelType, frameType);
      
      const response = await apiClient.createManufacturingOrder({
        order_number: orderNumber,
        panel_type: resolvedPanelType, // Convert display value to internal, considering frame type for 450W
        target_quantity: quantity,
        customer_id: customerId,
        frame_type: frameType,
        backsheet_type: backsheetType,
        year_code: currentYear,
        default_template_id: selectedTemplateId || null,
        status: 'DRAFT'
      })
      
      console.log('✅ [CreateOrderModal] Response received:', response)
      
      if (response.success) {
        console.log('✅ [CreateOrderModal] Creation successful, calling onOrderCreated')
        onOrderCreated()
      } else {
        console.error('❌ [CreateOrderModal] Creation failed:', response)
        alert(`Failed to create manufacturing order: ${response.message || 'Unknown error'}`)
      }
    } catch (error) {
      console.error('❌ [CreateOrderModal] Exception:', error)
      alert('Failed to create manufacturing order')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create Manufacturing Order" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Order Number
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              placeholder="e.g., MO-2024-001"
              required
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                void fetchNextOrderNumber()
              }}
            >
              🔄 Regenerate
            </Button>
          </div>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Panel Type
          </label>
          <select
            value={panelType}
            onChange={(e) => setPanelType(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="">Select Panel Type</option>
            {PANEL_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Target Quantity
          </label>
          <input
            type="number"
            value={targetQuantity}
            onChange={(e) => setTargetQuantity(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            placeholder="e.g., 1000"
            min="1"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Customer *
          </label>
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="">Select Customer</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id.toString()}>
                {customer.displayName}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500 mt-1">
            Customers are managed in the Customer Management page
          </p>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Frame Type
          </label>
          <select
            value={frameType}
            onChange={(e) => setFrameType(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="SILVER">Silver Frame (White)</option>
            <option value="BLACK">Black Frame</option>
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Backsheet Type
          </label>
          <select
            value={backsheetType}
            onChange={(e) => setBacksheetType(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="TRANSPARENT">Transparent (Tedlar)</option>
            <option value="WHITE">White</option>
            <option value="BLACK">Black</option>
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Label Template <span className="text-red-500">*</span>
          </label>
          <select
            value={selectedTemplateId}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            disabled={!panelType}
            required
          >
            <option value="">
              {panelType ? 'Select Template (Required)' : 'Select Panel Type First'}
            </option>
            {availableTemplates.map((template) => (
              <option key={template.id} value={template.id.toString()}>
                {template.name} {template.panel_type ? `(${getDisplayValue(template.panel_type)})` : '(Universal)'}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500 mt-1">
            {panelType 
              ? 'Select a label template to use for all panels in this order. This template will be automatically used when printing labels for panels from this MO.'
              : 'Select a panel type first to see available templates'
            }
          </p>
        </div>
        
        <div className="flex justify-end space-x-3 pt-4">
          <Button
            type="button"
            onClick={onClose}
            variant="secondary"
            disabled={isCreating}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isCreating}
          >
            {isCreating ? 'Creating...' : 'Create Order'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// Edit Order Modal Component
interface EditOrderModalProps {
  isOpen: boolean
  order: ManufacturingOrder
  onClose: () => void
  onOrderUpdated: (updated: ManufacturingOrder) => void
  customers: Customer[]
}

function EditOrderModal({ isOpen, order, onClose, onOrderUpdated, customers }: EditOrderModalProps) {
  // Extract frame and backsheet from panel type if not available
  const extractFrameType = (): string => {
    if (order.frameType) return order.frameType
    // Infer from panel type: 450BT has BLACK frame, others have SILVER
    if (order.panelType === '450BT') return 'BLACK'
    return 'SILVER'
  }
  
  const extractBacksheetType = (): string => {
    if (order.backsheetType) return order.backsheetType
    // Infer from panel type: BT has TRANSPARENT, WT has WHITE
    if (order.panelType === '450BT') return 'TRANSPARENT'
    return 'WHITE'
  }
  
  // Convert internal panel type to display value for the dropdown
  const getDisplayPanelType = (internalType: string): string => {
    return getDisplayValue(internalType) || internalType
  }
  
  const [orderNumber, setOrderNumber] = useState(order.orderNumber)
  const [panelType, setPanelType] = useState(getDisplayPanelType(order.panelType || ''))
  const [targetQuantity, setTargetQuantity] = useState(String(order.targetQuantity))
  const [selectedCustomerId, setSelectedCustomerId] = useState(order.customerId?.toString() || '')
  const [status, setStatus] = useState(order.status)
  const [frameType, setFrameType] = useState(extractFrameType())
  const [backsheetType, setBacksheetType] = useState(extractBacksheetType())
  const [selectedTemplateId, setSelectedTemplateId] = useState(order.defaultTemplateId?.toString() || '')
  const [availableTemplates, setAvailableTemplates] = useState<any[]>([])
  const [isUpdating, setIsUpdating] = useState(false)
  
  // Load templates when panel type or frame type changes
  useEffect(() => {
    if (panelType && isOpen) {
      loadTemplatesForPanelType(panelType, frameType)
    } else if (!panelType) {
      setAvailableTemplates([])
      setSelectedTemplateId('')
    }
  }, [panelType, frameType, isOpen])
  
  const loadTemplatesForPanelType = async (moPanelType: string, currentFrameType?: string) => {
    try {
      const frame = currentFrameType || frameType
      const internalPanelType = getInternalValue(moPanelType, frame)
      
      const allTemplates = await labelPrintingApi.getTemplates({
        label_type: 'PANEL_LABEL',
        is_active: true
      })
      
      const filtered = allTemplates.filter(t => 
        !t.panel_type || (internalPanelType && t.panel_type === internalPanelType)
      )
      
      setAvailableTemplates(filtered)
      
      // If order has a template, try to select it
      if (order.defaultTemplateId) {
        const templateExists = filtered.find(t => t.id === order.defaultTemplateId || String(t.id) === String(order.defaultTemplateId))
        if (templateExists) {
          setSelectedTemplateId(String(templateExists.id))
        } else {
          setSelectedTemplateId('')
        }
      } else if (filtered.length === 1) {
        setSelectedTemplateId(String(filtered[0].id))
      } else {
        setSelectedTemplateId('')
      }
    } catch (error) {
      console.error('Failed to load templates', error)
      setAvailableTemplates([])
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const quantity = parseInt(targetQuantity)

    if (!orderNumber || !panelType || isNaN(quantity) || quantity <= 0 || !selectedCustomerId || !frameType || !backsheetType) {
      alert('Please fill in all required fields correctly. Template selection is optional.')
      return
    }

    try {
      setIsUpdating(true)
      const customerId = parseInt(selectedCustomerId)
      // Convert display value to internal format, considering frame type for 450W
      const resolvedPanelType = getInternalValue(panelType, frameType)
      
      const response = await apiClient.put(`/api/v1/manufacturing-orders/${order.id}`, {
        order_number: orderNumber,
        panel_type: resolvedPanelType,
        target_quantity: quantity,
        customer_id: customerId,
        status: status,
        frame_type: frameType,
        backsheet_type: backsheetType,
        default_template_id: selectedTemplateId || null
      })
      
      if (response.success) {
        console.log('✅ Manufacturing order updated successfully:', response.data)
        console.log('📊 [EditOrderModal] API returned status:', response.data?.status)
        console.log('📊 [EditOrderModal] Form status value:', status)
        
        // Build an updated order object using the latest form values.
        // We prefer response.data if the API returns the updated record,
        // but fall back to our local data shape if not.
        const updatedFromResponse = response.data && typeof response.data === 'object'
          ? {
              id: response.data.id ?? order.id,
              orderNumber: response.data.order_number ?? orderNumber,
              panelType: response.data.panel_type ?? panelType,
              targetQuantity: response.data.target_quantity ?? quantity,
              completedQuantity: response.data.completed_quantity ?? order.completedQuantity,
              status: response.data.status ?? status, // Use API response status if available
              customerId: response.data.customer_id ?? parseInt(selectedCustomerId),
              createdAt: response.data.created_at ?? order.createdAt,
              updatedAt: response.data.updated_at ?? new Date().toISOString()
            }
          : {
              id: order.id,
              orderNumber,
              panelType,
              targetQuantity: quantity,
              completedQuantity: order.completedQuantity,
              status, // Use form status as fallback
              customerId: parseInt(selectedCustomerId),
              createdAt: order.createdAt,
              updatedAt: new Date().toISOString()
            }

        console.log('📦 [EditOrderModal] Calling onOrderUpdated with:', updatedFromResponse)
        onOrderUpdated(updatedFromResponse)
      } else {
        console.error('❌ Update failed:', response)
      }
    } catch (error) {
      console.error('Failed to update manufacturing order:', error)
      alert('Failed to update manufacturing order')
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit Manufacturing Order" size="md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Order Number
          </label>
          <input
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Panel Type
          </label>
          <select
            value={panelType}
            onChange={(e) => setPanelType(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="">Select Panel Type</option>
            {PANEL_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Frame Type
          </label>
          <select
            value={frameType}
            onChange={(e) => setFrameType(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="SILVER">Silver Frame (White)</option>
            <option value="BLACK">Black Frame</option>
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Backsheet Type
          </label>
          <select
            value={backsheetType}
            onChange={(e) => setBacksheetType(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="TRANSPARENT">Transparent (Tedlar)</option>
            <option value="WHITE">White</option>
            <option value="BLACK">Black</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Label Template (Optional)
          </label>
          <select
            value={selectedTemplateId}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            disabled={!panelType}
          >
            <option value="">
              {panelType ? 'Select Template (Optional)' : 'Select Panel Type First'}
            </option>
            {availableTemplates.map((template) => (
              <option key={template.id} value={template.id.toString()}>
                {template.name} {template.panel_type ? `(${getDisplayValue(template.panel_type)})` : '(Universal)'}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500 mt-1">
            {panelType
              ? 'Templates are optional. Select one to use as default for this MO, or leave blank to set templates per panel later.'
              : 'Select a panel type to see available templates'}
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Target Quantity
          </label>
          <input
            type="number"
            value={targetQuantity}
            onChange={(e) => setTargetQuantity(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            min="1"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Customer *
          </label>
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="">Select Customer</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id.toString()}>
                {customer.displayName}
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500 mt-1">
            Customers are managed in the Customer Management page
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            required
          >
            <option value="DRAFT">Draft</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div className="bg-gray-50 p-3 rounded-md">
          <p className="text-sm text-gray-600">
            <strong>Completed Quantity:</strong> {order.completedQuantity} panels
          </p>
        </div>
        
        <div className="flex justify-end space-x-3 pt-4">
          <Button
            type="button"
            onClick={onClose}
            variant="secondary"
            disabled={isUpdating}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isUpdating}
          >
            {isUpdating ? 'Updating...' : 'Update Order'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
