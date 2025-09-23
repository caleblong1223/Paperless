/**
 * useHapticFeedback
 * Simple vibration API wrapper with preset patterns
 */

import { useCallback } from 'react';

export type HapticFeedbackType = 'default' | 'success' | 'warning' | 'error' | 'long' | 'click';

export function useHapticFeedback() {
  const isSupported = typeof navigator !== 'undefined' && 'vibrate' in navigator;

  const trigger = useCallback((type: HapticFeedbackType = 'default') => {
    if (!isSupported) return;
    let pattern: number[] = [];
    switch (type) {
      case 'success':
        pattern = [50, 50, 50];
        break;
      case 'warning':
        pattern = [100, 50, 100];
        break;
      case 'error':
        pattern = [200, 100, 200];
        break;
      case 'long':
        pattern = [300];
        break;
      case 'click':
        pattern = [20];
        break;
      default:
        pattern = [60];
    }
    navigator.vibrate(pattern);
  }, [isSupported]);

  return trigger;
}


