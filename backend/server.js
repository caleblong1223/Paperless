// Solar Panel Production Tracking System - Main Server
// Manufacturing-optimized Express server for dual-line production

import express from 'express';
import cors from 'cors';
import https from 'https';
import fs from 'fs';
import path from 'path';

console.log('Step 1: Basic Express app');
const app = express();
let httpServer = null;

console.log('Step 2: Importing config...');
const { config, validateEnvironment } = await import('./config/environment.js');
console.log('✅ Config imported');

console.log('Step 3: Validating environment...');
try {
  const { envValidationService } = await import('./services/envValidationService.js');
  const validationResults = envValidationService.validateRuntimeSecrets();

  if (!envValidationService.isValidForProduction()) {
    console.log('❌ Environment validation failed:');
    validationResults.errors.forEach(error => {
      console.log(`  - ${error.category}: ${error.message}`);
    });
    process.exit(1);
  }

  console.log('✅ Environment validated');
  if (validationResults.warnings.length > 0) {
    console.log(`⚠️  ${validationResults.warnings.length} environment warnings:`);
    validationResults.warnings.forEach(warning => {
      console.log(`  - ${warning.category}: ${warning.message}`);
    });
  }
} catch (error) {
  console.log('❌ Environment validation failed:', error.message);
  process.exit(1);
}

console.log('Step 4: Importing database manager...');
const { databaseManager } = await import('./config/database.js');
console.log('✅ Database manager imported');

console.log('Step 5: Importing middleware...');
const securityMiddleware = await import('./middleware/security.js');
const loggerMiddleware = await import('./middleware/logger.js');
const errorHandlerMiddleware = await import('./middleware/errorHandler.js');
console.log('✅ Security, logging, and error handling middleware imported');

// Initialize station criteria configuration (Task 5.3)
import stationCriteriaConfigService from './services/stationCriteriaConfig.js';
await stationCriteriaConfigService.initialize();
console.log('✅ Station criteria configuration service initialized');

// Initialize workflow routing service (Task 5.4)
import workflowRoutingService from './services/workflowRoutingService.js';
await workflowRoutingService.initialize();
console.log('✅ Workflow routing service initialized');

// Initialize station configuration service (Task 5.5)
import stationConfigService from './services/stationConfigService.js';
await stationConfigService.initialize();
console.log('✅ Station configuration service initialized');

// Initialize panel workflow engine (Task 5.7)
import panelWorkflowEngine from './services/panelWorkflowEngine.js';
await panelWorkflowEngine.initialize();
console.log('✅ Panel workflow engine initialized');

// Initialize station criteria validation engine (Task 5.8)
import stationCriteriaValidationEngine from './services/stationCriteriaValidation.js';
await stationCriteriaValidationEngine.initialize();
console.log('✅ Station criteria validation engine initialized');

// Initialize pallet generation service (Task 7.2)
import palletGenerationService from './services/palletGenerationService.js';
await palletGenerationService.initialize();
console.log('✅ Pallet generation service initialized');

// Initialize pallet data service (Task 7.3)
import palletDataService from './services/palletDataService.js';
await palletDataService.initialize();
console.log('✅ Pallet data service initialized');

// Initialize pallet sheet service (Task 7.4)
import palletSheetService from './services/palletSheetService.js';
await palletSheetService.initialize();
console.log('✅ Pallet sheet service initialized');

// Initialize rework flow service (Task 5.12)
import reworkFlowService from './services/reworkFlowService.js';
await reworkFlowService.initialize();
console.log('✅ Rework flow service initialized');

// Initialize station performance service (Task 5.13)
import stationPerformanceService from './services/stationPerformanceService.js';
await stationPerformanceService.initialize();
console.log('✅ Station performance service initialized');

// Initialize offline storage service (Task 8.2)
import offlineStorageService from './services/offlineStorageService.js';
await offlineStorageService.initialize();
console.log('✅ Offline storage service initialized');

// Initialize offline operations service (Task 8.3)
import offlineOperationsService from './services/offlineOperationsService.js';
await offlineOperationsService.initialize();
console.log('✅ Offline operations service initialized');

// Initialize sync engine service (Task 8.4)
import syncEngineService from './services/syncEngineService.js';
await syncEngineService.initialize();
console.log('✅ Sync engine service initialized');

// Initialize user error monitoring service
import userErrorMonitoringService from './services/userErrorMonitoringService.js';
await userErrorMonitoringService.initialize();
console.log('✅ User error monitoring service initialized');

// Initialize Station 3 service (Task 8.5)
import station3Service from './services/station3Service.js';
await station3Service.initialize();
console.log('✅ Station 3 service initialized');

// Initialize USB export service (Task 8.7)
import usbExportService from './services/usbExportService.js';
await usbExportService.initialize();
console.log('✅ USB export service initialized');

// Initialize performance monitoring service (Task 8.9)
import performanceMonitoringService from './services/performanceMonitoringService.js';
if (performanceMonitoringService && typeof performanceMonitoringService.initialize === 'function') {
  await performanceMonitoringService.initialize();
  console.log('✅ Performance monitoring service initialized');
} else {
  console.log('ℹ️ Performance monitoring service loaded without initialize()');
}

// Initialize printer service (will be done after database setup)
import printerService from './services/printerService.js';
console.log('ℹ️ Printer service imported (will initialize after database setup)');

// Initialize import watch service (Sun Simulator & EL folder watchers)
import importWatchService from './services/importWatchService.js';
if (importWatchService && typeof importWatchService.initialize === 'function') {
  await importWatchService.initialize();
  console.log('✅ Import watch service initialized');
} else {
  console.log('ℹ️ Import watch service loaded without initialize()');
}


console.log('Step 6: Adding security middleware stack...');
// Add Helmet security headers (optimized for PWA tablets)
app.use(securityMiddleware.helmetConfig);

// Configure trust proxy if TLS terminates upstream
if (config.security.transport?.trustProxy) {
  app.set('trust proxy', 1);
  console.log('✅ Trust proxy enabled for HTTPS enforcement');
}

// Enforce HTTPS when configured
app.use(securityMiddleware.enforceHttps);

// Add CORS preflight handler for manufacturing efficiency  
app.use(securityMiddleware.corsPreflightHandler);

// Add standard CORS configuration
app.use(cors(config.cors));

// Add station identification and tracking
app.use(securityMiddleware.stationIdentification);

// Add rate limiting for manufacturing operations
app.use(securityMiddleware.manufacturingRateLimit);

// Add request size limiting
app.use(securityMiddleware.requestSizeLimit);

// Add body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
console.log('✅ Security middleware stack configured for 8 concurrent stations');

// Adaptive threat mitigation (after basic limits, before logging and routes)
app.use(securityMiddleware.adaptiveThreatMitigation);

// Add request timing for performance monitoring
app.use(loggerMiddleware.requestTiming);

// Add performance monitoring middleware
const { performanceMonitoringMiddleware } = await import('./utils/performanceOptimizer.js');
app.use(performanceMonitoringMiddleware());

// Add graceful degradation middleware
const { gracefulDegradationMiddleware } = await import('./middleware/gracefulDegradation.js');
app.use(gracefulDegradationMiddleware());

// Add HTTP request logging with manufacturing context
app.use(loggerMiddleware.createRequestLogger());

// Add request timestamp for manufacturing logging
app.use((req, res, next) => {
  req.timestamp = new Date().toISOString();
  next();
});

// Add manufacturing activity tracking
app.use(loggerMiddleware.manufacturingActivityTracker);

// Add health check logging
app.use(loggerMiddleware.healthCheckLogger);

console.log('Step 7: Adding response and validation middleware...');
const responseMiddleware = await import('./middleware/response.js');

// Add response standardization middleware
app.use(responseMiddleware.responseTimer);
app.use(responseMiddleware.addRequestContext);
app.use(responseMiddleware.optimizeForTablets);
app.use(responseMiddleware.apiVersioning);
app.use(responseMiddleware.addManufacturingMetadata);
console.log('✅ Response standardization middleware added');

console.log('Step 8: Importing routes...');
let mainRoutes, healthRoutes;

try {
  console.log('📂 Importing main routes from ./routes/index.js...');
  mainRoutes = await import('./routes/index.js');
  console.log('✅ Main routes imported successfully');

  healthRoutes = await import('./routes/health.js');
  console.log('✅ Health routes imported successfully');
} catch (error) {
  console.error('❌ Failed to import routes:', error.message);
  console.error('Stack:', error.stack);
  process.exit(1);
}

// Add health check routes first
app.use('/', healthRoutes.default);

// Add main API routes
console.log('🔗 Mounting main routes...');
console.log('Main routes type:', typeof mainRoutes.default);
app.use('/', mainRoutes.default);
console.log('✅ Main routes mounted');

// TEMP: Add simple test route to verify routing works
app.post('/test-error-report', (req, res) => {
  console.log('🎯 Test error route hit:', req.body);
  res.json({ success: true, message: 'Test route works', data: req.body });
});
console.log('✅ Test error route added at /test-error-report');

console.log('✅ Routes and health checks added');

// Catch-all route for direct panel ID requests (must be after all other routes)
// This handles cases where code might be requesting /12345 instead of /api/v1/panels/12345
app.get('/:id', (req, res) => {
  const { id } = req.params;
  console.log(`🔍 Catch-all route hit: ${req.path}, id: ${id}`);

  // Check if this looks like a panel ID (numeric only)
  if (/^\d+$/.test(id) && id.length > 0) {
    // Redirect to the proper panels API endpoint
    const redirectUrl = `/api/v1/panels/${id}`;
    console.log(`🔄 Redirecting legacy panel request /${id} to ${redirectUrl}`);
    res.redirect(301, redirectUrl);
  } else {
    // Not a panel ID or doesn't match expected pattern, pass to next handler (404)
    console.log(`❌ Not a valid panel ID: ${id}, passing to 404 handler`);
    res.status(404).json({
      success: false,
      error: 'Not found',
      code: 'ROUTE_NOT_FOUND',
      message: `Route not found: ${req.method} ${req.path}`
    });
  }
});

// Add error handling middleware (must be after routes)
app.use(loggerMiddleware.errorLogger);
app.use(responseMiddleware.standardizeErrors);
app.use(errorHandlerMiddleware.globalErrorHandler);
app.use(errorHandlerMiddleware.notFoundHandler);

console.log('Step 9: Starting server...');
const PORT = config.port || 3000;

// Graceful shutdown handling for production reliability
const gracefulShutdown = async (signal) => {
  console.log(`\n🛑 Received ${signal}. Graceful shutdown initiated...`);
  
  try {
    if (httpServer) {
      await new Promise((resolve, reject) => {
        httpServer.close((err) => {
          if (err) {
            console.error('❌ Error closing HTTP server:', err.message);
            return reject(err);
          }
          console.log('✅ HTTP server closed');
          resolve();
        });
      });
    }

    // Close database connections
    await databaseManager.close();
    console.log('✅ Database connections closed');
    
    console.log('✅ Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error.message);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Initialize database and start server
const startServer = async () => {
  try {
    // Auto-setup database (create if needed and run migrations)
    console.log('Step 10: Running automatic database setup...');
    const { setupDatabase } = await import('../database/scripts/auto-setup.js');
    await setupDatabase();
    console.log('✅ Database setup completed');
    
    // Initialize database connection
    await databaseManager.initialize();
    if (printerService && typeof printerService.initialize === 'function') {
      await printerService.initialize();
      console.log('✅ Printer service re-initialized after database connection');
    }
    
    // Start Express server
    const transport = config.security.transport || {};
    const hasCertificates = transport.sslKeyPath && transport.sslCertPath;

    if (hasCertificates) {
      try {
        const resolvePath = (value) => path.isAbsolute(value) ? value : path.resolve(process.cwd(), value);
        const sslOptions = {
          key: fs.readFileSync(resolvePath(transport.sslKeyPath)),
          cert: fs.readFileSync(resolvePath(transport.sslCertPath))
        };

        if (transport.sslCaPath) {
          sslOptions.ca = fs.readFileSync(resolvePath(transport.sslCaPath));
        }

        const httpsPort = transport.httpsPort || PORT;
        httpServer = https.createServer(sslOptions, app).listen(httpsPort, () => {
          console.log(`🔐 HTTPS server running on port ${httpsPort}`);
          console.log(`📊 Ready for ${config.manufacturing.maxConcurrentStations} concurrent station connections`);
          console.log(`🔄 Environment: ${config.environment}`);
          console.log(`🏭 Dual-line production: Line 1 (${config.manufacturing.dualLineConfig.line1.panelTypes.join(',')}) | Line 2 (${config.manufacturing.dualLineConfig.line2.panelTypes.join(',')})`);
        });
      } catch (sslError) {
        console.error('❌ Failed to start HTTPS server with provided certificates:', sslError.message);
        console.log('➡️ Falling back to HTTP server.');
      }
    }

    if (!httpServer) {
      if (transport.enforceHttps) {
        console.warn('⚠️ HTTPS enforcement enabled without SSL certificates. Ensure TLS is terminated by a reverse proxy.');
      }

      // Listen on all interfaces (0.0.0.0) to allow access from other computers
      httpServer = app.listen(PORT, '0.0.0.0', () => {
        console.log(`🚀 Manufacturing server running on port ${PORT}`);
        console.log(`🌐 Server accessible at: http://0.0.0.0:${PORT} (all network interfaces)`);
        console.log(`📊 Ready for ${config.manufacturing.maxConcurrentStations} concurrent station connections`);
        console.log(`🔄 Environment: ${config.environment}`);
        console.log(`🏭 Dual-line production: Line 1 (${config.manufacturing.dualLineConfig.line1.panelTypes.join(',')}) | Line 2 (${config.manufacturing.dualLineConfig.line2.panelTypes.join(',')})`);
      });
    }
  } catch (error) {
    console.error('❌ Server startup failed:', error.message);
    process.exit(1);
  }
};

// Setup process error handlers for production reliability
errorHandlerMiddleware.setupProcessErrorHandlers();

// Start the server
startServer();

export default app;
