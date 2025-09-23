/**
 * WebSocket Service
 * Robust client for real-time station status updates with reconnection and heartbeat
 */

type Listener = (message: any) => void;

class WebSocketService {
  private ws: WebSocket | null = null;
  private url: string;
  private reconnectIntervalMs = 3000;
  private maxReconnectIntervalMs = 30000;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private listeners: Listener[] = [];
  private isConnected = false;
  private reconnectTimeout: number | null = null;
  private heartbeatInterval: number | null = null;
  private heartbeatTimer: number | null = null;
  private heartbeatTimeoutMs = 15000;
  private pingIntervalMs = 10000;

  constructor(url: string) {
    this.url = url;
  }

  public connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.ws = new WebSocket(this.url);
    this.isConnected = false;
    this.clearReconnectTimeout();
    this.clearHeartbeat();

    this.ws.onopen = () => {
      this.isConnected = true;
      this.reconnectAttempts = 0;
      this.startHeartbeat();
      this.notify({ type: 'connectionStatus', status: 'connected' });
      // Request initial data
      this.send({ type: 'subscribe', channel: 'stations' });
    };

    this.ws.onmessage = (event) => {
      this.resetHeartbeat();
      try {
        const message = JSON.parse(event.data);
        this.notify(message);
      } catch (e) {
        // ignore parse errors
      }
    };

    this.ws.onclose = (event) => {
      this.isConnected = false;
      this.clearHeartbeat();
      this.notify({ type: 'connectionStatus', status: 'disconnected', code: event.code, reason: event.reason });
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      this.ws?.close();
      this.notify({ type: 'connectionStatus', status: 'error' });
    };
  }

  public disconnect(): void {
    if (this.ws) {
      this.clearReconnectTimeout();
      this.clearHeartbeat();
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
      this.isConnected = false;
      this.notify({ type: 'connectionStatus', status: 'disconnected' });
    }
  }

  public send(message: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  public addListener(listener: Listener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  public getIsConnected(): boolean {
    return this.isConnected;
  }

  private notify(message: any): void {
    this.listeners.forEach(l => l(message));
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.notify({ type: 'connectionStatus', status: 'failedToConnect' });
      return;
    }
    const delay = Math.min(this.reconnectIntervalMs * Math.pow(2, this.reconnectAttempts), this.maxReconnectIntervalMs);
    this.reconnectTimeout = window.setTimeout(() => {
      this.reconnectAttempts++;
      this.connect();
    }, delay);
  }

  private clearReconnectTimeout(): void {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
  }

  private startHeartbeat(): void {
    this.clearHeartbeat();
    this.heartbeatInterval = window.setInterval(() => {
      this.send({ type: 'ping' });
      this.heartbeatTimer = window.setTimeout(() => {
        this.ws?.close(1001, 'Heartbeat timeout');
      }, this.heartbeatTimeoutMs);
    }, this.pingIntervalMs);
  }

  private resetHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    this.resetHeartbeat();
  }
}

const websocketService = new WebSocketService((import.meta as any).env?.VITE_WEBSOCKET_URL || 'ws://localhost:8080');
export default websocketService;


