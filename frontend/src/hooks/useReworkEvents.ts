/**
 * useReworkEvents Hook
 * Real-time SSE subscription for rework queue updates
 */

import { useEffect, useRef, useCallback, useState } from 'react';

export interface ReworkEvent {
  event: string;
  data: any;
  timestamp: string;
}

export interface UseReworkEventsOptions {
  onReworkQueued?: (data: any) => void;
  onReworkAssigned?: (data: any) => void;
  onReworkCompleted?: (data: any) => void;
  onReworkReEntered?: (data: any) => void;
  onReworkQuarantined?: (data: any) => void;
  onReworkCancelled?: (data: any) => void;
  onSnapshot?: (data: any) => void;
  onError?: (error: Error) => void;
  enabled?: boolean;
}

export function useReworkEvents(options: UseReworkEventsOptions = {}) {
  const {
    onReworkQueued,
    onReworkAssigned,
    onReworkCompleted,
    onReworkReEntered,
    onReworkQuarantined,
    onReworkCancelled,
    onSnapshot,
    onError,
    enabled = true
  } = options;

  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<ReworkEvent | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttempts = useRef(0);

  const connect = useCallback(() => {
    if (!enabled) return;

    try {
      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      if (!accessToken) {
        console.warn('No access token available for SSE connection');
        return;
      }

      // Create EventSource with token in URL (SSE doesn't support custom headers)
      const url = `/api/v1/rework/events?token=${accessToken}`;
      const eventSource = new EventSource(url);

      eventSource.onopen = () => {
        console.log('Rework SSE connection established');
        setIsConnected(true);
        reconnectAttempts.current = 0;
      };

      eventSource.onerror = (error) => {
        console.error('Rework SSE connection error:', error);
        setIsConnected(false);
        eventSource.close();

        // Exponential backoff for reconnection
        const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
        reconnectAttempts.current += 1;

        reconnectTimeoutRef.current = setTimeout(() => {
          console.log(`Reconnecting to rework SSE (attempt ${reconnectAttempts.current})...`);
          connect();
        }, delay);

        if (onError) {
          onError(new Error('SSE connection error'));
        }
      };

      // Heartbeat
      eventSource.addEventListener('heartbeat', (e) => {
        // Just keep connection alive
      });

      // Snapshot
      eventSource.addEventListener('snapshot', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'snapshot', data, timestamp: new Date().toISOString() });
        if (onSnapshot) onSnapshot(data);
      });

      // Rework events
      eventSource.addEventListener('reworkQueued', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkQueued', data, timestamp: new Date().toISOString() });
        if (onReworkQueued) onReworkQueued(data);
      });

      eventSource.addEventListener('reworkAssigned', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkAssigned', data, timestamp: new Date().toISOString() });
        if (onReworkAssigned) onReworkAssigned(data);
      });

      eventSource.addEventListener('reworkCompleted', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkCompleted', data, timestamp: new Date().toISOString() });
        if (onReworkCompleted) onReworkCompleted(data);
      });

      eventSource.addEventListener('reworkReEntered', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkReEntered', data, timestamp: new Date().toISOString() });
        if (onReworkReEntered) onReworkReEntered(data);
      });

      eventSource.addEventListener('reworkQuarantined', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkQuarantined', data, timestamp: new Date().toISOString() });
        if (onReworkQuarantined) onReworkQuarantined(data);
      });

      eventSource.addEventListener('reworkCancelled', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkCancelled', data, timestamp: new Date().toISOString() });
        if (onReworkCancelled) onReworkCancelled(data);
      });

      eventSourceRef.current = eventSource;
    } catch (error) {
      console.error('Error setting up rework SSE connection:', error);
      if (onError) {
        onError(error as Error);
      }
    }
  }, [enabled, onReworkQueued, onReworkAssigned, onReworkCompleted, onReworkReEntered, onReworkQuarantined, onReworkCancelled, onSnapshot, onError]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
      setIsConnected(false);
      console.log('Rework SSE connection closed');
    }
  }, []);

  useEffect(() => {
    if (enabled) {
      connect();
    } else {
      disconnect();
    }

    return () => {
      disconnect();
    };
  }, [enabled, connect, disconnect]);

  return {
    isConnected,
    lastEvent,
    reconnect: connect,
    disconnect
  };
}

