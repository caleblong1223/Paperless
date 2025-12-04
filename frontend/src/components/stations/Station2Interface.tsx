/**
 * Station 2 - Framing Interface Component
 * Specialized interface for Station 2 framing operations
 */

import React from 'react';
import StationWorkflow from '../StationWorkflow';
import { StationThemeProvider } from '../../contexts/StationThemeContext';

interface Station2InterfaceProps {
  stationId: number;
  className?: string;
}

export default function Station2Interface({ stationId, className = '' }: Station2InterfaceProps) {
  return (
    <StationThemeProvider stationType={'FRAMING'}>
    <div className={`space-y-6 ${className}`}>
      {/* Station Workflow Component */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <StationWorkflow stationId={stationId} />
      </div>
    </div>
    </StationThemeProvider>
  );
}
