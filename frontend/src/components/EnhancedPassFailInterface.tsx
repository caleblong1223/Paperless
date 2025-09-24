/**
 * Enhanced Pass/Fail Interface (15.4)
 * - Large touch targets (>=60px)
 * - Station-specific criteria loading stub
 * - Keyboard shortcuts (P/F)
 * - Long-press confirmation (gesture)
 * - Offline aware behavior
 * - Accessible labels and focus management
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, XMarkIcon, ExclamationTriangleIcon, NoSymbolIcon } from '@heroicons/react/24/outline';
import { LineType, StationId } from '../types/stationTypes';
import { cn } from '../lib/utils';
import { useHapticFeedback } from '../hooks/useHapticFeedback';
import { useAudioFeedback } from '../hooks/useAudioFeedback';
import { getCriteriaForStation } from '../services/criteriaService';

interface EnhancedPassFailInterfaceProps {
  stationId: StationId;
  line: LineType;
  panelId?: string;
  onPass: (payload: { stationId: StationId; line: LineType; panelId?: string; timestamp: string }) => void;
  onFail: (payload: { stationId: StationId; line: LineType; panelId?: string; timestamp: string; reasons?: string[] }) => void;
  onError?: (message: string) => void;
  disabled?: boolean;
  className?: string;
}

type Criteria = { id: string; label: string; required: boolean };

export default function EnhancedPassFailInterface({
  stationId,
  line,
  panelId,
  onPass,
  onFail,
  onError,
  disabled = false,
  className = '',
}: EnhancedPassFailInterfaceProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [showFailSheet, setShowFailSheet] = useState(false);
  const longPressTimer = useRef<number | null>(null);
  const haptic = useHapticFeedback();
  const { play } = useAudioFeedback();

  // Station-specific criteria (stubbed; would come from API/config)
  const criteria = useMemo<Criteria[]>(() => getCriteriaForStation(line, stationId), [line, stationId]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Keyboard shortcuts: P for pass, F for fail
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (disabled || isProcessing) return;
      if (e.key.toLowerCase() === 'p') handlePass();
      if (e.key.toLowerCase() === 'f') handleFailPress();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [disabled, isProcessing]);

  const confirmWithLongPress = (action: () => void) => ({
    onMouseDown: () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
      longPressTimer.current = window.setTimeout(action, 600);
    },
    onMouseUp: () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    },
    onMouseLeave: () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    },
    onTouchStart: () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
      longPressTimer.current = window.setTimeout(action, 600);
    },
    onTouchEnd: () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    },
  });

  const handlePass = async () => {
    if (!isOnline) {
      onError?.('Cannot PASS while offline. Please reconnect or queue via offline flow.');
      return;
    }
    setIsProcessing(true);
    try {
      onPass({ stationId, line, panelId, timestamp: new Date().toISOString() });
      haptic('success');
      play('success');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFailPress = () => {
    setShowFailSheet(true);
  };

  const toggleReason = (id: string) => {
    setSelectedReasons(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const submitFail = async () => {
    if (!isOnline) {
      onError?.('Cannot FAIL while offline. Please reconnect or queue via offline flow.');
      return;
    }
    setIsProcessing(true);
    try {
      onFail({ stationId, line, panelId, timestamp: new Date().toISOString(), reasons: selectedReasons });
      setShowFailSheet(false);
      setSelectedReasons([]);
      haptic('error');
      play('fail');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Connection banner */}
      {!isOnline && (
        <div className="flex items-center space-x-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-800">
          <NoSymbolIcon className="h-5 w-5" />
          <span>Offline mode: actions are disabled. Reconnect to proceed.</span>
        </div>)
      }

      {/* Criteria preview */}
      <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
        <div className="text-sm font-medium text-gray-700 mb-2">Required Criteria</div>
        <div className="flex flex-wrap gap-2">
          {criteria.map(c => (
            <span
              key={c.id}
              className={cn('px-2 py-1 text-xs rounded-full', c.required ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600')}
            >
              {c.label}
            </span>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-4">
        <button
          type="button"
          aria-label="Pass (Press P)"
          disabled={disabled || isProcessing || !isOnline}
          className={cn(
            'h-20 sm:h-24 rounded-2xl text-white text-2xl font-bold flex items-center justify-center select-none',
            'focus:outline-none focus:ring-4 focus:ring-green-300',
            disabled || isProcessing || !isOnline ? 'bg-green-400 opacity-60 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700',
            'transition-transform duration-150 active:scale-95'
          )}
          {...confirmWithLongPress(handlePass)}
        >
          <CheckIcon className="h-7 w-7 mr-3" /> PASS
        </button>

        <button
          type="button"
          aria-label="Fail (Press F)"
          disabled={disabled || isProcessing || !isOnline}
          className={cn(
            'h-20 sm:h-24 rounded-2xl text-white text-2xl font-bold flex items-center justify-center select-none',
            'focus:outline-none focus:ring-4 focus:ring-red-300',
            disabled || isProcessing || !isOnline ? 'bg-red-400 opacity-60 cursor-not-allowed' : 'bg-red-600 hover:bg-red-700',
            'transition-transform duration-150 active:scale-95'
          )}
          {...confirmWithLongPress(handleFailPress)}
        >
          <XMarkIcon className="h-7 w-7 mr-3" /> FAIL
        </button>
      </div>

      {/* Fail sheet (inline simple modal) */}
      {showFailSheet && (
        <div className="p-4 border border-gray-200 rounded-xl bg-white shadow-sm">
          <div className="flex items-center mb-3">
            <ExclamationTriangleIcon className="h-5 w-5 text-red-600 mr-2" />
            <h3 className="font-semibold text-gray-900">Select fail reasons</h3>
          </div>
          <div className="grid grid-cols-2 gap-2 mb-4">
            {criteria.map(c => (
              <label key={c.id} className="flex items-center space-x-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={selectedReasons.includes(c.id)}
                  onChange={() => toggleReason(c.id)}
                />
                <span>{c.label}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end space-x-2">
            <button
              type="button"
              className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
              onClick={() => setShowFailSheet(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700"
              onClick={submitFail}
              disabled={isProcessing || !isOnline}
            >
              Submit Fail
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


