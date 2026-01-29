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
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttempts = useRef(0);
  const isConnectingRef = useRef(false);
  const maxReconnectAttempts = 10;

  // Store callbacks in refs to avoid recreating connect function
  const callbacksRef = useRef({
    onReworkQueued,
    onReworkAssigned,
    onReworkCompleted,
    onReworkReEntered,
    onReworkQuarantined,
    onReworkCancelled,
    onSnapshot,
    onError
  });

  // Update callback refs when they change
  useEffect(() => {
    callbacksRef.current = {
      onReworkQueued,
      onReworkAssigned,
      onReworkCompleted,
      onReworkReEntered,
      onReworkQuarantined,
      onReworkCancelled,
      onSnapshot,
      onError
    };
  }, [onReworkQueued, onReworkAssigned, onReworkCompleted, onReworkReEntered, onReworkQuarantined, onReworkCancelled, onSnapshot, onError]);

  const connect = useCallback(() => {
    if (!enabled || isConnectingRef.current || eventSourceRef.current) {
      return;
    }

    // Check max reconnect attempts
    if (reconnectAttempts.current >= maxReconnectAttempts) {
      console.error('Max SSE reconnection attempts reached. Stopping reconnections.');
      if (callbacksRef.current.onError) {
        callbacksRef.current.onError(new Error('Max reconnection attempts reached'));
      }
      return;
    }

    isConnectingRef.current = true;

    try {
      const token = localStorage.getItem('auth_tokens');
      const parsedTokens = token ? JSON.parse(token) : null;
      const accessToken = parsedTokens?.accessToken;

      if (!accessToken) {
        console.warn('No access token available for SSE connection');
        isConnectingRef.current = false;
        return;
      }

      // Create EventSource with token in URL (SSE doesn't support custom headers)
      // URL encode the token to handle special characters
      const url = `/api/v1/rework/events?token=${encodeURIComponent(accessToken)}`;
      const eventSource = new EventSource(url);

      eventSource.onopen = () => {
        console.log('Rework SSE connection established');
        setIsConnected(true);
        reconnectAttempts.current = 0;
        isConnectingRef.current = false;
      };

      eventSource.onerror = (error) => {
        console.error('Rework SSE connection error:', error);
        setIsConnected(false);
        isConnectingRef.current = false;
        
        // Check if connection closed immediately without opening (likely auth/rate limit error)
        // EventSource.CONNECTING = 0, EventSource.OPEN = 1, EventSource.CLOSED = 2
        const closedImmediately = eventSource.readyState === EventSource.CLOSED && !isConnected;
        
        // Close the current connection
        if (eventSourceRef.current) {
          eventSourceRef.current.close();
          eventSourceRef.current = null;
        }

        // Clear any pending reconnection
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }

        // If connection closed immediately and we've had multiple failures, likely auth/rate limit error
        // Stop retrying after 3 immediate failures to avoid infinite loop and rate limiting
        if (closedImmediately && reconnectAttempts.current >= 3) {
          console.error('SSE connection failed repeatedly. This may be an authentication or rate limit error. Please refresh the page or log in again.');
          if (callbacksRef.current.onError) {
            callbacksRef.current.onError(new Error('Connection failed. Please refresh the page or check your authentication.'));
          }
          return;
        }

        // Check if we should retry
        if (reconnectAttempts.current < maxReconnectAttempts) {
          // Exponential backoff: 1s, 2s, 4s, 8s, 16s, max 30s
          // Use longer delays to avoid rate limiting
          const delay = Math.min(2000 * Math.pow(2, reconnectAttempts.current), 60000); // Start at 2s, max 60s
          reconnectAttempts.current += 1;

          console.log(`Will reconnect to rework SSE in ${delay}ms (attempt ${reconnectAttempts.current}/${maxReconnectAttempts})`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectTimeoutRef.current = null;
            connect();
          }, delay);
        } else {
          console.error('Max SSE reconnection attempts reached');
          if (callbacksRef.current.onError) {
            callbacksRef.current.onError(new Error('Max reconnection attempts reached. Please refresh the page.'));
          }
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
        if (callbacksRef.current.onSnapshot) callbacksRef.current.onSnapshot(data);
      });

      // Rework events
      eventSource.addEventListener('reworkQueued', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkQueued', data, timestamp: new Date().toISOString() });
        if (callbacksRef.current.onReworkQueued) callbacksRef.current.onReworkQueued(data);
      });

      eventSource.addEventListener('reworkAssigned', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkAssigned', data, timestamp: new Date().toISOString() });
        if (callbacksRef.current.onReworkAssigned) callbacksRef.current.onReworkAssigned(data);
      });

      eventSource.addEventListener('reworkCompleted', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkCompleted', data, timestamp: new Date().toISOString() });
        if (callbacksRef.current.onReworkCompleted) callbacksRef.current.onReworkCompleted(data);
      });

      eventSource.addEventListener('reworkReEntered', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkReEntered', data, timestamp: new Date().toISOString() });
        if (callbacksRef.current.onReworkReEntered) callbacksRef.current.onReworkReEntered(data);
      });

      eventSource.addEventListener('reworkQuarantined', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkQuarantined', data, timestamp: new Date().toISOString() });
        if (callbacksRef.current.onReworkQuarantined) callbacksRef.current.onReworkQuarantined(data);
      });

      eventSource.addEventListener('reworkCancelled', (e) => {
        const data = JSON.parse(e.data);
        setLastEvent({ event: 'reworkCancelled', data, timestamp: new Date().toISOString() });
        if (callbacksRef.current.onReworkCancelled) callbacksRef.current.onReworkCancelled(data);
      });

      eventSourceRef.current = eventSource;
    } catch (error) {
      console.error('Error setting up rework SSE connection:', error);
      isConnectingRef.current = false;
      if (callbacksRef.current.onError) {
        callbacksRef.current.onError(error as Error);
      }
    }
  }, [enabled]);

  const disconnect = useCallback(() => {
    console.log('Disconnecting from rework SSE...');
    
    // Clear any pending reconnection
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    // Close the EventSource connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
      setIsConnected(false);
      console.log('Rework SSE connection closed');
    }

    // Reset flags
    isConnectingRef.current = false;
    reconnectAttempts.current = 0;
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
    // Only reconnect when enabled changes, not when connect/disconnect change
  }, [enabled]);

  return {
    isConnected,
    lastEvent,
    reconnect: connect,
    disconnect
  };
}

