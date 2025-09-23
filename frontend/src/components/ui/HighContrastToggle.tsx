import React from 'react';
import { useHighContrast } from '../../contexts/HighContrastContext';
import { EyeIcon } from '@heroicons/react/24/outline';

interface HighContrastToggleProps {
  className?: string;
}

export default function HighContrastToggle({ className = '' }: HighContrastToggleProps) {
  const { highContrast, toggleHighContrast } = useHighContrast();

  return (
    <button
      type="button"
      onClick={toggleHighContrast}
      className={`inline-flex items-center px-3 py-1.5 rounded border text-sm ${
        highContrast
          ? 'bg-black text-yellow-300 border-yellow-400'
          : 'bg-white text-gray-700 border-gray-300'
      } ${className}`}
      aria-pressed={highContrast}
      aria-label="Toggle high contrast mode"
    >
      <EyeIcon className="h-4 w-4 mr-2" />
      {highContrast ? 'High Contrast: On' : 'High Contrast'}
    </button>
  );
}
