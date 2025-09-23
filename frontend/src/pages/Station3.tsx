/**
 * Station 3 - Junction Box Page
 * Main page for Station 3 junction box operations
 */

import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import Station3Interface from '../components/stations/Station3Interface';
import { PermissionGate } from '../components/PermissionGate';

export default function Station3() {
  const { user } = useAuth();

  return (
    <PermissionGate 
      requiredRoles={['inspector', 'supervisor', 'admin']}
      requiredPermissions={['station:3:access']}
    >
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <Station3Interface stationId={3} />
        </div>
      </div>
    </PermissionGate>
  );
}
