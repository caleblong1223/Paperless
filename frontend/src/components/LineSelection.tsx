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
  const stationStorageKey = `inspector_line_selection_${effectiveUserId}_station_${stationId}`;
  const globalStorageKey = `inspector_line_selection_${effectiveUserId}_global`;

  const [selectedLine, setSelectedLine] = useState<LineType>(() => {
    // First try station-specific selection
    const stationSaved = localStorage.getItem(stationStorageKey);
    if (stationSaved === 'LINE_1' || stationSaved === 'LINE_2') {
      return stationSaved;
    }
    // Fall back to global selection
    const globalSaved = localStorage.getItem(globalStorageKey);
    if (globalSaved === 'LINE_1' || globalSaved === 'LINE_2') {
      return globalSaved;
    }
    // Default to LINE_1
    return 'LINE_1';
  });

  const updateLineSelection = (line: LineType) => {
    setSelectedLine(line);
    // Update both station-specific and global selection
    localStorage.setItem(stationStorageKey, line);
    localStorage.setItem(globalStorageKey, line);
  };

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      // Listen for both station-specific and global changes
      if (!e.newValue || (e.newValue !== 'LINE_1' && e.newValue !== 'LINE_2')) {
        return;
      }

      if (e.key === stationStorageKey) {
        // Station-specific selection always wins for this station
        setSelectedLine(e.newValue);
        return;
      }

      if (e.key === globalStorageKey) {
        // Only apply global selection when no station-specific override exists
        const stationCurrent = localStorage.getItem(stationStorageKey);
        if (stationCurrent !== 'LINE_1' && stationCurrent !== 'LINE_2') {
          setSelectedLine(e.newValue);
        }
      }
    };

    const handleLineChange = (e: CustomEvent) => {
      // Listen for immediate line change events from Dashboard
      if (e.detail && e.detail.line && (e.detail.line === 'LINE_1' || e.detail.line === 'LINE_2')) {
        setSelectedLine(e.detail.line);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('lineSelectionChange' as any, handleLineChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('lineSelectionChange' as any, handleLineChange);
    };
  }, [stationStorageKey, globalStorageKey]);

  // Fallback polling for environments where storage/custom events are unreliable.
  // Station-specific value has precedence over global to avoid oscillation.
  React.useEffect(() => {
    const checkStorage = () => {
      // First check station-specific selection
      const stationCurrent = localStorage.getItem(stationStorageKey);
      if (stationCurrent === 'LINE_1' || stationCurrent === 'LINE_2') {
        if (stationCurrent !== selectedLine) {
          setSelectedLine(stationCurrent);
        }
        return;
      }

      // Then check global selection
      const globalCurrent = localStorage.getItem(globalStorageKey);
      if ((globalCurrent === 'LINE_1' || globalCurrent === 'LINE_2') && globalCurrent !== selectedLine) {
        setSelectedLine(globalCurrent);
      }
    };

    // Check immediately on mount
    checkStorage();

    // Keep this lightweight; events should handle most updates.
    const interval = setInterval(checkStorage, 500);
    return () => clearInterval(interval);
  }, [stationStorageKey, globalStorageKey, selectedLine]);

  return [selectedLine, updateLineSelection];
}
