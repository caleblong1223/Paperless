import { useState } from 'react'
import { useNavigate, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import Button from '../components/ui/Button'
import { ShieldCheckIcon, EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline'

export default function AdminLogin() {
  const [formData, setFormData] = useState({
    username: '',
    password: ''
  })
  const [isLoading, setIsLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [showPassword, setShowPassword] = useState(false)

  const { login, isAuthenticated, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  // Redirect if already authenticated
  if (isAuthenticated) {
    // Check if user has admin role
    if (user?.role === 'PRODUCTION_SUPERVISOR' || user?.role === 'QC_MANAGER' || user?.role === 'SYSTEM_ADMIN') {
      const from = location.state?.from?.pathname
      const targetPath = (from && from.startsWith('/admin')) ? from : '/admin'
      return <Navigate to={targetPath} replace />
    } else {
      // Non-admin users cannot access admin login - show error and redirect to station panel
      return (
        <Navigate to="/unauthorized" replace />
      )
    }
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
      console.log('[AdminLogin] Login completed, result:', result);
      
      // Check if user has admin privileges
      const userRole = result?.user?.role
      if (userRole !== 'PRODUCTION_SUPERVISOR' && userRole !== 'QC_MANAGER' && userRole !== 'SYSTEM_ADMIN') {
        setErrors({
          form: 'Access denied. Admin privileges required.'
        })
        return
      }
      
      // Wait a moment for state to update
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Redirect to admin panel
      const from = location.state?.from?.pathname
      const targetPath = (from && from.startsWith('/admin')) ? from : '/admin'
      console.log('[AdminLogin] Redirecting to:', targetPath);
      navigate(targetPath, { replace: true })
    } catch (error: any) {
      console.error('Login error:', error)
      setErrors({
        form: error.message || 'Login failed. Please check your credentials.'
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-700 to-gray-900 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div>
          <div className="flex justify-center">
            <ShieldCheckIcon className="h-16 w-16 text-primary-400" />
          </div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-white">
            Admin Panel Login
          </h2>
          <p className="mt-2 text-center text-sm text-gray-300">
            Management & Supervision Access
          </p>
          <div className="mt-4 text-center">
            <a
              href="/login"
              className="text-sm text-primary-400 hover:text-primary-300"
            >
              Station operator? Click here to login
            </a>
          </div>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {errors.form && (
            <div className="rounded-md bg-red-500 bg-opacity-10 border border-red-400 p-4">
              <p className="text-sm text-red-300">{errors.form}</p>
            </div>
          )}

          <div className="rounded-md shadow-sm space-y-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-gray-200 mb-1">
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
                  errors.username ? 'border-red-400' : 'border-gray-600'
                } bg-gray-800 text-white placeholder-gray-400 rounded-md focus:outline-none focus:ring-primary-500 focus:border-primary-500 focus:z-10 sm:text-sm`}
                placeholder="Enter your admin username"
              />
              {errors.username && (
                <p className="mt-1 text-sm text-red-400">{errors.username}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-200 mb-1">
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
                    errors.password ? 'border-red-400' : 'border-gray-600'
                  } bg-gray-800 text-white placeholder-gray-400 rounded-md focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm`}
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
                <p className="mt-1 text-sm text-red-400">{errors.password}</p>
              )}
            </div>
          </div>

          <div>
            <Button
              type="submit"
              variant="primary"
              className="w-full bg-primary-600 hover:bg-primary-700"
              disabled={isLoading}
            >
              {isLoading ? 'Signing in...' : 'Sign in to Admin Panel'}
            </Button>
          </div>

          <div className="text-center">
            <p className="text-xs text-gray-400">
              Requires supervisor or admin privileges
            </p>
          </div>
        </form>
      </div>
    </div>
  )
}


