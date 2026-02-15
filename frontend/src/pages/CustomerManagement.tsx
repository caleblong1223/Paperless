import { useState, useEffect, useCallback } from 'react'
import {
  UserGroupIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  XCircleIcon,
  BuildingOfficeIcon,
  EyeIcon
} from '@heroicons/react/24/outline'
import Button from '../components/ui/Button'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import Modal from '../components/ui/Modal'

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

const readErrorBody = async (response: Response): Promise<unknown> => {
  try {
    const text = await response.text()
    if (!text.trim()) return null
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  } catch {
    return null
  }
}

interface Customer {
  id: number
  name: string
  business: string | null
  address: string | null
  city: string | null
  state: string | null
  zip_code: string | null
  created_at: string
  updated_at: string
  displayName: string
}

interface CustomerFormData {
  name: string
  business: string
  address: string
  city: string
  state: string
  zipCode: string
}

interface OrderHistory {
  customer: Customer
  orders: Array<{
    id: number
    order_number: string
    panel_type: string
    target_quantity: number
    completed_quantity: number
    status: string
    created_at: string
  }>
  statistics: {
    orderCount: number
    totalPanels: number
  }
}

const US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'
]

export default function CustomerManagement() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [filteredCustomers, setFilteredCustomers] = useState<Customer[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showOrderHistoryModal, setShowOrderHistoryModal] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [orderHistory, setOrderHistory] = useState<OrderHistory | null>(null)
  const [isLoadingOrderHistory, setIsLoadingOrderHistory] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Form state
  const [formData, setFormData] = useState<CustomerFormData>({
    name: '',
    business: '',
    address: '',
    city: '',
    state: '',
    zipCode: ''
  })

  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  // Fetch customers
  const fetchCustomers = useCallback(async () => {
    try {
      setIsLoading(true)
      const token = getAccessToken()
      const response = await fetch('/api/v1/customers', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const body = await readErrorBody(response)
        throw new Error(
          `HTTP error! status: ${response.status}${body ? ` – ${typeof body === 'string' ? body : JSON.stringify(body)}` : ''}`
        )
      }

      const data = await response.json()
      if (data.success) {
        setCustomers(data.data)
        setFilteredCustomers(data.data)
      }
    } catch (error) {
      console.error('Failed to fetch customers:', error)
    } finally {
      setIsLoading(false)
    }
  }, [])

  // Filter customers based on search term
  useEffect(() => {
    if (searchTerm.trim() === '') {
      setFilteredCustomers(customers)
    } else {
      const filtered = customers.filter(customer =>
        customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (customer.business && customer.business.toLowerCase().includes(searchTerm.toLowerCase())) ||
        customer.displayName.toLowerCase().includes(searchTerm.toLowerCase())
      )
      setFilteredCustomers(filtered)
    }
  }, [customers, searchTerm])

  // Load customers on component mount
  useEffect(() => {
    void fetchCustomers()
  }, [fetchCustomers])

  // Reset form
  const resetForm = () => {
    setFormData({
      name: '',
      business: '',
      address: '',
      city: '',
      state: '',
      zipCode: ''
    })
    setFormErrors({})
  }

  // Validate form
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {}

    if (!formData.name.trim()) {
      errors.name = 'Customer name is required'
    }

    if (formData.business && formData.business.trim().length > 255) {
      errors.business = 'Business name must be less than 255 characters'
    }

    if (formData.city && formData.city.trim().length > 100) {
      errors.city = 'City must be less than 100 characters'
    }

    if (formData.state && !US_STATES.includes(formData.state)) {
      errors.state = 'Please select a valid state'
    }

    if (formData.zipCode && !/^\d{5}(-\d{4})?$/.test(formData.zipCode)) {
      errors.zipCode = 'Please enter a valid ZIP code (e.g., 12345 or 12345-6789)'
    }

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    try {
      setIsSubmitting(true)
      const token = getAccessToken()

      const url = selectedCustomer
        ? `/api/v1/customers/${selectedCustomer.id}`
        : '/api/v1/customers'

      const method = selectedCustomer ? 'PUT' : 'POST'

      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: formData.name.trim(),
          business: formData.business.trim() || undefined,
          address: formData.address?.trim() || undefined,
          city: formData.city?.trim() || undefined,
          state: formData.state || undefined,
          zipCode: formData.zipCode?.trim() || undefined
        })
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
      }

      await fetchCustomers()
      setShowCreateModal(false)
      setShowEditModal(false)
      resetForm()
      setSelectedCustomer(null)
    } catch (error) {
      console.error('Failed to save customer:', error)
      alert(`Failed to save customer: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle delete
  const handleDelete = async () => {
    if (!selectedCustomer) return

    try {
      setIsSubmitting(true)
      const token = getAccessToken()

      const response = await fetch(`/api/v1/customers/${selectedCustomer.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
      }

      await fetchCustomers()
      setShowDeleteModal(false)
      setSelectedCustomer(null)
    } catch (error) {
      console.error('Failed to delete customer:', error)
      alert(`Failed to delete customer: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle view order history
  const handleViewOrderHistory = async (customer: Customer) => {
    try {
      setIsLoadingOrderHistory(true)
      setSelectedCustomer(customer)
      const token = getAccessToken()

      const response = await fetch(`/api/v1/customers/${customer.id}/orders`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const data = await response.json()
      if (data.success) {
        setOrderHistory(data.data)
        setShowOrderHistoryModal(true)
      }
    } catch (error) {
      console.error('Failed to fetch order history:', error)
      alert(`Failed to load order history: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsLoadingOrderHistory(false)
    }
  }

  // Handle edit
  const handleEdit = (customer: Customer) => {
    setSelectedCustomer(customer)
    setFormData({
      name: customer.name,
      business: customer.business || '',
      address: customer.address || '',
      city: customer.city || '',
      state: customer.state || '',
      zipCode: customer.zip_code || ''
    })
    setShowEditModal(true)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <UserGroupIcon className="h-8 w-8 text-primary-600" />
              Customer Management
            </h1>
            <p className="mt-2 text-gray-600">
              Manage customer information and view order history
            </p>
          </div>
          <Button
            onClick={() => {
              resetForm()
              setSelectedCustomer(null)
              setShowCreateModal(true)
            }}
            className="flex items-center gap-2"
          >
            <PlusIcon className="h-5 w-5" />
            Add Customer
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative">
          <MagnifyingGlassIcon className="h-5 w-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search customers by name or business..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
      </div>

      {/* Customer Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredCustomers.map((customer) => (
          <div key={customer.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 flex flex-col min-h-[340px]">
            <div className="flex items-start justify-between mb-4">
              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-semibold text-gray-900">
                  {customer.displayName}
                </h3>
              </div>
            </div>

            <div className="text-sm text-gray-600 mb-4">
              {customer.address && <div className="truncate">{customer.address}</div>}
              {(customer.city || customer.state || customer.zip_code) && (
                <div className="truncate">
                  {[customer.city, customer.state, customer.zip_code].filter(Boolean).join(', ')}
                </div>
              )}
              {(!customer.address && !customer.city && !customer.state && !customer.zip_code) && (
                <div className="text-gray-400 italic">No address provided</div>
              )}
            </div>

            {/* Spacer to push buttons to bottom */}
            <div className="flex-1"></div>

            <div className="pt-4 border-t border-gray-200 mt-auto">
              <div className="flex items-center justify-between mb-3">
                <div className="text-xs text-gray-500">
                  Created: {new Date(customer.created_at).toLocaleDateString()}
                </div>
              </div>
              <div className="flex flex-col md:flex-row gap-2 min-w-0">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleViewOrderHistory(customer)}
                  disabled={isLoadingOrderHistory}
                  className="flex md:inline-flex w-full md:w-auto min-w-0 flex-shrink items-center justify-center gap-1 px-2 py-1.5 md:px-3 md:py-1.5 text-xs md:text-sm"
                >
                  <EyeIcon className="h-3 w-3 md:h-4 md:w-4 flex-shrink-0" />
                  <span className="truncate">Orders</span>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleEdit(customer)}
                  className="flex md:inline-flex w-full md:w-auto min-w-0 flex-shrink items-center justify-center gap-1 px-2 py-1.5 md:px-3 md:py-1.5 text-xs md:text-sm"
                >
                  <PencilIcon className="h-3 w-3 md:h-4 md:w-4 flex-shrink-0" />
                  <span className="truncate">Edit</span>
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    setSelectedCustomer(customer)
                    setShowDeleteModal(true)
                  }}
                  className="flex md:inline-flex w-full md:w-auto min-w-0 flex-shrink items-center justify-center gap-1 px-2 py-1.5 md:px-3 md:py-1.5 text-xs md:text-sm"
                >
                  <TrashIcon className="h-3 w-3 md:h-4 md:w-4 flex-shrink-0" />
                  <span className="truncate">Delete</span>
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredCustomers.length === 0 && (
        <div className="text-center py-12">
          <UserGroupIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">No customers found</h3>
          <p className="text-gray-600">
            {searchTerm ? 'Try adjusting your search terms.' : 'Get started by adding your first customer.'}
          </p>
        </div>
      )}

      {/* Create Customer Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false)
          resetForm()
        }}
        title="Add New Customer"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.name ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="Customer's personal or contact name"
                required
              />
              {formErrors.name && (
                <p className="text-red-600 text-sm mt-1">{formErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Business
              </label>
              <input
                type="text"
                value={formData.business}
                onChange={(e) => setFormData(prev => ({ ...prev, business: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.business ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="Company or business name"
              />
              {formErrors.business && (
                <p className="text-red-600 text-sm mt-1">{formErrors.business}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Address
            </label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              placeholder="Street address"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                City
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData(prev => ({ ...prev, city: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.city ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="City name"
              />
              {formErrors.city && (
                <p className="text-red-600 text-sm mt-1">{formErrors.city}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                State
              </label>
              <select
                value={formData.state}
                onChange={(e) => setFormData(prev => ({ ...prev, state: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.state ? 'border-red-500' : 'border-gray-300'
                }`}
              >
                <option value="">Select State</option>
                {US_STATES.map(state => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
              {formErrors.state && (
                <p className="text-red-600 text-sm mt-1">{formErrors.state}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                ZIP Code
              </label>
              <input
                type="text"
                value={formData.zipCode}
                onChange={(e) => setFormData(prev => ({ ...prev, zipCode: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.zipCode ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="12345"
              />
              {formErrors.zipCode && (
                <p className="text-red-600 text-sm mt-1">{formErrors.zipCode}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              type="button"
              onClick={() => {
                setShowCreateModal(false)
                resetForm()
              }}
              variant="secondary"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2"
            >
              {isSubmitting ? <LoadingSpinner size="sm" /> : <PlusIcon className="h-4 w-4" />}
              Add Customer
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Customer Modal */}
      <Modal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false)
          resetForm()
          setSelectedCustomer(null)
        }}
        title="Edit Customer"
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.name ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="Customer's personal or contact name"
                required
              />
              {formErrors.name && (
                <p className="text-red-600 text-sm mt-1">{formErrors.name}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Business
              </label>
              <input
                type="text"
                value={formData.business}
                onChange={(e) => setFormData(prev => ({ ...prev, business: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.business ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="Company or business name"
              />
              {formErrors.business && (
                <p className="text-red-600 text-sm mt-1">{formErrors.business}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Address
            </label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              placeholder="Street address"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                City
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData(prev => ({ ...prev, city: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.city ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="City name"
              />
              {formErrors.city && (
                <p className="text-red-600 text-sm mt-1">{formErrors.city}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                State
              </label>
              <select
                value={formData.state}
                onChange={(e) => setFormData(prev => ({ ...prev, state: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.state ? 'border-red-500' : 'border-gray-300'
                }`}
              >
                <option value="">Select State</option>
                {US_STATES.map(state => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
              {formErrors.state && (
                <p className="text-red-600 text-sm mt-1">{formErrors.state}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                ZIP Code
              </label>
              <input
                type="text"
                value={formData.zipCode}
                onChange={(e) => setFormData(prev => ({ ...prev, zipCode: e.target.value }))}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                  formErrors.zipCode ? 'border-red-500' : 'border-gray-300'
                }`}
                placeholder="12345"
              />
              {formErrors.zipCode && (
                <p className="text-red-600 text-sm mt-1">{formErrors.zipCode}</p>
              )}
            </div>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              type="button"
              onClick={() => {
                setShowEditModal(false)
                resetForm()
                setSelectedCustomer(null)
              }}
              variant="secondary"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2"
            >
              {isSubmitting ? <LoadingSpinner size="sm" /> : <CheckCircleIcon className="h-4 w-4" />}
              Update Customer
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false)
          setSelectedCustomer(null)
        }}
        title="Delete Customer"
        size="md"
      >
        <div className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex-shrink-0">
              <XCircleIcon className="h-6 w-6 text-red-600" />
            </div>
            <div>
              <h3 className="text-lg font-medium text-gray-900">
                Delete Customer
              </h3>
              <p className="text-sm text-gray-600 mt-1">
                Are you sure you want to delete <strong>{selectedCustomer?.displayName}</strong>?
                This action cannot be undone.
              </p>
            </div>
          </div>

          <div className="flex justify-end space-x-3">
            <Button
              onClick={() => {
                setShowDeleteModal(false)
                setSelectedCustomer(null)
              }}
              variant="secondary"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              variant="danger"
              disabled={isSubmitting}
              className="flex items-center gap-2"
            >
              {isSubmitting ? <LoadingSpinner size="sm" /> : <TrashIcon className="h-4 w-4" />}
              Delete Customer
            </Button>
          </div>
        </div>
      </Modal>

      {/* Order History Modal */}
      <Modal
        isOpen={showOrderHistoryModal}
        onClose={() => {
          setShowOrderHistoryModal(false)
          setOrderHistory(null)
          setSelectedCustomer(null)
        }}
        title={`Order History - ${selectedCustomer?.displayName}`}
        size="xl"
      >
        {isLoadingOrderHistory ? (
          <div className="flex items-center justify-center py-12">
            <LoadingSpinner size="lg" />
          </div>
        ) : orderHistory ? (
          <div className="space-y-6">
            {/* Customer Info */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <h4 className="font-medium text-gray-900 mb-2">Customer Information</h4>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium">Name:</span> {orderHistory.customer.name}
                </div>
                {orderHistory.customer.business && (
                  <div>
                    <span className="font-medium">Business:</span> {orderHistory.customer.business}
                  </div>
                )}
                {orderHistory.customer.address && (
                  <div className="col-span-2">
                    <span className="font-medium">Address:</span> {orderHistory.customer.address}
                  </div>
                )}
                {(orderHistory.customer.city || orderHistory.customer.state || orderHistory.customer.zip_code) && (
                  <div className="col-span-2">
                    <span className="font-medium">Location:</span>{' '}
                    {[orderHistory.customer.city, orderHistory.customer.state, orderHistory.customer.zip_code].filter(Boolean).join(', ')}
                  </div>
                )}
              </div>
            </div>

            {/* Statistics */}
            <div className="bg-blue-50 p-4 rounded-lg">
              <h4 className="font-medium text-gray-900 mb-2">Order Statistics</h4>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium">Total Orders:</span> {orderHistory.statistics.orderCount}
                </div>
                <div>
                  <span className="font-medium">Total Panels:</span> {orderHistory.statistics.totalPanels.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Orders Table */}
            <div>
              <h4 className="font-medium text-gray-900 mb-3">Manufacturing Orders</h4>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Order Number
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Panel Type
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Quantity
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Created
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {orderHistory.orders.map((order) => (
                      <tr key={order.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {order.order_number}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {order.panel_type}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {order.target_quantity.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            order.status === 'COMPLETED' ? 'bg-green-100 text-green-800' :
                            order.status === 'IN_PROGRESS' ? 'bg-blue-100 text-blue-800' :
                            order.status === 'DRAFT' ? 'bg-gray-100 text-gray-800' :
                            'bg-yellow-100 text-yellow-800'
                          }`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {new Date(order.created_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {orderHistory.orders.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  No manufacturing orders found for this customer.
                </div>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
