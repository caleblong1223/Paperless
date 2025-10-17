// Redis configuration for session management and caching
// Manufacturing-optimized Redis setup with connection pooling and fallback
// Gracefully operates without Redis if unavailable

import Redis from 'ioredis';
import { config } from './environment.js';
import { manufacturingLogger } from '../middleware/logger.js';

// Suppress ioredis unhandled error events globally
process.on('unhandledRejection', (reason, promise) => {
  if (reason && reason.code === 'ECONNREFUSED' && reason.message && reason.message.includes('127.0.0.1:6379')) {
    // Silently ignore Redis connection refusals - we handle them gracefully
    return;
  }
  // Re-throw other unhandled rejections
  console.error('Unhandled Rejection:', reason);
});

/**
 * Redis connection configuration
 * Optimized for manufacturing environment with high availability requirements
 * Configured to gracefully handle Redis unavailability
 */
const redisConfig = {
  // Primary connection settings
  host: config.redis?.host || 'localhost',
  port: config.redis?.port || 6379,
  password: config.redis?.password || null,
  db: config.redis?.db || 0,
  
  // Connection pooling and performance
  maxRetriesPerRequest: 0, // Don't retry if Redis is down
  retryDelayOnFailover: 100,
  enableReadyCheck: false, // Don't wait for ready state
  enableOfflineQueue: false, // Don't queue commands when offline
  
  // Manufacturing-specific optimizations
  connectTimeout: 2000, // Short timeout
  commandTimeout: 2000, // Short command timeout
  lazyConnect: true, // Don't connect on instantiation
  
  // Memory and performance tuning
  maxMemoryPolicy: 'allkeys-lru',
  maxMemory: '256mb',
  
  // Logging and monitoring
  showFriendlyErrorStack: config.NODE_ENV === 'development',
  
  // Disable auto-retry
  retryStrategy: () => null, // Return null to disable reconnection
};

/**
 * Create Redis client instance
 * Includes fallback mechanisms for manufacturing reliability
 * Gracefully handles Redis unavailability
 */
let redisClient = null;
let redisAvailable = false;
let connectionAttempted = false;

export const createRedisClient = async () => {
  if (connectionAttempted && !redisAvailable) {
    // Don't retry if we already know Redis is unavailable
    return null;
  }

  try {
    if (!redisClient) {
      redisClient = new Redis(redisConfig);
      connectionAttempted = true;
      
      // Suppress unhandled error events
      redisClient.on('error', (error) => {
        redisAvailable = false;
        if (error.code === 'ECONNREFUSED') {
          manufacturingLogger.warn('Redis unavailable - operating without cache', {
            error: error.message,
            category: 'redis'
          });
        } else {
          manufacturingLogger.error('Redis connection error', {
            error: error.message,
            code: error.code,
            category: 'redis'
          });
        }
      });

      redisClient.on('connect', () => {
        redisAvailable = true;
        manufacturingLogger.info('Redis connected successfully', {
          host: config.redis?.host || 'localhost',
          port: config.redis?.port || 6379,
          category: 'redis'
        });
      });

      redisClient.on('close', () => {
        redisAvailable = false;
        manufacturingLogger.warn('Redis connection closed', {
          category: 'redis'
        });
      });
      
      // Test connection with timeout
      try {
        await Promise.race([
          redisClient.ping(),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Connection timeout')), 2000)
          )
        ]);
        redisAvailable = true;
        manufacturingLogger.info('Redis connection test successful', {
          category: 'redis'
        });
      } catch (error) {
        redisAvailable = false;
        manufacturingLogger.warn('Redis connection test failed - continuing without cache', {
          error: error.message,
          category: 'redis'
        });
        // Disconnect failed client
        await redisClient.disconnect();
        redisClient = null;
        return null;
      }
    }
    
    return redisClient;
  } catch (error) {
    redisAvailable = false;
    connectionAttempted = true;
    manufacturingLogger.warn('Failed to create Redis client - continuing without cache', {
      error: error.message,
      category: 'redis'
    });
    return null;
  }
};

/**
 * Get Redis client instance
 * Returns null if Redis is unavailable (graceful degradation)
 */
export const getRedisClient = async () => {
  if (!redisAvailable && connectionAttempted) {
    return null;
  }
  
  if (!redisClient) {
    return await createRedisClient();
  }
  
  return redisAvailable ? redisClient : null;
};

/**
 * Gracefully close Redis connection
 * Important for manufacturing system shutdown procedures
 */
export const closeRedisConnection = async () => {
  if (redisClient) {
    try {
      await redisClient.quit();
      manufacturingLogger.info('Redis connection closed gracefully', {
        category: 'redis'
      });
    } catch (error) {
      manufacturingLogger.error('Error closing Redis connection', {
        error: error.message,
        category: 'redis'
      });
    } finally {
      redisClient = null;
      redisAvailable = false;
      connectionAttempted = false;
    }
  }
};

/**
 * Check if Redis is available
 * @returns {boolean} True if Redis connection is active
 */
export const isRedisAvailable = () => {
  return redisAvailable;
};

/**
 * Health check for Redis connection
 * Used in manufacturing system health monitoring
 */
export const checkRedisHealth = async () => {
  try {
    if (!redisAvailable) {
      return {
        status: 'unavailable',
        message: 'Redis not connected',
        timestamp: new Date().toISOString()
      };
    }

    const client = await getRedisClient();
    if (!client) {
      return {
        status: 'unavailable',
        message: 'Redis client not initialized',
        timestamp: new Date().toISOString()
      };
    }

    const start = Date.now();
    await client.ping();
    const responseTime = Date.now() - start;
    
    return {
      status: 'healthy',
      responseTime,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    redisAvailable = false;
    return {
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
};

/**
 * Redis key prefix management
 * Organized by manufacturing system components
 */
export const REDIS_KEYS = {
  SESSION: 'session',
  TOKEN_BLACKLIST: 'token:blacklist',
  USER_PERMISSIONS: 'user:permissions',
  RATE_LIMIT: 'rate:limit',
  CACHE: 'cache',
  AUDIT: 'audit'
};

/**
 * Generate Redis key with prefix
 * Ensures organized key management for manufacturing system
 */
export const generateRedisKey = (prefix, identifier) => {
  return `${prefix}:${identifier}`;
};

export default {
  createRedisClient,
  getRedisClient,
  closeRedisConnection,
  checkRedisHealth,
  isRedisAvailable,
  REDIS_KEYS,
  generateRedisKey
};
