/**
 * Station 4 Services Unit Tests
 * Unit tests for Station 4 service layer
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import station4Service from '../../services/station4Service.js';
import workflowCompletionService from '../../services/workflowCompletionService.js';
import station4AnalyticsService from '../../services/station4AnalyticsService.js';
import databaseManager from '../../config/database.js';
import { ManufacturingError } from '../../utils/errorHandling.js';

// Mock database manager
jest.mock('../../config/database.js');
jest.mock('../../services/printerService.js');
jest.mock('../../services/equipmentService.js');

describe('Station 4 Services Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Station4Service', () => {
    const mockPanelId = 'test-panel-123';
    const mockOperatorId = 'test-operator-123';
    const mockPerformanceData = {
      panelId: mockPanelId,
      operatorId: mockOperatorId,
      wattage: 425.5,
      vmp: 36.2,
      imp: 11.8,
      efficiency: 19.2
    };

    test('should save performance data successfully', async () => {
      const mockResult = {
        rows: [{ id: 'perf-123', panel_id: mockPanelId, wattage: 425.5 }]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await station4Service.savePerformanceData(mockPerformanceData);

      expect(result).toHaveProperty('performanceId');
      expect(databaseManager.execute).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO performance_data'),
        expect.arrayContaining([mockPanelId, 425.5, 36.2, 11.8])
      );
    });

    test('should validate performance data correctly', async () => {
      const invalidData = {
        ...mockPerformanceData,
        wattage: 200.0, // Below minimum
        efficiency: 15.0 // Below minimum
      };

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
        testResult: 'pass'
      };

      const mockResult = {
        rows: [{ id: 'test-123', panel_id: mockPanelId, test_result: 'pass' }]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await station4Service.performHighPotTest(mockTestData);

      expect(result).toHaveProperty('testId');
      expect(databaseManager.execute).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO high_pot_tests'),
        expect.arrayContaining([mockPanelId, 1500, 'pass'])
      );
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
        imagePath: '/test/image.jpg',
        analysisResult: 'pass'
      };

      // Mock panel data to indicate Line 2
      databaseManager.execute
        .mockResolvedValueOnce({ rows: [{ line_number: 2 }] }) // Panel data
        .mockResolvedValueOnce({ rows: [{ id: 'el-test-123' }] }); // EL test result

      const result = await station4Service.performELTest(mockTestData);

      expect(result).toHaveProperty('testId');
      expect(databaseManager.execute).toHaveBeenCalledTimes(2);
    });

    test('should skip EL test for non-Line 2 panels', async () => {
      const mockTestData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        imagePath: '/test/image.jpg',
        analysisResult: 'pass'
      };

      // Mock panel data to indicate Line 1
      databaseManager.execute.mockResolvedValue({ rows: [{ line_number: 1 }] });

      await expect(station4Service.performELTest(mockTestData))
        .rejects
        .toThrow(ManufacturingError);
    });

    test('should save quality inspection successfully', async () => {
      const mockInspectionData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        overallResult: 'pass',
        criteria: [
          { name: 'Visual', score: 95, weight: 0.3, result: 'pass' }
        ],
        totalScore: 95.0
      };

      const mockResult = {
        rows: [{ id: 'inspection-123', panel_id: mockPanelId, result: 'pass' }]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await station4Service.saveQualityInspection(mockInspectionData);

      expect(result).toHaveProperty('inspectionId');
      expect(databaseManager.execute).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO quality_inspections'),
        expect.arrayContaining([mockPanelId, 'pass', 95.0])
      );
    });

    test('should print sticker successfully', async () => {
      const mockPrintData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        printerId: 'printer-001',
        templateId: 'standard'
      };

      const mockResult = {
        rows: [{ id: 'print-123', panel_id: mockPanelId, status: 'completed' }]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await station4Service.printSticker(mockPrintData);

      expect(result).toHaveProperty('printJobId');
      expect(databaseManager.execute).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO print_jobs'),
        expect.arrayContaining([mockPanelId, 'printer-001'])
      );
    });
  });

  describe('WorkflowCompletionService', () => {
    const mockPanelId = 'test-panel-123';
    const mockOperatorId = 'test-operator-123';

    test('should complete workflow successfully', async () => {
      const mockCompletionData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        completionType: 'normal'
      };

      const mockResult = {
        rows: [{ id: 'workflow-123', panel_id: mockPanelId, status: 'completed' }]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await workflowCompletionService.completeWorkflow(mockCompletionData);

      expect(result).toHaveProperty('workflowId');
      expect(result).toHaveProperty('status', 'completed');
    });

    test('should validate workflow completion requirements', async () => {
      const incompleteData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId
        // Missing completionType
      };

      await expect(workflowCompletionService.completeWorkflow(incompleteData))
        .rejects
        .toThrow(ManufacturingError);
    });

    test('should generate compliance report', async () => {
      const mockReportData = {
        panelId: mockPanelId,
        reportType: 'compliance'
      };

      const mockResult = {
        rows: [{
          id: 'report-123',
          panel_id: mockPanelId,
          report_data: JSON.stringify({
            complianceScore: 98.5,
            requirements: ['safety', 'performance', 'quality'],
            status: 'compliant'
          })
        }]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await workflowCompletionService.generateComplianceReport(mockReportData);

      expect(result).toHaveProperty('reportId');
      expect(result).toHaveProperty('complianceScore');
      expect(result).toHaveProperty('status', 'compliant');
    });

    test('should create audit trail', async () => {
      const mockAuditData = {
        panelId: mockPanelId,
        operatorId: mockOperatorId,
        action: 'workflow_completed',
        details: 'Panel workflow completed successfully'
      };

      const mockResult = {
        rows: [{ id: 'audit-123', panel_id: mockPanelId, action: 'workflow_completed' }]
      };
      
      databaseManager.execute.mockResolvedValue(mockResult);

      const result = await workflowCompletionService.createAuditTrail(mockAuditData);

      expect(result).toHaveProperty('auditId');
      expect(databaseManager.execute).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO audit_trail'),
        expect.arrayContaining([mockPanelId, 'workflow_completed'])
      );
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

      // Mock the analytics data retrieval
      jest.spyOn(station4AnalyticsService, 'getAnalyticsData')
        .mockResolvedValue(mockAnalyticsData);

      // Mock PDF service
      const mockPdfBuffer = Buffer.from('mock-pdf-content');
      const pdfService = await import('../../services/pdfService.js');
      jest.spyOn(pdfService.default, 'generateAnalyticsReport')
        .mockResolvedValue(mockPdfBuffer);

      const result = await station4AnalyticsService.exportData('summary', mockTimeRange, 'pdf');

      expect(Buffer.isBuffer(result)).toBe(true);
      expect(result.toString()).toBe('mock-pdf-content');
    });

    test('should handle invalid SPC metric', async () => {
      await expect(station4AnalyticsService.getSPCData(mockStationId, 'invalid_metric', mockTimeRange))
        .rejects
        .toThrow(ManufacturingError);
    });

    test('should handle invalid export format', async () => {
      await expect(station4AnalyticsService.exportData('summary', mockTimeRange, 'invalid_format'))
        .rejects
        .toThrow(ManufacturingError);
    });
  });
});
