/**
 * Barcode Scanning Performance Monitoring Service
 * Comprehensive performance monitoring and optimization for barcode scanning operations
 */

export interface ScanPerformanceMetrics {
  scanTime: number;
  cameraInitTime: number;
  barcodeDetectionTime: number;
  validationTime: number;
  totalProcessingTime: number;
  memoryUsage: number;
  cpuUsage: number;
  batteryLevel?: number;
  networkLatency?: number;
  timestamp: number;
  stationId?: number;
  scanMode: 'camera' | 'manual';
  success: boolean;
  errorType?: string;
}

export interface PerformanceAlert {
  id: string;
  type: 'performance' | 'error' | 'resource';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  metric: string;
  value: number;
  threshold: number;
  timestamp: number;
  resolved: boolean;
}

export interface PerformanceReport {
  period: string;
  totalScans: number;
  successfulScans: number;
  failedScans: number;
  averageScanTime: number;
  averageProcessingTime: number;
  averageMemoryUsage: number;
  errorRate: number;
  performanceScore: number;
  recommendations: string[];
  alerts: PerformanceAlert[];
}

export interface CameraSettings {
  resolution: { width: number; height: number };
  frameRate: number;
  focusMode: 'auto' | 'manual';
  exposureMode: 'auto' | 'manual';
  whiteBalance: 'auto' | 'manual';
  zoom: number;
  brightness: number;
  contrast: number;
}

class BarcodePerformanceService {
  private metrics: ScanPerformanceMetrics[] = [];
  private alerts: PerformanceAlert[] = [];
  private readonly MAX_METRICS_HISTORY = 1000;
  private readonly ALERT_CLEANUP_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours
  private readonly PERFORMANCE_THRESHOLDS = {
    scanTime: { warning: 2000, critical: 5000 }, // milliseconds
    cameraInitTime: { warning: 3000, critical: 8000 },
    barcodeDetectionTime: { warning: 1000, critical: 3000 },
    validationTime: { warning: 500, critical: 1500 },
    totalProcessingTime: { warning: 5000, critical: 10000 },
    memoryUsage: { warning: 80, critical: 95 }, // percentage
    cpuUsage: { warning: 70, critical: 90 },
    errorRate: { warning: 5, critical: 15 } // percentage
  };

  constructor() {
    this.startPerformanceMonitoring();
    this.startAlertCleanup();
  }

  /**
   * Record scan performance metrics
   */
  public recordScanMetrics(metrics: Partial<ScanPerformanceMetrics>): void {
    const fullMetrics: ScanPerformanceMetrics = {
      scanTime: 0,
      cameraInitTime: 0,
      barcodeDetectionTime: 0,
      validationTime: 0,
      totalProcessingTime: 0,
      memoryUsage: 0,
      cpuUsage: 0,
      timestamp: Date.now(),
      scanMode: 'camera',
      success: true,
      ...metrics
    };

    this.metrics.push(fullMetrics);

    // Keep only recent metrics
    if (this.metrics.length > this.MAX_METRICS_HISTORY) {
      this.metrics = this.metrics.slice(-this.MAX_METRICS_HISTORY);
    }

    // Check for performance alerts
    this.checkPerformanceAlerts(fullMetrics);

    // Log performance data
    console.log('Scan performance recorded:', fullMetrics);
  }

  /**
   * Start performance monitoring
   */
  private startPerformanceMonitoring(): void {
    // Monitor memory usage
    setInterval(() => {
      if ('memory' in performance) {
        const memory = (performance as any).memory;
        const memoryUsage = (memory.usedJSHeapSize / memory.jsHeapSizeLimit) * 100;
        
        this.recordSystemMetrics({
          memoryUsage,
          timestamp: Date.now()
        });
      }
    }, 30000); // Every 30 seconds

    // Monitor battery level
    if ('getBattery' in navigator) {
      (navigator as any).getBattery().then((battery: any) => {
        battery.addEventListener('levelchange', () => {
          this.recordSystemMetrics({
            batteryLevel: battery.level * 100,
            timestamp: Date.now()
          });
        });
      });
    }
  }

  /**
   * Record system metrics
   */
  private recordSystemMetrics(metrics: Partial<ScanPerformanceMetrics>): void {
    const systemMetrics: ScanPerformanceMetrics = {
      scanTime: 0,
      cameraInitTime: 0,
      barcodeDetectionTime: 0,
      validationTime: 0,
      totalProcessingTime: 0,
      memoryUsage: 0,
      cpuUsage: 0,
      timestamp: Date.now(),
      scanMode: 'camera',
      success: true,
      ...metrics
    };

    this.metrics.push(systemMetrics);
  }

  /**
   * Check for performance alerts
   */
  private checkPerformanceAlerts(metrics: ScanPerformanceMetrics): void {
    const thresholds = this.PERFORMANCE_THRESHOLDS;

    // Check scan time
    if (metrics.scanTime > thresholds.scanTime.critical) {
      this.createAlert('performance', 'critical', 
        `Scan time exceeded critical threshold: ${metrics.scanTime}ms`, 
        'scanTime', metrics.scanTime, thresholds.scanTime.critical);
    } else if (metrics.scanTime > thresholds.scanTime.warning) {
      this.createAlert('performance', 'medium', 
        `Scan time exceeded warning threshold: ${metrics.scanTime}ms`, 
        'scanTime', metrics.scanTime, thresholds.scanTime.warning);
    }

    // Check camera init time
    if (metrics.cameraInitTime > thresholds.cameraInitTime.critical) {
      this.createAlert('performance', 'high', 
        `Camera initialization time exceeded critical threshold: ${metrics.cameraInitTime}ms`, 
        'cameraInitTime', metrics.cameraInitTime, thresholds.cameraInitTime.critical);
    }

    // Check memory usage
    if (metrics.memoryUsage > thresholds.memoryUsage.critical) {
      this.createAlert('resource', 'critical', 
        `Memory usage exceeded critical threshold: ${metrics.memoryUsage.toFixed(1)}%`, 
        'memoryUsage', metrics.memoryUsage, thresholds.memoryUsage.critical);
    } else if (metrics.memoryUsage > thresholds.memoryUsage.warning) {
      this.createAlert('resource', 'medium', 
        `Memory usage exceeded warning threshold: ${metrics.memoryUsage.toFixed(1)}%`, 
        'memoryUsage', metrics.memoryUsage, thresholds.memoryUsage.warning);
    }

    // Check CPU usage
    if (metrics.cpuUsage > thresholds.cpuUsage.critical) {
      this.createAlert('resource', 'high', 
        `CPU usage exceeded critical threshold: ${metrics.cpuUsage.toFixed(1)}%`, 
        'cpuUsage', metrics.cpuUsage, thresholds.cpuUsage.critical);
    }

    // Check for scan failures
    if (!metrics.success) {
      this.createAlert('error', 'medium', 
        `Scan failed: ${metrics.errorType || 'Unknown error'}`, 
        'errorRate', 1, 0);
    }
  }

  /**
   * Create performance alert
   */
  private createAlert(
    type: 'performance' | 'error' | 'resource',
    severity: 'low' | 'medium' | 'high' | 'critical',
    message: string,
    metric: string,
    value: number,
    threshold: number
  ): void {
    const alert: PerformanceAlert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type,
      severity,
      message,
      metric,
      value,
      threshold,
      timestamp: Date.now(),
      resolved: false
    };

    this.alerts.push(alert);
    console.warn('Performance alert created:', alert);
  }

  /**
   * Get performance metrics for a time period
   */
  public getPerformanceMetrics(timeRange: '1h' | '24h' | '7d' | '30d'): ScanPerformanceMetrics[] {
    const now = Date.now();
    let timeRangeMs: number;

    switch (timeRange) {
      case '1h':
        timeRangeMs = 60 * 60 * 1000;
        break;
      case '24h':
        timeRangeMs = 24 * 60 * 60 * 1000;
        break;
      case '7d':
        timeRangeMs = 7 * 24 * 60 * 60 * 1000;
        break;
      case '30d':
        timeRangeMs = 30 * 24 * 60 * 60 * 1000;
        break;
      default:
        timeRangeMs = 24 * 60 * 60 * 1000;
    }

    const cutoffTime = now - timeRangeMs;
    return this.metrics.filter(metric => metric.timestamp >= cutoffTime);
  }

  /**
   * Generate performance report
   */
  public generatePerformanceReport(timeRange: '1h' | '24h' | '7d' | '30d'): PerformanceReport {
    const metrics = this.getPerformanceMetrics(timeRange);
    const recentAlerts = this.getRecentAlerts(timeRange);

    const totalScans = metrics.length;
    const successfulScans = metrics.filter(m => m.success).length;
    const failedScans = totalScans - successfulScans;

    const averageScanTime = this.calculateAverage(metrics, 'scanTime');
    const averageProcessingTime = this.calculateAverage(metrics, 'totalProcessingTime');
    const averageMemoryUsage = this.calculateAverage(metrics, 'memoryUsage');

    const errorRate = totalScans > 0 ? (failedScans / totalScans) * 100 : 0;
    const performanceScore = this.calculatePerformanceScore(metrics);

    const recommendations = this.generateRecommendations(metrics, recentAlerts);

    return {
      period: timeRange,
      totalScans,
      successfulScans,
      failedScans,
      averageScanTime,
      averageProcessingTime,
      averageMemoryUsage,
      errorRate,
      performanceScore,
      recommendations,
      alerts: recentAlerts
    };
  }

  /**
   * Calculate average for a metric
   */
  private calculateAverage(metrics: ScanPerformanceMetrics[], metric: keyof ScanPerformanceMetrics): number {
    const values = metrics.map(m => m[metric] as number).filter(v => typeof v === 'number' && v > 0);
    return values.length > 0 ? values.reduce((sum, val) => sum + val, 0) / values.length : 0;
  }

  /**
   * Calculate overall performance score
   */
  private calculatePerformanceScore(metrics: ScanPerformanceMetrics[]): number {
    if (metrics.length === 0) return 100;

    let score = 100;
    const thresholds = this.PERFORMANCE_THRESHOLDS;

    // Deduct points for slow scans
    const slowScans = metrics.filter(m => m.scanTime > thresholds.scanTime.warning).length;
    score -= (slowScans / metrics.length) * 30;

    // Deduct points for high memory usage
    const highMemoryScans = metrics.filter(m => m.memoryUsage > thresholds.memoryUsage.warning).length;
    score -= (highMemoryScans / metrics.length) * 20;

    // Deduct points for failures
    const failedScans = metrics.filter(m => !m.success).length;
    score -= (failedScans / metrics.length) * 40;

    // Deduct points for high CPU usage
    const highCpuScans = metrics.filter(m => m.cpuUsage > thresholds.cpuUsage.warning).length;
    score -= (highCpuScans / metrics.length) * 10;

    return Math.max(0, Math.round(score));
  }

  /**
   * Generate performance recommendations
   */
  private generateRecommendations(metrics: ScanPerformanceMetrics[], alerts: PerformanceAlert[]): string[] {
    const recommendations: string[] = [];

    // Check for slow scan times
    const slowScans = metrics.filter(m => m.scanTime > this.PERFORMANCE_THRESHOLDS.scanTime.warning);
    if (slowScans.length > metrics.length * 0.1) {
      recommendations.push('Consider optimizing camera settings for faster scanning');
      recommendations.push('Check for network latency issues affecting scan processing');
    }

    // Check for high memory usage
    const highMemoryScans = metrics.filter(m => m.memoryUsage > this.PERFORMANCE_THRESHOLDS.memoryUsage.warning);
    if (highMemoryScans.length > metrics.length * 0.1) {
      recommendations.push('Memory usage is high - consider reducing scan resolution or frame rate');
      recommendations.push('Check for memory leaks in the scanning process');
    }

    // Check for high error rates
    const errorRate = metrics.filter(m => !m.success).length / metrics.length;
    if (errorRate > this.PERFORMANCE_THRESHOLDS.errorRate.warning / 100) {
      recommendations.push('High error rate detected - review barcode quality and lighting conditions');
      recommendations.push('Consider implementing better error recovery mechanisms');
    }

    // Check for camera initialization issues
    const slowCameraInit = metrics.filter(m => m.cameraInitTime > this.PERFORMANCE_THRESHOLDS.cameraInitTime.warning);
    if (slowCameraInit.length > metrics.length * 0.1) {
      recommendations.push('Camera initialization is slow - check device performance and camera permissions');
    }

    // Check for battery level
    const lowBatteryAlerts = alerts.filter(a => a.metric === 'batteryLevel' && a.severity === 'high');
    if (lowBatteryAlerts.length > 0) {
      recommendations.push('Low battery detected - consider reducing scan frequency or resolution');
    }

    return recommendations;
  }

  /**
   * Get recent alerts
   */
  private getRecentAlerts(timeRange: '1h' | '24h' | '7d' | '30d'): PerformanceAlert[] {
    const now = Date.now();
    let timeRangeMs: number;

    switch (timeRange) {
      case '1h':
        timeRangeMs = 60 * 60 * 1000;
        break;
      case '24h':
        timeRangeMs = 24 * 60 * 60 * 1000;
        break;
      case '7d':
        timeRangeMs = 7 * 24 * 60 * 60 * 1000;
        break;
      case '30d':
        timeRangeMs = 30 * 24 * 60 * 60 * 1000;
        break;
      default:
        timeRangeMs = 24 * 60 * 60 * 1000;
    }

    const cutoffTime = now - timeRangeMs;
    return this.alerts.filter(alert => alert.timestamp >= cutoffTime);
  }

  /**
   * Resolve alert
   */
  public resolveAlert(alertId: string): void {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.resolved = true;
      console.log('Alert resolved:', alertId);
    }
  }

  /**
   * Clear resolved alerts
   */
  public clearResolvedAlerts(): void {
    this.alerts = this.alerts.filter(alert => !alert.resolved);
    console.log('Resolved alerts cleared');
  }

  /**
   * Start alert cleanup
   */
  private startAlertCleanup(): void {
    setInterval(() => {
      const cutoffTime = Date.now() - this.ALERT_CLEANUP_INTERVAL;
      this.alerts = this.alerts.filter(alert => alert.timestamp >= cutoffTime);
    }, this.ALERT_CLEANUP_INTERVAL);
  }

  /**
   * Get optimal camera settings based on performance data
   */
  public getOptimalCameraSettings(): CameraSettings {
    const recentMetrics = this.getPerformanceMetrics('24h');
    
    // Analyze performance to determine optimal settings
    const avgMemoryUsage = this.calculateAverage(recentMetrics, 'memoryUsage');
    const avgScanTime = this.calculateAverage(recentMetrics, 'scanTime');
    
    // Adjust settings based on performance
    let resolution = { width: 1280, height: 720 };
    let frameRate = 30;
    
    if (avgMemoryUsage > 70) {
      // Reduce resolution for high memory usage
      resolution = { width: 640, height: 480 };
      frameRate = 15;
    } else if (avgScanTime > 2000) {
      // Increase frame rate for slow scans
      frameRate = 60;
    }

    return {
      resolution,
      frameRate,
      focusMode: 'auto',
      exposureMode: 'auto',
      whiteBalance: 'auto',
      zoom: 1.0,
      brightness: 0,
      contrast: 0
    };
  }

  /**
   * Export performance data
   */
  public exportPerformanceData(): { metrics: ScanPerformanceMetrics[]; alerts: PerformanceAlert[] } {
    return {
      metrics: [...this.metrics],
      alerts: [...this.alerts]
    };
  }

  /**
   * Clear all performance data
   */
  public clearPerformanceData(): void {
    this.metrics = [];
    this.alerts = [];
    console.log('Performance data cleared');
  }
}

// Export singleton instance
export const barcodePerformanceService = new BarcodePerformanceService();
