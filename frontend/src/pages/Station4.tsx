/**
 * Station 4 - Performance & Final Inspection Page
 * Main page for Station 4 performance testing and final inspection operations
 */

import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import Station4Interface from '../components/stations/Station4Interface';
import { PermissionGate } from '../components/PermissionGate';

export default function Station4() {
  const { user } = useAuth();

  return (
    <PermissionGate 
      requiredRoles={['inspector', 'supervisor', 'admin']}
      requiredPermissions={['station:4:access']}
    >
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <Station4Interface stationId={4} />
        </div>
      </div>
    </PermissionGate>
  );
}
