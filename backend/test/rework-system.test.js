import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals';
import workflowRoutingService, { WORKFLOW_STATES } from '../services/workflowRoutingService.js';
import { ReEntryEngine, MAX_REWORK_ATTEMPTS } from '../services/reEntryEngine.js';
import { failureClassificationService } from '../services/failureClassificationService.js';

const resetWorkflowRoutingService = async () => {
  workflowRoutingService.activeWorkflows.clear();
  workflowRoutingService.stationQueues.clear();
  workflowRoutingService.reworkQueue.clear();
  workflowRoutingService.workflowHistory.clear();
  workflowRoutingService.initialized = false;
  await workflowRoutingService.initialize();
};

describe('Rework workflow orchestration (mocked dependencies)', () => {
  let safeQueryMock;

  beforeEach(async () => {
    await resetWorkflowRoutingService();
    safeQueryMock = jest
      .spyOn(workflowRoutingService, '_safeQuery')
      .mockImplementation(async (query) => {
        if (query.includes('FROM stations')) {
          return { rows: [{ id: 101 }] };
        }
        return { rows: [], rowCount: 0 };
      });
  });

  afterEach(() => {
    safeQueryMock.mockRestore();
    jest.clearAllMocks();
  });

  it('routes a passing panel to the next station and updates workflow state', async () => {
    const panelId = 'panel-pass-001';
    const workflow = workflowRoutingService.initializeWorkflow(
      panelId,
      'CRS25W6012345',
      '60',
      'operator-1'
    );

    await workflowRoutingService.routeToStation(panelId, 'STATION_1', workflow.line, 'NORMAL_PROGRESSION');
    const result = await workflowRoutingService.routeToNextStation(panelId, 'STATION_1', 'PASS');

    expect(result.success).toBe(true);
    expect(result.nextStation).toBe('STATION_2');
    expect(result.workflow.currentState).toBe(WORKFLOW_STATES.FRAMING);

    const stationQueue = workflowRoutingService.stationQueues.get('STATION_2_LINE_1');
    expect(stationQueue.length).toBe(1);
    expect(stationQueue[0].panelId).toBe(panelId);
  });

  it('sends failing panels into the rework path', async () => {
    const panelId = 'panel-fail-001';
    workflowRoutingService.initializeWorkflow(panelId, 'CRS25W6011111', '60', 'operator-99');

    await workflowRoutingService.routeToStation(panelId, 'STATION_1', 'LINE_1', 'NORMAL_PROGRESSION');

    const routeToReworkSpy = jest
      .spyOn(workflowRoutingService, 'routeToRework')
      .mockResolvedValue({
        success: true,
        queueEntry: { priority: 9 }
      });

    const result = await workflowRoutingService.routeToNextStation(
      panelId,
      'STATION_1',
      'FAIL',
      { failureReasons: ['EL-001'] }
    );

    expect(result.nextState).toBe(WORKFLOW_STATES.REWORK);
    expect(routeToReworkSpy).toHaveBeenCalledWith(panelId, 'STATION_1', { failureReasons: ['EL-001'] });

    const workflow = workflowRoutingService.activeWorkflows.get(panelId);
    expect(workflow.currentState).toBe(WORKFLOW_STATES.REWORK);
    routeToReworkSpy.mockRestore();
  });

  it('prioritizes rework queue entries above normal progression traffic', async () => {
    const stationId = 'STATION_2';
    const line = 'LINE_1';

    await workflowRoutingService.routeToStation('panel-a', stationId, line, 'NORMAL_PROGRESSION');
    await workflowRoutingService.routeToStation('panel-b', stationId, line, 'NORMAL_PROGRESSION');
    await workflowRoutingService.routeToStation('panel-rework', stationId, line, 'REWORK');

    const queue = workflowRoutingService.stationQueues.get('STATION_2_LINE_1');
    expect(queue.length).toBe(3);
    expect(queue[0].panelId).toBe('panel-rework');
    expect(queue[0].priority).toBe('HIGH');
  });
});

describe('Re-entry engine decision matrix', () => {
  let engine;
  let failureReasonSpy;

  beforeEach(() => {
    engine = new ReEntryEngine();
    failureReasonSpy = jest.spyOn(failureClassificationService, 'getFailureReasonByCode');
  });

  afterEach(() => {
    failureReasonSpy.mockRestore();
  });

  it('quarantines panels that exceed maximum rework attempts', async () => {
    const result = await engine.determineReEntryPoint({
      failureStationId: 3,
      failureReasonCode: 'ANY',
      panelType: 'STANDARD_60',
      reworkCount: MAX_REWORK_ATTEMPTS,
      line: 'LINE_1'
    });

    expect(result.shouldQuarantine).toBe(true);
    expect(result.message).toContain('exceeding maximum');
  });

  it('routes cosmetic failures to the next logical station when allowed', async () => {
    failureReasonSpy.mockResolvedValue({
      code: 'COS-001',
      category: 'COSMETIC',
      severity: 'MINOR',
      can_skip_to_next_station: true
    });

    const result = await engine.determineReEntryPoint({
      failureStationId: 2,
      failureReasonCode: 'COS-001',
      panelType: 'STANDARD_60',
      reworkCount: 0,
      line: 'LINE_1'
    });

    expect(result.targetStationId).toBe(3);
    expect(result.reasoning).toContain('Cosmetic');
  });

  it('forces structural failures back to the first station of the current line', async () => {
    failureReasonSpy.mockResolvedValue({
      code: 'STR-001',
      category: 'STRUCTURAL',
      severity: 'CRITICAL',
      restart_from_station_1: false
    });

    const result = await engine.determineReEntryPoint({
      failureStationId: 3,
      failureReasonCode: 'STR-001',
      panelType: 'STANDARD_60',
      reworkCount: 1,
      line: 'LINE_2'
    });

    expect(result.targetStationId).toBe(5); // Station 1 for LINE_2
    expect(result.restartFromBeginning).toBe(true);
  });

  it('sends functional failures back to performance testing', async () => {
    failureReasonSpy.mockResolvedValue({
      code: 'FUNC-001',
      category: 'FUNCTIONAL',
      severity: 'MAJOR'
    });

    const result = await engine.determineReEntryPoint({
      failureStationId: 2,
      failureReasonCode: 'FUNC-001',
      panelType: 'STANDARD_60',
      reworkCount: 1,
      line: 'LINE_1'
    });

    expect(result.targetStationId).toBe(4);
    expect(result.reasoning).toContain('Functional');
  });
});

