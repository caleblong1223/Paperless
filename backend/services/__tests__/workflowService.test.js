import { describe, test, expect, beforeEach } from '@jest/globals';
import workflowEngine, {
  WORKFLOW_STATES,
  WORKFLOW_TRANSITIONS,
  STATION_CONFIGS
} from '../workflowService.js';
import { WorkflowError } from '../../middleware/errorHandler.js';

const PANEL_ID = 'TEST_PANEL_001';
const BARCODE = 'CRS24AS12345';

const advanceToStation = (panelId, stationState) => {
  workflowEngine.transitionWorkflow(panelId, WORKFLOW_STATES.VALIDATED, {
    stationId: 'STATION_1'
  });
  workflowEngine.transitionWorkflow(panelId, stationState, {
    stationId: 'STATION_1'
  });
};

describe('Station Workflow Engine', () => {
  beforeEach(() => {
    workflowEngine.activeWorkflows.clear();
    workflowEngine.workflowHistory.clear();
  });

  test('defines expected workflow states', () => {
    expect(WORKFLOW_STATES.ASSEMBLY_EL).toBe('ASSEMBLY_EL');
    expect(WORKFLOW_STATES.FRAMING).toBe('FRAMING');
    expect(WORKFLOW_STATES.JUNCTION_BOX).toBe('JUNCTION_BOX');
    expect(WORKFLOW_STATES.PERFORMANCE_FINAL).toBe('PERFORMANCE_FINAL');
    expect(WORKFLOW_TRANSITIONS[WORKFLOW_STATES.SCANNED]).toContain(WORKFLOW_STATES.VALIDATED);
  });

  test('initializes workflow with expected default state', () => {
    const workflow = workflowEngine.initializeWorkflow(PANEL_ID, BARCODE, 1);
    expect(workflow.currentState).toBe(WORKFLOW_STATES.SCANNED);
    expect(workflow.nextState).toBe(WORKFLOW_STATES.VALIDATED);
    expect(workflowEngine.activeWorkflows.has(PANEL_ID)).toBe(true);
    expect(workflowEngine.workflowHistory.get(PANEL_ID)).toHaveLength(1);
  });

  test('validateTransition rejects invalid transitions', () => {
    workflowEngine.initializeWorkflow(PANEL_ID, BARCODE, 1);
    expect(() =>
      workflowEngine.validateTransition(PANEL_ID, WORKFLOW_STATES.PERFORMANCE_FINAL)
    ).toThrow(WorkflowError);
  });

  test('transitionWorkflow advances state when transition is valid', () => {
    workflowEngine.initializeWorkflow(PANEL_ID, BARCODE, 1);
    const result = workflowEngine.transitionWorkflow(PANEL_ID, WORKFLOW_STATES.VALIDATED, {
      stationId: 'STATION_1'
    });
    expect(result.currentState).toBe(WORKFLOW_STATES.VALIDATED);
    expect(result.previousState).toBe(WORKFLOW_STATES.SCANNED);
  });

  test('processInspection progresses workflow on PASS result', () => {
    workflowEngine.initializeWorkflow(PANEL_ID, BARCODE, 1);
    advanceToStation(PANEL_ID, WORKFLOW_STATES.ASSEMBLY_EL);

    const inspectionData = {
      operatorId: 'OP-1',
      result: 'PASS',
      criteria: {
        cellAlignment: true,
        electricalConnection: true,
        visualInspection: true
      }
    };

    const outcome = workflowEngine.processInspection(PANEL_ID, 'STATION_1', inspectionData);
    expect(outcome.outcome.result).toBe('PASS');
    expect(outcome.workflow.currentState).toBe(STATION_CONFIGS.STATION_1.nextStep);
  });

  test('processInspection moves workflow to FAILED when inspection fails', () => {
    workflowEngine.initializeWorkflow(PANEL_ID, BARCODE, 1);
    advanceToStation(PANEL_ID, WORKFLOW_STATES.ASSEMBLY_EL);

    const inspectionData = {
      operatorId: 'OP-1',
      result: 'FAIL',
      criteria: {
        cellAlignment: false,
        electricalConnection: false,
        visualInspection: false
      }
    };

    const outcome = workflowEngine.processInspection(PANEL_ID, 'STATION_1', inspectionData);
    expect(outcome.outcome.result).toBe('FAIL');
    expect(outcome.workflow.currentState).toBe(WORKFLOW_STATES.FAILED);
  });
});

