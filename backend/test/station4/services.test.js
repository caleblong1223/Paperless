/**
 * Station 4 Services Unit Tests
 * Unit tests for Station 4 service layer
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import station4Service from '../../services/station4Service.js';
import workflowCompletionService from '../../services/workflowCompletionService.js';
import station4AnalyticsService from '../../services/station4AnalyticsService.js';
import databaseManager from '../../config/database.js';
import printerService from '../../services/printerService.js';
import equipmentService from '../../services/equipmentService.js';
import pdfService from '../../services/pdfService.js';
import { ManufacturingError } from '../../utils/errorHandling.js';

jest.mock('../../config/database.js', () => ({
  __esModule: true,
  default: {
    execute: jest.fn()
  }
}));

jest.mock('../../services/printerService.js', () => ({
  __esModule: true,
  default: {
    printSticker: jest.fn()
  }
}));

jest.mock('../../services/equipmentService.js', () => ({
  __esModule: true,
  default: {
    getStationEquipmentStatus: jest.fn(),
    calibrateEquipment: jest.fn()
  }
}));

jest.mock('../../services/pdfService.js', () => ({
  __esModule: true,
  default: {
    generateAnalyticsReport: jest.fn()
  }
}));

describe('Station 4 Services Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    databaseManager.execute.mockReset();
    printerService.printSticker.mockReset();
    equipmentService.getStationEquipmentStatus.mockReset();
    equipmentService.calibrateEquipment.mockReset();
    pdfService.generateAnalyticsReport.mockReset();
  });

  describe('Station4Service', () => {
    const mockPanelId = 'test-panel-123';
    const mockOperatorId = 'test-operator-123';
    const mockPerformanceData = {
      panelId: mockPanelId,
      operatorId: mockOperatorId,
      wattage: 220, // Valid for 220WT panel type (range: 214-227W)
      vmp: 36.2,
      imp: 11.8,
      efficiency: 19.2
    };

    test('should save performance data successfully', async () => {
      databaseManager.execute
        .mockResolvedValueOnce({ rows: [{ panel_type: '220WT', line_number: 2 }] })
        .mockResolvedValueOnce({ insertId: 'perf-123' })
        .mockResolvedValueOnce({});

      const result = await station4Service.savePerformanceData(mockPerformanceData);

      expect(result).toMatchObject({
        id: 'perf-123',
        wattage: 220
      });
      expect(databaseManager.execute.mock.calls[1][0]).toContain('INSERT INTO performance_data');
    });

    test('should validate performance data correctly', async () => {
      const invalidData = {
        ...mockPerformanceData,
        wattage: 200.0, // Outside expected range for panel type
        efficiency: 15.0 // Below minimum
      };

      databaseManager.execute.mockResolvedValueOnce({
        rows: [{ panel_type: '36', line_number: 1 }]
      });

      await expect(station4Service.savePerformanceData(invalidData))
        .rejects
        .toThrow(ManufacturingError);
    });

    test('should perform high pot test successfully', async () => {
      const mockTestData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        testVoltage: 1500,
        testDuration: 60,
        result: 'pass',
        safetyChecks: {
          equipmentCalibrated: true,
          operatorTrained: true
        }
      };

      databaseManager.execute
        .mockResolvedValueOnce({ rows: [{ id: 10, panel_type: '72' }] })
        .mockResolvedValueOnce({ insertId: 'test-123' })
        .mockResolvedValueOnce({});

      const result = await station4Service.performHighPotTest(mockTestData);

      expect(result).toMatchObject({
        id: 'test-123',
        testName: 'high_pot',
        result: 'pass'
      });
      expect(databaseManager.execute.mock.calls[1][0]).toContain('INSERT INTO test_results');
    });

    test('should handle high pot test safety validation', async () => {
      const unsafeTestData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        testVoltage: 50000, // Exceeds safety limit
        testDuration: 60,
        testResult: 'pass'
      };

      await expect(station4Service.performHighPotTest(unsafeTestData))
        .rejects
        .toThrow(ManufacturingError);
    });

    test('should perform EL test for Line 2 panels', async () => {
      const mockTestData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        imageData: 'mock-base64',
        analysisResults: { anomalies: [] },
        result: 'pass'
      };

      databaseManager.execute
        .mockResolvedValueOnce({ rows: [{ id: 42, line_number: 2 }] })
        .mockResolvedValueOnce({ insertId: 'el-test-123' })
        .mockResolvedValueOnce({});

      const result = await station4Service.performELTest(mockTestData);

      expect(result).toMatchObject({
        id: 'el-test-123',
        testName: 'el_test',
        result: 'pass'
      });
    });

    test('should skip EL test for non-Line 2 panels', async () => {
      const mockTestData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        imageData: 'mock-base64',
        analysisResults: { issues: [] },
        result: 'pass'
      };

      databaseManager.execute.mockResolvedValue({ rows: [{ id: 10, line_number: 1 }] });

      await expect(station4Service.performELTest(mockTestData))
        .rejects
        .toThrow(ManufacturingError);
    });

    test('should save quality inspection successfully', async () => {
      const mockInspectionData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        inspectionResults: {
          visual: { score: 95, result: 'pass' }
        },
        overallScore: 95.0,
        recommendations: ['none'],
        notes: 'All checks passed'
      };

      databaseManager.execute
        .mockResolvedValueOnce({ rows: [{ id: 99 }] })
        .mockResolvedValueOnce({ insertId: 'inspection-123' })
        .mockResolvedValueOnce({});

      const result = await station4Service.saveQualityInspection(mockInspectionData);

      expect(result).toMatchObject({
        id: 'inspection-123',
        inspectionType: 'comprehensive',
        score: 95
      });
      expect(databaseManager.execute.mock.calls[1][0]).toContain('INSERT INTO quality_inspections');
    });

    test('should print sticker successfully', async () => {
      const mockPrintData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        printerId: 'printer-001',
        templateId: 'standard',
        printData: { barcode: 'CRS24WT3600001' }
      };

      printerService.printSticker.mockResolvedValue({ success: true });

      databaseManager.execute
        .mockResolvedValueOnce({ rows: [{ id: 50, barcode: mockPanelId, panel_type: '72', line_number: 2 }] })
        .mockResolvedValueOnce({ insertId: 'print-123' })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({});

      const result = await station4Service.printSticker(mockPrintData);

      expect(result).toMatchObject({
        printJobId: 'print-123',
        status: 'completed',
        printerId: 'printer-001'
      });
      expect(printerService.printSticker).toHaveBeenCalledWith(
        expect.objectContaining({ printJobId: 'print-123', printerId: 'printer-001' })
      );
    });
  });

  describe('WorkflowCompletionService', () => {
    const mockPanelId = 'test-panel-123';
    const mockOperatorId = 'test-operator-123';
    const workflowData = {
      panelId: mockPanelId,
      panelType: '72',
      lineNumber: 2,
      performanceData: { wattage: 70, vmp: 35, imp: 10 },
      testResults: [{ test_name: 'high_pot', result: 'pass' }, { test_name: 'el_test', result: 'pass' }],
      qualityInspection: { overallScore: 95 },
      stickerPrint: { status: 'success', verificationResult: { barcodeReadable: true } }
    };

    afterEach(() => {
      jest.restoreAllMocks();
    });

    test('should complete workflow successfully when validations pass', async () => {
      const validationResults = [
        { field: 'performanceData', status: 'valid', severity: 'low', category: 'performance' },
        { field: 'highPotTest', status: 'valid', severity: 'low', category: 'safety' },
        { field: 'qualityInspection', status: 'valid', severity: 'low', category: 'quality' },
        { field: 'dataIntegrity', status: 'valid', severity: 'low', category: 'data_integrity' }
      ];

      jest.spyOn(workflowCompletionService, 'validateWorkflowData').mockResolvedValue(validationResults);
      jest.spyOn(workflowCompletionService, 'generateCompletionResult').mockResolvedValue({
        workflowId: 'workflow-123',
        panelId: mockPanelId,
        stationId: 4,
        overallStatus: 'completed'
      });
      jest.spyOn(workflowCompletionService, 'saveWorkflowCompletion').mockResolvedValue();
      jest.spyOn(workflowCompletionService, 'updatePanelStatus').mockResolvedValue();
      jest.spyOn(workflowCompletionService, 'logActivity').mockResolvedValue();

      const result = await workflowCompletionService.completeWorkflow({
        panelId: mockPanelId,
        workflowData,
        operatorId: mockOperatorId,
        stationId: 4
      });

      expect(result).toHaveProperty('workflowId', 'workflow-123');
      expect(result).toHaveProperty('overallStatus', 'completed');
      expect(workflowCompletionService.saveWorkflowCompletion).toHaveBeenCalled();
      expect(workflowCompletionService.updatePanelStatus).toHaveBeenCalledWith(mockPanelId, 'completed', mockOperatorId);
    });

    test('should prevent completion when critical failures exist', async () => {
      const failingResults = [
        { field: 'performanceData', status: 'invalid', severity: 'critical', message: 'Missing data' }
      ];
      jest.spyOn(workflowCompletionService, 'validateWorkflowData').mockResolvedValue(failingResults);

      await expect(
        workflowCompletionService.completeWorkflow({
          panelId: mockPanelId,
          workflowData,
          operatorId: mockOperatorId,
          stationId: 4
        })
      ).rejects.toThrow(ManufacturingError);
    });

    test('canCompleteWorkflow returns true when no critical failures', () => {
      const results = [
        { severity: 'critical', status: 'valid' },
        { severity: 'medium', status: 'warning' }
      ];
      expect(workflowCompletionService.canCompleteWorkflow(results)).toBe(true);
    });
  });

  describe('Station4AnalyticsService', () => {
    const mockStationId = 'station4';
    const mockTimeRange = 'week';

    test('should get production metrics', async () => {
      const mockResult = {
        rows: [{
          total_panels: 150,
          completed_today: 25,
          average_cycle_time: 18.5,
          efficiency_rate: 94.2
        }]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await station4AnalyticsService.getProductionMetrics(mockStationId, mockTimeRange);

      expect(result).toHaveProperty('totalPanels', 150);
      expect(result).toHaveProperty('completedToday', 25);
      expect(result).toHaveProperty('averageCycleTime', 19);
      expect(result).toHaveProperty('efficiencyRate', 94);
    });

    test('should get quality trends', async () => {
      const mockOverallResult = {
        rows: [{ pass_rate: 96.5, defect_rate: 3.5 }]
      };

      const mockWeeklyResult = {
        rows: [
          { date: new Date('2024-01-01'), pass_rate: 95.0, defect_rate: 5.0 },
          { date: new Date('2024-01-02'), pass_rate: 97.0, defect_rate: 3.0 }
        ]
      };
      
      databaseManager.execute
        .mockResolvedValueOnce(mockOverallResult)
        .mockResolvedValueOnce(mockWeeklyResult);

      const result = await station4AnalyticsService.getQualityTrends(mockStationId, mockTimeRange);

      expect(result).toHaveProperty('passRate', 97);
      expect(result).toHaveProperty('defectRate', 4);
      expect(result).toHaveProperty('trend');
      expect(result).toHaveProperty('weeklyData');
      expect(Array.isArray(result.weeklyData)).toBe(true);
    });

    test('should get defect analysis', async () => {
      const mockResult = {
        rows: [
          { defect_type: 'Cell Cracks', count: 5 },
          { defect_type: 'Hot Spots', count: 3 },
          { defect_type: 'Delamination', count: 2 }
        ]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await station4AnalyticsService.getDefectAnalysis(mockStationId, mockTimeRange);

      expect(result).toHaveProperty('totalDefects', 10);
      expect(result).toHaveProperty('defectTypes');
      expect(Array.isArray(result.defectTypes)).toBe(true);
      expect(result.defectTypes[0]).toHaveProperty('percentage');
    });

    test('should get performance analytics', async () => {
      const mockPerformanceResult = {
        rows: [{
          average_wattage: 425.5,
          average_vmp: 36.2,
          average_imp: 11.8
        }]
      };

      const mockDistributionResult = {
        rows: [
          { efficiency_range: '>20%', count: 10 },
          { efficiency_range: '18-20%', count: 25 },
          { efficiency_range: '16-18%', count: 15 },
          { efficiency_range: '<16%', count: 5 }
        ]
      };
      
      databaseManager.execute
        .mockResolvedValueOnce(mockPerformanceResult)
        .mockResolvedValueOnce(mockDistributionResult);

      const result = await station4AnalyticsService.getPerformanceAnalytics(mockStationId, mockTimeRange);

      expect(result).toHaveProperty('averageWattage', 426);
      expect(result).toHaveProperty('averageVmp', 36.2);
      expect(result).toHaveProperty('averageImp', 11.8);
      expect(result).toHaveProperty('efficiencyDistribution');
      expect(Array.isArray(result.efficiencyDistribution)).toBe(true);
    });

    test('should get SPC data', async () => {
      const mockResult = {
        rows: [
          { created_at: new Date('2024-01-01'), wattage: 425.0 },
          { created_at: new Date('2024-01-02'), wattage: 426.0 },
          { created_at: new Date('2024-01-03'), wattage: 424.0 }
        ]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await station4AnalyticsService.getSPCData(mockStationId, 'wattage', mockTimeRange);

      expect(result).toHaveProperty('data');
      expect(result).toHaveProperty('controlLimits');
      expect(result).toHaveProperty('statistics');
      expect(Array.isArray(result.data)).toBe(true);
      expect(result.controlLimits).toHaveProperty('upperControlLimit');
      expect(result.controlLimits).toHaveProperty('lowerControlLimit');
      expect(result.controlLimits).toHaveProperty('centerLine');
    });

    test('should get predictive analytics', async () => {
      const mockResult = {
        rows: [
          { 
            date: new Date('2024-01-01'), 
            daily_count: 25, 
            daily_pass_rate: 0.96, 
            daily_avg_wattage: 425.5 
          },
          { 
            date: new Date('2024-01-02'), 
            daily_count: 27, 
            daily_pass_rate: 0.97, 
            daily_avg_wattage: 426.0 
          }
        ]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await station4AnalyticsService.getPredictiveAnalytics(mockStationId, mockTimeRange);

      expect(result).toHaveProperty('historicalData');
      expect(result).toHaveProperty('predictions');
      expect(result).toHaveProperty('confidence');
      expect(Array.isArray(result.historicalData)).toBe(true);
      expect(result.predictions).toHaveProperty('nextDay');
      expect(result.predictions).toHaveProperty('nextWeek');
    });

    test('should export data as PDF', async () => {
      const mockAnalyticsData = {
        productionMetrics: { totalPanels: 150 },
        qualityTrends: { passRate: 96 },
        defectAnalysis: { totalDefects: 10 },
        performanceAnalytics: { averageWattage: 425 }
      };

      const analyticsSpy = jest.spyOn(station4AnalyticsService, 'getAnalyticsData')
        .mockResolvedValue(mockAnalyticsData);
      const mockPdfBuffer = Buffer.from('mock-pdf-content');
      pdfService.generateAnalyticsReport.mockResolvedValue(mockPdfBuffer);

      const result = await station4AnalyticsService.exportData('summary', mockTimeRange, 'pdf');

      expect(Buffer.isBuffer(result)).toBe(true);
      expect(result.toString()).toBe('mock-pdf-content');
      analyticsSpy.mockRestore();
    });

    test('should handle invalid SPC metric', async () => {
      await expect(station4AnalyticsService.getSPCData(mockStationId, 'invalid_metric', mockTimeRange))
        .rejects
        .toThrow(ManufacturingError);
    });

    test('should handle invalid export format', async () => {
      const analyticsSpy = jest.spyOn(station4AnalyticsService, 'getAnalyticsData')
        .mockResolvedValue({
          productionMetrics: {},
          qualityTrends: {},
          defectAnalysis: {},
          performanceAnalytics: {}
        });

      await expect(station4AnalyticsService.exportData('summary', mockTimeRange, 'invalid_format'))
        .rejects
        .toThrow(ManufacturingError);

      analyticsSpy.mockRestore();
    });
  });
});
