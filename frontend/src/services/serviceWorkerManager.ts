/**
 * Service Worker Manager for Background Sync
 * 
 * Handles service worker registration, lifecycle management, and background sync operations.
 */

export interface ServiceWorkerConfig {
  swPath: string;
  scope: string;
  updateInterval: number;
  enableBackgroundSync: boolean;
  enablePushNotifications: boolean;
  cacheStrategy: 'cache-first' | 'network-first' | 'stale-while-revalidate';
}

export interface SyncEvent {
  tag: string;
  data?: any;
  timestamp: Date;
  retryCount: number;
  maxRetries: number;
}

export class ServiceWorkerManager {
  private config: ServiceWorkerConfig;
  private registration: ServiceWorkerRegistration | null = null;
  private isOnline: boolean = navigator.onLine;
  private updateCheckInterval: number | null = null;

  constructor(config: Partial<ServiceWorkerConfig> = {}) {
    this.config = {
      swPath: '/sw.js',
      scope: '/',
      updateInterval: 60000, // 1 minute
      enableBackgroundSync: true,
      enablePushNotifications: false,
      cacheStrategy: 'stale-while-revalidate',
      ...config
    };

    this.setupEventListeners();
  }

  /**
   * Register the service worker
   */
  async register(): Promise<ServiceWorkerRegistration> {
    if (!('serviceWorker' in navigator)) {
      throw new Error('Service Worker not supported');
    }

    try {
      this.registration = await navigator.serviceWorker.register(this.config.swPath, {
        scope: this.config.scope
      });

      console.log('Service Worker registered successfully:', this.registration);

      // Handle updates
      this.registration.addEventListener('updatefound', () => {
        this.handleServiceWorkerUpdate();
      });

      // Start background sync if enabled
      if (this.config.enableBackgroundSync) {
        await this.setupBackgroundSync();
      }

      // Start update checking
      this.startUpdateChecking();

      return this.registration;
    } catch (error) {
      console.error('Service Worker registration failed:', error);
      throw error;
    }
  }

  /**
   * Unregister the service worker
   */
  async unregister(): Promise<boolean> {
    if (!this.registration) {
      return false;
    }

    try {
      const result = await this.registration.unregister();
      this.registration = null;
      this.stopUpdateChecking();
      return result;
    } catch (error) {
      console.error('Service Worker unregistration failed:', error);
      return false;
    }
  }

  /**
   * Setup background sync for offline data synchronization
   */
  private async setupBackgroundSync(): Promise<void> {
    if (!this.registration) {
      console.warn('Background Sync not supported: Service Worker not registered');
      return;
    }

    // Check if sync is available on the registration
    if (!('sync' in this.registration)) {
      console.warn('Background Sync not supported');
      return;
    }

    // Register sync events
    await this.registerSyncEvent('inspection-sync');
    await this.registerSyncEvent('conflict-resolution');
    await this.registerSyncEvent('data-cleanup');
  }

  /**
   * Register a background sync event
   */
  async registerSyncEvent(tag: string, data?: any): Promise<void> {
    if (!this.registration) {
      throw new Error('Service Worker not registered');
    }

    if (!('sync' in this.registration)) {
      throw new Error('Background Sync not supported');
    }

    try {
      await (this.registration as any).sync.register(tag);
      console.log(`Background sync registered: ${tag}`);
    } catch (error) {
      console.error(`Failed to register sync event ${tag}:`, error);
      throw error;
    }
  }

  /**
   * Trigger a background sync event
   */
  async triggerSync(tag: string, data?: any): Promise<void> {
    if (!this.registration) {
      throw new Error('Service Worker not registered');
    }

    if (!('sync' in this.registration)) {
      throw new Error('Background Sync not supported');
    }

    try {
      // Store sync data in IndexedDB for the service worker to access
      if (data) {
        await this.storeSyncData(tag, data);
      }

      await (this.registration as any).sync.register(tag);
      console.log(`Background sync triggered: ${tag}`);
    } catch (error) {
      console.error(`Failed to trigger sync ${tag}:`, error);
      throw error;
    }
  }

  /**
   * Store sync data for service worker access
   */
  private async storeSyncData(tag: string, data: any): Promise<void> {
    const syncData: SyncEvent = {
      tag,
      data,
      timestamp: new Date(),
      retryCount: 0,
      maxRetries: 3
    };

    // Store in IndexedDB
    const db = await this.openSyncDatabase();
    const transaction = db.transaction(['syncEvents'], 'readwrite');
    const store = transaction.objectStore('syncEvents');
    await store.add(syncData);
  }

  /**
   * Open IndexedDB for sync data storage
   */
  private async openSyncDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('SyncData', 1);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains('syncEvents')) {
          db.createObjectStore('syncEvents', { keyPath: 'tag' });
        }
      };
    });
  }

  /**
   * Handle service worker updates
   */
  private handleServiceWorkerUpdate(): void {
    if (!this.registration) return;

    const newWorker = this.registration.installing;
    if (!newWorker) return;

    newWorker.addEventListener('statechange', () => {
      if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
        // New service worker is available
        this.notifyUpdateAvailable();
      }
    });
  }

  /**
   * Notify that a service worker update is available
   */
  private notifyUpdateAvailable(): void {
    // Dispatch custom event for UI to handle
    window.dispatchEvent(new CustomEvent('sw-update-available', {
      detail: { registration: this.registration }
    }));
  }

  /**
   * Update the service worker
   */
  async updateServiceWorker(): Promise<void> {
    if (!this.registration) {
      throw new Error('Service Worker not registered');
    }

    try {
      await this.registration.update();
      console.log('Service Worker update initiated');
    } catch (error) {
      console.error('Service Worker update failed:', error);
      throw error;
    }
  }

  /**
   * Start checking for service worker updates
   */
  private startUpdateChecking(): void {
    if (this.updateCheckInterval) {
      clearInterval(this.updateCheckInterval);
    }

    this.updateCheckInterval = window.setInterval(() => {
      this.checkForUpdates();
    }, this.config.updateInterval);
  }

  /**
   * Stop checking for service worker updates
   */
  private stopUpdateChecking(): void {
    if (this.updateCheckInterval) {
      clearInterval(this.updateCheckInterval);
      this.updateCheckInterval = null;
    }
  }

  /**
   * Check for service worker updates
   */
  private async checkForUpdates(): Promise<void> {
    if (!this.registration) return;

    try {
      await this.registration.update();
    } catch (error) {
      console.error('Update check failed:', error);
    }
  }

  /**
   * Setup event listeners
   */
  private setupEventListeners(): void {
    // Online/offline detection
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.handleOnlineStatusChange();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.handleOfflineStatusChange();
    });

    // Service worker messages
    if (navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === 'function') {
      navigator.serviceWorker.addEventListener('message', (event) => {
        this.handleServiceWorkerMessage(event);
      });
    }
  }

  /**
   * Handle online status change
   */
  private handleOnlineStatusChange(): void {
    console.log('Network connection restored');
    
    // Trigger sync for pending operations
    this.triggerSync('inspection-sync');
    this.triggerSync('conflict-resolution');
  }

  /**
   * Handle offline status change
   */
  private handleOfflineStatusChange(): void {
    console.log('Network connection lost - operating in offline mode');
  }

  /**
   * Handle messages from service worker
   */
  private handleServiceWorkerMessage(event: MessageEvent): void {
    const { type, data } = event.data;

    switch (type) {
      case 'sync-complete':
        console.log('Background sync completed:', data);
        break;
      case 'sync-failed':
        console.error('Background sync failed:', data);
        break;
      case 'cache-updated':
        console.log('Cache updated:', data);
        break;
      default:
        console.log('Unknown service worker message:', { type, data });
    }
  }

  /**
   * Get service worker status
   */
  getStatus(): {
    registered: boolean;
    online: boolean;
    updateAvailable: boolean;
    registration: ServiceWorkerRegistration | null;
  } {
    // Update isOnline from navigator.onLine dynamically
    if (typeof navigator !== 'undefined' && 'onLine' in navigator) {
      this.isOnline = navigator.onLine;
    }
    
    return {
      registered: !!this.registration,
      online: this.isOnline,
      updateAvailable: false, // This would be set by update detection
      registration: this.registration
    };
  }

  /**
   * Get configuration
   */
  getConfig(): ServiceWorkerConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<ServiceWorkerConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }
}

// Create and export singleton instance
export const serviceWorkerManager = new ServiceWorkerManager();

// Types are already exported above with the interfaces
