/**
 * Station Status Hook
 * Custom hook for managing real-time station status updates
 */

import { useState, useEffect, useMemo } from 'react';
import { Station, StationId, LineType, StationStatus, STATION_CONFIG } from '../types/stationTypes';
import { useRealTimeStatus } from './useRealTimeStatus';

interface UseStationStatusReturn {
  stations: Station[];
  isLoading: boolean;
  error: string | null;
  getStationById: (id: StationId, line: LineType) => Station | undefined;
  getStationsByLine: (line: LineType) => Station[];
  getStationsByStatus: (status: StationStatus) => Station[];
  isConnected: boolean;
  reconnect: () => void;
}

export function useStationStatus(): UseStationStatusReturn {
  const { stations: rtStations, isConnected, reconnect, error: rtError } = useRealTimeStatus();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initialize stations with default configuration
  const allStations = useMemo(() => {
    const defaultStations: Station[] = [];
    
    (Object.keys(STATION_CONFIG) as LineType[]).forEach(line => {
      (Object.keys(STATION_CONFIG[line]) as StationId[]).forEach(stationId => {
        const config = STATION_CONFIG[line][stationId];
        defaultStations.push({
          id: stationId,
          line,
          status: 'offline', // Default to offline
          isOnline: false,
          ...config
        });
      });
    });

    return defaultStations;
  }, []);

  // Merge default config with real-time stations
  const mergedStations = useMemo(() => {
    if (rtStations.length === 0) return allStations;
    return allStations.map(def => {
      const match = rtStations.find(s => s.id === def.id && s.line === def.line);
      return match ? { ...def, ...match } : def;
    });
  }, [allStations, rtStations]);

  useEffect(() => {
    setIsLoading(false);
    setError(rtError);
  }, [rtError, mergedStations]);

  const getStationById = (id: StationId, line: LineType) =>
    mergedStations.find(station => station.id === id && station.line === line);

  const getStationsByLine = (line: LineType) =>
    mergedStations.filter(station => station.line === line);

  const getStationsByStatus = (status: StationStatus) =>
    mergedStations.filter(station => station.status === status);

  return {
    stations: mergedStations,
    isLoading,
    error,
    getStationById,
    getStationsByLine,
    getStationsByStatus,
    isConnected,
    reconnect,
  };
}
