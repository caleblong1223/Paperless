/**
 * Workflow Routing Service
 * Handles panel flow between stations, rework routing, queue management, and line assignment
 */

import { EventEmitter } from 'events';
import { WorkflowError } from '../middleware/errorHandler.js';

// Workflow states and transitions
export const WORKFLOW_STATES = {
  SCANNED: 'SCANNED',
  VALIDATED: 'VALIDATED',
  ASSEMBLY_EL: 'ASSEMBLY_EL',
  FRAMING: 'FRAMING', 
  JUNCTION_BOX: 'JUNCTION_BOX',
  PERFORMANCE_FINAL: 'PERFORMANCE_FINAL',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  REWORK: 'REWORK',
  QUARANTINE: 'QUARANTINE'
};

// Station mapping
export const STATION_MAPPING = {
  'STATION_1': { workflowState: WORKFLOW_STATES.ASSEMBLY_EL, nextStation: 'STATION_2' },
  'STATION_2': { workflowState: WORKFLOW_STATES.FRAMING, nextStation: 'STATION_3' },
  'STATION_3': { workflowState: WORKFLOW_STATES.JUNCTION_BOX, nextStation: 'STATION_4' },
  'STATION_4': { workflowState: WORKFLOW_STATES.PERFORMANCE_FINAL, nextStation: null }
};

// Line assignment based on panel type
export const LINE_ASSIGNMENT = {
  '36': 'LINE_1',
  '40': 'LINE_1', 
  '60': 'LINE_1',
  '72': 'LINE_1',
  '144': 'LINE_2'
};

/**
 * Workflow Routing Service Class
 */
export class WorkflowRoutingService extends EventEmitter {
  constructor() {
    super();
    this.activeWorkflows = new Map(); // panelId -> workflow state
    this.stationQueues = new Map(); // stationId -> queue of panels
    this.reworkQueue = new Map(); // stationId -> rework queue
    this.workflowHistory = new Map(); // panelId -> history array
    this.initialized = false;
  }

  /**
   * Initialize the routing service
   */
  async initialize() {
    // Initialize station queues for all 8 stations (4 per line)
    for (let line = 1; line <= 2; line++) {
      for (let station = 1; station <= 4; station++) {
        const stationId = `STATION_${station}`;
        const physicalStationId = `${stationId}_LINE_${line}`;
        this.stationQueues.set(physicalStationId, []);
        this.reworkQueue.set(physicalStationId, []);
      }
    }
    
    this.initialized = true;
    this.emit('initialized', { timestamp: new Date() });
  }

  /**
   * Determine line assignment based on panel type
   * @param {string} panelType - Panel type from barcode
   * @returns {string} Line assignment (LINE_1 or LINE_2)
   */
  determineLineAssignment(panelType) {
    const line = LINE_ASSIGNMENT[panelType];
    if (!line) {
      throw new WorkflowError(
        `Unknown panel type: ${panelType}`,
        null,
        'LINE_ASSIGNMENT',
        'UNKNOWN_PANEL_TYPE',
        { panelType }
      );
    }
    return line;
  }

  /**
   * Get physical station ID from logical station and line
   * @param {string} logicalStationId - Logical station (STATION_1, etc.)
   * @param {string} line - Line assignment (LINE_1 or LINE_2)
   * @returns {string} Physical station ID
   */
  getPhysicalStationId(logicalStationId, line) {
    const stationNumber = logicalStationId.replace('STATION_', '');
    return `${logicalStationId}_LINE_${line.replace('LINE_', '')}`;
  }

  /**
   * Initialize workflow for a new panel
   * @param {string} panelId - Panel identifier
   * @param {string} barcode - Panel barcode
   * @param {string} panelType - Panel type extracted from barcode
   * @param {string} operatorId - Operator identifier
   * @returns {Object} Initialized workflow state
   */
  initializeWorkflow(panelId, barcode, panelType, operatorId) {
    if (!this.initialized) {
      throw new WorkflowError('WorkflowRoutingService not initialized', panelId, 'INITIALIZE', 'NOT_INITIALIZED');
    }

    if (this.activeWorkflows.has(panelId)) {
      throw new WorkflowError('Panel workflow already exists', panelId, 'INITIALIZE', 'DUPLICATE_WORKFLOW');
    }

    // Determine line assignment
    const line = this.determineLineAssignment(panelType);
    
    // Initialize workflow state
    const workflowState = {
      panelId,
      barcode,
      panelType,
      line,
      operatorId,
      currentState: WORKFLOW_STATES.SCANNED,
      currentStation: null,
      nextStation: 'STATION_1',
      startTime: new Date().toISOString(),
      lastUpdate: new Date().toISOString(),
      workflowProgress: 0,
      reworkCount: 0,
      failureReasons: [],
      status: 'ACTIVE'
    };

    this.activeWorkflows.set(panelId, workflowState);
    this.workflowHistory.set(panelId, [{
      timestamp: new Date().toISOString(),
      action: 'WORKFLOW_INITIALIZED',
      fromState: null,
      toState: WORKFLOW_STATES.SCANNED,
      details: { barcode, panelType, line, operatorId }
    }]);

    this.emit('workflowInitialized', workflowState);
    return { ...workflowState };
  }

  /**
   * Route panel to next station in normal progression
   * @param {string} panelId - Panel identifier
   * @param {string} currentStationId - Current station ID
   * @param {string} result - Inspection result (PASS/FAIL)
   * @param {Object} inspectionData - Inspection details
   * @returns {Object} Routing result
   */
  routeToNextStation(panelId, currentStationId, result, inspectionData = {}) {
    const workflow = this.activeWorkflows.get(panelId);
    if (!workflow) {
      throw new WorkflowError('Panel workflow not found', panelId, 'ROUTE', 'WORKFLOW_NOT_FOUND');
    }

    const currentStation = STATION_MAPPING[currentStationId];
    if (!currentStation) {
      throw new WorkflowError('Invalid station ID', panelId, 'ROUTE', 'INVALID_STATION', { currentStationId });
    }

    let nextState;
    let nextStation;
    let routingResult;

    if (result === 'PASS') {
      // Normal progression
      nextStation = currentStation.nextStation;
      if (nextStation) {
        nextState = STATION_MAPPING[nextStation].workflowState;
        routingResult = this.routeToStation(panelId, nextStation, workflow.line, 'NORMAL_PROGRESSION');
      } else {
        // Workflow completed
        nextState = WORKFLOW_STATES.COMPLETED;
        routingResult = this.completeWorkflow(panelId, inspectionData);
      }
    } else if (result === 'FAIL') {
      // Route to rework
      nextState = WORKFLOW_STATES.REWORK;
      routingResult = this.routeToRework(panelId, currentStationId, inspectionData);
    } else {
      throw new WorkflowError('Invalid inspection result', panelId, 'ROUTE', 'INVALID_RESULT', { result });
    }

    // Update workflow state
    this.updateWorkflowState(panelId, {
      currentState: nextState,
      currentStation: nextStation,
      nextStation: nextStation ? STATION_MAPPING[nextStation]?.nextStation : null,
      lastUpdate: new Date().toISOString(),
      workflowProgress: this.calculateProgress(nextState),
      failureReasons: result === 'FAIL' ? [...workflow.failureReasons, ...(inspectionData.failureReasons || [])] : workflow.failureReasons
    });

    return {
      success: true,
      nextState,
      nextStation,
      routingResult,
      workflow: this.activeWorkflows.get(panelId)
    };
  }

  /**
   * Route panel to specific station
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Target station ID
   * @param {string} line - Line assignment
   * @param {string} reason - Routing reason
   * @returns {Object} Routing result
   */
  routeToStation(panelId, stationId, line, reason) {
    const physicalStationId = this.getPhysicalStationId(stationId, line);
    const queue = this.stationQueues.get(physicalStationId);
    
    if (!queue) {
      throw new WorkflowError('Station queue not found', panelId, 'ROUTE', 'STATION_NOT_FOUND', { physicalStationId });
    }

    // Add to station queue
    const queueEntry = {
      panelId,
      stationId,
      line,
      reason,
      queuedAt: new Date().toISOString(),
      priority: reason === 'REWORK' ? 'HIGH' : 'NORMAL'
    };

    if (reason === 'REWORK') {
      // Add to front of queue for rework
      queue.unshift(queueEntry);
    } else {
      // Add to end of queue for normal progression
      queue.push(queueEntry);
    }

    this.emit('panelRouted', {
      panelId,
      stationId,
      physicalStationId,
      line,
      reason,
      queuePosition: queue.length,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      stationId: physicalStationId,
      queuePosition: queue.length,
      estimatedWaitTime: this.calculateWaitTime(physicalStationId)
    };
  }

  /**
   * Route panel to rework
   * @param {string} panelId - Panel identifier
   * @param {string} failureStationId - Station where failure occurred
   * @param {Object} inspectionData - Failure details
   * @returns {Object} Rework routing result
   */
  routeToRework(panelId, failureStationId, inspectionData) {
    const workflow = this.activeWorkflows.get(panelId);
    if (!workflow) {
      throw new WorkflowError('Panel workflow not found', panelId, 'REWORK', 'WORKFLOW_NOT_FOUND');
    }

    // Determine rework station (usually the failure station)
    const reworkStationId = inspectionData.reworkStationId || failureStationId;
    const reworkReason = inspectionData.failureReasons || ['Unknown failure'];

    // Add to rework queue
    const reworkEntry = {
      panelId,
      originalStation: failureStationId,
      reworkStation: reworkStationId,
      line: workflow.line,
      reason: 'REWORK',
      reworkReason,
      queuedAt: new Date().toISOString(),
      priority: 'HIGH'
    };

    const physicalReworkStationId = this.getPhysicalStationId(reworkStationId, workflow.line);
    const reworkQueue = this.reworkQueue.get(physicalReworkStationId);
    reworkQueue.push(reworkEntry);

    // Update workflow state
    this.updateWorkflowState(panelId, {
      currentState: WORKFLOW_STATES.REWORK,
      reworkCount: (workflow.reworkCount || 0) + 1,
      reworkReason,
      status: 'REWORK_PENDING'
    });

    this.emit('panelReworked', {
      panelId,
      failureStationId,
      reworkStationId: physicalReworkStationId,
      reworkReason,
      reworkCount: workflow.reworkCount + 1,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      reworkStationId: physicalReworkStationId,
      reworkReason,
      queuePosition: reworkQueue.length
    };
  }

  /**
   * Complete workflow for a panel
   * @param {string} panelId - Panel identifier
   * @param {Object} completionData - Completion details
   * @returns {Object} Completion result
   */
  completeWorkflow(panelId, completionData = {}) {
    const workflow = this.activeWorkflows.get(panelId);
    if (!workflow) {
      throw new WorkflowError('Panel workflow not found', panelId, 'COMPLETE', 'WORKFLOW_NOT_FOUND');
    }

    // Update workflow state
    this.updateWorkflowState(panelId, {
      currentState: WORKFLOW_STATES.COMPLETED,
      status: 'COMPLETED',
      completionTime: new Date().toISOString(),
      finalQualityScore: completionData.qualityScore
    });

    // Remove from active workflows
    this.activeWorkflows.delete(panelId);

    this.emit('workflowCompleted', {
      panelId,
      workflow,
      completionData,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      completionTime: new Date().toISOString(),
      totalDuration: this.calculateDuration(workflow.startTime, new Date().toISOString()),
      reworkCount: workflow.reworkCount || 0
    };
  }

  /**
   * Get next panel from station queue
   * @param {string} physicalStationId - Physical station ID
   * @returns {Object|null} Next panel in queue
   */
  getNextPanelFromQueue(physicalStationId) {
    const queue = this.stationQueues.get(physicalStationId);
    const reworkQueue = this.reworkQueue.get(physicalStationId);
    
    if (!queue && !reworkQueue) {
      return null;
    }

    // Prioritize rework queue
    if (reworkQueue && reworkQueue.length > 0) {
      return reworkQueue.shift();
    }

    // Return next from normal queue
    if (queue && queue.length > 0) {
      return queue.shift();
    }

    return null;
  }

  /**
   * Get station queue status
   * @param {string} physicalStationId - Physical station ID
   * @returns {Object} Queue status
   */
  getStationQueueStatus(physicalStationId) {
    const normalQueue = this.stationQueues.get(physicalStationId) || [];
    const reworkQueue = this.reworkQueue.get(physicalStationId) || [];
    
    return {
      stationId: physicalStationId,
      normalQueueLength: normalQueue.length,
      reworkQueueLength: reworkQueue.length,
      totalQueueLength: normalQueue.length + reworkQueue.length,
      nextPanel: this.getNextPanelFromQueue(physicalStationId),
      estimatedWaitTime: this.calculateWaitTime(physicalStationId)
    };
  }

  /**
   * Calculate workflow progress percentage
   * @param {string} currentState - Current workflow state
   * @returns {number} Progress percentage (0-100)
   */
  calculateProgress(currentState) {
    const progressStates = [
      WORKFLOW_STATES.SCANNED,
      WORKFLOW_STATES.ASSEMBLY_EL,
      WORKFLOW_STATES.FRAMING,
      WORKFLOW_STATES.JUNCTION_BOX,
      WORKFLOW_STATES.PERFORMANCE_FINAL,
      WORKFLOW_STATES.COMPLETED
    ];

    const currentIndex = progressStates.indexOf(currentState);
    if (currentIndex === -1) return 0;
    
    return Math.round((currentIndex / (progressStates.length - 1)) * 100);
  }

  /**
   * Calculate estimated wait time for station
   * @param {string} physicalStationId - Physical station ID
   * @returns {number} Estimated wait time in minutes
   */
  calculateWaitTime(physicalStationId) {
    const queueStatus = this.getStationQueueStatus(physicalStationId);
    const averageProcessingTime = 5; // minutes per panel
    return queueStatus.totalQueueLength * averageProcessingTime;
  }

  /**
   * Calculate duration between timestamps
   * @param {string} startTime - Start timestamp
   * @param {string} endTime - End timestamp
   * @returns {number} Duration in minutes
   */
  calculateDuration(startTime, endTime) {
    const start = new Date(startTime);
    const end = new Date(endTime);
    return Math.round((end - start) / (1000 * 60));
  }

  /**
   * Update workflow state
   * @param {string} panelId - Panel identifier
   * @param {Object} updates - State updates
   */
  updateWorkflowState(panelId, updates) {
    const workflow = this.activeWorkflows.get(panelId);
    if (!workflow) return;

    const updatedWorkflow = { ...workflow, ...updates };
    this.activeWorkflows.set(panelId, updatedWorkflow);

    // Add to history
    const historyEntry = {
      timestamp: new Date().toISOString(),
      action: 'STATE_UPDATE',
      fromState: workflow.currentState,
      toState: updates.currentState || workflow.currentState,
      details: updates
    };

    this.workflowHistory.get(panelId).push(historyEntry);
  }

  /**
   * Get workflow state for panel
   * @param {string} panelId - Panel identifier
   * @returns {Object|null} Workflow state
   */
  getWorkflowState(panelId) {
    return this.activeWorkflows.get(panelId) || null;
  }

  /**
   * Get workflow history for panel
   * @param {string} panelId - Panel identifier
   * @returns {Array} Workflow history
   */
  getWorkflowHistory(panelId) {
    return this.workflowHistory.get(panelId) || [];
  }

  /**
   * Get all active workflows
   * @returns {Array} All active workflows
   */
  getAllActiveWorkflows() {
    return Array.from(this.activeWorkflows.values());
  }

  /**
   * Get workflows by station
   * @param {string} physicalStationId - Physical station ID
   * @returns {Array} Workflows at station
   */
  getWorkflowsByStation(physicalStationId) {
    return Array.from(this.activeWorkflows.values())
      .filter(workflow => workflow.currentStation === physicalStationId);
  }

  /**
   * Get service status
   * @returns {Object} Service status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      activeWorkflows: this.activeWorkflows.size,
      totalQueues: this.stationQueues.size,
      timestamp: new Date()
    };
  }
}

// Create and export singleton instance
const workflowRoutingService = new WorkflowRoutingService();
export default workflowRoutingService;
