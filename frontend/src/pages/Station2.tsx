/**
 * Station 2 - Framing Page
 * Specialized page for Station 2 framing operations
 */

import React from 'react';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import Station2Interface from '../components/stations/Station2Interface';
import { Card } from '../components/ui/Card';

export default function Station2() {
  return (
    <ProtectedRoute requiredStationAccess={2}>
      <div className="space-y-6">
        <div className="lg:hidden">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Station 2 - Framing</h1>
          <p className="text-gray-600">Panel framing, quality validation, and pallet management</p>
        </div>
        
        <Station2Interface stationId={2} />
      </div>
    </ProtectedRoute>
  );
}
