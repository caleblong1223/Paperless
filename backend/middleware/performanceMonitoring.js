/**
 * Performance Monitoring Middleware
 * Middleware to automatically monitor API performance and record metrics
 */

import performanceMonitoringService from '../services/performanceMonitoringService.js';

/**
 * Performance monitoring middleware
 */
export function performanceMonitoring(req, res, next) {
  const startTime = Date.now();
  const originalSend = res.send;
  const originalJson = res.json;
  const originalEnd = res.end;

  // Track request start
  req.performanceStartTime = startTime;

  // Override response methods to capture response time
  res.send = function(data) {
    recordMetrics();
    return originalSend.call(this, data);
  };

  res.json = function(data) {
    recordMetrics();
    return originalJson.call(this, data);
  };

  res.end = function(data) {
    recordMetrics();
    return originalEnd.call(this, data);
  };

  function recordMetrics() {
    const endTime = Date.now();
    const responseTime = endTime - startTime;
    const success = res.statusCode >= 200 && res.statusCode < 400;
    const error = success ? null : `HTTP ${res.statusCode}`;

    // Record API call metrics
    performanceMonitoringService.recordApiCall(responseTime, success, error);

    // Add performance headers
    res.setHeader('X-Response-Time', `${responseTime}ms`);
    res.setHeader('X-Performance-Monitored', 'true');
  }

  // Handle request completion
  res.on('finish', () => {
    recordMetrics();
  });

  next();
}

/**
 * Database query performance monitoring
 */
export function databasePerformanceMonitoring(query, params, startTime) {
  const endTime = Date.now();
  const queryTime = endTime - startTime;
  const success = true; // Assume success unless error is thrown

  performanceMonitoringService.recordDatabaseQuery(queryTime, success);

  return {
    queryTime,
    success,
    timestamp: new Date().toISOString()
  };
}

/**
 * Operation processing performance monitoring
 */
export function operationPerformanceMonitoring(operationType, processingFunction) {
  return async function(...args) {
    const startTime = Date.now();
    
    try {
      const result = await processingFunction(...args);
      const endTime = Date.now();
      const processingTime = endTime - startTime;
      
      performanceMonitoringService.recordOperationProcessing(
        processingTime,
        true,
        operationType
      );
      
      return result;
    } catch (error) {
      const endTime = Date.now();
      const processingTime = endTime - startTime;
      
      performanceMonitoringService.recordOperationProcessing(
        processingTime,
        false,
        operationType
      );
      
      throw error;
    }
  };
}

/**
 * Sync operation performance monitoring
 */
export function syncPerformanceMonitoring(syncFunction) {
  return async function(...args) {
    const startTime = Date.now();
    
    try {
      const result = await syncFunction(...args);
      const endTime = Date.now();
      const syncTime = endTime - startTime;
      const recordsCount = result?.recordsCount || 0;
      
      performanceMonitoringService.recordSyncOperation(syncTime, true, recordsCount);
      
      return result;
    } catch (error) {
      const endTime = Date.now();
      const syncTime = endTime - startTime;
      
      performanceMonitoringService.recordSyncOperation(syncTime, false, 0);
      
      throw error;
    }
  };
}

/**
 * USB export performance monitoring
 */
export function usbExportPerformanceMonitoring(exportFunction) {
  return async function(...args) {
    const startTime = Date.now();
    
    try {
      const result = await exportFunction(...args);
      const endTime = Date.now();
      const exportTime = endTime - startTime;
      const fileSize = result?.fileSize || 0;
      const recordCount = result?.recordCount || 0;
      
      performanceMonitoringService.recordUsbExport(exportTime, true, fileSize, recordCount);
      
      return result;
    } catch (error) {
      const endTime = Date.now();
      const exportTime = endTime - startTime;
      
      performanceMonitoringService.recordUsbExport(exportTime, false, 0, 0);
      
      throw error;
    }
  };
}

/**
 * Memory usage monitoring decorator
 */
export function memoryMonitoring(functionName) {
  return function(target, propertyName, descriptor) {
    const originalMethod = descriptor.value;
    
    descriptor.value = async function(...args) {
      const memBefore = process.memoryUsage();
      const startTime = Date.now();
      
      try {
        const result = await originalMethod.apply(this, args);
        const memAfter = process.memoryUsage();
        const endTime = Date.now();
        
        const memoryDelta = memAfter.heapUsed - memBefore.heapUsed;
        const processingTime = endTime - startTime;
        
        // Log memory usage for debugging
        if (process.env.NODE_ENV === 'development') {
          console.log(`Memory monitoring for ${functionName}:`, {
            memoryDelta: `${(memoryDelta / 1024 / 1024).toFixed(2)}MB`,
            processingTime: `${processingTime}ms`,
            heapUsed: `${(memAfter.heapUsed / 1024 / 1024).toFixed(2)}MB`
          });
        }
        
        return result;
      } catch (error) {
        const memAfter = process.memoryUsage();
        const endTime = Date.now();
        
        const memoryDelta = memAfter.heapUsed - memBefore.heapUsed;
        const processingTime = endTime - startTime;
        
        console.error(`Memory monitoring error for ${functionName}:`, {
          memoryDelta: `${(memoryDelta / 1024 / 1024).toFixed(2)}MB`,
          processingTime: `${processingTime}ms`,
          error: error.message
        });
        
        throw error;
      }
    };
    
    return descriptor;
  };
}

/**
 * Performance threshold monitoring
 */
export function thresholdMonitoring(thresholds) {
  return function(req, res, next) {
    const startTime = Date.now();
    
    res.on('finish', () => {
      const endTime = Date.now();
      const responseTime = endTime - startTime;
      
      // Check against thresholds
      if (thresholds.responseTime && responseTime > thresholds.responseTime) {
        console.warn(`⚠️ Response time threshold exceeded: ${responseTime}ms > ${thresholds.responseTime}ms`);
      }
      
      if (thresholds.statusCode && res.statusCode >= thresholds.statusCode) {
        console.warn(`⚠️ Status code threshold exceeded: ${res.statusCode} >= ${thresholds.statusCode}`);
      }
    });
    
    next();
  };
}

/**
 * Request rate limiting monitoring
 */
export function rateLimitMonitoring() {
  const requestCounts = new Map();
  const windowMs = 60000; // 1 minute window
  const maxRequests = 100; // Max requests per window
  
  return function(req, res, next) {
    const clientId = req.ip || req.connection.remoteAddress;
    const now = Date.now();
    const windowStart = now - windowMs;
    
    // Clean up old entries
    if (requestCounts.has(clientId)) {
      const requests = requestCounts.get(clientId);
      const validRequests = requests.filter(time => time > windowStart);
      requestCounts.set(clientId, validRequests);
    }
    
    // Get current request count
    const currentRequests = requestCounts.get(clientId) || [];
    currentRequests.push(now);
    requestCounts.set(clientId, currentRequests);
    
    // Check rate limit
    if (currentRequests.length > maxRequests) {
      res.status(429).json({
        success: false,
        error: 'Rate limit exceeded',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter: Math.ceil(windowMs / 1000)
      });
      return;
    }
    
    // Add rate limit headers
    res.setHeader('X-RateLimit-Limit', maxRequests);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, maxRequests - currentRequests.length));
    res.setHeader('X-RateLimit-Reset', new Date(now + windowMs).toISOString());
    
    next();
  };
}

/**
 * Error rate monitoring
 */
export function errorRateMonitoring() {
  const errorCounts = new Map();
  const totalCounts = new Map();
  const windowMs = 300000; // 5 minute window
  
  return function(req, res, next) {
    const endpoint = `${req.method} ${req.route?.path || req.path}`;
    const now = Date.now();
    const windowStart = now - windowMs;
    
    // Initialize counters
    if (!errorCounts.has(endpoint)) {
      errorCounts.set(endpoint, []);
      totalCounts.set(endpoint, []);
    }
    
    const errors = errorCounts.get(endpoint);
    const totals = totalCounts.get(endpoint);
    
    // Clean up old entries
    const validErrors = errors.filter(time => time > windowStart);
    const validTotals = totals.filter(time => time > windowStart);
    
    errorCounts.set(endpoint, validErrors);
    totalCounts.set(endpoint, validTotals);
    
    // Record total request
    validTotals.push(now);
    
    // Handle response
    res.on('finish', () => {
      if (res.statusCode >= 400) {
        validErrors.push(now);
      }
      
      // Calculate error rate
      const errorRate = validTotals.length > 0 ? (validErrors.length / validTotals.length) * 100 : 0;
      
      // Log high error rates
      if (errorRate > 10) { // 10% error rate threshold
        console.warn(`⚠️ High error rate for ${endpoint}: ${errorRate.toFixed(2)}% (${validErrors.length}/${validTotals.length})`);
      }
    });
    
    next();
  };
}

export default {
  performanceMonitoring,
  databasePerformanceMonitoring,
  operationPerformanceMonitoring,
  syncPerformanceMonitoring,
  usbExportPerformanceMonitoring,
  memoryMonitoring,
  thresholdMonitoring,
  rateLimitMonitoring,
  errorRateMonitoring
};
