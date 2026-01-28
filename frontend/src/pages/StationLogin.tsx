import React, { useState, useEffect } from 'react'
import { useNavigate, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import Button from '../components/ui/Button'
import { QrCodeIcon, EyeIcon, EyeSlashIcon, WifiIcon, NoSymbolIcon } from '@heroicons/react/24/outline'

export default function StationLogin() {
  const [formData, setFormData] = useState({
    username: '',
    password: ''
  })
  const [isLoading, setIsLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [showPassword, setShowPassword] = useState(false)
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  
  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const { login, isAuthenticated, user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  // Redirect if already authenticated with appropriate role
  if (isAuthenticated && user) {
    // If user is admin trying to access station login, warn them
    if (user.role === 'PRODUCTION_SUPERVISOR' || user.role === 'QC_MANAGER' || user.role === 'SYSTEM_ADMIN') {
      // Admin users should use admin panel, not station panel
      return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 to-primary-100 py-12 px-4 sm:px-6 lg:px-8">
          <div className="max-w-md w-full space-y-4">
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
              <h3 className="text-lg font-semibold text-yellow-800 mb-2">Already Logged In</h3>
              <p className="text-sm text-yellow-700 mb-4">
                You are currently logged in as <strong>{user.username}</strong> with <strong>{user.role}</strong> role.
              </p>
              <p className="text-sm text-yellow-700 mb-4">
                Admin users should access the Admin Panel instead of the Station Panel.
              </p>
              <div className="space-y-2">
                <button
                  onClick={() => navigate('/admin/dashboard')}
                  className="w-full px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700"
                >
                  Go to Admin Panel
                </button>
                <button
                  onClick={async () => {
                    await logout();
                    window.location.reload();
                  }}
                  className="w-full px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
                >
                  Logout and Login as Station User
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    
    // Station users can proceed to station panel
    const from = location.state?.from?.pathname
    const targetPath = (from && from.startsWith('/station')) ? from : '/station-1'
    return <Navigate to={targetPath} replace />
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
    
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }))
    }
  }

  const validateForm = () => {
    const newErrors: Record<string, string> = {}

    if (!formData.username.trim()) {
      newErrors.username = 'Username is required'
    }

    if (!formData.password) {
      newErrors.password = 'Password is required'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!validateForm()) {
      return
    }

    setIsLoading(true)
    setErrors({})

    try {
      const result = await login(formData.username, formData.password)
      console.log('[StationLogin] Login completed, result:', result);
      
      // Wait a moment for state to update
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Redirect to station panel
      const from = location.state?.from?.pathname
      const targetPath = (from && from.startsWith('/station')) ? from : '/station-1'
      console.log('[StationLogin] Redirecting to:', targetPath);
      navigate(targetPath, { replace: true })
    } catch (error: any) {
      console.error('[StationLogin] Login error:', error)
      setErrors({
        form: error.message || 'Login failed. Please check your credentials.'
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-50 to-primary-100 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        {/* Offline Warning */}
        {!isOnline && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
            <div className="flex items-start space-x-3">
              <NoSymbolIcon className="h-5 w-5 text-red-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <h4 className="text-sm font-medium text-red-800">Network Unavailable</h4>
                <p className="text-sm text-red-700 mt-1">
                  Login requires a network connection. Please ensure you're connected to the internet and try again.
                </p>
                <p className="text-xs text-red-600 mt-2">
                  <strong>Note:</strong> If you were already logged in, you can continue working offline. Please login while online at the start of your shift.
                </p>
              </div>
            </div>
          </div>
        )}
        
        <div>
          <div className="flex justify-center">
            <QrCodeIcon className="h-16 w-16 text-primary-600" />
          </div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Station Panel Login
          </h2>
          <p className="mt-2 text-center text-sm text-gray-600">
            Production Floor Access
          </p>
          <div className="mt-4 text-center">
            <a
              href="/admin/login"
              className="text-sm text-primary-600 hover:text-primary-500"
            >
              Admin? Click here to login
            </a>
          </div>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {errors.form && (
            <div className="rounded-md bg-red-50 p-4">
              <p className="text-sm text-red-800">{errors.form}</p>
            </div>
          )}

          <div className="rounded-md shadow-sm space-y-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-gray-700 mb-1">
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={formData.username}
                onChange={handleInputChange}
                className={`appearance-none relative block w-full px-3 py-2 border ${
                  errors.username ? 'border-red-300' : 'border-gray-300'
                } placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-primary-500 focus:border-primary-500 focus:z-10 sm:text-sm`}
                placeholder="Enter your username"
              />
              {errors.username && (
                <p className="mt-1 text-sm text-red-600">{errors.username}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={formData.password}
                  onChange={handleInputChange}
                  className={`appearance-none relative block w-full px-3 py-2 border ${
                    errors.password ? 'border-red-300' : 'border-gray-300'
                  } placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm`}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center"
                >
                  {showPassword ? (
                    <EyeSlashIcon className="h-5 w-5 text-gray-400" />
                  ) : (
                    <EyeIcon className="h-5 w-5 text-gray-400" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-sm text-red-600">{errors.password}</p>
              )}
            </div>

          </div>

          <div>
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={isLoading || !isOnline}
            >
              {isLoading ? 'Signing in...' : !isOnline ? 'Login (Offline)' : 'Sign in to Station Panel'}
            </Button>
            {!isOnline && (
              <p className="text-xs text-center text-gray-500 mt-2">
                Login disabled while offline. Please connect to the network first.
              </p>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}


