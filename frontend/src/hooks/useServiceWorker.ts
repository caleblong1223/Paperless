/**
 * React Hook for Service Worker Management
 * 
 * Provides React integration for service worker registration, updates, and background sync.
 */

import { useState, useEffect, useCallback } from 'react';
import { serviceWorkerManager, ServiceWorkerConfig } from '../services/serviceWorkerManager';
import { networkService, NetworkStatus } from '../services/networkService';

export interface UseServiceWorkerReturn {
  // Service Worker state
  isRegistered: boolean;
  isOnline: boolean;
  updateAvailable: boolean;
  isInstalling: boolean;
  
  // Network status
  networkStatus: NetworkStatus;
  connectionQuality: {
    score: number;
    level: 'excellent' | 'good' | 'fair' | 'poor' | 'offline';
    recommendations: string[];
  };
  
  // Actions
  register: () => Promise<void>;
  unregister: () => Promise<void>;
  update: () => Promise<void>;
  triggerSync: (tag: string, data?: any) => Promise<void>;
  
  // Error handling
  error: string | null;
  isLoading: boolean;
}

export function useServiceWorker(config?: Partial<ServiceWorkerConfig>): UseServiceWorkerReturn {
  const [isRegistered, setIsRegistered] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>(networkService.getStatus());
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Initialize service worker
  useEffect(() => {
    initializeServiceWorker();
    
    // Listen for service worker updates
    const handleUpdateAvailable = () => {
      setUpdateAvailable(true);
    };

    window.addEventListener('sw-update-available', handleUpdateAvailable);

    return () => {
      window.removeEventListener('sw-update-available', handleUpdateAvailable);
    };
  }, []);

  // Listen to network status changes
  useEffect(() => {
    const unsubscribe = networkService.addListener((status) => {
      setNetworkStatus(status);
      setIsOnline(status.isOnline);
    });

    return unsubscribe;
  }, []);

  // Initialize service worker
  const initializeServiceWorker = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Update config if provided
      if (config) {
        serviceWorkerManager.updateConfig(config);
      }

      // Register service worker
      await serviceWorkerManager.register();
      setIsRegistered(true);

      // Check for updates
      const status = serviceWorkerManager.getStatus();
      setUpdateAvailable(status.updateAvailable);

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to initialize service worker';
      setError(errorMessage);
      console.error('Service worker initialization failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Register service worker
  const register = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      await serviceWorkerManager.register();
      setIsRegistered(true);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to register service worker';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Unregister service worker
  const unregister = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const success = await serviceWorkerManager.unregister();
      if (success) {
        setIsRegistered(false);
        setUpdateAvailable(false);
      } else {
        throw new Error('Failed to unregister service worker');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to unregister service worker';
      setError(errorMessage);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Update service worker
  const update = useCallback(async () => {
    try {
      setIsInstalling(true);
      setError(null);

      await serviceWorkerManager.updateServiceWorker();
      setUpdateAvailable(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to update service worker';
      setError(errorMessage);
      throw err;
    } finally {
      setIsInstalling(false);
    }
  }, []);

  // Trigger background sync
  const triggerSync = useCallback(async (tag: string, data?: any) => {
    try {
      setError(null);

      if (!isRegistered) {
        throw new Error('Service worker not registered');
      }

      if (!isOnline) {
        console.log('Offline - sync will be queued for when connection is restored');
      }

      await serviceWorkerManager.triggerSync(tag, data);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to trigger sync';
      setError(errorMessage);
      throw err;
    }
  }, [isRegistered, isOnline]);

  // Get connection quality
  const connectionQuality = networkService.getConnectionQuality();

  return {
    // State
    isRegistered,
    isOnline,
    updateAvailable,
    isInstalling,
    networkStatus,
    connectionQuality,
    
    // Actions
    register,
    unregister,
    update,
    triggerSync,
    
    // Error handling
    error,
    isLoading
  };
}

// Export types
export type { UseServiceWorkerReturn };
