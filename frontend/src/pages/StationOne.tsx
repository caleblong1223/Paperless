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

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Operator Guidance</h2>
              <ul className="mt-2 list-disc ml-6 text-gray-700">
                <li>Prepare glass with smooth side down before placement</li>
                <li>Apply barcode label firmly; ensure full adhesion and readability</li>
                <li>Follow on-screen prompts for inspection and pass/fail steps</li>
              </ul>
            </div>
          </div>
        </div>

        <StationWorkflow stationId={stationIdNumber} />
      </div>
    </ProtectedRoute>
  );
}


