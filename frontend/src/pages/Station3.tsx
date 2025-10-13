/**
 * Station 3 - Junction Box Page
 * Main page for Station 3 junction box operations
 */

import React from 'react';
import StationWorkflow from '../components/StationWorkflow';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';

export default function Station3() {
  const stationIdNumber = 3;

  return (
    <ProtectedRoute requiredStationAccess={stationIdNumber}>
      <div className="space-y-6">
        <div className="lg:hidden">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Station 3 - Junction Box</h1>
          <p className="text-gray-600">Frame assembly and junction box operations with EL testing</p>
        </div>

        <StationWorkflow stationId={stationIdNumber} />
      </div>
    </ProtectedRoute>
  );
}
