/**
 * Station 4 - Performance & Final Inspection Interface Component
 * Simplified interface for Station 4 workflow (pallet management moved to dedicated page)
 */

import React from 'react';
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
        {/* Station Workflow Component */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <StationWorkflow stationId={stationId} />
        </div>
      </div>
    </StationThemeProvider>
  );
}
