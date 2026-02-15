/**
 * Network Service for Connectivity Monitoring
 * 
 * Monitors network status, connection quality, and provides offline/online detection.
 */

import { getApiBaseUrl } from '../utils/getApiBaseUrl';

export interface NetworkStatus {
  isOnline: boolean;
  connectionType: 'wifi' | 'cellular' | 'ethernet' | 'unknown';
  effectiveType: 'slow-2g' | '2g' | '3g' | '4g' | 'unknown';
  downlink: number; // Mbps
  rtt: number; // Round trip time in ms
  saveData: boolean;
  lastChecked: Date;
}

export interface ConnectionQuality {
  score: number; // 0-100
  level: 'excellent' | 'good' | 'fair' | 'poor' | 'offline';
  recommendations: string[];
}

export class NetworkService {
  private status: NetworkStatus;
  private listeners: Set<(status: NetworkStatus) => void> = new Set();
  private checkInterval: number | null = null;
  private lastOnlineTime: Date | null = null;
  private lastOfflineTime: Date | null = null;

  constructor() {
    this.status = this.getInitialStatus();
    this.setupEventListeners();
    this.startPeriodicChecks();
  }

  /**
   * Get initial network status
   */
  private getInitialStatus(): NetworkStatus {
    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    
    return {
      isOnline: navigator.onLine,
      connectionType: this.getConnectionType(connection),
      effectiveType: connection?.effectiveType || 'unknown',
      downlink: connection?.downlink || 0,
      rtt: connection?.rtt || 0,
      saveData: connection?.saveData || false,
      lastChecked: new Date()
    };
  }

  /**
   * Get connection type from navigator.connection
   */
  private getConnectionType(connection: any): NetworkStatus['connectionType'] {
    if (!connection) return 'unknown';
    
    const type = connection.type || connection.effectiveType;
    
    if (type?.includes('wifi')) return 'wifi';
    if (type?.includes('cellular') || type?.includes('2g') || type?.includes('3g') || type?.includes('4g')) return 'cellular';
    if (type?.includes('ethernet')) return 'ethernet';
    
    return 'unknown';
  }

  /**
   * Setup event listeners for network changes
   */
  private setupEventListeners(): void {
    // Online/offline events
    window.addEventListener('online', () => {
      this.handleOnlineChange();
    });

    window.addEventListener('offline', () => {
      this.handleOfflineChange();
    });

    // Connection change events
    const connection = (navigator as any).connection;
    if (connection) {
      connection.addEventListener('change', () => {
        this.handleConnectionChange();
      });
    }
  }

  /**
   * Start periodic network checks
   */
  private startPeriodicChecks(): void {
    // Check every 30 seconds
    this.checkInterval = window.setInterval(() => {
      this.checkNetworkStatus();
    }, 30000);
  }

  /**
   * Stop periodic network checks
   */
  private stopPeriodicChecks(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  /**
   * Handle online status change
   */
  private handleOnlineChange(): void {
    this.lastOnlineTime = new Date();
    this.updateStatus({ isOnline: true });
    console.log('Network: Online');
  }

  /**
   * Handle offline status change
   */
  private handleOfflineChange(): void {
    this.lastOfflineTime = new Date();
    this.updateStatus({ isOnline: false });
    console.log('Network: Offline');
  }

  /**
   * Handle connection change
   */
  private handleConnectionChange(): void {
    this.checkNetworkStatus();
  }

  /**
   * Check current network status
   */
  private async checkNetworkStatus(): Promise<void> {
    const connection = (navigator as any).connection;
    const isOnline = navigator.onLine;
    
    // Perform connectivity test if online
    let actualOnline = isOnline;
    if (isOnline) {
      actualOnline = await this.testConnectivity();
    }

    const newStatus: Partial<NetworkStatus> = {
      isOnline: actualOnline,
      connectionType: this.getConnectionType(connection),
      effectiveType: connection?.effectiveType || 'unknown',
      downlink: connection?.downlink || 0,
      rtt: connection?.rtt || 0,
      saveData: connection?.saveData || false,
      lastChecked: new Date()
    };

    this.updateStatus(newStatus);
  }

  /**
   * Test actual connectivity by making a request
   */
  private async testConnectivity(): Promise<boolean> {
    try {
      // Try to fetch a small resource with a timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

      const baseUrl = getApiBaseUrl();
      const response = await fetch(`${baseUrl}/api/v1/stations`, {
        method: 'HEAD',
        cache: 'no-cache',
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      return response.ok;
    } catch (error) {
      console.log('Connectivity test failed:', error);
      return false;
    }
  }

  /**
   * Update network status and notify listeners
   */
  private updateStatus(updates: Partial<NetworkStatus>): void {
    const oldStatus = { ...this.status };
    this.status = { ...this.status, ...updates };

    // Only notify if status actually changed
    if (this.hasStatusChanged(oldStatus, this.status)) {
      this.notifyListeners();
    }
  }

  /**
   * Check if status has meaningfully changed
   */
  private hasStatusChanged(oldStatus: NetworkStatus, newStatus: NetworkStatus): boolean {
    return (
      oldStatus.isOnline !== newStatus.isOnline ||
      oldStatus.connectionType !== newStatus.connectionType ||
      oldStatus.effectiveType !== newStatus.effectiveType ||
      Math.abs(oldStatus.downlink - newStatus.downlink) > 0.1 ||
      Math.abs(oldStatus.rtt - newStatus.rtt) > 10
    );
  }

  /**
   * Notify all listeners of status change
   */
  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      try {
        listener(this.status);
      } catch (error) {
        console.error('Error in network status listener:', error);
      }
    });
  }

  /**
   * Add a network status listener
   */
  addListener(listener: (status: NetworkStatus) => void): () => void {
    this.listeners.add(listener);
    
    // Return unsubscribe function
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Get current network status
   */
  getStatus(): NetworkStatus {
    return { ...this.status };
  }

  /**
   * Get connection quality assessment
   */
  getConnectionQuality(): ConnectionQuality {
    const { isOnline, effectiveType, downlink, rtt, saveData } = this.status;
    
    if (!isOnline) {
      return {
        score: 0,
        level: 'offline',
        recommendations: ['Check your internet connection', 'Try again when online']
      };
    }

    let score = 100;
    const recommendations: string[] = [];

    // Adjust score based on connection type
    switch (effectiveType) {
      case 'slow-2g':
        score -= 60;
        recommendations.push('Connection is very slow - consider waiting for better signal');
        break;
      case '2g':
        score -= 40;
        recommendations.push('Connection is slow - sync may take longer');
        break;
      case '3g':
        score -= 20;
        break;
      case '4g':
        // Good connection
        break;
      default:
        score -= 10;
    }

    // Adjust score based on downlink speed
    if (downlink < 1) {
      score -= 30;
      recommendations.push('Very slow download speed detected');
    } else if (downlink < 5) {
      score -= 15;
      recommendations.push('Slow download speed - sync may be delayed');
    }

    // Adjust score based on RTT
    if (rtt > 1000) {
      score -= 25;
      recommendations.push('High latency detected - responses may be slow');
    } else if (rtt > 500) {
      score -= 10;
    }

    // Adjust for data saver mode
    if (saveData) {
      score -= 20;
      recommendations.push('Data saver mode enabled - sync frequency may be reduced');
    }

    // Determine quality level
    let level: ConnectionQuality['level'];
    if (score >= 90) level = 'excellent';
    else if (score >= 70) level = 'good';
    else if (score >= 50) level = 'fair';
    else level = 'poor';

    return {
      score: Math.max(0, Math.min(100, score)),
      level,
      recommendations
    };
  }

  /**
   * Get network statistics
   */
  getNetworkStats(): {
    uptime: number; // seconds
    downtime: number; // seconds
    totalChecks: number;
    lastOnline: Date | null;
    lastOffline: Date | null;
  } {
    const now = new Date();
    const uptime = this.lastOnlineTime ? (now.getTime() - this.lastOnlineTime.getTime()) / 1000 : 0;
    const downtime = this.lastOfflineTime ? (now.getTime() - this.lastOfflineTime.getTime()) / 1000 : 0;

    return {
      uptime,
      downtime,
      totalChecks: 0, // This would be tracked in a real implementation
      lastOnline: this.lastOnlineTime,
      lastOffline: this.lastOfflineTime
    };
  }

  /**
   * Check if network is suitable for sync operations
   */
  isSuitableForSync(): boolean {
    const { isOnline, effectiveType, saveData } = this.status;
    
    if (!isOnline) return false;
    if (saveData) return false; // Don't sync in data saver mode
    if (effectiveType === 'slow-2g') return false; // Too slow for sync
    
    return true;
  }

  /**
   * Get recommended sync interval based on connection quality
   */
  getRecommendedSyncInterval(): number {
    const quality = this.getConnectionQuality();
    
    switch (quality.level) {
      case 'excellent':
        return 30000; // 30 seconds
      case 'good':
        return 60000; // 1 minute
      case 'fair':
        return 300000; // 5 minutes
      case 'poor':
        return 900000; // 15 minutes
      case 'offline':
        return 0; // No sync
      default:
        return 60000; // Default 1 minute
    }
  }

  /**
   * Force a status check (primarily for tests)
   */
  async forceStatusCheck(): Promise<void> {
    await this.checkNetworkStatus();
  }

  /**
   * Destroy the service
   */
  destroy(): void {
    this.stopPeriodicChecks();
    this.listeners.clear();
  }
}

// Create and export singleton instance
export const networkService = new NetworkService();

// Types are already exported above with the interfaces
