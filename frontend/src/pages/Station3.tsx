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
          <p className="text-gray-600">Last chance before lamination - junction box operations and EL testing</p>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Operator Guidance</h2>
              <ul className="mt-2 list-disc ml-6 text-gray-700">
                <li>Apply potting gel evenly to junction box area</li>
                <li>Solder junction box connections with proper temperature control</li>
                <li>Verify EL test results before proceeding</li>
                <li>Check EVA and backsheet alignment carefully</li>
              </ul>
            </div>
          </div>
        </div>

        <StationWorkflow stationId={stationIdNumber} />
      </div>
    </ProtectedRoute>
  );
}
