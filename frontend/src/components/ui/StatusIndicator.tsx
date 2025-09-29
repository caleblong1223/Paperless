/**
 * Status Indicator Component
 * Displays station status with color-coded indicators and animations
 */

import React from 'react';
import type { StatusIndicatorProps } from '../../types/uiTypes';
import { cn } from '../../lib/utils';

const statusColors = {
  // Station statuses
  idle: 'bg-green-500',
  busy: 'bg-blue-500',
  maintenance: 'bg-yellow-500',
  offline: 'bg-gray-500',
  error: 'bg-red-500',
  // Pallet statuses
  OPEN: 'bg-yellow-500',
  COMPLETE: 'bg-green-500',
  PROCESSING: 'bg-blue-500',
  // Generic statuses
  success: 'bg-green-500',
  warning: 'bg-yellow-500',
  info: 'bg-blue-500',
  danger: 'bg-red-500',
};

const statusLabels = {
  // Station statuses
  idle: 'Idle',
  busy: 'Busy',
  maintenance: 'Maintenance',
  offline: 'Offline',
  error: 'Error',
  // Pallet statuses
  OPEN: 'Open',
  COMPLETE: 'Complete',
  PROCESSING: 'Processing',
  // Generic statuses
  success: 'Success',
  warning: 'Warning',
  info: 'Info',
  danger: 'Danger',
};

const sizeClasses = {
  sm: 'h-2 w-2',
  md: 'h-3 w-3',
  lg: 'h-4 w-4',
};

export function StatusIndicator({ 
  status, 
  size = 'md', 
  showLabel = false, 
  className = '',
  text
}: StatusIndicatorProps) {
  const colorClass = statusColors[status] || 'bg-gray-400';
  const sizeClass = sizeClasses[size] || 'h-3 w-3';
  const animationClass = status === 'busy' || status === 'maintenance' || status === 'PROCESSING' ? 'animate-pulse' : '';
  const displayText = text || statusLabels[status] || status;

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full",
        colorClass,
        sizeClass,
        animationClass,
        className
      )}
      aria-label={`Status: ${displayText}`}
    >
      {status === 'busy' && <span className="sr-only">Busy</span>}
      {status === 'maintenance' && <span className="sr-only">Maintenance</span>}
      {status === 'PROCESSING' && <span className="sr-only">Processing</span>}
      
      {showLabel && (
        <span className="ml-2 text-sm font-medium text-gray-700">
          {displayText}
        </span>
      )}
    </span>
  );
}

export default StatusIndicator;
