import React from 'react';
import StationWorkflow from '../components/StationWorkflow';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';

export default function StationOne() {
  const stationIdNumber = 1;

  return (
    <ProtectedRoute requiredStationAccess={stationIdNumber}>
      <div className="space-y-6">
        <div className="lg:hidden">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Station 1 - Assembly & EL</h1>
          <p className="text-gray-600">Dedicated workflow with barcode scanning and inspection steps</p>
        </div>

        <StationWorkflow stationId={stationIdNumber} />
      </div>
    </ProtectedRoute>
  );
}


