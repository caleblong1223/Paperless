import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Suspense, lazy } from 'react'
import LoadingSpinner from './components/ui/LoadingSpinner'
import { AuthProvider } from './contexts/AuthContext'
import { useAuth } from './contexts/AuthContext'

// Public routes (keep login fast)
const AuthStatus = lazy(() => import('./components/auth/AuthStatus'))
const StationLogin = lazy(() => import('./pages/StationLogin'))
const AdminLogin = lazy(() => import('./pages/AdminLogin'))
const Unauthorized = lazy(() => import('./pages/Unauthorized'))
const AuthenticatedApp = lazy(() => import('./AuthenticatedApp'))

// Loading component for Suspense fallback
const PageLoading = () => (
  <div className="flex items-center justify-center min-h-screen">
    <LoadingSpinner size="lg" />
  </div>
)

function RootRoute() {
  const { isAuthenticated, user } = useAuth()

  const getDefaultRoute = () => {
    if (!user) return '/login'

    if (['SYSTEM_ADMIN', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER'].includes(user.role)) {
      return '/admin/dashboard'
    }

    const stationAssignments = Array.isArray(user.station_assignments) ? user.station_assignments : []
    if (stationAssignments.includes(99)) return '/pallet-manager'

    const firstAssignedStation = stationAssignments
      .map((stationId) => Number(stationId))
      .find((stationId) => stationId >= 1 && stationId <= 4)

    return firstAssignedStation ? `/station-${firstAssignedStation}` : '/unauthorized'
  }

  // Avoid an extra client-side redirect hop for first paint:
  // render login directly at "/" when unauthenticated.
  if (!isAuthenticated) return <StationLogin />
  return <Navigate to={getDefaultRoute()} replace />
}

function ProtectedAppLoader() {
  const { isAuthenticated } = useAuth()
  const location = useLocation()

  if (!isAuthenticated) {
    const fallbackPath = location.pathname.startsWith('/admin') ? '/admin/login' : '/login'
    return <Navigate to={fallbackPath} state={{ from: location }} replace />
  }

  return <AuthenticatedApp />
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<RootRoute />} />
            <Route path="/auth-status" element={<AuthStatus />} />
            <Route path="/login" element={<StationLogin />} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/unauthorized" element={<Unauthorized />} />

            {/* Everything else (station/admin panels) is lazy-loaded for faster login */}
            <Route path="/*" element={<ProtectedAppLoader />} />
          </Routes>
        </Suspense>
      </Router>
    </AuthProvider>
  )
}

export default App
