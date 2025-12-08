/**
 * Pallet Management Page
 * Dedicated page for comprehensive pallet management operations
 */

import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import PalletManagementDashboard from '../components/stations/PalletManagementDashboard';

export default function PalletManagement() {
  return (
    <ProtectedRoute requiredStationAccess={99}>
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Pallet Management/Pack Out</h1>
          <p className="text-gray-600">
            Comprehensive pallet management and pack out operations
          </p>
        </div>
        
        <PalletManagementDashboard />
      </div>
    </ProtectedRoute>
  );
}
