import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState, Suspense, lazy } from 'react'
import Layout from './components/Layout'
import OfflineIndicator from './components/OfflineIndicator'
import PWAInstallPrompt from './components/PWAInstallPrompt'
import LoadingSpinner from './components/ui/LoadingSpinner'
import { AuthProvider } from './contexts/AuthContext'
import { HighContrastProvider } from './contexts/HighContrastContext';
import { SessionProvider } from './hooks/useSession';
import { NotificationsProvider } from './hooks/useNotifications';
import { ToastProvider } from './components/ui/ToastProvider';

// Lazy load page components for code splitting
// Station Panel Pages
const StationOne = lazy(() => import('./pages/StationOne'))
const Station2 = lazy(() => import('./pages/Station2'))
const Station3 = lazy(() => import('./pages/Station3'))
const Station4 = lazy(() => import('./pages/Station4'))
const Station = lazy(() => import('./pages/Station'))
const PanelScan = lazy(() => import('./pages/PanelScan'))
const ReworkStation = lazy(() => import('./pages/ReworkStation'))
const PalletManager = lazy(() => import('./pages/PalletManager'))

// Admin Panel Pages
const Dashboard = lazy(() => import('./pages/Dashboard'))
const ReworkDashboard = lazy(() => import('./pages/ReworkDashboard'))
const FinalizedPanels = lazy(() => import('./pages/FinalizedPanels'))
const ManufacturingOrders = lazy(() => import('./pages/ManufacturingOrders'))
const CustomerManagement = lazy(() => import('./pages/CustomerManagement'))
const PalletManagement = lazy(() => import('./pages/PalletManagement'))
const Inspections = lazy(() => import('./pages/Inspections'))
const Settings = lazy(() => import('./pages/Settings'))
const PrintSettings = lazy(() => import('./pages/PrintSettings'))
const ManualSyncConsole = lazy(() => import('./pages/ManualSyncConsole'))
const PerformanceMonitoringDashboard = lazy(() => import('./components/PerformanceMonitoringDashboard'))
const Security = lazy(() => import('./pages/Security'))
const UserManagement = lazy(() => import('./pages/UserManagement'))
const BarcodeAuditLog = lazy(() => import('./pages/BarcodeAuditLog'))
const LabelPrinting = lazy(() => import('./pages/LabelPrinting'))
const ExportScheduleManager = lazy(() => import('./pages/ExportScheduleManager'))
const DataImportWizard = lazy(() => import('./pages/DataImportWizard'))

// Auth Pages
const AuthStatus = lazy(() => import('./components/auth/AuthStatus'))
const StationLogin = lazy(() => import('./pages/StationLogin'))
const AdminLogin = lazy(() => import('./pages/AdminLogin'))
const AuthDemo = lazy(() => import('./pages/AuthDemo'))
const Unauthorized = lazy(() => import('./pages/Unauthorized'))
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
      <ToastProvider>
      <Router>
        <div className="min-h-screen bg-gray-50">
          <div className="flex items-center justify-between px-4 pt-2">
            <OfflineIndicator isOnline={isOnline} />
          </div>
          <PWAInstallPrompt />
          <Layout>
            <Suspense fallback={<PageLoading />}>
              <Routes>
                <Route 
                  path="/" 
                  element={
                    <ProtectedRoute requiredPermission="scan_panels">
                      <StationOne />
                    </ProtectedRoute>
                  } 
                />

                {/* Station Panel Routes */}
                <Route 
                  path="/station-1" 
                  element={
                    <ProtectedRoute requiredStationAccess={1}>
                      <StationOne />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/station-2" 
                  element={
                    <ProtectedRoute requiredStationAccess={2}>
                      <Station2 />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/station-3" 
                  element={
                    <ProtectedRoute requiredStationAccess={3}>
                      <Station3 />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/station-4" 
                  element={
                    <ProtectedRoute requiredStationAccess={4}>
                      <Station4 />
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
                  path="/scan" 
                  element={
                    <PanelScan />
                  } 
                />
                <Route 
                  path="/rework-station" 
                  element={
                    <ReworkStation />
                  } 
                />
                <Route 
                  path="/pallet-manager" 
                  element={
                    <ProtectedRoute requiredStationAccess={99}>
                      <PalletManager />
                    </ProtectedRoute>
                  } 
                />

                {/* Admin Panel Routes */}
                <Route 
                  path="/admin" 
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <Dashboard />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/dashboard" 
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <Dashboard />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/admin/manufacturing-orders"
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <ManufacturingOrders />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/customers"
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <CustomerManagement />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/pallet-management" 
                  element={
                    <ProtectedRoute requiredStationAccess={99} fallbackPath="/admin/login">
                      <PalletManagement />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/label-printing" 
                  element={
                    <ProtectedRoute requiredRole="QC_MANAGER" fallbackPath="/admin/login">
                      <LabelPrinting />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/inspections" 
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <Inspections />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/settings" 
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <Settings />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/print-settings" 
                  element={
                    <ProtectedRoute requiredRole="QC_MANAGER" fallbackPath="/admin/login">
                      <Navigate to="/admin/settings?tab=print-settings" replace />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/manual-sync" 
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <ManualSyncConsole />
                    </ProtectedRoute>
                  } 
                />
                <Route 
                  path="/admin/performance" 
                  element={
                    <ProtectedRoute requiredRole="SYSTEM_ADMIN" fallbackPath="/admin/login">
                      <PerformanceMonitoringDashboard />
                    </ProtectedRoute>
                  } 
                />
                <Route
                  path="/admin/security"
                  element={
                    <ProtectedRoute requiredRole="SYSTEM_ADMIN" fallbackPath="/admin/login">
                      <Security />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/rework"
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <ReworkDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/finalized-panels"
                  element={
                    <ProtectedRoute requiredRole="SYSTEM_ADMIN" fallbackPath="/admin/login">
                      <FinalizedPanels />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <ProtectedRoute requiredRole="QC_MANAGER" fallbackPath="/admin/login">
                      <UserManagement />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/barcode-audit"
                  element={
                    <ProtectedRoute requiredRole="QC_MANAGER" fallbackPath="/admin/login">
                      <BarcodeAuditLog />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/exports"
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <ExportScheduleManager />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/data-import"
                  element={
                    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR" fallbackPath="/admin/login">
                      <DataImportWizard />
                    </ProtectedRoute>
                  }
                />

                {/* Auth Routes */}
                <Route path="/auth-status" element={<AuthStatus />} />
                <Route path="/login" element={<StationLogin />} />
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route 
                  path="/auth-demo" 
                  element={
                    <ProtectedRoute>
                      <AuthDemo />
                    </ProtectedRoute>
                  } 
                />
                <Route path="/unauthorized" element={<Unauthorized />} />
              </Routes>
            </Suspense>
          </Layout>
        </div>
      </Router>
      </ToastProvider>
      </SessionProvider>
      </NotificationsProvider>
      </HighContrastProvider>
    </AuthProvider>
  )
}

export default App
