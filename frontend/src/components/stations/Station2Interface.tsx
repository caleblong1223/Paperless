/**
 * Station 2 - Framing Interface Component
 * Specialized interface for Station 2 framing operations
 */

import React from 'react';
import { 
  CubeIcon
} from '@heroicons/react/24/outline';
import StationWorkflow from '../StationWorkflow';
import { StatusIndicator } from '../ui/StatusIndicator';
import { StationThemeProvider } from '../../contexts/StationThemeContext';

interface Station2InterfaceProps {
  stationId: number;
  className?: string;
}

export default function Station2Interface({ stationId, className = '' }: Station2InterfaceProps) {
  return (
    <StationThemeProvider stationType={'FRAMING'}>
    <div className={`space-y-6 ${className}`}>
      {/* Station 2 Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center">
              <CubeIcon className="h-8 w-8 text-blue-600 mr-3" />
              Station 2 - Framing
            </h1>
            <p className="text-gray-600 mt-1">
              Panel framing and quality validation
            </p>
          </div>
          <StatusIndicator 
            status="success"
            text="Active"
          />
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
