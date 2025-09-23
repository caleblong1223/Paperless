import React from 'react';

export type LoadingSpinnerProps = {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
};

export const loadingSpinnerVariants = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-8 w-8'
} as const;

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ size = 'md', className = '' }) => {
  const sizeClass = loadingSpinnerVariants[size] || loadingSpinnerVariants.md;
  return <div role="status" aria-label="loading" className={`spinner ${sizeClass} ${className}`.trim()} />;
};

export default LoadingSpinner;
