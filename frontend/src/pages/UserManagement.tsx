import { useState, useEffect, useCallback } from 'react'
import { 
  UserIcon, 
  PlusIcon, 
  PencilIcon, 
  TrashIcon, 
  MagnifyingGlassIcon,
  CheckCircleIcon,
  XCircleIcon,
  KeyIcon
} from '@heroicons/react/24/outline'
import Button from '../components/ui/Button'
import LoadingSpinner from '../components/ui/LoadingSpinner'

interface User {
  id: string
  username: string
  email: string
  role: 'STATION_INSPECTOR' | 'PRODUCTION_SUPERVISOR' | 'QC_MANAGER' | 'SYSTEM_ADMIN'
  stationAssignments: number[]
  isActive: boolean
  createdAt: string
  lastLogin: string | null
}

interface UserFormData {
  username: string
  email: string
  password?: string
  role: string
  stationAssignments: number[]
  isActive: boolean
}

const ROLES = [
  { value: 'STATION_INSPECTOR', label: 'Station Inspector' },
  { value: 'PRODUCTION_SUPERVISOR', label: 'Production Supervisor' },
  { value: 'QC_MANAGER', label: 'QC Manager' },
  { value: 'SYSTEM_ADMIN', label: 'System Admin' },
]

const STATIONS = [
  { id: 1, name: 'EL/Assembly' },
  { id: 2, name: 'Framing' },
  { id: 3, name: 'Jbox' },
  { id: 4, name: 'Simulation/Testing' },
  { id: 99, name: 'Pallet Management/Pack Out' },
]

export default function UserManagement() {
  const [users, setUsers] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalUsers, setTotalUsers] = useState(0)
  
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  
  const [formData, setFormData] = useState<UserFormData>({
    username: '',
    email: '',
    password: '',
    role: 'STATION_INSPECTOR',
    stationAssignments: [],
    isActive: true
  })

  const fetchUsers = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: '20',
        sortBy: 'created_at',
        sortOrder: 'desc'
      })
      
      if (searchQuery) params.append('search', searchQuery)
      if (roleFilter) params.append('role', roleFilter)
      if (statusFilter) params.append('isActive', statusFilter)
      
      const tokens = localStorage.getItem('auth_tokens')
      const accessToken = tokens ? JSON.parse(tokens).accessToken : ''
      
      const response = await fetch(`/api/v1/auth/users?${params}`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      })
      
      if (!response.ok) throw new Error('Failed to fetch users')
      
      const data = await response.json()
      
      setUsers(data.data.users || [])
      setTotalPages(data.data.pagination?.totalPages || 1)
      setTotalUsers(data.data.pagination?.totalUsers || 0)
    } catch (err: any) {
      setError(err.message || 'Failed to load users')
    } finally {
      setIsLoading(false)
    }
  }, [currentPage, searchQuery, roleFilter, statusFilter])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError(null)
    
    try {
      const tokens = localStorage.getItem('auth_tokens')
      const accessToken = tokens ? JSON.parse(tokens).accessToken : ''
      
      const response = await fetch('/api/v1/auth/users', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: formData.username,
          email: formData.email,
          password: formData.password,
          role: formData.role,
          stationAssignments: formData.stationAssignments
        })
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.message || 'Failed to create user')
      }
      
      setSuccessMessage('User created successfully')
      setShowCreateModal(false)
      resetForm()
      fetchUsers()
      setTimeout(() => setSuccessMessage(null), 3000)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedUser) return
    
    setIsSubmitting(true)
    setError(null)
    
    try {
      const tokens = localStorage.getItem('auth_tokens')
      const accessToken = tokens ? JSON.parse(tokens).accessToken : ''
      
      const response = await fetch(`/api/v1/auth/users/${selectedUser.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: formData.username,
          email: formData.email,
          role: formData.role,
          stationAssignments: formData.stationAssignments,
          isActive: formData.isActive
        })
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.message || 'Failed to update user')
      }
      
      setSuccessMessage('User updated successfully')
      setShowEditModal(false)
      setSelectedUser(null)
      resetForm()
      fetchUsers()
      setTimeout(() => setSuccessMessage(null), 3000)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteUser = async () => {
    if (!selectedUser) return
    
    setIsSubmitting(true)
    setError(null)
    
    try {
      const tokens = localStorage.getItem('auth_tokens')
      const accessToken = tokens ? JSON.parse(tokens).accessToken : ''
      
      const response = await fetch(`/api/v1/auth/users/${selectedUser.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${accessToken}` }
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.message || 'Failed to delete user')
      }
      
      setSuccessMessage('User deleted successfully')
      setShowDeleteModal(false)
      setSelectedUser(null)
      fetchUsers()
      setTimeout(() => setSuccessMessage(null), 3000)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleResetPassword = async (userId: string) => {
    const newPassword = prompt(
      'Enter new password for user:\n\n' +
      'Requirements:\n' +
      '• At least 8 characters\n' +
      '• At least one uppercase letter (A-Z)\n' +
      '• At least one lowercase letter (a-z)\n' +
      '• At least one number (0-9)\n' +
      '• Cannot contain common words (password, admin, etc.)'
    )
    if (!newPassword) return
    
    try {
      const tokens = localStorage.getItem('auth_tokens')
      const accessToken = tokens ? JSON.parse(tokens).accessToken : ''
      
      const response = await fetch(`/api/v1/auth/users/${userId}/reset-password`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ newPassword })
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        // Extract detailed error messages if available
        const errorMessage = errorData.data?.violations 
          ? errorData.data.violations.join('\n')
          : errorData.message || 'Failed to reset password'
        throw new Error(errorMessage)
      }
      
      setSuccessMessage('Password reset successfully')
      setTimeout(() => setSuccessMessage(null), 3000)
    } catch (err: any) {
      setError(err.message)
      setTimeout(() => setError(null), 5000)
    }
  }

  const openCreateModal = () => {
    resetForm()
    setShowCreateModal(true)
  }

  const openEditModal = (user: User) => {
    setSelectedUser(user)
    setFormData({
      username: user.username,
      email: user.email,
      role: user.role,
      stationAssignments: Array.isArray(user.stationAssignments) ? user.stationAssignments : [],
      isActive: user.isActive
    })
    setShowEditModal(true)
  }

  const openDeleteModal = (user: User) => {
    setSelectedUser(user)
    setShowDeleteModal(true)
  }

  const resetForm = () => {
    setFormData({
      username: '',
      email: '',
      password: '',
      role: 'STATION_INSPECTOR',
      stationAssignments: [],
      isActive: true
    })
  }

  const handleStationToggle = (stationId: number) => {
    setFormData(prev => {
      const currentAssignments = Array.isArray(prev.stationAssignments) ? prev.stationAssignments : []
      return {
        ...prev,
        stationAssignments: currentAssignments.includes(stationId)
          ? currentAssignments.filter(id => id !== stationId)
          : [...currentAssignments, stationId]
      }
    })
  }

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'SYSTEM_ADMIN': return 'bg-purple-100 text-purple-800'
      case 'QC_MANAGER': return 'bg-blue-100 text-blue-800'
      case 'PRODUCTION_SUPERVISOR': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getRoleLabel = (role: string) => {
    return ROLES.find(r => r.value === role)?.label || role
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">User Management</h1>
        <p className="mt-2 text-sm text-gray-600">Manage users and assign station access</p>
      </div>

      {successMessage && (
        <div className="mb-4 bg-green-50 border border-green-200 rounded-md p-4">
          <div className="flex">
            <CheckCircleIcon className="h-5 w-5 text-green-400" />
            <p className="ml-3 text-sm text-green-800">{successMessage}</p>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 rounded-md p-4">
          <div className="flex">
            <XCircleIcon className="h-5 w-5 text-red-400" />
            <p className="ml-3 text-sm text-red-800">{error}</p>
          </div>
        </div>
      )}

      <div className="mb-6 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-4 flex-1">
          <div className="relative flex-1 max-w-md">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-4 py-2 w-full border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
          >
            <option value="">All Roles</option>
            {ROLES.map(role => (
              <option key={role.value} value={role.value}>{role.label}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
          >
            <option value="">All Status</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        <Button onClick={openCreateModal} variant="primary">
          <PlusIcon className="h-5 w-5 mr-2" />
          Create User
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      ) : users.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-lg shadow">
          <UserIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">No users found</h3>
          <p className="mt-1 text-sm text-gray-500">Get started by creating a new user.</p>
        </div>
      ) : (
        <div className="bg-white shadow rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">User</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Stations</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Last Login</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <div className="flex-shrink-0 h-10 w-10 bg-primary-100 rounded-full flex items-center justify-center">
                        <UserIcon className="h-6 w-6 text-primary-600" />
                      </div>
                      <div className="ml-4">
                        <div className="text-sm font-medium text-gray-900">{user.username}</div>
                        <div className="text-sm text-gray-500">{user.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getRoleBadgeColor(user.role)}`}>
                      {getRoleLabel(user.role)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {user.role === 'STATION_INSPECTOR' ? (
                      user.stationAssignments && user.stationAssignments.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {user.stationAssignments.map((stationId: number) => {
                            const station = STATIONS.find(s => s.id === stationId);
                            const displayName = station ? station.name : `Station ${stationId}`;
                            return (
                              <span key={stationId} className="inline-flex px-2 py-1 text-xs bg-blue-50 text-blue-700 rounded">
                                {displayName}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-sm text-red-600">No stations assigned</span>
                      )
                    ) : (
                      <span className="text-sm text-gray-500">All stations</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      user.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {user.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {user.lastLogin ? new Date(user.lastLogin).toLocaleDateString() : 'Never'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <div className="flex justify-end gap-2">
                      <button onClick={() => openEditModal(user)} className="text-primary-600 hover:text-primary-900" title="Edit">
                        <PencilIcon className="h-5 w-5" />
                      </button>
                      <button onClick={() => handleResetPassword(user.id)} className="text-yellow-600 hover:text-yellow-900" title="Reset password">
                        <KeyIcon className="h-5 w-5" />
                      </button>
                      <button onClick={() => openDeleteModal(user)} className="text-red-600 hover:text-red-900" title="Delete">
                        <TrashIcon className="h-5 w-5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200">
              <div className="flex-1 flex justify-between">
                <Button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} variant="secondary">
                  Previous
                </Button>
                <span className="text-sm text-gray-700">Page {currentPage} of {totalPages} ({totalUsers} users)</span>
                <Button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} variant="secondary">
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create/Edit Modal */}
      {(showCreateModal || showEditModal) && (
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">
                {showCreateModal ? 'Create New User' : 'Edit User'}
              </h3>
            </div>

            <form onSubmit={showCreateModal ? handleCreateUser : handleUpdateUser} className="px-6 py-4">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Username <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email <span className="text-red-500">*</span></label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
                  />
                </div>

                {showCreateModal && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Password <span className="text-red-500">*</span></label>
                    <input
                      type="password"
                      required
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
                      minLength={8}
                    />
                    <p className="mt-1 text-sm text-gray-500">Minimum 8 characters</p>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Role <span className="text-red-500">*</span></label>
                  <select
                    required
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
                  >
                    {ROLES.map(role => (
                      <option key={role.value} value={role.value}>{role.label}</option>
                    ))}
                  </select>
                </div>

                {formData.role === 'STATION_INSPECTOR' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Station Assignments <span className="text-red-500">*</span></label>
                    <div className="space-y-2 border border-gray-200 rounded-md p-4">
                      {STATIONS.map(station => {
                        const assignments = Array.isArray(formData.stationAssignments) ? formData.stationAssignments : []
                        return (
                          <label key={station.id} className="flex items-center">
                            <input
                              type="checkbox"
                              checked={assignments.includes(station.id)}
                              onChange={() => handleStationToggle(station.id)}
                              className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 rounded"
                            />
                            <span className="ml-3 text-sm text-gray-700">{station.name}</span>
                          </label>
                        )
                      })}
                      {(!Array.isArray(formData.stationAssignments) || formData.stationAssignments.length === 0) && (
                        <p className="text-sm text-red-600">Please select at least one station</p>
                      )}
                    </div>
                  </div>
                )}

                {showEditModal && (
                  <div>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.isActive}
                        onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                        className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 rounded"
                      />
                      <span className="ml-3 text-sm text-gray-700">Active</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <Button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false)
                    setShowEditModal(false)
                    resetForm()
                  }}
                  variant="secondary"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmitting || (formData.role === 'STATION_INSPECTOR' && formData.stationAssignments.length === 0)}
                >
                  {isSubmitting ? 'Saving...' : (showCreateModal ? 'Create User' : 'Update User')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {showDeleteModal && selectedUser && (
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-medium text-gray-900 mb-4">Delete User</h3>
            <p className="text-sm text-gray-600 mb-6">
              Are you sure you want to delete user <strong>{selectedUser.username}</strong>? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <Button onClick={() => { setShowDeleteModal(false); setSelectedUser(null) }} variant="secondary">
                Cancel
              </Button>
              <Button
                onClick={handleDeleteUser}
                variant="primary"
                disabled={isSubmitting}
                className="bg-red-600 hover:bg-red-700"
              >
                {isSubmitting ? 'Deleting...' : 'Delete User'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
