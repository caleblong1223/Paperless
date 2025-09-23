/**
 * Barcode Performance Service Tests
 * Comprehensive tests for barcode scanning performance monitoring
 */

import { barcodePerformanceService, ScanPerformanceMetrics, PerformanceAlert } from '../barcodePerformanceService';

// Mock performance.now
const mockPerformanceNow = jest.fn();
Object.defineProperty(global, 'performance', {
  value: {
    now: mockPerformanceNow
  }
});

// Mock navigator.getBattery
Object.defineProperty(navigator, 'getBattery', {
  value: jest.fn().mockResolvedValue({
    level: 0.8,
    addEventListener: jest.fn()
  })
});

// Mock performance.memory
Object.defineProperty(global, 'performance', {
  value: {
    now: mockPerformanceNow,
    memory: {
      usedJSHeapSize: 50 * 1024 * 1024, // 50MB
      jsHeapSizeLimit: 100 * 1024 * 1024 // 100MB
    }
  }
});

describe('BarcodePerformanceService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPerformanceNow.mockReturnValue(1000);
    barcodePerformanceService.clearPerformanceData();
  });

  describe('Metrics Recording', () => {
    it('should record scan metrics', () => {
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 1500,
        cameraInitTime: 800,
        barcodeDetectionTime: 500,
        validationTime: 200,
        totalProcessingTime: 1500,
        memoryUsage: 60,
        cpuUsage: 45,
        scanMode: 'camera',
        success: true
      };

      barcodePerformanceService.recordScanMetrics(metrics);

      // Verify metrics were recorded (we can't directly access internal state)
      // but we can test through other methods
      const report = barcodePerformanceService.generatePerformanceReport('1h');
      expect(report.totalScans).toBe(1);
      expect(report.successfulScans).toBe(1);
    });

    it('should record failed scan metrics', () => {
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 2000,
        cameraInitTime: 1000,
        barcodeDetectionTime: 800,
        validationTime: 200,
        totalProcessingTime: 2000,
        memoryUsage: 70,
        cpuUsage: 60,
        scanMode: 'camera',
        success: false,
        errorType: 'validation_failed'
      };

      barcodePerformanceService.recordScanMetrics(metrics);

      const report = barcodePerformanceService.generatePerformanceReport('1h');
      expect(report.totalScans).toBe(1);
      expect(report.successfulScans).toBe(0);
      expect(report.failedScans).toBe(1);
    });

    it('should record manual entry metrics', () => {
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 500,
        cameraInitTime: 0,
        barcodeDetectionTime: 0,
        validationTime: 100,
        totalProcessingTime: 500,
        memoryUsage: 30,
        cpuUsage: 20,
        scanMode: 'manual',
        success: true
      };

      barcodePerformanceService.recordScanMetrics(metrics);

      const report = barcodePerformanceService.generatePerformanceReport('1h');
      expect(report.totalScans).toBe(1);
      expect(report.successfulScans).toBe(1);
    });
  });

  describe('Performance Alerts', () => {
    it('should create alert for slow scan time', () => {
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 6000, // Exceeds critical threshold
        cameraInitTime: 1000,
        barcodeDetectionTime: 2000,
        validationTime: 500,
        totalProcessingTime: 6000,
        memoryUsage: 50,
        cpuUsage: 40,
        scanMode: 'camera',
        success: true
      };

      barcodePerformanceService.recordScanMetrics(metrics);

      const report = barcodePerformanceService.generatePerformanceReport('1h');
      expect(report.alerts.length).toBeGreaterThan(0);
      expect(report.alerts.some(alert => alert.metric === 'scanTime')).toBe(true);
    });

    it('should create alert for high memory usage', () => {
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 1000,
        cameraInitTime: 500,
        barcodeDetectionTime: 300,
        validationTime: 200,
        totalProcessingTime: 1000,
        memoryUsage: 96, // Exceeds critical threshold
        cpuUsage: 40,
        scanMode: 'camera',
        success: true
      };

      barcodePerformanceService.recordScanMetrics(metrics);

      const report = barcodePerformanceService.generatePerformanceReport('1h');
      expect(report.alerts.some(alert => alert.metric === 'memoryUsage')).toBe(true);
    });

    it('should create alert for scan failures', () => {
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 1000,
        cameraInitTime: 500,
        barcodeDetectionTime: 300,
        validationTime: 200,
        totalProcessingTime: 1000,
        memoryUsage: 50,
        cpuUsage: 40,
        scanMode: 'camera',
        success: false,
        errorType: 'camera_error'
      };

      barcodePerformanceService.recordScanMetrics(metrics);

      const report = barcodePerformanceService.generatePerformanceReport('1h');
      expect(report.alerts.some(alert => alert.type === 'error')).toBe(true);
    });
  });

  describe('Performance Reports', () => {
    beforeEach(() => {
      // Record some test metrics
      const testMetrics: Partial<ScanPerformanceMetrics>[] = [
        {
          scanTime: 1200,
          cameraInitTime: 600,
          barcodeDetectionTime: 400,
          validationTime: 200,
          totalProcessingTime: 1200,
          memoryUsage: 55,
          cpuUsage: 35,
          scanMode: 'camera',
          success: true
        },
        {
          scanTime: 800,
          cameraInitTime: 0,
          barcodeDetectionTime: 0,
          validationTime: 150,
          totalProcessingTime: 800,
          memoryUsage: 45,
          cpuUsage: 25,
          scanMode: 'manual',
          success: true
        },
        {
          scanTime: 3000,
          cameraInitTime: 1000,
          barcodeDetectionTime: 1500,
          validationTime: 500,
          totalProcessingTime: 3000,
          memoryUsage: 75,
          cpuUsage: 65,
          scanMode: 'camera',
          success: false,
          errorType: 'validation_failed'
        }
      ];

      testMetrics.forEach(metrics => {
        barcodePerformanceService.recordScanMetrics(metrics);
      });
    });

    it('should generate performance report for 1 hour', () => {
      const report = barcodePerformanceService.generatePerformanceReport('1h');

      expect(report.period).toBe('1h');
      expect(report.totalScans).toBe(3);
      expect(report.successfulScans).toBe(2);
      expect(report.failedScans).toBe(1);
      expect(report.errorRate).toBeCloseTo(33.33, 1);
      expect(report.averageScanTime).toBeCloseTo(1666.67, 1);
      expect(report.performanceScore).toBeGreaterThan(0);
      expect(report.recommendations).toBeInstanceOf(Array);
    });

    it('should calculate performance score correctly', () => {
      const report = barcodePerformanceService.generatePerformanceReport('1h');

      // Performance score should be affected by slow scans, high memory usage, and failures
      expect(report.performanceScore).toBeLessThan(100);
      expect(report.performanceScore).toBeGreaterThan(0);
    });

    it('should generate recommendations based on performance', () => {
      const report = barcodePerformanceService.generatePerformanceReport('1h');

      expect(report.recommendations).toBeInstanceOf(Array);
      expect(report.recommendations.length).toBeGreaterThan(0);
    });
  });

  describe('Alert Management', () => {
    beforeEach(() => {
      // Create some test alerts
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 6000,
        memoryUsage: 96,
        cpuUsage: 85,
        scanMode: 'camera',
        success: false,
        errorType: 'camera_error'
      };

      barcodePerformanceService.recordScanMetrics(metrics);
    });

    it('should resolve alerts', () => {
      const report = barcodePerformanceService.generatePerformanceReport('1h');
      const unresolvedAlerts = report.alerts.filter(alert => !alert.resolved);
      
      expect(unresolvedAlerts.length).toBeGreaterThan(0);

      const alertId = unresolvedAlerts[0].id;
      barcodePerformanceService.resolveAlert(alertId);

      const updatedReport = barcodePerformanceService.generatePerformanceReport('1h');
      const resolvedAlert = updatedReport.alerts.find(alert => alert.id === alertId);
      expect(resolvedAlert?.resolved).toBe(true);
    });

    it('should clear resolved alerts', () => {
      const report = barcodePerformanceService.generatePerformanceReport('1h');
      const unresolvedAlerts = report.alerts.filter(alert => !alert.resolved);
      
      // Resolve all alerts
      unresolvedAlerts.forEach(alert => {
        barcodePerformanceService.resolveAlert(alert.id);
      });

      // Clear resolved alerts
      barcodePerformanceService.clearResolvedAlerts();

      const updatedReport = barcodePerformanceService.generatePerformanceReport('1h');
      expect(updatedReport.alerts.length).toBe(0);
    });
  });

  describe('Optimal Camera Settings', () => {
    it('should return default settings for no data', () => {
      const settings = barcodePerformanceService.getOptimalCameraSettings();

      expect(settings).toEqual({
        resolution: { width: 1280, height: 720 },
        frameRate: 30,
        focusMode: 'auto',
        exposureMode: 'auto',
        whiteBalance: 'auto',
        zoom: 1.0,
        brightness: 0,
        contrast: 0
      });
    });

    it('should adjust settings for high memory usage', () => {
      // Record metrics with high memory usage
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 1000,
        cameraInitTime: 500,
        barcodeDetectionTime: 300,
        validationTime: 200,
        totalProcessingTime: 1000,
        memoryUsage: 85, // High memory usage
        cpuUsage: 40,
        scanMode: 'camera',
        success: true
      };

      barcodePerformanceService.recordScanMetrics(metrics);

      const settings = barcodePerformanceService.getOptimalCameraSettings();

      expect(settings.resolution.width).toBe(640);
      expect(settings.resolution.height).toBe(480);
      expect(settings.frameRate).toBe(15);
    });

    it('should adjust settings for slow scans', () => {
      // Record metrics with slow scans
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 3000, // Slow scan
        cameraInitTime: 1000,
        barcodeDetectionTime: 1500,
        validationTime: 500,
        totalProcessingTime: 3000,
        memoryUsage: 50,
        cpuUsage: 40,
        scanMode: 'camera',
        success: true
      };

      barcodePerformanceService.recordScanMetrics(metrics);

      const settings = barcodePerformanceService.getOptimalCameraSettings();

      expect(settings.frameRate).toBe(60);
    });
  });

  describe('Data Export and Management', () => {
    beforeEach(() => {
      // Record some test data
      const metrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 1000,
        cameraInitTime: 500,
        barcodeDetectionTime: 300,
        validationTime: 200,
        totalProcessingTime: 1000,
        memoryUsage: 50,
        cpuUsage: 40,
        scanMode: 'camera',
        success: true
      };

      barcodePerformanceService.recordScanMetrics(metrics);
    });

    it('should export performance data', () => {
      const data = barcodePerformanceService.exportPerformanceData();

      expect(data.metrics).toBeInstanceOf(Array);
      expect(data.alerts).toBeInstanceOf(Array);
      expect(data.metrics.length).toBeGreaterThan(0);
    });

    it('should clear performance data', () => {
      barcodePerformanceService.clearPerformanceData();

      const data = barcodePerformanceService.exportPerformanceData();
      expect(data.metrics.length).toBe(0);
      expect(data.alerts.length).toBe(0);
    });
  });

  describe('Time Range Filtering', () => {
    beforeEach(() => {
      const now = Date.now();
      
      // Record metrics at different times
      const oldMetrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 1000,
        cameraInitTime: 500,
        barcodeDetectionTime: 300,
        validationTime: 200,
        totalProcessingTime: 1000,
        memoryUsage: 50,
        cpuUsage: 40,
        scanMode: 'camera',
        success: true,
        timestamp: now - (2 * 24 * 60 * 60 * 1000) // 2 days ago
      };

      const recentMetrics: Partial<ScanPerformanceMetrics> = {
        scanTime: 1200,
        cameraInitTime: 600,
        barcodeDetectionTime: 400,
        validationTime: 200,
        totalProcessingTime: 1200,
        memoryUsage: 55,
        cpuUsage: 45,
        scanMode: 'camera',
        success: true,
        timestamp: now - (2 * 60 * 60 * 1000) // 2 hours ago
      };

      barcodePerformanceService.recordScanMetrics(oldMetrics);
      barcodePerformanceService.recordScanMetrics(recentMetrics);
    });

    it('should filter metrics by time range', () => {
      const recentMetrics = barcodePerformanceService.getPerformanceMetrics('24h');
      const allMetrics = barcodePerformanceService.getPerformanceMetrics('30d');

      expect(recentMetrics.length).toBe(1);
      expect(allMetrics.length).toBe(2);
    });
  });
});
