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

  const handleGoToDashboard = () => {
    // Send users to appropriate dashboard based on role
    if (user?.role === 'PRODUCTION_SUPERVISOR' || user?.role === 'QC_MANAGER' || user?.role === 'SYSTEM_ADMIN') {
      navigate('/admin/dashboard');
    } else {
      navigate('/station-1');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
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
            
            <button
              onClick={() => navigate(-1)}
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
