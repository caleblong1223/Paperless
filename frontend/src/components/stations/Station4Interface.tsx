/**
 * Station 4 - Performance & Final Inspection Interface Component
 * Simplified interface for Station 4 workflow (pallet management moved to dedicated page)
 */

import React from 'react';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import StationWorkflow from '../StationWorkflow';
import { StationThemeProvider } from '../../contexts/StationThemeContext';

interface Station4InterfaceProps {
  stationId: number;
  className?: string;
}

export default function Station4Interface({ stationId, className = '' }: Station4InterfaceProps) {
  return (
    <StationThemeProvider stationType={'PERFORMANCE'}>
      <div className={`space-y-6 ${className}`}>
        {/* Station 4 Header */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center">
                <CheckCircleIcon className="h-8 w-8 text-blue-600 mr-3" />
                Station 4 - Performance & Final Inspection
              </h1>
              <p className="text-gray-600 mt-1">
                Performance testing and final inspection
              </p>
            </div>
          </div>
        </div>

        {/* Station Workflow Component */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <StationWorkflow stationId={stationId} />
        </div>
      </div>
    </StationThemeProvider>
  );
}
