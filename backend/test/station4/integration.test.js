/**
 * Station 4 Integration Tests
 * Comprehensive testing of Station 4 workflow integration
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import request from 'supertest';
import app from '../../server.js';
import databaseManager from '../../config/database.js';
import { manufacturingLogger } from '../../middleware/logger.js';

// Mock external services
jest.mock('../../services/printerService.js');
jest.mock('../../services/equipmentService.js');
jest.mock('../../services/emailService.js');

describe('Station 4 Integration Tests', () => {
  let authToken;
  let testPanelId;
  let testOperatorId = 'test-operator-123';

  beforeEach(async () => {
    // Setup test data
    await setupTestData();
    authToken = await getAuthToken();
  });

  afterEach(async () => {
    // Cleanup test data
    await cleanupTestData();
  });

  describe('Complete Station 4 Workflow', () => {
    test('should complete full panel workflow from start to finish', async () => {
      // Step 1: Get panel data
      const panelResponse = await request(app)
        .get(`/api/v1/station4/panel/${testPanelId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(panelResponse.body.success).toBe(true);
      expect(panelResponse.body.data).toHaveProperty('barcode');
      expect(panelResponse.body.data).toHaveProperty('status');

      // Step 2: Save performance data
      const performanceData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        wattage: 425.5,
        vmp: 36.2,
        imp: 11.8,
        voc: 42.1,
        isc: 12.5,
        fillFactor: 0.78,
        efficiency: 19.2,
        temperature: 25.0,
        irradiance: 1000.0,
        testConditions: {
          temperature: 25.0,
          irradiance: 1000.0,
          windSpeed: 1.0
        }
      };

      const performanceResponse = await request(app)
        .post('/api/v1/station4/performance-data')
        .set('Authorization', `Bearer ${authToken}`)
        .send(performanceData)
        .expect(200);

      expect(performanceResponse.body.success).toBe(true);
      expect(performanceResponse.body.data).toHaveProperty('performanceId');

      // Step 3: Perform high pot test
      const highPotData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        testVoltage: 1500,
        testDuration: 60,
        leakageCurrent: 0.5,
        testResult: 'pass',
        testConditions: {
          temperature: 25.0,
          humidity: 45.0
        }
      };

      const highPotResponse = await request(app)
        .post('/api/v1/station4/high-pot-test')
        .set('Authorization', `Bearer ${authToken}`)
        .send(highPotData)
        .expect(200);

      expect(highPotResponse.body.success).toBe(true);
      expect(highPotResponse.body.data).toHaveProperty('testId');

      // Step 4: Perform EL test (if applicable)
      if (panelResponse.body.data.lineNumber === 2) {
        const elTestData = {
          panelId: testPanelId,
          operatorId: testOperatorId,
          imagePath: '/test/images/el-test-123.jpg',
          analysisResult: 'pass',
          defectsDetected: [],
          confidence: 0.95
        };

        const elTestResponse = await request(app)
          .post('/api/v1/station4/el-test')
          .set('Authorization', `Bearer ${authToken}`)
          .send(elTestData)
          .expect(200);

        expect(elTestResponse.body.success).toBe(true);
        expect(elTestResponse.body.data).toHaveProperty('testId');
      }

      // Step 5: Save quality inspection
      const qualityInspectionData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        overallResult: 'pass',
        criteria: [
          { name: 'Visual Inspection', score: 95, weight: 0.3, result: 'pass' },
          { name: 'Performance Check', score: 98, weight: 0.4, result: 'pass' },
          { name: 'Safety Test', score: 100, weight: 0.3, result: 'pass' }
        ],
        totalScore: 97.5,
        comments: 'Panel meets all quality standards',
        inspectorName: 'John Doe'
      };

      const qualityResponse = await request(app)
        .post('/api/v1/station4/quality-inspection')
        .set('Authorization', `Bearer ${authToken}`)
        .send(qualityInspectionData)
        .expect(200);

      expect(qualityResponse.body.success).toBe(true);
      expect(qualityResponse.body.data).toHaveProperty('inspectionId');

      // Step 6: Print sticker
      const printData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        printerId: 'printer-001',
        templateId: 'standard-template',
        printData: {
          barcode: testPanelId,
          wattage: performanceData.wattage,
          efficiency: performanceData.efficiency,
          date: new Date().toISOString()
        }
      };

      const printResponse = await request(app)
        .post('/api/v1/station4/print-sticker')
        .set('Authorization', `Bearer ${authToken}`)
        .send(printData)
        .expect(200);

      expect(printResponse.body.success).toBe(true);
      expect(printResponse.body.data).toHaveProperty('printJobId');

      // Step 7: Complete workflow
      const completionData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        completionType: 'normal',
        finalValidation: true
      };

      const completionResponse = await request(app)
        .post('/api/v1/station4/complete-workflow')
        .set('Authorization', `Bearer ${authToken}`)
        .send(completionData)
        .expect(200);

      expect(completionResponse.body.success).toBe(true);
      expect(completionResponse.body.data).toHaveProperty('workflowId');
      expect(completionResponse.body.data).toHaveProperty('status', 'completed');
    });

    test('should handle workflow completion with failures', async () => {
      // Test workflow with performance data failure
      const failedPerformanceData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        wattage: 200.0, // Below minimum threshold
        vmp: 20.0,
        imp: 8.0,
        voc: 30.0,
        isc: 10.0,
        fillFactor: 0.60,
        efficiency: 15.0, // Below minimum
        temperature: 25.0,
        irradiance: 1000.0
      };

      const performanceResponse = await request(app)
        .post('/api/v1/station4/performance-data')
        .set('Authorization', `Bearer ${authToken}`)
        .send(failedPerformanceData)
        .expect(400);

      expect(performanceResponse.body.success).toBe(false);
      expect(performanceResponse.body.message).toContain('efficiency');
    });
  });

  describe('Data Validation Tests', () => {
    test('should validate performance data correctly', async () => {
      const invalidData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        wattage: 'invalid', // Invalid type
        vmp: -10, // Negative value
        imp: null // Missing required field
      };

      const response = await request(app)
        .post('/api/v1/station4/performance-data')
        .set('Authorization', `Bearer ${authToken}`)
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });

    test('should validate high pot test data correctly', async () => {
      const invalidData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        testVoltage: 50000, // Exceeds safety limit
        testDuration: -10, // Negative duration
        testResult: 'invalid_result'
      };

      const response = await request(app)
        .post('/api/v1/station4/high-pot-test')
        .set('Authorization', `Bearer ${authToken}`)
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
    });
  });

  describe('Equipment Integration Tests', () => {
    test('should get equipment status', async () => {
      const response = await request(app)
        .get('/api/v1/station4/equipment-status')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('equipment');
      expect(Array.isArray(response.body.data.equipment)).toBe(true);
    });

    test('should calibrate equipment', async () => {
      const calibrationData = {
        equipmentId: 'high_pot_tester',
        calibrationType: 'voltage',
        referenceValue: 1500,
        measuredValue: 1498,
        tolerance: 2.0
      };

      const response = await request(app)
        .post('/api/v1/station4/calibrate-equipment')
        .set('Authorization', `Bearer ${authToken}`)
        .send(calibrationData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('calibrationId');
    });
  });

  describe('Analytics Integration Tests', () => {
    test('should get analytics data', async () => {
      const response = await request(app)
        .get('/api/v1/station4/analytics?timeRange=week')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('productionMetrics');
      expect(response.body.data).toHaveProperty('qualityTrends');
      expect(response.body.data).toHaveProperty('defectAnalysis');
      expect(response.body.data).toHaveProperty('performanceAnalytics');
    });

    test('should export analytics report', async () => {
      const exportData = {
        reportType: 'summary',
        timeRange: 'week',
        format: 'pdf'
      };

      const response = await request(app)
        .post('/api/v1/station4/export-data')
        .set('Authorization', `Bearer ${authToken}`)
        .send(exportData)
        .expect(200);

      expect(response.headers['content-type']).toBe('application/pdf');
    });
  });

  describe('Error Handling Tests', () => {
    test('should handle invalid panel ID', async () => {
      const response = await request(app)
        .get('/api/v1/station4/panel/invalid-panel-id')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(404);

      expect(response.body.success).toBe(false);
    });

    test('should handle unauthorized access', async () => {
      const response = await request(app)
        .get('/api/v1/station4/panel/test-panel')
        .expect(401);

      expect(response.body.success).toBe(false);
    });

    test('should handle server errors gracefully', async () => {
      // Mock database error
      const originalExecute = databaseManager.execute;
      databaseManager.execute = jest.fn().mockRejectedValue(new Error('Database connection failed'));

      const response = await request(app)
        .get(`/api/v1/station4/panel/${testPanelId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(500);

      expect(response.body.success).toBe(false);

      // Restore original function
      databaseManager.execute = originalExecute;
    });
  });

  describe('Performance Tests', () => {
    test('should handle concurrent requests', async () => {
      const requests = Array.from({ length: 10 }, () =>
        request(app)
          .get(`/api/v1/station4/panel/${testPanelId}`)
          .set('Authorization', `Bearer ${authToken}`)
      );

      const responses = await Promise.all(requests);
      
      responses.forEach(response => {
        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
      });
    });

    test('should complete workflow within acceptable time', async () => {
      const startTime = Date.now();

      // Complete full workflow
      const performanceData = {
        panelId: testPanelId,
        operatorId: testOperatorId,
        wattage: 425.5,
        vmp: 36.2,
        imp: 11.8,
        efficiency: 19.2
      };

      await request(app)
        .post('/api/v1/station4/performance-data')
        .set('Authorization', `Bearer ${authToken}`)
        .send(performanceData);

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Should complete within 5 seconds
      expect(duration).toBeLessThan(5000);
    });
  });

  // Helper functions
  async function setupTestData() {
    // Create test panel
    const panelResult = await databaseManager.execute(
      'INSERT INTO panels (barcode, panel_type, line_number, status, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      ['TEST-PANEL-123', '72', 2, 'in_progress', new Date()]
    );
    testPanelId = panelResult.rows[0].id;

    // Create test operator
    await databaseManager.execute(
      'INSERT INTO operators (id, name, station_assignment, status) VALUES ($1, $2, $3, $4)',
      [testOperatorId, 'Test Operator', 'station4', 'active']
    );
  }

  async function cleanupTestData() {
    // Clean up test data
    await databaseManager.execute('DELETE FROM panel_workflow_status WHERE panel_id = $1', [testPanelId]);
    await databaseManager.execute('DELETE FROM performance_data WHERE panel_id = $1', [testPanelId]);
    await databaseManager.execute('DELETE FROM quality_inspections WHERE panel_id = $1', [testPanelId]);
    await databaseManager.execute('DELETE FROM high_pot_tests WHERE panel_id = $1', [testPanelId]);
    await databaseManager.execute('DELETE FROM el_tests WHERE panel_id = $1', [testPanelId]);
    await databaseManager.execute('DELETE FROM print_jobs WHERE panel_id = $1', [testPanelId]);
    await databaseManager.execute('DELETE FROM panels WHERE id = $1', [testPanelId]);
    await databaseManager.execute('DELETE FROM operators WHERE id = $1', [testOperatorId]);
  }

  async function getAuthToken() {
    // Mock authentication - in real implementation, this would get a valid JWT
    return 'mock-auth-token-123';
  }
});
