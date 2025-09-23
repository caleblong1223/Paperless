/**
 * Performance Monitoring WebSocket Service
 * Frontend service for real-time performance monitoring via WebSocket
 */

import { performanceMonitoringService } from './performanceMonitoringService';

export interface PerformanceWebSocketMessage {
  type: string;
  data?: any;
  timestamp: string;
  clientId?: string;
  message?: string;
}

export interface PerformanceWebSocketClient {
  id: string;
  subscriptions: Set<string>;
  filters: {
    timeRange: string;
    metrics: string[];
    severity: string[];
    priority: string[];
  };
  connectedAt: Date;
  lastPing: Date;
}

class PerformanceWebSocketService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private isConnecting = false;
  private messageHandlers = new Map<string, ((data: any) => void)[]>();
  private pingInterval: NodeJS.Timeout | null = null;
  private clientInfo: PerformanceWebSocketClient | null = null;

  constructor() {
    this.connect();
  }

  /**
   * Connect to WebSocket server
   */
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isConnecting || (this.ws && this.ws.readyState === WebSocket.OPEN)) {
        resolve();
        return;
      }

      this.isConnecting = true;

      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/api/v1/performance-monitoring/ws`;
        
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          console.log('Performance WebSocket connected');
          this.isConnecting = false;
          this.reconnectAttempts = 0;
          this.startPing();
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event);
        };

        this.ws.onclose = (event) => {
          console.log('Performance WebSocket disconnected', event);
          this.isConnecting = false;
          this.stopPing();
          this.handleReconnect();
        };

        this.ws.onerror = (error) => {
          console.error('Performance WebSocket error:', error);
          this.isConnecting = false;
          reject(error);
        };

      } catch (error) {
        this.isConnecting = false;
        reject(error);
      }
    });
  }

  /**
   * Disconnect from WebSocket server
   */
  disconnect() {
    this.stopPing();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.clientInfo = null;
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(event: MessageEvent) {
    try {
      const message: PerformanceWebSocketMessage = JSON.parse(event.data);
      
      // Update client info if provided
      if (message.clientId && !this.clientInfo) {
        this.clientInfo = {
          id: message.clientId,
          subscriptions: new Set(['metrics', 'alerts', 'recommendations']),
          filters: {
            timeRange: '1h',
            metrics: ['response_time', 'throughput', 'error_rate'],
            severity: ['critical', 'warning'],
            priority: ['high', 'critical']
          },
          connectedAt: new Date(),
          lastPing: new Date()
        };
      }

      // Call registered handlers
      const handlers = this.messageHandlers.get(message.type) || [];
      handlers.forEach(handler => {
        try {
          handler(message.data || message);
        } catch (error) {
          console.error('Error in message handler:', error);
        }
      });

    } catch (error) {
      console.error('Error parsing WebSocket message:', error);
    }
  }

  /**
   * Send message to server
   */
  private sendMessage(message: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn('WebSocket not connected, cannot send message:', message);
    }
  }

  /**
   * Subscribe to message types
   */
  on(messageType: string, handler: (data: any) => void) {
    if (!this.messageHandlers.has(messageType)) {
      this.messageHandlers.set(messageType, []);
    }
    this.messageHandlers.get(messageType)!.push(handler);

    // Return unsubscribe function
    return () => {
      const handlers = this.messageHandlers.get(messageType);
      if (handlers) {
        const index = handlers.indexOf(handler);
        if (index > -1) {
          handlers.splice(index, 1);
        }
      }
    };
  }

  /**
   * Subscribe to specific data types
   */
  subscribe(subscriptions: string | string[]) {
    const subs = Array.isArray(subscriptions) ? subscriptions : [subscriptions];
    this.sendMessage({
      type: 'subscribe',
      subscriptions: subs
    });
  }

  /**
   * Unsubscribe from specific data types
   */
  unsubscribe(subscriptions: string | string[]) {
    const subs = Array.isArray(subscriptions) ? subscriptions : [subscriptions];
    this.sendMessage({
      type: 'unsubscribe',
      subscriptions: subs
    });
  }

  /**
   * Update filters
   */
  updateFilters(filters: Partial<PerformanceWebSocketClient['filters']>) {
    this.sendMessage({
      type: 'update_filters',
      filters
    });
  }

  /**
   * Request metrics update
   */
  requestMetrics() {
    this.sendMessage({
      type: 'get_metrics'
    });
  }

  /**
   * Request alerts update
   */
  requestAlerts() {
    this.sendMessage({
      type: 'get_alerts'
    });
  }

  /**
   * Request recommendations update
   */
  requestRecommendations() {
    this.sendMessage({
      type: 'get_recommendations'
    });
  }

  /**
   * Acknowledge alert
   */
  acknowledgeAlert(alertId: string, userId: string, notes?: string) {
    this.sendMessage({
      type: 'acknowledge_alert',
      alertId,
      userId,
      notes
    });
  }

  /**
   * Resolve alert
   */
  resolveAlert(alertId: string, userId: string, notes?: string) {
    this.sendMessage({
      type: 'resolve_alert',
      alertId,
      userId,
      notes
    });
  }

  /**
   * Handle reconnection
   */
  private handleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('Max reconnection attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);

    console.log(`Attempting to reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`);

    setTimeout(() => {
      this.connect().catch(error => {
        console.error('Reconnection failed:', error);
      });
    }, delay);
  }

  /**
   * Start ping interval
   */
  private startPing() {
    this.pingInterval = setInterval(() => {
      this.sendMessage({
        type: 'ping'
      });
    }, 30000); // Ping every 30 seconds
  }

  /**
   * Stop ping interval
   */
  private stopPing() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  /**
   * Get connection status
   */
  getConnectionStatus(): 'connecting' | 'connected' | 'disconnected' | 'error' {
    if (this.isConnecting) return 'connecting';
    if (this.ws) {
      switch (this.ws.readyState) {
        case WebSocket.CONNECTING: return 'connecting';
        case WebSocket.OPEN: return 'connected';
        case WebSocket.CLOSING:
        case WebSocket.CLOSED: return 'disconnected';
        default: return 'error';
      }
    }
    return 'disconnected';
  }

  /**
   * Get client info
   */
  getClientInfo(): PerformanceWebSocketClient | null {
    return this.clientInfo;
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * Get reconnection attempts
   */
  getReconnectAttempts(): number {
    return this.reconnectAttempts;
  }
}

export const performanceWebSocketService = new PerformanceWebSocketService();
