/**
 * Panel Workflow Engine Tests
 * Tests for panel workflow routing, progression, rework, and completion tracking
 */

import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import panelWorkflowEngine, { 
  PANEL_WORKFLOW_STATES, 
  INSPECTION_RESULTS, 
  REWORK_REASONS 
} from '../panelWorkflowEngine.js';
import stationConfigService from '../stationConfigService.js';
import workflowRoutingService from '../workflowRoutingService.js';

describe('PanelWorkflowEngine', () => {
  beforeEach(async () => {
    stationConfigService.resetForTests();
    await stationConfigService.initialize();
    panelWorkflowEngine.resetForTests();
    await panelWorkflowEngine.initialize();
    jest.spyOn(workflowRoutingService, 'initializeWorkflow').mockImplementation(() => {});
    jest.spyOn(workflowRoutingService, 'routeToStation').mockImplementation(() => {});
    jest.spyOn(workflowRoutingService, 'routeToNextStation').mockImplementation(() => {});
    jest.spyOn(workflowRoutingService, 'routeToRework').mockImplementation(() => {});
    jest.spyOn(workflowRoutingService, 'completeWorkflow').mockImplementation(() => {});
  });

  afterEach(() => {
    panelWorkflowEngine.resetForTests();
    stationConfigService.resetForTests();
    jest.restoreAllMocks();
  });

  describe('Initialization', () => {
    test('should initialize successfully', () => {
      const status = panelWorkflowEngine.getStatus();
      
      expect(status.initialized).toBe(true);
      expect(status.activeWorkflows).toBe(0);
      expect(status.completionStats).toBeDefined();
    });

    test('should emit initialized event', async () => {
      panelWorkflowEngine.resetForTests();
      const promise = new Promise((resolve) => {
        panelWorkflowEngine.once('initialized', (data) => {
          expect(data.timestamp).toBeInstanceOf(Date);
          resolve(undefined);
        });
      });
      await panelWorkflowEngine.initialize();
      await promise;
    });
  });

  describe('Workflow Creation', () => {
    test('should create new panel workflow', () => {
      const panelId = 'PANEL_123';
      const barcode = 'CRS24FBPP12345';
      const panelType = '72';
      const operatorId = 'OPERATOR_456';
      const metadata = { priority: 'HIGH' };

      const workflow = panelWorkflowEngine.createPanelWorkflow(
        panelId, 
        barcode, 
        panelType, 
        operatorId, 
        metadata
      );

      expect(workflow.panelId).toBe(panelId);
      expect(workflow.barcode).toBe(barcode);
      expect(workflow.panelType).toBe(panelType);
      expect(workflow.operatorId).toBe(operatorId);
      expect(workflow.metadata).toEqual(metadata);
      expect(workflow.currentState).toBe(PANEL_WORKFLOW_STATES.CREATED);
      expect(workflow.line).toBe('LINE_1'); // 72-cell panels go to LINE_1
      expect(workflow.workflowProgress).toBe(0);
      expect(workflow.reworkCount).toBe(0);
    });

    test('should emit workflow created event', (done) => {
      const panelId = 'PANEL_456';
      
      panelWorkflowEngine.once('workflowCreated', (workflow) => {
        expect(workflow.panelId).toBe(panelId);
        done();
      });
      
      panelWorkflowEngine.createPanelWorkflow(panelId, 'CRS24FBPP45678', '144', 'OPERATOR_789');
    });

    test('should throw error for duplicate panel ID', () => {
      const panelId = 'PANEL_DUPLICATE';
      
      panelWorkflowEngine.createPanelWorkflow(panelId, 'CRS24FBPP11111', '72', 'OPERATOR_1');
      
      expect(() => {
        panelWorkflowEngine.createPanelWorkflow(panelId, 'CRS24FBPP22222', '72', 'OPERATOR_2');
      }).toThrow('Panel workflow already exists');
    });

    test('should determine correct line assignment', () => {
      const testCases = [
        { panelType: '36', expectedLine: 'LINE_1' },
        { panelType: '40', expectedLine: 'LINE_1' },
        { panelType: '60', expectedLine: 'LINE_1' },
        { panelType: '72', expectedLine: 'LINE_1' },
        { panelType: '144', expectedLine: 'LINE_2' },
        { panelType: 'UNKNOWN', expectedLine: 'LINE_1' } // Default fallback
      ];

      testCases.forEach(({ panelType, expectedLine }) => {
        const workflow = panelWorkflowEngine.createPanelWorkflow(
          `PANEL_${panelType}`,
          `CRS24FBPP${panelType}`,
          panelType,
          'OPERATOR_TEST'
        );
        expect(workflow.line).toBe(expectedLine);
      });
    });
  });

  describe('Panel Processing', () => {
    let panelId;
    let stationId;

    beforeEach(() => {
      panelId = 'PANEL_PROCESS_TEST';
      stationId = 'STATION_1_LINE_1';
      
      panelWorkflowEngine.createPanelWorkflow(
        panelId, 
        'CRS24FBPP99999', 
        '72', 
        'OPERATOR_TEST'
      );
    });

    test('should process panel at station with PASS result', () => {
      const inspectionData = {
        result: INSPECTION_RESULTS.PASS,
        criteria: { elTest: true, visualInspection: true },
        qualityScore: 95
      };

      const result = panelWorkflowEngine.processPanelAtStation(panelId, stationId, inspectionData);

      expect(result.success).toBe(true);
      expect(result.action).toBe('ROUTE_TO_NEXT');
      expect(result.nextStation).toBe('STATION_2_LINE_1');
      
      const workflow = panelWorkflowEngine.getWorkflowState(panelId);
      expect(workflow.currentState).toBe(PANEL_WORKFLOW_STATES.ROUTING);
      expect(workflow.qualityScore).toBe(95);
    });

    test('should process panel at station with FAIL result', () => {
      const inspectionData = {
        result: INSPECTION_RESULTS.FAIL,
        criteria: { elTest: false, visualInspection: true },
        failureReasons: ['EL test failed'],
        qualityScore: 60
      };

      const result = panelWorkflowEngine.processPanelAtStation(panelId, stationId, inspectionData);

      expect(result.success).toBe(false);
      expect(result.action).toBe('WORKFLOW_FAILED');
      expect(result.failureReasons).toContain('EL test failed');
      
      const workflow = panelWorkflowEngine.getWorkflowState(panelId);
      expect(workflow.currentState).toBe(PANEL_WORKFLOW_STATES.FAILED);
      expect(workflow.status).toBe('FAILED');
    });

    test('should process panel at station with REWORK result', () => {
      const inspectionData = {
        result: INSPECTION_RESULTS.REWORK,
        criteria: { elTest: true, visualInspection: false },
        reworkReason: REWORK_REASONS.QUALITY_ISSUE,
        reworkDetails: { issue: 'Minor visual defect' }
      };

      const result = panelWorkflowEngine.processPanelAtStation(panelId, stationId, inspectionData);

      expect(result.success).toBe(true);
      expect(result.action).toBe('ROUTE_TO_REWORK');
      expect(result.reworkStation).toBe(stationId);
      expect(result.reworkReason).toBe(REWORK_REASONS.QUALITY_ISSUE);
      
      const workflow = panelWorkflowEngine.getWorkflowState(panelId);
      expect(workflow.currentState).toBe(PANEL_WORKFLOW_STATES.REWORK_REQUIRED);
      expect(workflow.reworkCount).toBe(1);
      expect(workflow.reworkHistory).toHaveLength(1);
    });

    test('should process panel at station with QUARANTINE result', () => {
      const inspectionData = {
        result: INSPECTION_RESULTS.QUARANTINE,
        criteria: { elTest: false, visualInspection: false },
        quarantineReason: 'Critical quality issue'
      };

      const result = panelWorkflowEngine.processPanelAtStation(panelId, stationId, inspectionData);

      expect(result.success).toBe(false);
      expect(result.action).toBe('QUARANTINED');
      expect(result.quarantineReason).toBe('Critical quality issue');
      
      const workflow = panelWorkflowEngine.getWorkflowState(panelId);
      expect(workflow.currentState).toBe(PANEL_WORKFLOW_STATES.QUARANTINED);
      expect(workflow.status).toBe('QUARANTINED');
    });

    test('should emit panel processed event', (done) => {
      panelWorkflowEngine.once('panelProcessed', (data) => {
        expect(data.panelId).toBe(panelId);
        expect(data.stationId).toBe(stationId);
        expect(data.result).toBeDefined();
        expect(data.duration).toBeDefined();
        done();
      });

      panelWorkflowEngine.processPanelAtStation(panelId, stationId, {
        result: INSPECTION_RESULTS.PASS,
        criteria: {}
      });
    });

    test('should record processing times', () => {
      const inspectionData = {
        result: INSPECTION_RESULTS.PASS,
        criteria: {}
      };

      panelWorkflowEngine.processPanelAtStation(panelId, stationId, inspectionData);
      
      const workflow = panelWorkflowEngine.getWorkflowState(panelId);
      expect(workflow.processingTimes[stationId]).toBeDefined();
      expect(workflow.processingTimes[stationId].startTime).toBeDefined();
      expect(workflow.processingTimes[stationId].endTime).toBeDefined();
      expect(workflow.processingTimes[stationId].duration).toBeDefined();
    });

    test('should throw error for non-existent panel', () => {
      expect(() => {
        panelWorkflowEngine.processPanelAtStation('NON_EXISTENT', stationId, {});
      }).toThrow('Panel workflow not found');
    });

    test('should throw error for non-existent station', () => {
      expect(() => {
        panelWorkflowEngine.processPanelAtStation(panelId, 'NON_EXISTENT', {});
      }).toThrow('Station not found');
    });
  });

  describe('Workflow Completion', () => {
    let panelId;

    beforeEach(() => {
      panelId = 'PANEL_COMPLETE_TEST';
      panelWorkflowEngine.createPanelWorkflow(
        panelId, 
        'CRS24FBPP88888', 
        '72', 
        'OPERATOR_TEST'
      );
    });

    test('should complete workflow successfully', () => {
      const completionData = {
        qualityScore: 98,
        finalInspection: true
      };

      const result = panelWorkflowEngine.completeWorkflow(panelId, completionData);

      expect(result.success).toBe(true);
      expect(result.action).toBe('WORKFLOW_COMPLETED');
      expect(result.completionTime).toBeDefined();
      expect(result.totalDuration).toBeDefined();
      expect(result.reworkCount).toBe(0);
      expect(result.finalQualityScore).toBe(98);

      // Panel should be removed from active workflows
      const workflow = panelWorkflowEngine.getWorkflowState(panelId);
      expect(workflow).toBeNull();
    });

    test('should emit workflow completed event', (done) => {
      panelWorkflowEngine.once('workflowCompleted', (data) => {
        expect(data.panelId).toBe(panelId);
        expect(data.workflow).toBeDefined();
        expect(data.totalDuration).toBeDefined();
        done();
      });

      panelWorkflowEngine.completeWorkflow(panelId);
    });

    test('should update completion statistics', () => {
      const initialStats = panelWorkflowEngine.getCompletionStats();
      
      panelWorkflowEngine.completeWorkflow(panelId);
      
      const updatedStats = panelWorkflowEngine.getCompletionStats();
      expect(updatedStats.completed).toBe(initialStats.completed + 1);
      expect(updatedStats.totalProcessed).toBe(initialStats.totalProcessed + 1);
    });

    test('should throw error for non-existent panel', () => {
      expect(() => {
        panelWorkflowEngine.completeWorkflow('NON_EXISTENT');
      }).toThrow('Panel workflow not found');
    });
  });

  describe('Workflow State Management', () => {
    let panelId;

    beforeEach(() => {
      panelId = 'PANEL_STATE_TEST';
      panelWorkflowEngine.createPanelWorkflow(
        panelId, 
        'CRS24FBPP77777', 
        '72', 
        'OPERATOR_TEST'
      );
    });

    test('should get workflow state', () => {
      const workflow = panelWorkflowEngine.getWorkflowState(panelId);
      
      expect(workflow).toBeDefined();
      expect(workflow.panelId).toBe(panelId);
      expect(workflow.currentState).toBe(PANEL_WORKFLOW_STATES.CREATED);
    });

    test('should get workflow history', () => {
      const history = panelWorkflowEngine.getWorkflowHistory(panelId);
      
      expect(history).toBeInstanceOf(Array);
      expect(history.length).toBeGreaterThan(0);
      expect(history[0].action).toBe('WORKFLOW_CREATED');
    });

    test('should get all active workflows', () => {
      const activeWorkflows = panelWorkflowEngine.getAllActiveWorkflows();
      
      expect(activeWorkflows).toBeInstanceOf(Array);
      expect(activeWorkflows.length).toBe(1);
      expect(activeWorkflows[0].panelId).toBe(panelId);
    });

    test('should get workflows by station', () => {
      const stationId = 'STATION_1_LINE_1';
      
      // Process panel at station
      panelWorkflowEngine.processPanelAtStation(panelId, stationId, {
        result: INSPECTION_RESULTS.PASS,
        criteria: {}
      });
      
      const workflows = panelWorkflowEngine.getWorkflowsByStation(stationId);
      expect(workflows).toBeInstanceOf(Array);
      expect(workflows.length).toBe(1);
      expect(workflows[0].panelId).toBe(panelId);
    });
  });

  describe('Progress Calculation', () => {
    test('should calculate progress correctly', () => {
      const testCases = [
        { nextStation: 'STATION_1_LINE_1', expectedProgress: 0 },
        { nextStation: 'STATION_2_LINE_1', expectedProgress: 25 },
        { nextStation: 'STATION_3_LINE_1', expectedProgress: 50 },
        { nextStation: 'STATION_4_LINE_1', expectedProgress: 75 },
        { nextStation: null, expectedProgress: 100 }
      ];

      testCases.forEach(({ nextStation, expectedProgress }) => {
        const progress = panelWorkflowEngine.calculateProgress(nextStation);
        expect(progress).toBe(expectedProgress);
      });
    });
  });

  describe('Rework Management', () => {
    let panelId;

    beforeEach(() => {
      panelId = 'PANEL_REWORK_TEST';
      panelWorkflowEngine.createPanelWorkflow(
        panelId, 
        'CRS24FBPP66666', 
        '72', 
        'OPERATOR_TEST'
      );
    });

    test('should track rework history', () => {
      const inspectionData = {
        result: INSPECTION_RESULTS.REWORK,
        reworkReason: REWORK_REASONS.QUALITY_ISSUE,
        reworkDetails: { issue: 'Minor defect' }
      };

      panelWorkflowEngine.processPanelAtStation(panelId, 'STATION_1_LINE_1', inspectionData);
      
      const workflow = panelWorkflowEngine.getWorkflowState(panelId);
      expect(workflow.reworkCount).toBe(1);
      expect(workflow.reworkHistory).toHaveLength(1);
      expect(workflow.reworkHistory[0].reason).toBe(REWORK_REASONS.QUALITY_ISSUE);
    });

    test('should emit rework event', (done) => {
      panelWorkflowEngine.once('workflowReworked', (data) => {
        expect(data.panelId).toBe(panelId);
        expect(data.reworkReason).toBe(REWORK_REASONS.QUALITY_ISSUE);
        expect(data.reworkCount).toBe(1);
        done();
      });

      panelWorkflowEngine.processPanelAtStation(panelId, 'STATION_1_LINE_1', {
        result: INSPECTION_RESULTS.REWORK,
        reworkReason: REWORK_REASONS.QUALITY_ISSUE
      });
    });
  });

  describe('Error Handling', () => {
    test('should throw error when not initialized', () => {
      const { PanelWorkflowEngine } = require('../panelWorkflowEngine.js');
      const uninitializedEngine = new PanelWorkflowEngine();
      
      expect(() => {
        uninitializedEngine.createPanelWorkflow('PANEL_1', 'BARCODE_1', '72', 'OPERATOR_1');
      }).toThrow('PanelWorkflowEngine not initialized');
    });

    test('should handle invalid inspection results', () => {
      const panelId = 'PANEL_INVALID_TEST';
      panelWorkflowEngine.createPanelWorkflow(panelId, 'CRS24FBPP55555', '72', 'OPERATOR_TEST');
      
      expect(() => {
        panelWorkflowEngine.processPanelAtStation(panelId, 'STATION_1_LINE_1', {
          result: 'INVALID_RESULT'
        });
      }).toThrow('Invalid inspection result');
    });
  });

  describe('Statistics', () => {
    test('should track completion statistics', () => {
      const stats = panelWorkflowEngine.getCompletionStats();
      
      expect(stats).toHaveProperty('totalProcessed');
      expect(stats).toHaveProperty('completed');
      expect(stats).toHaveProperty('failed');
      expect(stats).toHaveProperty('reworked');
      expect(stats).toHaveProperty('averageProcessingTime');
    });

    test('should update statistics on completion', () => {
      const panelId = 'PANEL_STATS_TEST';
      panelWorkflowEngine.createPanelWorkflow(panelId, 'CRS24FBPP44444', '72', 'OPERATOR_TEST');
      
      const initialStats = panelWorkflowEngine.getCompletionStats();
      panelWorkflowEngine.completeWorkflow(panelId);
      const updatedStats = panelWorkflowEngine.getCompletionStats();
      
      expect(updatedStats.completed).toBe(initialStats.completed + 1);
      expect(updatedStats.totalProcessed).toBe(initialStats.totalProcessed + 1);
    });
  });
});
