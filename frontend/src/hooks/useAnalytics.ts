import { useCallback } from 'react';
import { analyticsService } from '../services/analyticsService';

export function useAnalytics(stationId?: number | string) {
  const track = useCallback((type: string, properties?: Record<string, any>) => {
    analyticsService.track(type, {
      stationId,
      ...properties
    });
  }, [stationId]);

  return { track };
}
