import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { useEffect, useState, Suspense, lazy } from 'react'
import Layout from './components/Layout'
import OfflineIndicator from './components/OfflineIndicator'
import PWAInstallPrompt from './components/PWAInstallPrompt'
import LoadingSpinner from './components/ui/LoadingSpinner'
import { AuthProvider } from './contexts/AuthContext'
import { HighContrastProvider } from './contexts/HighContrastContext';
import { SessionProvider } from './hooks/useSession';
import { NotificationsProvider } from './hooks/useNotifications';
import HighContrastToggle from './components/ui/HighContrastToggle';

// Lazy load page components for code splitting
const Dashboard = lazy(() => import('./pages/Dashboard'))
const PanelScan = lazy(() => import('./pages/PanelScan'))
const Inspections = lazy(() => import('./pages/Inspections'))
const Settings = lazy(() => import('./pages/Settings'))
const Station = lazy(() => import('./pages/Station'))
const StationOne = lazy(() => import('./pages/StationOne'))
const Station2 = lazy(() => import('./pages/Station2'))
const Station3 = lazy(() => import('./pages/Station3'))
const Station4 = lazy(() => import('./pages/Station4'))
const PalletManagement = lazy(() => import('./pages/PalletManagement'))
const ManualSyncConsole = lazy(() => import('./pages/ManualSyncConsole'))
const AuthStatus = lazy(() => import('./components/auth/AuthStatus'))
const LoginForm = lazy(() => import('./components/auth/LoginForm'))
const AuthDemo = lazy(() => import('./pages/AuthDemo'))
const Unauthorized = lazy(() => import('./pages/Unauthorized'))
const PerformanceMonitoringDashboard = lazy(() => import('./components/PerformanceMonitoringDashboard'))
const Security = lazy(() => import('./pages/Security'))
const ProtectedRoute = lazy(() => import('./components/auth/ProtectedRoute'))

// Loading component for Suspense fallback
const PageLoading = () => (
  <div className="flex items-center justify-center min-h-screen">
    <LoadingSpinner size="lg" />
  </div>
)

function App() {
  const [isOnline, setIsOnline] = useState(navigator.onLine)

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

  return (
    <AuthProvider>
      <HighContrastProvider>
      <NotificationsProvider>
      <SessionProvider>
      <Router>
        <div className="min-h-screen bg-gray-50">
          <div className="flex items-center justify-between px-4 pt-2">
            <OfflineIndicator isOnline={isOnline} />
            <HighContrastToggle />
          </div>
          <PWAInstallPrompt />
          <Layout>
            <Suspense fallback={<PageLoading />}>
              <Routes>
                <Route 
                  path="/" 
                  element={
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/dashboard" 
                  element={
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/scan" 
                  element={
                    <ProtectedRoute requiredPermission="scan_panels">
                      <PanelScan />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/inspections" 
                  element={
                    <ProtectedRoute requiredPermission="record_inspections">
                      <Inspections />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/settings" 
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR">
                      <Settings />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/station/:stationId" 
                  element={
                    <ProtectedRoute requiredPermission="scan_panels">
                      <Station />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/station-1" 
                  element={
                    <ProtectedRoute requiredPermission="scan_panels">
                      <StationOne />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/station-2" 
                  element={
                    <ProtectedRoute requiredPermission="scan_panels">
                      <Station2 />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/station-3" 
                  element={
                    <ProtectedRoute requiredPermission="scan_panels">
                      <Station3 />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/station-4" 
                  element={
                    <ProtectedRoute requiredPermission="scan_panels">
                      <Station4 />
                    </ProtectedRoute>
                  } 
                />
                <Route path="/auth-status" element={<AuthStatus />} />
                <Route path="/login" element={<LoginForm />} />
                <Route 
                  path="/auth-demo" 
                  element={
                    <ProtectedRoute>
                      <AuthDemo />
                    </ProtectedRoute>
                  } 
                />
                <Route path="/unauthorized" element={<Unauthorized />} />
                <Route 
                  path="/performance" 
                  element={
                    <ProtectedRoute requiredRole="SYSTEM_ADMIN">
                      <PerformanceMonitoringDashboard />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/manual-sync" 
                  element={
                    <ProtectedRoute>
                      <ManualSyncConsole />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/pallet-management" 
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR">
                      <PalletManagement />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/security"
                  element={
                    <ProtectedRoute requiredRole="SYSTEM_ADMIN">
                      <Security />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </Suspense>
          </Layout>
        </div>
      </Router>
      </SessionProvider>
      </NotificationsProvider>
      </HighContrastProvider>
    </AuthProvider>
  )
}

export default App
