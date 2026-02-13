/**
 * Request Deduplication Utility
 * Prevents duplicate API calls during React StrictMode double-renders and HMR
 * Uses in-memory cache instead of sessionStorage for better performance
 */

import React from 'react';

interface PendingRequest {
  promise: Promise<any>;
  timestamp: number;
  cachedResult?: any; // Cache the parsed result for Response objects
  extendedTtl?: number; // Extended TTL for rate-limited requests
}

class RequestDeduplication {
  private pendingRequests = new Map<string, PendingRequest>();
  private requestLocks = new Set<string>(); // Track requests that are about to be made
  private endpointRateLimits = new Map<string, { timestamp: number; retryAfter: number }>(); // Track rate limits by endpoint pattern
  private recentRequests = new Map<string, number[]>(); // Track recent request timestamps per endpoint
  private readonly DEFAULT_TTL = 10000; // 10 seconds default TTL (increased for HMR)
  private readonly MAX_TTL = 300000; // 5 minutes max TTL (increased for rate limit scenarios)
  private readonly BURST_THRESHOLD = 10; // Max requests in burst window
  private readonly BURST_WINDOW_MS = 1000; // 1 second window for burst detection

  /**
   * Execute a request with deduplication
   * If the same request is already pending, returns the existing promise
   */
  async execute<T>(
    key: string,
    requestFn: () => Promise<T>,
    options: { ttl?: number; force?: boolean; endpointPattern?: string } = {}
  ): Promise<T> {
    const { ttl = this.DEFAULT_TTL, force = false, endpointPattern } = options;
    let now = Date.now();

    // Clean up stale requests
    this.cleanup(now);
    
    // Check for global rate limit on this endpoint pattern
    if (endpointPattern) {
      const rateLimit = this.endpointRateLimits.get(endpointPattern);
      if (rateLimit) {
        const age = now - rateLimit.timestamp;
        if (age < rateLimit.retryAfter) {
          const remainingTime = Math.ceil((rateLimit.retryAfter - age) / 1000);
          const error: any = new Error(`Rate limited: ${remainingTime}s`);
          error.status = 429;
          console.log(`[RequestDeduplication] Endpoint rate limit active for ${endpointPattern}, remaining: ${remainingTime}s`);
          throw error;
        } else {
          // Rate limit expired, remove it
          this.endpointRateLimits.delete(endpointPattern);
        }
      }
      
      // Check for burst pattern - too many requests in a short time
      const recent = this.recentRequests.get(endpointPattern) || [];
      const recentInWindow = recent.filter(timestamp => (now - timestamp) < this.BURST_WINDOW_MS);
      
      if (recentInWindow.length >= this.BURST_THRESHOLD) {
        // Too many requests in burst window - throttle by delaying
        const oldestRequest = Math.min(...recentInWindow);
        const timeSinceOldest = now - oldestRequest;
        const delayNeeded = this.BURST_WINDOW_MS - timeSinceOldest;
        
        if (delayNeeded > 0) {
          console.log(`[RequestDeduplication] Throttling ${endpointPattern} request - ${recentInWindow.length} requests in last second, delaying ${delayNeeded}ms`);
          await new Promise(resolve => setTimeout(resolve, delayNeeded));
          // Update now after delay
          now = Date.now();
        }
      }
      
      // Track this request
      recentInWindow.push(now);
      // Keep only requests from last 5 seconds
      const fiveSecondsAgo = now - 5000;
      const filtered = recentInWindow.filter(timestamp => timestamp > fiveSecondsAgo);
      this.recentRequests.set(endpointPattern, filtered);
    }

    // Check if request is already pending or being set up
    const existing = this.pendingRequests.get(key);
    const isLocked = this.requestLocks.has(key);
    
    if ((existing || isLocked) && !force) {
      // If locked, wait a tiny bit for the request to be added to pendingRequests
      if (isLocked && !existing) {
        await new Promise(resolve => setTimeout(resolve, 5));
        const existingAfterWait = this.pendingRequests.get(key);
        if (existingAfterWait) {
          const age = Date.now() - existingAfterWait.timestamp;
          const effectiveTtl = existingAfterWait.extendedTtl || ttl;
          if (age < effectiveTtl) {
            console.log(`[RequestDeduplication] Reusing request after lock wait: ${key}`);
            if (existingAfterWait.cachedResult !== undefined) {
              return Promise.resolve(existingAfterWait.cachedResult);
            }
            return existingAfterWait.promise.then((result) => {
              if (result instanceof Response) {
                return result.clone();
              }
              return result;
            }).catch((error) => {
              const is429 = error?.message?.includes('Rate limited') || error?.status === 429;
              if (is429) {
                throw error;
              }
              throw error;
            });
          }
        }
      }
      
      if (existing) {
        const age = now - existing.timestamp;
        // Use extended TTL if this was a rate-limited request, otherwise use the provided TTL
        const effectiveTtl = existing.extendedTtl || ttl;
        
        if (age < effectiveTtl) {
          console.log(`[RequestDeduplication] Reusing pending request: ${key} (${age}ms old, TTL: ${effectiveTtl}ms)`);
          // If we have a cached result (for non-Response objects), return it directly
          if (existing.cachedResult !== undefined) {
            return Promise.resolve(existing.cachedResult);
          }
          // For Response objects, clone the response so each consumer can read it
          return existing.promise.then((result) => {
            if (result instanceof Response) {
              return result.clone();
            }
            return result;
          }).catch((error) => {
            // If the existing promise failed with 429, we should still respect the rate limit
            // and not make a new request
            const is429 = error?.message?.includes('Rate limited') || error?.status === 429;
            if (is429) {
              // Re-throw to let the caller handle it, but don't make a new request
              throw error;
            }
            // For other errors, allow retry by not catching
            throw error;
          });
        }
      }
    }
    
    // Set lock to prevent other simultaneous requests
    this.requestLocks.add(key);

    // Create new request
    const promise = requestFn()
      .then(async (result) => {
        // Clear lock on success
        this.requestLocks.delete(key);
        // If result is a Response object, we need to clone it before caching
        // because Response bodies can only be read once
        if (result instanceof Response) {
          // Clone the response so each consumer can read it
          // Don't cache the Response itself, let each consumer get a fresh clone
          return result.clone();
        }
        // For non-Response results, cache the result directly
        const existing = this.pendingRequests.get(key);
        if (existing) {
          existing.cachedResult = result;
        }
        return result;
      })
      .catch((error) => {
        // Clear lock on error
        this.requestLocks.delete(key);
        
        // For 429 errors, keep the request in cache longer to prevent immediate retries
        // Extract retry-after from error message if available (format: "Rate limited: 377s")
        const is429 = error?.message?.includes('Rate limited') || error?.status === 429;
        
        // For server errors (5xx), immediately clear cache to allow retries
        // Don't cache failed requests - only cache successful ones and 429 rate limits
        const isServerError = error?.status >= 500 && error?.status < 600;
        
        if (is429) {
          const retryMatch = error?.message?.match(/(\d+)s/);
          const retrySeconds = retryMatch ? parseInt(retryMatch[1], 10) : 30;
          // Keep in cache for the retry period (capped at 60 seconds) to prevent immediate retries
          const extendedTtl = Math.min(retrySeconds * 1000, 60000);
          // Update the existing request to store the extended TTL
          const existing = this.pendingRequests.get(key);
          if (existing) {
            // Store the extended TTL so we know how long to keep this cached
            existing.extendedTtl = extendedTtl;
            // Reset timestamp to now so age calculation works correctly
            existing.timestamp = now;
          }
          // Set global rate limit for this endpoint pattern
          if (endpointPattern) {
            this.endpointRateLimits.set(endpointPattern, {
              timestamp: now,
              retryAfter: extendedTtl
            });
          }
        } else {
          // Remove from pending after non-429 errors
          // For server errors, clear immediately to allow retries
          if (isServerError) {
            // Clear immediately so subsequent requests can retry
            this.pendingRequests.delete(key);
          } else {
            // For other errors (4xx, network errors), also clear but less urgently
            this.pendingRequests.delete(key);
          }
        }
        throw error;
      });

    this.pendingRequests.set(key, { promise, timestamp: now });
    return promise as unknown as Promise<T>;
  }

  /**
   * Clear a specific pending request
   */
  clear(key: string): void {
    this.pendingRequests.delete(key);
  }

  /**
   * Clear all pending requests
   */
  clearAll(): void {
    this.pendingRequests.clear();
  }

  /**
   * Clean up stale requests older than MAX_TTL
   */
  private cleanup(now: number): void {
    for (const [key, request] of this.pendingRequests.entries()) {
      const age = now - request.timestamp;
      if (age > this.MAX_TTL) {
        console.log(`[RequestDeduplication] Cleaning up stale request: ${key} (${age}ms old)`);
        this.pendingRequests.delete(key);
      }
    }
    
    // Clean up old recent request tracking (older than 10 seconds)
    const tenSecondsAgo = now - 10000;
    for (const [endpoint, timestamps] of this.recentRequests.entries()) {
      const filtered = timestamps.filter(timestamp => timestamp > tenSecondsAgo);
      if (filtered.length === 0) {
        this.recentRequests.delete(endpoint);
      } else {
        this.recentRequests.set(endpoint, filtered);
      }
    }
    
    // Clean up expired endpoint rate limits
    for (const [endpoint, rateLimit] of this.endpointRateLimits.entries()) {
      const age = now - rateLimit.timestamp;
      if (age >= rateLimit.retryAfter) {
        this.endpointRateLimits.delete(endpoint);
      }
    }
  }

  /**
   * Get the number of pending requests
   */
  getPendingCount(): number {
    return this.pendingRequests.size;
  }
}

// Singleton instance
export const requestDeduplication = new RequestDeduplication();

/**
 * React hook for request deduplication
 */
export function useRequestDeduplication() {
  // Cleanup on unmount
  React.useEffect(() => {
    return () => {
      // Optionally clear all on unmount, or let them expire naturally
    };
  }, []);

  return requestDeduplication;
}

