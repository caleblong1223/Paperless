import { networkService } from './networkService';
import { offlineStateManager } from './offlineStateManager';
import { backgroundSyncService } from './BackgroundSyncService';

export interface FeatureCapability {
  name: string;
  online: boolean;
  offline: boolean;
  degraded: boolean;
  requirements: string[];
  fallback?: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
}

export interface EnhancementConfig {
  features: Record<string, FeatureCapability>;
  fallbackStrategies: Record<string, string>;
  offlineThresholds: {
    storageUsage: number; // 0-1
    batteryLevel: number; // 0-1
    networkQuality: 'excellent' | 'good' | 'fair' | 'poor' | 'offline' | 'unknown';
  };
  enableGracefulDegradation: boolean;
  enableOfflineMode: boolean;
  enableBatteryOptimization: boolean;
}

export interface SystemCapabilities {
  isOnline: boolean;
  networkQuality: 'excellent' | 'good' | 'fair' | 'poor' | 'offline' | 'unknown';
  storageAvailable: number; // MB
  batteryLevel?: number; // 0-1
  memoryUsage: number; // 0-1
  features: Record<string, boolean>;
  degradedFeatures: string[];
  unavailableFeatures: string[];
}

export class ProgressiveEnhancementService {
  private config: EnhancementConfig;
  private capabilities: SystemCapabilities;
  private listeners: Set<(capabilities: SystemCapabilities) => void> = new Set();
  private featureCache: Map<string, any> = new Map();
  private isInitialized = false;

  constructor(config?: Partial<EnhancementConfig>) {
    this.config = {
      features: this.getDefaultFeatures(),
      fallbackStrategies: this.getDefaultFallbackStrategies(),
      offlineThresholds: {
        storageUsage: 0.8,
        batteryLevel: 0.2,
        networkQuality: 'poor'
      },
      enableGracefulDegradation: true,
      enableOfflineMode: true,
      enableBatteryOptimization: true,
      ...config
    };

    this.capabilities = this.initializeCapabilities();
  }

  private getDefaultFeatures(): Record<string, FeatureCapability> {
    return {
      // Core Features (always available)
      'data-storage': {
        name: 'Data Storage',
        online: true,
        offline: true,
        degraded: true,
        requirements: ['indexeddb'],
        priority: 'critical'
      },
      'data-sync': {
        name: 'Data Synchronization',
        online: true,
        offline: false,
        degraded: true,
        requirements: ['network', 'background-sync'],
        fallback: 'queue-for-sync',
        priority: 'high'
      },
      'real-time-updates': {
        name: 'Real-time Updates',
        online: true,
        offline: false,
        degraded: true,
        requirements: ['websocket', 'network'],
        fallback: 'polling',
        priority: 'medium'
      },
      'file-upload': {
        name: 'File Upload',
        online: true,
        offline: false,
        degraded: true,
        requirements: ['network', 'file-api'],
        fallback: 'queue-for-upload',
        priority: 'high'
      },
      'analytics': {
        name: 'Analytics',
        online: true,
        offline: false,
        degraded: true,
        requirements: ['network'],
        fallback: 'local-storage',
        priority: 'low'
      },
      'notifications': {
        name: 'Push Notifications',
        online: true,
        offline: false,
        degraded: true,
        requirements: ['notification-api', 'service-worker'],
        fallback: 'in-app-notifications',
        priority: 'medium'
      },
      'camera': {
        name: 'Camera Access',
        online: true,
        offline: true,
        degraded: true,
        requirements: ['camera-api'],
        priority: 'high'
      },
      'barcode-scanning': {
        name: 'Barcode Scanning',
        online: true,
        offline: true,
        degraded: true,
        requirements: ['camera-api', 'barcode-library'],
        priority: 'high'
      },
      'location': {
        name: 'Location Services',
        online: true,
        offline: true,
        degraded: true,
        requirements: ['geolocation-api'],
        priority: 'medium'
      },
      'printing': {
        name: 'Printing',
        online: true,
        offline: true,
        degraded: true,
        requirements: ['print-api'],
        priority: 'medium'
      }
    };
  }

  private getDefaultFallbackStrategies(): Record<string, string> {
    return {
      'queue-for-sync': 'Queue data for synchronization when online',
      'polling': 'Use polling instead of real-time updates',
      'queue-for-upload': 'Queue files for upload when online',
      'local-storage': 'Store analytics data locally for later sync',
      'in-app-notifications': 'Show notifications within the app',
      'cached-data': 'Use cached data when offline',
      'simplified-ui': 'Show simplified interface for offline use',
      'manual-sync': 'Allow manual sync trigger'
    };
  }

  private initializeCapabilities(): SystemCapabilities {
    return {
      isOnline: navigator.onLine,
      networkQuality: 'unknown',
      storageAvailable: 0,
      batteryLevel: undefined,
      memoryUsage: 0,
      features: {},
      degradedFeatures: [],
      unavailableFeatures: []
    };
  }

  async initialize(): Promise<void> {
    try {
      // Check system capabilities
      await this.checkSystemCapabilities();
      
      // Set up listeners
      this.setupListeners();
      
      // Start monitoring
      this.startMonitoring();
      
      this.isInitialized = true;
      console.log('ProgressiveEnhancementService initialized successfully');
    } catch (error) {
      console.error('Failed to initialize ProgressiveEnhancementService:', error);
      throw error;
    }
  }

  private async checkSystemCapabilities(): Promise<void> {
    // Check online status
    this.capabilities.isOnline = navigator.onLine;
    
    // Check network quality
    try {
    const networkStatus = networkService.getStatus();
    this.capabilities.networkQuality = this.mapNetworkQuality(networkStatus);
    } catch (error) {
      // In test / degraded environments the network service may not be available.
      // Treat this as an offline/poor-network condition instead of failing init.
      console.warn('ProgressiveEnhancementService: network status check failed', error);
      this.capabilities.isOnline = false;
      this.capabilities.networkQuality = 'offline';
    }
    
    // Check storage availability
    this.capabilities.storageAvailable = await this.getStorageAvailability();
    
    // Check battery level
    if ('getBattery' in navigator) {
      try {
        const battery = await (navigator as any).getBattery();
        this.capabilities.batteryLevel = battery.level;
      } catch (error) {
        console.warn('Battery API not available:', error);
      }
    }
    
    // Check memory usage
    if ('memory' in performance) {
      const memory = (performance as any).memory;
      this.capabilities.memoryUsage = memory.usedJSHeapSize / memory.jsHeapSizeLimit;
    }
    
    // Check feature availability
    this.checkFeatureAvailability();
    
    // Determine degraded and unavailable features
    this.determineFeatureStatus();
  }

  private mapNetworkQuality(networkStatus: any): 'excellent' | 'good' | 'fair' | 'poor' | 'offline' {
    if (!networkStatus.isOnline) return 'offline';
    
    const latency = networkStatus.latency || 0;
    const effectiveType = networkStatus.effectiveType || 'unknown';
    
    if (latency < 100 && effectiveType === '4g') return 'excellent';
    if (latency < 200 && (effectiveType === '4g' || effectiveType === '3g')) return 'good';
    if (latency < 500) return 'fair';
    return 'poor';
  }

  private async getStorageAvailability(): Promise<number> {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      try {
        const estimate = await navigator.storage.estimate();
        const available = (estimate.quota || 0) - (estimate.usage || 0);
        return available / (1024 * 1024); // Convert to MB
      } catch (error) {
        console.warn('Storage API not available:', error);
      }
    }
    return 100; // Default fallback
  }

  private checkFeatureAvailability(): void {
    const features = this.config.features;
    
    for (const [key, feature] of Object.entries(features)) {
      this.capabilities.features[key] = this.isFeatureAvailable(feature);
    }
  }

  private isFeatureAvailable(feature: FeatureCapability): boolean {
    // Check if all requirements are met
    for (const requirement of feature.requirements) {
      if (!this.checkRequirement(requirement)) {
        return false;
      }
    }
    return true;
  }

  private checkRequirement(requirement: string): boolean {
    switch (requirement) {
      case 'indexeddb':
        return 'indexedDB' in window;
      case 'network':
        return navigator.onLine;
      case 'background-sync':
        return 'serviceWorker' in navigator && 'sync' in ServiceWorkerRegistration.prototype;
      case 'websocket':
        return 'WebSocket' in window;
      case 'file-api':
        return 'FileReader' in window && 'FormData' in window;
      case 'notification-api':
        return 'Notification' in window;
      case 'service-worker':
        return 'serviceWorker' in navigator;
      case 'camera-api':
        return 'mediaDevices' in navigator && 'getUserMedia' in navigator.mediaDevices;
      case 'barcode-library':
        return true; // Assume barcode library is loaded
      case 'geolocation-api':
        return 'geolocation' in navigator;
      case 'print-api':
        return 'print' in window;
      default:
        return true;
    }
  }

  private determineFeatureStatus(): void {
    const { features } = this.config;
    const { isOnline, networkQuality, storageAvailable, batteryLevel } = this.capabilities;
    
    this.capabilities.degradedFeatures = [];
    this.capabilities.unavailableFeatures = [];
    
    for (const [key, feature] of Object.entries(features)) {
      const isAvailable = this.capabilities.features[key];
      
      if (!isAvailable) {
        this.capabilities.unavailableFeatures.push(key);
        continue;
      }
      
      // Check if feature should be degraded
      if (this.shouldDegradeFeature(feature, isOnline, networkQuality, storageAvailable, batteryLevel)) {
        this.capabilities.degradedFeatures.push(key);
      }
    }
  }

  private shouldDegradeFeature(
    feature: FeatureCapability,
    isOnline: boolean,
    networkQuality: string,
    storageAvailable: number,
    batteryLevel?: number
  ): boolean {
    if (!this.config.enableGracefulDegradation) return false;
    
    // Degrade if offline and feature requires online
    if (!isOnline && !feature.offline) return true;
    
    // Degrade if network quality is poor and feature is network-dependent
    if (networkQuality === 'poor' && feature.requirements.includes('network')) return true;
    
    // Degrade if storage is low and feature is storage-intensive
    if (storageAvailable < 50 && feature.requirements.includes('indexeddb')) return true;
    
    // Degrade if battery is low and feature is battery-intensive
    if (batteryLevel !== undefined && batteryLevel < 0.2 && feature.priority === 'high') return true;
    
    return false;
  }

  private setupListeners(): void {
    // Network status changes
    window.addEventListener('online', () => this.handleNetworkChange(true));
    window.addEventListener('offline', () => this.handleNetworkChange(false));
    
    // Battery level changes
    if ('getBattery' in navigator) {
      (navigator as any).getBattery().then((battery: any) => {
        battery.addEventListener('levelchange', () => {
          this.capabilities.batteryLevel = battery.level;
          this.notifyListeners();
        });
      });
    }
    
    // Memory pressure (if available)
    if ('memory' in performance) {
      setInterval(() => {
        const memory = (performance as any).memory;
        this.capabilities.memoryUsage = memory.usedJSHeapSize / memory.jsHeapSizeLimit;
        this.notifyListeners();
      }, 30000); // Check every 30 seconds
    }
  }

  private handleNetworkChange(isOnline: boolean): void {
    this.capabilities.isOnline = isOnline;
    this.checkSystemCapabilities();
    this.notifyListeners();
  }

  private startMonitoring(): void {
    // Monitor system capabilities periodically
    setInterval(async () => {
      if (this.isInitialized) {
        await this.checkSystemCapabilities();
        this.notifyListeners();
      }
    }, 60000); // Check every minute
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      try {
        listener({ ...this.capabilities });
      } catch (error) {
        console.error('Error notifying capability listener:', error);
      }
    });
  }

  // Public API methods
  getCapabilities(): SystemCapabilities {
    return { ...this.capabilities };
  }

  isFeatureEnabled(featureName: string): boolean {
    return this.capabilities.features[featureName] || false;
  }

  isFeatureDegraded(featureName: string): boolean {
    return this.capabilities.degradedFeatures.includes(featureName);
  }

  isFeatureUnavailable(featureName: string): boolean {
    return this.capabilities.unavailableFeatures.includes(featureName);
  }

  getFeatureFallback(featureName: string): string | undefined {
    const feature = this.config.features[featureName];
    if (!feature || !feature.fallback) return undefined;
    
    return this.config.fallbackStrategies[feature.fallback];
  }

  getOptimalStrategy(featureName: string): 'online' | 'offline' | 'degraded' {
    if (this.isFeatureUnavailable(featureName)) {
      throw new Error(`Feature ${featureName} is not available`);
    }
    
    if (this.isFeatureDegraded(featureName)) {
      return 'degraded';
    }
    
    if (this.capabilities.isOnline) {
      return 'online';
    }
    
    return 'offline';
  }

  getSystemRecommendations(): string[] {
    const recommendations: string[] = [];
    
    if (!this.capabilities.isOnline) {
      recommendations.push('You are currently offline. Some features may be limited.');
    }
    
    if (this.capabilities.networkQuality === 'poor') {
      recommendations.push('Network quality is poor. Consider switching to a better connection.');
    }
    
    if (this.capabilities.storageAvailable < 100) {
      recommendations.push('Storage space is low. Consider cleaning up old data.');
    }
    
    if (this.capabilities.batteryLevel !== undefined && this.capabilities.batteryLevel < 0.2) {
      recommendations.push('Battery level is low. Some features may be disabled to preserve battery.');
    }
    
    if (this.capabilities.memoryUsage > 0.8) {
      recommendations.push('Memory usage is high. Consider refreshing the page.');
    }
    
    return recommendations;
  }

  subscribe(listener: (capabilities: SystemCapabilities) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  updateConfig(newConfig: Partial<EnhancementConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.checkSystemCapabilities();
    this.notifyListeners();
  }

  async forceCapabilityCheck(): Promise<void> {
    await this.checkSystemCapabilities();
    this.notifyListeners();
  }

  cleanup(): void {
    this.listeners.clear();
    this.featureCache.clear();
    this.isInitialized = false;
  }
}

// Export singleton instance
export const progressiveEnhancementService = new ProgressiveEnhancementService();
