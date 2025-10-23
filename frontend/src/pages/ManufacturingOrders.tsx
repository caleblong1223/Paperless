import { useState, useEffect, useCallback } from 'react'
import { PlusIcon, PencilIcon, TrashIcon, CheckCircleIcon, ClockIcon, QrCodeIcon } from '@heroicons/react/24/outline'
// @ts-ignore - apiClient is a JavaScript file without type declarations
import apiClient from '../services/apiClient'
import Button from '../components/ui/Button'
import Modal from '../components/ui/Modal'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import MOBarcodeManagement from '../components/barcode/MOBarcodeManagement'

interface ManufacturingOrder {
  id: number
  orderNumber: string
  panelType: string
  targetQuantity: number
  completedQuantity: number
  status: string
  createdAt?: string
  updatedAt?: string
}

interface MOStatistics {
  totalOrders: number
  activeOrders: number
  completedOrders: number
  totalTargetQuantity: number
  totalCompletedQuantity: number
}

export default function ManufacturingOrders() {
  const [orders, setOrders] = useState<ManufacturingOrder[]>([])
  const [statistics, setStatistics] = useState<MOStatistics>({
    totalOrders: 0,
    activeOrders: 0,
    completedOrders: 0,
    totalTargetQuantity: 0,
    totalCompletedQuantity: 0
  })
  const [isLoading, setIsLoading] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showBarcodeManagement, setShowBarcodeManagement] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<ManufacturingOrder | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [tableKey, setTableKey] = useState(0)

  // Force re-render when orders change - removed to prevent infinite loop

  // Load manufacturing orders
  const loadOrders = useCallback(async () => {
    try {
      console.log('loadOrders called')
      setIsLoading(true)
      const filters = filterStatus !== 'all' ? { status: filterStatus } : undefined
      const response = await apiClient.getManufacturingOrders(filters)
      
      console.log('loadOrders response:', response)
      
      if (response.success && response.data) {
        const ordersData = response.data.map((order: any) => ({
          id: order.id,
          orderNumber: order.order_number,
          panelType: order.panel_type,
          targetQuantity: order.target_quantity,
          completedQuantity: order.completed_quantity || 0,
          status: order.status,
          createdAt: order.created_at,
          updatedAt: order.updated_at
        }))
        setOrders([...ordersData]) // Force new array reference
        setTableKey(prev => {
          const newKey = prev + 1
          console.log('Setting tableKey to:', newKey)
          return newKey
        }) // Force table re-render with incrementing counter
        
        // Calculate statistics
        const stats = ordersData.reduce((acc: MOStatistics, order: ManufacturingOrder) => {
          acc.totalOrders++
          if (order.status === 'ACTIVE' || order.status === 'DRAFT') acc.activeOrders++
          if (order.status === 'COMPLETED') acc.completedOrders++
          acc.totalTargetQuantity += order.targetQuantity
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
      }
    } catch (error) {
      console.error('Failed to load manufacturing orders:', error)
    } finally {
      setIsLoading(false)
    }
  }, [filterStatus])

  useEffect(() => {
    loadOrders()
  }, [loadOrders])

  const handleCreateOrder = () => {
    setShowCreateModal(true)
  }

  const handleEditOrder = (order: ManufacturingOrder) => {
    setSelectedOrder(order)
    setShowEditModal(true)
  }

  const handleManageBarcodes = (order: ManufacturingOrder) => {
    setSelectedOrder(order)
    setShowBarcodeManagement(true)
  }

  const handleDeleteOrder = async (orderId: number) => {
    if (!confirm('Are you sure you want to delete this manufacturing order?')) {
      return
    }

    try {
      const response = await apiClient.delete(`/api/v1/manufacturing-orders/${orderId}`)
      if (response.success) {
        loadOrders()
      }
    } catch (error) {
      console.error('Failed to delete manufacturing order:', error)
      alert('Failed to delete manufacturing order')
    }
  }

  const getStatusBadge = (status: string) => {
    const statusColors: Record<string, string> = {
      DRAFT: 'bg-gray-100 text-gray-800',
      ACTIVE: 'bg-blue-100 text-blue-800',
      COMPLETED: 'bg-green-100 text-green-800',
      CANCELLED: 'bg-red-100 text-red-800',
      PAUSED: 'bg-yellow-100 text-yellow-800'
    }
    return statusColors[status] || 'bg-gray-100 text-gray-800'
  }

  const getProgressPercentage = (completed: number, target: number) => {
    return target > 0 ? Math.round((completed / target) * 100) : 0
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manufacturing Orders</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage production orders and track progress
          </p>
        </div>
        <Button
          onClick={handleCreateOrder}
          variant="primary"
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          Create Order
        </Button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <ClockIcon className="h-6 w-6 text-gray-400" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Total Orders</dt>
                  <dd className="text-lg font-medium text-gray-900">{statistics.totalOrders}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <ClockIcon className="h-6 w-6 text-blue-400" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Active Orders</dt>
                  <dd className="text-lg font-medium text-gray-900">{statistics.activeOrders}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <CheckCircleIcon className="h-6 w-6 text-green-400" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Completed</dt>
                  <dd className="text-lg font-medium text-gray-900">{statistics.completedOrders}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <CheckCircleIcon className="h-6 w-6 text-primary-400" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Target Panels</dt>
                  <dd className="text-lg font-medium text-gray-900">{statistics.totalTargetQuantity.toLocaleString()}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <CheckCircleIcon className="h-6 w-6 text-green-500" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-gray-500 truncate">Completed Panels</dt>
                  <dd className="text-lg font-medium text-gray-900">{statistics.totalCompletedQuantity.toLocaleString()}</dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white shadow rounded-lg p-4">
        <div className="flex items-center space-x-4">
          <label className="text-sm font-medium text-gray-700">Filter by Status:</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-md border-gray-300 shadow-sm focus:border-primary-500 focus:ring-primary-500"
          >
            <option value="all">All Orders</option>
            <option value="DRAFT">Draft</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white shadow rounded-lg overflow-hidden">
        {isLoading ? (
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
          <table key={tableKey} className="min-w-full divide-y divide-gray-200" data-table-key={tableKey}>
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Order Number
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Panel Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Progress
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Created
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {orders.map((order) => {
                const progress = getProgressPercentage(order.completedQuantity, order.targetQuantity)
                return (
                  <tr key={order.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {order.orderNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.panelType}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex items-center">
                        <div className="flex-1">
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-primary-600 h-2 rounded-full transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                        <span className="ml-2 text-xs font-medium">
                          {order.completedQuantity}/{order.targetQuantity} ({progress}%)
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusBadge(order.status)}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => handleManageBarcodes(order)}
                          className="text-blue-600 hover:text-blue-900"
                          title="Manage barcodes"
                        >
                          <QrCodeIcon className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => handleEditOrder(order)}
                          className="text-primary-600 hover:text-primary-900"
                          title="Edit order"
                        >
                          <PencilIcon className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => handleDeleteOrder(order.id)}
                          className="text-red-600 hover:text-red-900"
                          title="Delete order"
                        >
                          <TrashIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Create Order Modal */}
      {showCreateModal && (
        <CreateOrderModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onOrderCreated={() => {
            setShowCreateModal(false)
            loadOrders()
          }}
        />
      )}

      {/* Edit Order Modal */}
      {showEditModal && selectedOrder && (
        <EditOrderModal
          isOpen={showEditModal}
          order={selectedOrder}
          onClose={() => {
            setShowEditModal(false)
            setSelectedOrder(null)
          }}
          onOrderUpdated={() => {
            setShowEditModal(false)
            setSelectedOrder(null)
            loadOrders()
          }}
        />
      )}

      {/* Barcode Management Modal */}
      {showBarcodeManagement && selectedOrder && (
        <Modal
          isOpen={showBarcodeManagement}
          onClose={() => {
            setShowBarcodeManagement(false)
            setSelectedOrder(null)
          }}
          title={`Barcode Management - ${selectedOrder.orderNumber}`}
          size="xl"
        >
          <MOBarcodeManagement
            moId={selectedOrder.id}
            moOrderNumber={selectedOrder.orderNumber}
            targetQuantity={selectedOrder.targetQuantity}
          />
        </Modal>
      )}
    </div>
  )
}

// Create Order Modal Component
interface CreateOrderModalProps {
  isOpen: boolean
  onClose: () => void
  onOrderCreated: () => void
}

function CreateOrderModal({ isOpen, onClose, onOrderCreated }: CreateOrderModalProps) {
  const [orderNumber, setOrderNumber] = useState('')
  const [panelType, setPanelType] = useState('')
  const [targetQuantity, setTargetQuantity] = useState('')
  const [frameType, setFrameType] = useState('SILVER')
  const [backsheetType, setBacksheetType] = useState('TRANSPARENT')
  const [isCreating, setIsCreating] = useState(false)

  // Auto-generate order number when modal opens
  useEffect(() => {
    if (isOpen) {
      const now = new Date()
      const year = now.getFullYear()
      const month = String(now.getMonth() + 1).padStart(2, '0')
      const day = String(now.getDate()).padStart(2, '0')
      const time = String(now.getTime()).slice(-6)
      setOrderNumber(`MO-${year}${month}${day}-${time}`)
    }
  }, [isOpen])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const quantity = parseInt(targetQuantity)
    
    if (!orderNumber || !panelType || isNaN(quantity) || quantity <= 0) {
      alert('Please fill in all fields correctly')
      return
    }

    try {
      setIsCreating(true)
      // Get current year for year_code
      const currentYear = new Date().getFullYear().toString().slice(-2)
      
      const response = await apiClient.createManufacturingOrder({
        order_number: orderNumber,
        panel_type: panelType,
        target_quantity: quantity,
        frame_type: frameType,
        backsheet_type: backsheetType,
        year_code: currentYear,
        status: 'DRAFT'
      })
      
      if (response.success) {
        onOrderCreated()
      }
    } catch (error) {
      console.error('Failed to create manufacturing order:', error)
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
                const now = new Date()
                const year = now.getFullYear()
                const month = String(now.getMonth() + 1).padStart(2, '0')
                const day = String(now.getDate()).padStart(2, '0')
                const time = String(now.getTime()).slice(-6)
                setOrderNumber(`MO-${year}${month}${day}-${time}`)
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
            <option value="TYPE_36">36-cell (300W)</option>
            <option value="TYPE_40">40-cell (320W)</option>
            <option value="TYPE_60">60-cell (350W)</option>
            <option value="TYPE_72">72-cell (400W)</option>
            <option value="TYPE_144">144-cell (500W)</option>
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
  onOrderUpdated: () => void
}

function EditOrderModal({ isOpen, order, onClose, onOrderUpdated }: EditOrderModalProps) {
  const [orderNumber, setOrderNumber] = useState(order.orderNumber)
  const [panelType, setPanelType] = useState(order.panelType)
  const [targetQuantity, setTargetQuantity] = useState(String(order.targetQuantity))
  const [status, setStatus] = useState(order.status)
  const [isUpdating, setIsUpdating] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const quantity = parseInt(targetQuantity)
    
    if (!orderNumber || !panelType || isNaN(quantity) || quantity <= 0) {
      alert('Please fill in all fields correctly')
      return
    }

    try {
      setIsUpdating(true)
      const response = await apiClient.put(`/api/v1/manufacturing-orders/${order.id}`, {
        order_number: orderNumber,
        panel_type: panelType,
        target_quantity: quantity,
        status: status
      })
      
      if (response.success) {
        onOrderUpdated()
      } else {
        console.error('Update failed:', response)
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
            <option value="TYPE_36">36-cell (300W)</option>
            <option value="TYPE_40">40-cell (320W)</option>
            <option value="TYPE_60">60-cell (350W)</option>
            <option value="TYPE_72">72-cell (400W)</option>
            <option value="TYPE_144">144-cell (500W)</option>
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
            min="1"
            required
          />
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

