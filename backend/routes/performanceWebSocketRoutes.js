/**
 * Performance Monitoring WebSocket Routes
 * WebSocket endpoints for real-time performance monitoring
 */

import express from 'express';
import WebSocket from 'ws';
import performanceWebSocketService from '../services/performanceWebSocketService.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireRole } from '../middleware/roleAuth.js';

const router = express.Router();

/**
 * WebSocket endpoint for performance monitoring
 * GET /api/v1/performance-monitoring/ws
 */
router.get('/ws', authenticateToken, requireRole(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']), (req, res) => {
  // Upgrade HTTP connection to WebSocket
  if (req.headers.upgrade !== 'websocket') {
    return res.status(400).json({
      success: false,
      error: 'Expected WebSocket upgrade'
    });
  }

  // Create WebSocket server for this connection
  const wss = new WebSocket.Server({ noServer: true });
  
  wss.handleUpgrade(req, req.socket, Buffer.alloc(0), (ws) => {
    wss.emit('connection', ws, req);
  });

  wss.on('connection', (ws, request) => {
    // Add client to performance WebSocket service
    const clientId = performanceWebSocketService.addClient(ws, {
      userId: req.user.id,
      username: req.user.username,
      role: req.user.role,
      ip: request.socket.remoteAddress,
      userAgent: request.headers['user-agent']
    });

    // Handle client messages
    ws.on('message', (message) => {
      performanceWebSocketService.handleClientMessage(ws, message);
    });

    // Handle client disconnect
    ws.on('close', () => {
      performanceWebSocketService.removeClient(ws);
    });

    // Handle errors
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      performanceWebSocketService.removeClient(ws);
    });

    // Send connection established message
    ws.send(JSON.stringify({
      type: 'connection_established',
      clientId,
      timestamp: new Date().toISOString(),
      message: 'Connected to Performance Monitoring WebSocket'
    }));
  });
});

/**
 * Server-Sent Events endpoint for performance monitoring
 * GET /api/v1/performance-monitoring/events
 */
router.get('/events', authenticateToken, requireRole(['STATION_INSPECTOR', 'PRODUCTION_SUPERVISOR', 'QC_MANAGER', 'SYSTEM_ADMIN']), (req, res) => {
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Cache-Control');
  res.flushHeaders?.();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Send initial connection message
  sendEvent('connection', {
    message: 'Connected to Performance Monitoring Events',
    timestamp: new Date().toISOString(),
    clientId: `sse_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  });

  // Set up event handlers
  const eventHandlers = {
    metrics_update: (data) => sendEvent('metrics', data),
    alerts_update: (data) => sendEvent('alerts', data),
    recommendations_update: (data) => sendEvent('recommendations', data),
    health_score_update: (data) => sendEvent('health_score', data),
    alert_updated: (data) => sendEvent('alert_updated', data)
  };

  // Subscribe to performance events
  Object.entries(eventHandlers).forEach(([event, handler]) => {
    performanceWebSocketService.on(event, handler);
  });

  // Send heartbeat every 30 seconds
  const heartbeat = setInterval(() => {
    sendEvent('heartbeat', { timestamp: new Date().toISOString() });
  }, 30000);

  // Handle client disconnect
  req.on('close', () => {
    clearInterval(heartbeat);
    
    // Remove event listeners
    Object.entries(eventHandlers).forEach(([event, handler]) => {
      performanceWebSocketService.removeListener(event, handler);
    });
  });

  // Send initial data
  performanceWebSocketService.sendInitialData({
    send: (data) => {
      try {
        const message = JSON.parse(data);
        sendEvent(message.type, message);
      } catch (error) {
        console.error('Error sending initial data via SSE:', error);
      }
    }
  });
});

/**
 * Get WebSocket service status
 * GET /api/v1/performance-monitoring/ws/status
 */
router.get('/ws/status', authenticateToken, requireRole(['SYSTEM_ADMIN']), (req, res) => {
  res.json({
    success: true,
    data: {
      connectedClients: performanceWebSocketService.getConnectedClientsCount(),
      isStreaming: performanceWebSocketService.isStreaming,
      timestamp: new Date().toISOString()
    }
  });
});

export default router;
