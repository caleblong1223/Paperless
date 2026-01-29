/**
 * Status Indicator Component
 * Displays station status with color-coded indicators and animations
 */

import React from 'react';
import type { StatusIndicatorProps } from '../../types/uiTypes';
import { cn } from '../../lib/utils';

const statusDotColors = {
  // Station statuses
  idle: 'bg-green-500',
  busy: 'bg-blue-500',
  maintenance: 'bg-yellow-500',
  offline: 'bg-gray-500',
  error: 'bg-red-500',
  // Pallet statuses
  OPEN: 'bg-red-500',         // Red = Open/needs attention
  ACTIVE: 'bg-blue-500',     // Blue = Actively receiving panels
  FULL: 'bg-green-500',       // Green = At capacity, ready
  CLOSED: 'bg-gray-600',      // Dark gray = Completed and sealed
  SHIPPED: 'bg-purple-500',  // Purple = Shipped to customer
  COMPLETE: 'bg-green-500',   // Legacy support
  PROCESSING: 'bg-blue-500',  // Legacy support
  // Generic statuses
  success: 'bg-green-500',
  warning: 'bg-yellow-500',
  info: 'bg-blue-500',
  danger: 'bg-red-500',
  // Additional workflow-style statuses
  pending: 'bg-gray-400',
  inProgress: 'bg-blue-500',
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
  ACTIVE: 'Active',
  FULL: 'Full',
  CLOSED: 'Closed',
  SHIPPED: 'Shipped',
  COMPLETE: 'Complete',
  PROCESSING: 'Processing',
  // Generic statuses
  success: 'Success',
  warning: 'Warning',
  info: 'Info',
  danger: 'Danger',
  pending: 'pending',
  inProgress: 'In Progress',
};

const dotSizeClasses = {
  sm: 'h-2 w-2',
  md: 'h-3 w-3',
  lg: 'h-4 w-4',
};

const pillSizeClasses = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-0.5 text-sm',
  lg: 'px-3 py-1 text-base',
};

const pillColorClasses: Record<string, string> = {
  // Default / unknown status
  default: 'bg-gray-100 text-gray-800',
  success: 'bg-green-100 text-green-800',
  warning: 'bg-yellow-100 text-yellow-800',
  error: 'bg-red-100 text-red-800',
  info: 'bg-blue-100 text-blue-800',
};

export function StatusIndicator({
  status,
  size = 'md',
  showLabel = false,
  className = '',
  text,
  showIcon = false,
  children,
}: StatusIndicatorProps & { children?: React.ReactNode }) {
  const dotColorClass = statusDotColors[status] || 'bg-gray-400';
  const dotSizeClass = dotSizeClasses[size] || dotSizeClasses.md;
  const isProcessingLike = status === 'busy' || status === 'maintenance' || status === 'PROCESSING' || status === 'ACTIVE';
  const animationClass = isProcessingLike ? 'animate-pulse' : '';

  // Text to show in labels/pills
  const childText = typeof children === 'string' ? children : undefined;
  const displayText = text || statusLabels[status] || childText || status || 'Status';

  // Pill color based on high-level status
  const pillColorKey =
    status === 'success' || status === 'COMPLETE' || status === 'ACTIVE' ? 'success'
    : status === 'warning' || status === 'FULL' ? 'warning'
    : status === 'error' || status === 'danger' ? 'error'
    : status === 'info' || status === 'OPEN' || status === 'PROCESSING' ? 'info'
    : status === 'CLOSED' || status === 'SHIPPED' ? 'default'
    : 'default';

  const pillColorClass = pillColorClasses[pillColorKey];
  const pillSizeClass = pillSizeClasses[size] || pillSizeClasses.md;

  // Icon animation for special statuses
  const iconAnimationClass =
    status === 'pending' ? 'animate-spin'
    : status === 'inProgress' ? 'animate-pulse'
    : '';

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      {/* Dot indicator for compact status use (used heavily in other components) */}
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full',
          dotColorClass,
          dotSizeClass,
          animationClass,
        )}
        aria-label={`Status: ${displayText}`}
      />

      {/* Optional pill label when text/children/showLabel is used */}
      {(children || showLabel || text) && (
        <span className={cn('inline-flex items-center rounded-full', pillColorClass, pillSizeClass)}>
          {showIcon && (
            <svg
              className={cn('mr-1 h-3 w-3', iconAnimationClass)}
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <circle cx="8" cy="8" r="7" fill="currentColor" />
            </svg>
          )}
          <span>{children || displayText}</span>
        </span>
      )}
    </span>
  );
}

export default StatusIndicator;
