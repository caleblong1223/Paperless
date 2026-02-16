// Unified Cache Service
// Manufacturing-optimized Redis cache wrapper with graceful degradation
// Provides consistent caching API across all services

import { getRedisClient, isRedisAvailable, REDIS_KEYS, generateRedisKey } from '../config/redis.js';
import { manufacturingLogger } from '../middleware/logger.js';

/**
 * Unified Cache Service
 * Handles Redis operations with graceful degradation and consistent error handling
 */
class CacheService {
  constructor(namespace = 'cache') {
    this.namespace = namespace;
    this.redis = null;
    this.defaultTTL = 300; // 5 minutes default
  }

  /**
   * Initialize cache service
   */
  async initialize() {
    this.redis = await getRedisClient();
  }

  /**
   * Check if cache is available
   */
  isAvailable() {
    return !!this.redis && isRedisAvailable();
  }

  /**
   * Generate namespaced cache key
   */
  generateKey(key, ...parts) {
    const fullKey = [this.namespace, key, ...parts].filter(Boolean).join(':');
    return generateRedisKey(REDIS_KEYS.CACHE, fullKey);
  }

  /**
   * Get value from cache
   */
  async get(key, ...parts) {
    if (!this.isAvailable()) {
      return null;
    }

    try {
      const cacheKey = this.generateKey(key, ...parts);
      const value = await this.redis.get(cacheKey);

      if (value) {
        manufacturingLogger.debug('Cache hit', {
          key: cacheKey,
          category: 'cache'
        });
        return JSON.parse(value);
      }

      manufacturingLogger.debug('Cache miss', {
        key: cacheKey,
        category: 'cache'
      });
      return null;
    } catch (error) {
      manufacturingLogger.warn('Cache get failed', {
        key: this.generateKey(key, ...parts),
        error: error.message,
        category: 'cache'
      });
      return null;
    }
  }

  /**
   * Set value in cache with TTL
   */
  async set(key, value, ttl = this.defaultTTL, ...parts) {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      const cacheKey = this.generateKey(key, ...parts);
      const serializedValue = JSON.stringify(value);

      await this.redis.setex(cacheKey, ttl, serializedValue);

      manufacturingLogger.debug('Cache set', {
        key: cacheKey,
        ttl,
        category: 'cache'
      });
      return true;
    } catch (error) {
      manufacturingLogger.warn('Cache set failed', {
        key: this.generateKey(key, ...parts),
        error: error.message,
        category: 'cache'
      });
      return false;
    }
  }

  /**
   * Delete value from cache
   */
  async delete(key, ...parts) {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      const cacheKey = this.generateKey(key, ...parts);
      await this.redis.del(cacheKey);

      manufacturingLogger.debug('Cache delete', {
        key: cacheKey,
        category: 'cache'
      });
      return true;
    } catch (error) {
      manufacturingLogger.warn('Cache delete failed', {
        key: this.generateKey(key, ...parts),
        error: error.message,
        category: 'cache'
      });
      return false;
    }
  }

  /**
   * Check if key exists in cache
   */
  async exists(key, ...parts) {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      const cacheKey = this.generateKey(key, ...parts);
      const result = await this.redis.exists(cacheKey);
      return result === 1;
    } catch (error) {
      manufacturingLogger.warn('Cache exists check failed', {
        key: this.generateKey(key, ...parts),
        error: error.message,
        category: 'cache'
      });
      return false;
    }
  }

  /**
   * Set multiple key-value pairs
   */
  async mset(keyValuePairs, ttl = this.defaultTTL) {
    if (!this.isAvailable() || !keyValuePairs.length) {
      return false;
    }

    try {
      const pipeline = this.redis.multi();

      keyValuePairs.forEach(({ key, value, keyParts = [] }) => {
        const cacheKey = this.generateKey(key, ...keyParts);
        const serializedValue = JSON.stringify(value);
        pipeline.setex(cacheKey, ttl, serializedValue);
      });

      await pipeline.exec();

      manufacturingLogger.debug('Cache mset', {
        count: keyValuePairs.length,
        ttl,
        category: 'cache'
      });
      return true;
    } catch (error) {
      manufacturingLogger.warn('Cache mset failed', {
        error: error.message,
        category: 'cache'
      });
      return false;
    }
  }

  /**
   * Get cache statistics
   */
  async getStats() {
    if (!this.isAvailable()) {
      return {
        available: false,
        hitRate: 0,
        totalKeys: 0
      };
    }

    try {
      const pattern = this.generateKey('*');
      const keys = await this.redis.keys(pattern);

      return {
        available: true,
        totalKeys: keys.length,
        namespace: this.namespace
      };
    } catch (error) {
      manufacturingLogger.warn('Cache stats failed', {
        error: error.message,
        category: 'cache'
      });
      return {
        available: false,
        error: error.message
      };
    }
  }

  /**
   * Clear all keys in this namespace
   */
  async clear() {
    if (!this.isAvailable()) {
      return false;
    }

    try {
      const pattern = this.generateKey('*');
      const keys = await this.redis.keys(pattern);

      if (keys.length > 0) {
        await this.redis.del(...keys);
        manufacturingLogger.info('Cache cleared', {
          namespace: this.namespace,
          keysCleared: keys.length,
          category: 'cache'
        });
      }

      return true;
    } catch (error) {
      manufacturingLogger.warn('Cache clear failed', {
        namespace: this.namespace,
        error: error.message,
        category: 'cache'
      });
      return false;
    }
  }
}

// Create singleton instances for different use cases
export const sessionCache = new CacheService('session');
export const permissionCache = new CacheService('permissions');
export const manufacturingCache = new CacheService('manufacturing');
export const generalCache = new CacheService('general');

// Default export
export default CacheService;