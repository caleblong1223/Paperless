import React from 'react';
import type { LoadingSpinnerProps } from '../../types/uiTypes';

const sizeClasses: Record<NonNullable<LoadingSpinnerProps['size']>, string> = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
  xl: 'h-12 w-12',
};

const variantClasses: Record<NonNullable<LoadingSpinnerProps['variant']>, string> = {
  primary: 'border-t-blue-600',
  success: 'border-t-green-600',
  error: 'border-t-red-600',
  neutral: 'border-t-gray-600',
};

const speedClasses: Record<NonNullable<LoadingSpinnerProps['speed']>, string> = {
  normal: 'animate-spin',
  slow: 'animate-[spin_2s_linear_infinite]',
  fast: 'animate-[spin_0.5s_linear_infinite]',
};

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'md',
  variant = 'primary',
  speed = 'normal',
  showLabel = false,
  label,
  className = '',
}) => {
  const sizeClass = sizeClasses[size] || sizeClasses.md;
  const variantClass = variantClasses[variant] || variantClasses.primary;
  const speedClass = speedClasses[speed] || speedClasses.normal;
  const ariaLabel = label || 'Loading...';

  return (
    <div role="status" aria-label={ariaLabel} className={`inline-flex items-center gap-2 ${className}`.trim()}>
      <div
        className={[
          'spinner rounded-full border-2 border-gray-200',
          variantClass,
          sizeClass,
          speedClass,
        ].join(' ').trim()}
      />
      {showLabel && label && (
        <span className="text-sm text-gray-700">{label}</span>
      )}
    </div>
  );
};

export default LoadingSpinner;
