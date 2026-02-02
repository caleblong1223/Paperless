import React, { useState, useEffect } from 'react';
import { Switch } from '@headlessui/react';

export type LineType = 'LINE_1' | 'LINE_2';

// Also export as a const for runtime use if needed
export const LINE_TYPES = {
  LINE_1: 'LINE_1' as const,
  LINE_2: 'LINE_2' as const,
} as const;

interface LineSelectionProps {
  stationId: number;
  userId?: string;
  onLineChange?: (line: LineType) => void;
  className?: string;
}

/**
 * LineSelection Component
 * 
 * Provides a clear, persistent line selection interface for inspectors.
 * The selected line is stored in localStorage per inspector and station,
 * and persists across sessions.
 */
export default function LineSelection({
  stationId,
  userId,
  onLineChange,
  className = ''
}: LineSelectionProps) {
  // Use the centralized hook for line selection
  const [selectedLine, setSelectedLine] = useLineSelection(stationId, userId);

  // Call onLineChange when line changes (for backward compatibility)
  useEffect(() => {
    onLineChange?.(selectedLine);
  }, [selectedLine, onLineChange]);

  const handleToggle = () => {
    setSelectedLine(selectedLine === 'LINE_1' ? 'LINE_2' : 'LINE_1');
  };

  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <label className="text-sm font-medium text-gray-700">
        Production Line:
      </label>
      
      <div className="flex items-center gap-3">
        {/* Line 1 Button */}
        <button
          type="button"
          onClick={() => setSelectedLine('LINE_1')}
          className={`
            px-6 py-3 rounded-lg font-semibold text-lg transition-all duration-200
            ${selectedLine === 'LINE_1'
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/50 ring-2 ring-blue-400 ring-offset-2'
              : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
            }
          `}
        >
          Line 1
        </button>

        {/* Toggle Switch */}
        <Switch
          checked={selectedLine === 'LINE_2'}
          onChange={handleToggle}
          className={`
            relative inline-flex h-8 w-14 items-center rounded-full transition-colors
            ${selectedLine === 'LINE_2' ? 'bg-blue-600' : 'bg-gray-300'}
            focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
          `}
        >
          <span
            className={`
              inline-block h-6 w-6 transform rounded-full bg-white transition-transform
              ${selectedLine === 'LINE_2' ? 'translate-x-7' : 'translate-x-1'}
            `}
          />
        </Switch>

        {/* Line 2 Button */}
        <button
          type="button"
          onClick={() => setSelectedLine('LINE_2')}
          className={`
            px-6 py-3 rounded-lg font-semibold text-lg transition-all duration-200
            ${selectedLine === 'LINE_2'
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/50 ring-2 ring-blue-400 ring-offset-2'
              : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
            }
          `}
        >
          Line 2
        </button>
      </div>

      {/* Current Selection Indicator */}
      <div className={`
        px-3 py-1 rounded-full text-sm font-medium
        ${selectedLine === 'LINE_1' 
          ? 'bg-blue-100 text-blue-800' 
          : 'bg-purple-100 text-purple-800'
        }
      `}>
        {selectedLine === 'LINE_1' ? 'Line 1 Selected' : 'Line 2 Selected'}
      </div>
    </div>
  );
}

/**
 * Hook to get and set the current line selection for an inspector and station
 */
export function useLineSelection(stationId: number, userId?: string): [LineType, (line: LineType) => void] {
  const effectiveUserId = userId || localStorage.getItem('userId') || 'default';
  const storageKey = `inspector_line_selection_${effectiveUserId}_station_${stationId}`;

  const [selectedLine, setSelectedLine] = useState<LineType>(() => {
    const saved = localStorage.getItem(storageKey);
    console.log('🎯 Initializing useLineSelection:', { storageKey, saved, stationId, effectiveUserId });
    return (saved === 'LINE_1' || saved === 'LINE_2') ? saved : 'LINE_1';
  });

  const updateLineSelection = (line: LineType) => {
    console.log('🔄 Updating line selection:', { storageKey, oldLine: selectedLine, newLine: line });
    setSelectedLine(line);
    localStorage.setItem(storageKey, line);
  };

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === storageKey && e.newValue) {
        if (e.newValue === 'LINE_1' || e.newValue === 'LINE_2') {
          console.log('🔄 Storage event detected, updating line selection:', { key: e.key, newValue: e.newValue });
          setSelectedLine(e.newValue);
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [storageKey]);

  // Also check localStorage on every render to catch changes that might have been missed
  // This is a fallback for cases where storage events don't fire
  React.useEffect(() => {
    const checkStorage = () => {
      const current = localStorage.getItem(storageKey);
      if (current && (current === 'LINE_1' || current === 'LINE_2') && current !== selectedLine) {
        console.log('🔄 Storage sync: updating from localStorage check:', { current, selectedLine });
        setSelectedLine(current);
      }
    };

    // Check immediately
    checkStorage();

    // Also check periodically (fallback for edge cases)
    const interval = setInterval(checkStorage, 1000);
    return () => clearInterval(interval);
  }, [storageKey, selectedLine]);

  return [selectedLine, updateLineSelection];
}
