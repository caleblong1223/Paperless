import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ShieldExclamationIcon } from '@heroicons/react/24/outline';
import Button from '../components/ui/Button';

export default function Unauthorized() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  // Determine if user was trying to access admin panel
  const wasAccessingAdmin = location.state?.from?.pathname?.startsWith('/admin') || 
                           location.pathname.includes('admin');

  const getSafeDestination = () => {
    if (!user) return '/login';
    if (['PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN'].includes(user.role)) {
      return '/admin/dashboard';
    }

    const stationAssignments = Array.isArray(user.station_assignments) ? user.station_assignments : [];
    if (stationAssignments.includes(99)) return '/pallet-manager';
    const firstAssignedStation = stationAssignments.find((stationId: number) => stationId >= 1 && stationId <= 4);
    return firstAssignedStation ? `/station-${firstAssignedStation}` : '/login';
  };

  const handleGoToDashboard = () => {
    navigate(getSafeDestination(), { replace: true });
  };

  const handleGoBack = () => {
    navigate(-1);
    setTimeout(() => {
      if (window.location.pathname === '/unauthorized') {
        navigate(getSafeDestination(), { replace: true });
      }
    }, 150);
  };

  const handleReload = () => {
    window.location.reload();
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="bg-white shadow-lg rounded-lg p-8 max-w-md w-full">
        <div className="text-center">
          <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-red-100">
            <ShieldExclamationIcon className="h-10 w-10 text-red-600" aria-hidden="true" />
          </div>
          
          <h1 className="mt-4 text-2xl font-bold text-gray-900">Access Denied</h1>
          
          {wasAccessingAdmin ? (
            <>
              <p className="mt-3 text-gray-600">
                You do not have permission to access the <strong>Admin Panel</strong>.
              </p>
              <p className="mt-2 text-sm text-gray-500">
                Admin panel access requires supervisor or administrator privileges.
              </p>
              {user && (
                <div className="mt-4 p-3 bg-gray-50 rounded-md">
                  <p className="text-xs text-gray-600">
                    Current role: <span className="font-semibold">{user.role}</span>
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="mt-3 text-gray-600">
                You do not have permission to view this page.
              </p>
              <p className="mt-2 text-sm text-gray-500">
                Please contact your system administrator if you believe this is an error.
              </p>
            </>
          )}
          
          <div className="mt-6 space-y-3">
            <Button
              onClick={handleGoToDashboard}
              variant="primary"
              className="w-full"
            >
              Go to Dashboard
            </Button>
            
            {wasAccessingAdmin && user?.role === 'STATION_INSPECTOR' && (
              <Button
                onClick={handleLogout}
                variant="secondary"
                className="w-full"
              >
                Switch to Admin Account
              </Button>
            )}
            
            <Button
              onClick={handleReload}
              variant="secondary"
              className="w-full"
            >
              Reload Page
            </Button>
            
            <button
              onClick={handleGoBack}
              className="text-sm text-gray-500 hover:text-gray-700 underline w-full"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
