/**
 * useRealTimeStatus Hook
 * Consumes websocketService and provides real-time station status with basic history
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import websocketService from '../services/websocketService';
import { Station, StationStatusUpdate } from '../types/stationTypes';

interface RealTimeStatus {
  stations: Station[];
  isConnected: boolean;
  reconnect: () => void;
  error: string | null;
  history: Array<{ id: string; timestamp: string; status: string }>;
}

export function useRealTimeStatus(): RealTimeStatus {
  const [stations, setStations] = useState<Station[]>([]);
  const [isConnected, setIsConnected] = useState(websocketService.getIsConnected());
  const [error, setError] = useState<string | null>(null);
  const historyRef = useRef<Array<{ id: string; timestamp: string; status: string }>>([]);

  const handleMessage = useCallback((message: any) => {
    if (message.type === 'stationStatusUpdate') {
      const update = message.payload as StationStatusUpdate;
      setStations(prev => {
        const idx = prev.findIndex(s => s.id === update.id && s.line === update.line);
        const time = update.timestamp || new Date().toISOString();
        historyRef.current.push({ id: `${update.line}:${update.id}`, timestamp: time, status: update.status });
        if (idx > -1) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...update } as Station;
          return next;
        }
        return [...prev, update as Station];
      });
    } else if (message.type === 'initialStationData') {
      setStations(message.payload as Station[]);
      setError(null);
    } else if (message.type === 'connectionStatus') {
      setIsConnected(message.status === 'connected');
      if (message.status === 'failedToConnect' || message.status === 'error') {
        setError(message.error || message.reason || 'WebSocket connection error');
      } else {
        setError(null);
      }
    }
  }, []);

  useEffect(() => {
    const cleanup = websocketService.addListener(handleMessage);
    websocketService.connect();
    return () => {
      cleanup();
    };
  }, [handleMessage]);

  const reconnect = useCallback(() => {
    setError(null);
    websocketService.connect();
  }, []);

  return { stations, isConnected, reconnect, error, history: historyRef.current };
}


