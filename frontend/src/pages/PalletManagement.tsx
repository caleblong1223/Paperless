/**
 * Pallet Management Page
 * Dedicated page for comprehensive pallet management operations
 */

import React from 'react';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import PalletManagementDashboard from '../components/stations/PalletManagementDashboard';
import { Card } from '../components/ui/Card';

export default function PalletManagement() {
  return (
    <ProtectedRoute requiredRole="PRODUCTION_SUPERVISOR">
      <div className="space-y-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Pallet Management</h1>
          <p className="text-gray-600">
            Comprehensive pallet management system for Station 2 framing operations
          </p>
        </div>
        
        <PalletManagementDashboard />
      </div>
    </ProtectedRoute>
  );
}
