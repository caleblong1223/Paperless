// Main route configuration for manufacturing API
// RESTful routes for solar panel production workflow

import express from 'express';
import { config } from '../config/index.js';
import { databaseManager } from '../config/index.js';
import { successResponse, errorResponse } from '../utils/index.js';

// Import route modules
import authRoutes from './auth.js';
import barcodeRoutes from './barcode.js';
import panelsRoutes from './panels.js';
import stationsRoutes from './stations.js';
import inspectionsRoutes from './inspections.js';
import palletsRoutes from './pallets.js';
import labelPrintingRoutes from './label-printing.js';
import labelRulesRoutes from './label-rules.js';
import customersRoutes from './customers.js';
import analyticsRoutes from './analytics.js';
import apiRoutes from './api.js';
import reworkRoutes from './rework.js';
import barcodeManagementRoutes from './barcodeManagement.js';

const router = express.Router();

// Root endpoint
router.get('/', (req, res) => {
  const apiInfo = {
    service: '🏭 Solar Panel Production Tracking API',
    version: '1.0.0',
    environment: config.environment,
    manufacturing: {
      maxStations: config.manufacturing.maxConcurrentStations,
      supportedPanelTypes: [
        ...config.manufacturing.dualLineConfig.line1.panelTypes,
        ...config.manufacturing.dualLineConfig.line2.panelTypes
      ],
      lines: {
        line1: config.manufacturing.dualLineConfig.line1,
        line2: config.manufacturing.dualLineConfig.line2
      }
    }
  };

  res.json(successResponse(apiInfo, '🏭 Solar Panel Production Tracking API'));
});

// Health check endpoints
const healthCheckHandler = async (req, res) => {
  try {
    const dbHealth = await databaseManager.getHealthStatus();
    
    res.status(200).json({ 
      success: true,
      status: 'healthy',
      timestamp: req.timestamp || new Date().toISOString(),
      service: 'solar-panel-tracking-api',
      version: '1.0.0',
      environment: config.environment,
      database: dbHealth,
      manufacturing: {
        maxStations: config.manufacturing.maxConcurrentStations,
        stationTimeout: config.manufacturing.stationTimeoutMs,
        barcodeFormatRegex: config.manufacturing.barcodeFormat.source
      }
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      status: 'unhealthy',
      error: 'Health check failed',
      timestamp: req.timestamp || new Date().toISOString(),
      details: config.environment === 'development' ? error.message : undefined
    });
  }
};

router.get('/health', healthCheckHandler);
// Also provide health endpoint at /api/v1/health for services that expect it
router.get('/api/v1/health', healthCheckHandler);
router.get('/api/v1/status', async (req, res) => {
  try {
    const dbHealth = await databaseManager.getHealthStatus();

    res.status(200).json({
      success: true,
      status: 'operational',
      version: '1.0.0',
      environment: config.environment,
      timestamp: req.timestamp || new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      database: {
        status: dbHealth.status,
        responseTime: dbHealth.responseTime,
        connections: {
          total: dbHealth.totalConnections,
          idle: dbHealth.idleConnections,
          waiting: dbHealth.waitingConnections
        }
      }
    });
  } catch (error) {
    console.error('Status check failed:', error);
    res.status(500).json({
      success: false,
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

router.get('/status', async (req, res) => {
  try {
    const dbHealth = await databaseManager.getHealthStatus();
    
    res.status(200).json({ 
      success: true,
      status: 'operational',
      version: '1.0.0',
      environment: config.environment,
      timestamp: req.timestamp || new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      database: {
        status: dbHealth.status,
        responseTime: dbHealth.responseTime,
        connections: {
          total: dbHealth.totalConnections,
          idle: dbHealth.idleConnections,
          waiting: dbHealth.waitingConnections
        }
      },
      manufacturing: {
        maxConcurrentStations: config.manufacturing.maxConcurrentStations,
        supportedPanelTypes: [
          ...config.manufacturing.dualLineConfig.line1.panelTypes,
          ...config.manufacturing.dualLineConfig.line2.panelTypes
        ]
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Status check failed',
      timestamp: req.timestamp || new Date().toISOString(),
      details: config.environment === 'development' ? error.message : undefined
    });
  }
});

// Ready endpoint for Kubernetes/Docker health checks
router.get('/ready', async (req, res) => {
  try {
    const dbHealth = await databaseManager.getHealthStatus();
    
    if (dbHealth.status === 'healthy') {
      res.status(200).json({
        success: true,
        status: 'ready',
        timestamp: req.timestamp || new Date().toISOString()
      });
    } else {
      res.status(503).json({
        success: false,
        status: 'not ready',
        reason: 'Database not healthy',
        timestamp: req.timestamp || new Date().toISOString()
      });
    }
  } catch (error) {
    res.status(503).json({
      success: false,
      status: 'not ready',
      reason: 'Health check failed',
      timestamp: req.timestamp || new Date().toISOString()
    });
  }
});

// Dynamic route imports for modules not yet imported above
const stationRoutes = await import('./stations.js');
const panelRoutes = await import('./panels.js');
const manufacturingOrderRoutes = await import('./manufacturing-orders.js');
const inspectionRoutes = await import('./inspections.js');
const palletRoutes = await import('./pallets.js');
const performanceRoutes = await import('./performance.js');
const metricsRoutes = await import('./metrics.js');
const errorHandlingRoutes = await import('./errorHandling.js');
const securityEventsRoutes = await import('./securityEvents.js');
const complianceRoutes = await import('./compliance.js');
const securityKeysRoutes = await import('./securityKeys.js');
const securityRetentionRoutes = await import('./securityRetention.js');

// Task 5 route imports
const lineSpecificTestsRoutes = await import('./lineSpecificTests.js');
const manualEntryRoutes = await import('./manualEntry.js');
const reworkFlowRoutes = await import('./reworkFlow.js');
const stationPerformanceRoutes = await import('./stationPerformance.js');

// Task 8 route imports
const offlineRoutes = await import('./offline.js');
const syncRoutes = await import('./sync.js');
const station3Routes = await import('./station3.js');
const usbExportRoutes = await import('./usbExport.js');
const exportsRoutes = await import('./exports.js');

// Task 18 route imports
const scheduledExportsRoutes = await import('./scheduledExports.js');

// Task 19 route imports
const importRoutes = await import('./import.js');

// EL and Sun Simulator route imports
const elRoutes = await import('./el.js');

// Task 9.13 route imports
const performanceMonitoringRoutes = await import('./performanceMonitoringRoutes.js');
const performanceWebSocketRoutes = await import('./performanceWebSocketRoutes.js');


// API v1 base route with available endpoints info
router.get('/api/v1', (req, res) => {
  res.json(successResponse({
    message: 'Solar Panel Production Tracking API v1',
    version: '1.0.0',
    availableEndpoints: {
      auth: '/api/v1/auth',
      barcode: '/api/v1/barcode',
      stations: '/api/v1/stations',
      panels: '/api/v1/panels', 
      inspections: '/api/v1/inspections',
      pallets: '/api/v1/pallets',
      labelPrinting: '/api/v1/label-printing',
      performance: '/api/v1/performance',
      errorHandling: '/api/v1/error-handling',
      securityEvents: '/api/v1/security-events',
      compliance: '/api/v1/compliance',
      securityKeys: '/api/v1/security/keys',
      securityRetention: '/api/v1/security/retention',
      lineSpecificTests: '/api/v1/line-specific-tests',
      manualEntry: '/api/v1/manual-entry',
      reworkFlow: '/api/v1/rework-flow',
      stationPerformance: '/api/v1/station-performance',
      offline: '/api/v1/offline',
      sync: '/api/v1/sync',
      station3: '/api/v1/stations/3',
      usbExport: '/api/v1/usb-export',
      scheduledExports: '/api/v1/scheduled-exports',
      import: '/api/v1/import',
      performance: '/api/v1/performance',
      performanceMonitoring: '/api/v1/performance-monitoring',
      performanceWebSocket: '/api/v1/performance-monitoring/ws',
      userErrors: '/api/v1/user-errors'
    },
    documentation: 'Each endpoint provides detailed documentation in 501 responses until implemented',
    features: {
      authentication: 'JWT-based with role-based access control',
      barcodeSanning: 'Supports CRSYYFBPP##### format',
      dualLineSupport: 'Line 1 (36,40,60,72) and Line 2 (144)',
      offlineCapability: 'PWA with IndexedDB storage',
      realTimeTracking: 'Live production monitoring'
    }
  }, 'API v1 Base'));
});

// Mount route modules
router.use('/api/v1/auth', authRoutes);
router.use('/api/v1/barcode', barcodeRoutes);
// Mount Station 3 routes before generic `/stations` routes so `/stations/3/*`
// is not swallowed by dynamic station routes like `/:id`.
router.use('/api/v1/stations/3', station3Routes.default);
router.use('/api/v1/stations', stationsRoutes);
router.use('/api/v1/panels', panelsRoutes);
router.use('/api/v1/manufacturing-orders', manufacturingOrderRoutes.default);
router.use('/api/v1/inspections', inspectionsRoutes);
router.use('/api/v1/pallets', palletsRoutes);
router.use('/api/v1/label-printing', labelPrintingRoutes);
router.use('/api/v1/label-rules', labelRulesRoutes);
router.use('/api/v1/customers', customersRoutes);
router.use('/api/v1/performance', performanceRoutes.default);
router.use('/api/v1/metrics', metricsRoutes.default);
router.use('/api/v1/security-events', securityEventsRoutes.default);
router.use('/api/v1/compliance', complianceRoutes.default);
router.use('/api/v1/security', securityKeysRoutes.default);
router.use('/api/v1/security', securityRetentionRoutes.default);
router.use('/api/v1/error-handling', errorHandlingRoutes.default);

// Task 5 route mounting
router.use('/api/v1/line-specific-tests', lineSpecificTestsRoutes.default);
router.use('/api/v1/manual-entry', manualEntryRoutes.default);
router.use('/api/v1/rework-flow', reworkFlowRoutes.default);
router.use('/api/v1/station-performance', stationPerformanceRoutes.default);

// Task 8 route mounting
router.use('/api/v1/offline', offlineRoutes.default);
router.use('/api/v1/sync', syncRoutes.default);
// Station 4 routes are handled by the main stations router at /api/v1/stations
router.use('/api/v1/usb-export', usbExportRoutes.default);
router.use('/api/v1/exports', exportsRoutes.default);

// Task 18 route mounting
router.use('/api/v1/scheduled-exports', scheduledExportsRoutes.default);

// Task 19 route mounting
router.use('/api/v1/import', importRoutes.default);

// EL and Sun Simulator route mounting
router.use('/api/v1/el', elRoutes.default);

// Task 9.13 route mounting
router.use('/api/v1/performance-monitoring', performanceMonitoringRoutes.default);
router.use('/api/v1/performance-monitoring', performanceWebSocketRoutes.default);

// User error reporting routes (test with unique path)
const userErrorReportingRoutes = await import('./errors.js');
router.use('/api/v1/user-errors', userErrorReportingRoutes.default);
router.use('/debug-user-errors', userErrorReportingRoutes.default);
console.log('✅ User error reporting routes mounted at /debug-user-errors');
console.log('Routes object:', typeof userErrorReportingRoutes.default);

// Mount API documentation routes
router.use('/api/v1', apiRoutes);

// Mount analytics routes AFTER apiRoutes to avoid conflicts
router.use('/api/v1/analytics', analyticsRoutes);

// Rework management routes
router.use('/api/v1/rework', reworkRoutes);

// Barcode management routes
router.use('/api/v1', barcodeManagementRoutes);

// Note: Catch-all route moved to server.js to ensure it's the last route checked

export default router;
