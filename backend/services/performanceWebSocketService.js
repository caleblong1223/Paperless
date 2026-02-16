/**
 * Performance Monitoring WebSocket Service
 * Real-time performance metrics streaming for connected clients
 */

import { EventEmitter } from 'events';
import { manufacturingLogger } from '../middleware/logger.js';
import performanceMonitoringService from './performanceMonitoringService.js';

class PerformanceWebSocketService extends EventEmitter {
  constructor() {
    super();
    this.clients = new Map(); // Map WebSocket to client info
    this.metricsInterval = null;
    this.isStreaming = false;
    this.initializeService();
  }

  /**
   * Initialize the performance WebSocket service
   */
  initializeService() {
    manufacturingLogger.info('Performance WebSocket service initialized');
    
    // Start metrics streaming
    this.startMetricsStreaming();
    
    // Set up periodic recommendation generation
    this.setupRecommendationGeneration();
  }

  /**
   * Add a WebSocket client
   */
  addClient(ws, clientInfo = {}) {
    const clientId = this.generateClientId();
    const client = {
      id: clientId,
      ws,
      subscriptions: new Set(['metrics', 'alerts', 'recommendations']),
      filters: {
        timeRange: '1h',
        metrics: ['response_time', 'throughput', 'error_rate'],
        severity: ['critical', 'warning'],
        priority: ['high', 'critical']
      },
      connectedAt: new Date(),
      lastPing: new Date(),
      ...clientInfo
    };

    this.clients.set(ws, client);

    // Send welcome message
    this.sendToClient(ws, {
      type: 'connection_established',
      clientId,
      timestamp: new Date().toISOString(),
      message: 'Connected to Performance Monitoring Service',
      availableSubscriptions: ['metrics', 'alerts', 'recommendations', 'health_score']
    });

    // Send initial data
    this.sendInitialData(ws);

    manufacturingLogger.info('Performance WebSocket client connected', {
      clientId,
      totalClients: this.clients.size
    });

    return clientId;
  }

  /**
   * Remove a WebSocket client
   */
  removeClient(ws) {
    const client = this.clients.get(ws);
    if (client) {
      this.clients.delete(ws);
      manufacturingLogger.info('Performance WebSocket client disconnected', {
        clientId: client.id,
        totalClients: this.clients.size
      });
    }
  }

  /**
   * Handle client message
   */
  handleClientMessage(ws, message) {
    try {
      const data = JSON.parse(message);
      const client = this.clients.get(ws);

      if (!client) {
        this.sendError(ws, 'Client not found');
        return;
      }

      switch (data.type) {
        case 'subscribe':
          this.handleSubscription(ws, data);
          break;
        case 'unsubscribe':
          this.handleUnsubscription(ws, data);
          break;
        case 'update_filters':
          this.handleFilterUpdate(ws, data);
          break;
        case 'ping':
          this.handlePing(ws);
          break;
        case 'get_metrics':
          this.sendMetrics(ws);
          break;
        case 'get_alerts':
          this.sendAlerts(ws);
          break;
        case 'get_recommendations':
          this.sendRecommendations(ws);
          break;
        case 'acknowledge_alert':
          this.handleAlertAcknowledgment(ws, data);
          break;
        case 'resolve_alert':
          this.handleAlertResolution(ws, data);
          break;
        default:
          this.sendError(ws, `Unknown message type: ${data.type}`);
      }
    } catch (error) {
      manufacturingLogger.error('Error handling client message', {
        error: error.message,
        message
      });
      this.sendError(ws, 'Invalid message format');
    }
  }

  /**
   * Handle subscription request
   */
  handleSubscription(ws, data) {
    const client = this.clients.get(ws);
    if (!client) return;

    const { subscriptions } = data;
    if (Array.isArray(subscriptions)) {
      subscriptions.forEach(sub => client.subscriptions.add(sub));
    } else if (typeof subscriptions === 'string') {
      client.subscriptions.add(subscriptions);
    }

    this.sendToClient(ws, {
      type: 'subscription_updated',
      subscriptions: Array.from(client.subscriptions),
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle unsubscription request
   */
  handleUnsubscription(ws, data) {
    const client = this.clients.get(ws);
    if (!client) return;

    const { subscriptions } = data;
    if (Array.isArray(subscriptions)) {
      subscriptions.forEach(sub => client.subscriptions.delete(sub));
    } else if (typeof subscriptions === 'string') {
      client.subscriptions.delete(subscriptions);
    }

    this.sendToClient(ws, {
      type: 'subscription_updated',
      subscriptions: Array.from(client.subscriptions),
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle filter update
   */
  handleFilterUpdate(ws, data) {
    const client = this.clients.get(ws);
    if (!client) return;

    const { filters } = data;
    if (filters) {
      client.filters = { ...client.filters, ...filters };
    }

    this.sendToClient(ws, {
      type: 'filters_updated',
      filters: client.filters,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle ping
   */
  handlePing(ws) {
    const client = this.clients.get(ws);
    if (client) {
      client.lastPing = new Date();
    }

    this.sendToClient(ws, {
      type: 'pong',
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle alert acknowledgment
   */
  async handleAlertAcknowledgment(ws, data) {
    try {
      const { alertId, userId, notes } = data;
      await performanceMonitoringService.acknowledgeAlert(alertId, userId, notes);
      
      this.sendToClient(ws, {
        type: 'alert_acknowledged',
        alertId,
        timestamp: new Date().toISOString()
      });

      // Broadcast to all clients
      this.broadcast({
        type: 'alert_updated',
        alertId,
        status: 'acknowledged',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      this.sendError(ws, `Failed to acknowledge alert: ${error.message}`);
    }
  }

  /**
   * Handle alert resolution
   */
  async handleAlertResolution(ws, data) {
    try {
      const { alertId, userId, notes } = data;
      await performanceMonitoringService.resolveAlert(alertId, userId, notes);
      
      this.sendToClient(ws, {
        type: 'alert_resolved',
        alertId,
        timestamp: new Date().toISOString()
      });

      // Broadcast to all clients
      this.broadcast({
        type: 'alert_updated',
        alertId,
        status: 'resolved',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      this.sendError(ws, `Failed to resolve alert: ${error.message}`);
    }
  }

  /**
   * Send initial data to client
   */
  async sendInitialData(ws) {
    try {
      const [metrics, alerts, recommendations, healthScore] = await Promise.all([
        performanceMonitoringService.getAllMetrics('1h'),
        performanceMonitoringService.getAlerts({ status: 'active', limit: 10 }),
        performanceMonitoringService.getOptimizationRecommendations({ status: 'pending' }),
        performanceMonitoringService.getHealthScore()
      ]);

      this.sendToClient(ws, {
        type: 'initial_data',
        data: {
          metrics,
          alerts,
          recommendations,
          healthScore
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      manufacturingLogger.error('Error sending initial data', {
        error: error.message
      });
    }
  }

  /**
   * Send metrics to client
   */
  async sendMetrics(ws) {
    try {
      const client = this.clients.get(ws);
      if (!client) return;

      const metrics = await performanceMonitoringService.getAllMetrics(client.filters.timeRange);
      this.sendToClient(ws, {
        type: 'metrics_update',
        data: metrics,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      manufacturingLogger.error('Error sending metrics', {
        error: error.message
      });
    }
  }

  /**
   * Send alerts to client
   */
  async sendAlerts(ws) {
    try {
      const client = this.clients.get(ws);
      if (!client) return;

      const alerts = await performanceMonitoringService.getAlerts({
        status: 'active',
        severity: client.filters.severity,
        limit: 50
      });

      this.sendToClient(ws, {
        type: 'alerts_update',
        data: alerts,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      manufacturingLogger.error('Error sending alerts', {
        error: error.message
      });
    }
  }

  /**
   * Send recommendations to client
   */
  async sendRecommendations(ws) {
    try {
      const client = this.clients.get(ws);
      if (!client) return;

      const recommendations = await performanceMonitoringService.getOptimizationRecommendations({
        status: 'pending',
        priority: client.filters.priority
      });

      this.sendToClient(ws, {
        type: 'recommendations_update',
        data: recommendations,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      manufacturingLogger.error('Error sending recommendations', {
        error: error.message
      });
    }
  }

  /**
   * Start metrics streaming
   */
  startMetricsStreaming() {
    if (this.isStreaming) return;

    this.isStreaming = true;
    this.metricsInterval = setInterval(async () => {
      try {
        await this.broadcastMetrics();
        await this.broadcastHealthScore();
      } catch (error) {
        manufacturingLogger.error('Error in metrics streaming', {
          error: error.message
        });
      }
    }, 30000); // Update every 30 seconds

    manufacturingLogger.info('Performance metrics streaming started');
  }

  /**
   * Stop metrics streaming
   */
  stopMetricsStreaming() {
    if (this.metricsInterval) {
      clearInterval(this.metricsInterval);
      this.metricsInterval = null;
    }
    this.isStreaming = false;
    manufacturingLogger.info('Performance metrics streaming stopped');
  }

  /**
   * Broadcast metrics to all subscribed clients
   */
  async broadcastMetrics() {
    if (this.clients.size === 0) return;

    try {
      const metrics = await performanceMonitoringService.getAllMetrics('1h');
      
      this.broadcast({
        type: 'metrics_update',
        data: metrics,
        timestamp: new Date().toISOString()
      }, 'metrics');
    } catch (error) {
      manufacturingLogger.error('Error broadcasting metrics', {
        error: error.message
      });
    }
  }

  /**
   * Broadcast health score to all subscribed clients
   */
  async broadcastHealthScore() {
    if (this.clients.size === 0) return;

    try {
      const healthScore = await performanceMonitoringService.getHealthScore();
      
      this.broadcast({
        type: 'health_score_update',
        data: { healthScore },
        timestamp: new Date().toISOString()
      }, 'metrics');
    } catch (error) {
      manufacturingLogger.error('Error broadcasting health score', {
        error: error.message
      });
    }
  }

  /**
   * Broadcast alerts to all subscribed clients
   */
  async broadcastAlerts() {
    if (this.clients.size === 0) return;

    try {
      const alerts = await performanceMonitoringService.getAlerts({ status: 'active', limit: 10 });
      
      this.broadcast({
        type: 'alerts_update',
        data: alerts,
        timestamp: new Date().toISOString()
      }, 'alerts');
    } catch (error) {
      manufacturingLogger.error('Error broadcasting alerts', {
        error: error.message
      });
    }
  }

  /**
   * Broadcast recommendations to all subscribed clients
   */
  async broadcastRecommendations() {
    if (this.clients.size === 0) return;

    try {
      const recommendations = await performanceMonitoringService.getOptimizationRecommendations({ status: 'pending' });
      
      this.broadcast({
        type: 'recommendations_update',
        data: recommendations,
        timestamp: new Date().toISOString()
      }, 'recommendations');
    } catch (error) {
      manufacturingLogger.error('Error broadcasting recommendations', {
        error: error.message
      });
    }
  }

  /**
   * Broadcast message to all clients
   */
  broadcast(message, subscriptionType = null) {
    const deadClients = [];

    this.clients.forEach((client, ws) => {
      try {
        // Check if client is subscribed to this type of message
        if (subscriptionType && !client.subscriptions.has(subscriptionType)) {
          return;
        }

        // Check if client is still connected
        if (ws.readyState !== ws.OPEN) {
          deadClients.push(ws);
          return;
        }

        this.sendToClient(ws, message);
      } catch (error) {
        manufacturingLogger.error('Error broadcasting to client', {
          clientId: client.id,
          error: error.message
        });
        deadClients.push(ws);
      }
    });

    // Clean up dead clients
    deadClients.forEach(ws => this.removeClient(ws));
  }

  /**
   * Send message to specific client
   */
  sendToClient(ws, message) {
    try {
      if (ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify(message));
      }
    } catch (error) {
      manufacturingLogger.error('Error sending message to client', {
        error: error.message
      });
    }
  }

  /**
   * Send error to client
   */
  sendError(ws, message) {
    this.sendToClient(ws, {
      type: 'error',
      message,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Generate unique client ID
   */
  generateClientId() {
    return `perf_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Setup periodic recommendation generation
   */
  setupRecommendationGeneration() {
    // Generate recommendations every hour
    setInterval(async () => {
      try {
        // This would typically be called by Station 4 service
        // but we can also generate general recommendations here
        await this.broadcastRecommendations();
      } catch (error) {
        manufacturingLogger.error('Error in recommendation generation', {
          error: error.message
        });
      }
    }, 3600000); // 1 hour
  }

  /**
   * Get connected clients count
   */
  getConnectedClientsCount() {
    return this.clients.size;
  }

  /**
   * Get client info
   */
  getClientInfo(ws) {
    return this.clients.get(ws);
  }

  /**
   * Handle client disconnection
   */
  handleClientDisconnect(ws) {
    this.removeClient(ws);
  }

  /**
   * Handle client errors
   */
  handleClientError(ws, error) {
    const client = this.clients.get(ws);
    manufacturingLogger.error('Performance WebSocket client error', {
      clientId: client?.id || 'unknown',
      error: error.message,
      stack: error.stack
    });
    
    // Remove the client on error
    this.clients.delete(ws);
  }

  /**
   * Start metric broadcasting
   */
  startMetricBroadcast(intervalMs = 5000) {
    this.startMetricsStreaming(intervalMs);
  }

  /**
   * Stop metric broadcasting
   */
  stopMetricBroadcast() {
    this.stopMetricsStreaming();
  }

  /**
   * Close WebSocket server
   */
  close() {
    this.cleanup();
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
  }

  /**
   * Cleanup service
   */
  cleanup() {
    this.stopMetricsStreaming();
    this.clients.clear();
    this.removeAllListeners();
    manufacturingLogger.info('Performance WebSocket service cleaned up');
  }
}

export default new PerformanceWebSocketService();
