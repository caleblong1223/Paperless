/**
 * Panel Workflow Routing Engine
 * Handles panel routing logic between stations, progression, rework, and completion tracking
 */

import { EventEmitter } from 'events';
import { WorkflowError } from '../middleware/errorHandler.js';
import stationConfigService from './stationConfigService.js';
import workflowRoutingService from './workflowRoutingService.js';

// Workflow states
export const PANEL_WORKFLOW_STATES = {
  // Initial states
  CREATED: 'CREATED',
  SCANNED: 'SCANNED',
  VALIDATED: 'VALIDATED',
  
  // Station processing states
  IN_PROGRESS: 'IN_PROGRESS',
  PENDING_INSPECTION: 'PENDING_INSPECTION',
  INSPECTION_COMPLETE: 'INSPECTION_COMPLETE',
  
  // Routing states
  ROUTING: 'ROUTING',
  QUEUED: 'QUEUED',
  REWORK_REQUIRED: 'REWORK_REQUIRED',
  
  // Final states
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  QUARANTINED: 'QUARANTINED',
  CANCELLED: 'CANCELLED'
};

// Inspection results
export const INSPECTION_RESULTS = {
  PASS: 'PASS',
  FAIL: 'FAIL',
  REWORK: 'REWORK',
  QUARANTINE: 'QUARANTINE'
};

// Rework reasons
export const REWORK_REASONS = {
  QUALITY_ISSUE: 'QUALITY_ISSUE',
  EQUIPMENT_FAILURE: 'EQUIPMENT_FAILURE',
  OPERATOR_ERROR: 'OPERATOR_ERROR',
  MATERIAL_DEFECT: 'MATERIAL_DEFECT',
  PROCESS_DEVIATION: 'PROCESS_DEVIATION'
};

/**
 * Panel Workflow Engine Class
 */
export class PanelWorkflowEngine extends EventEmitter {
  constructor() {
    super();
    this.activePanels = new Map(); // panelId -> workflow state
    this.workflowHistory = new Map(); // panelId -> history array
    this.reworkQueue = new Map(); // stationId -> rework queue
    this.completionStats = {
      totalProcessed: 0,
      completed: 0,
      failed: 0,
      reworked: 0,
      averageProcessingTime: 0
    };
    this.initialized = false;
  }

  /**
   * Initialize the workflow engine
   */
  async initialize() {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    this.emit('initialized', { timestamp: new Date() });
  }

  /**
   * Reset engine state (tests)
   */
  resetForTests() {
    this.removeAllListeners();
    this.activePanels.clear();
    this.workflowHistory.clear();
    this.reworkQueue.clear();
    this.completionStats = {
      totalProcessed: 0,
      completed: 0,
      failed: 0,
      reworked: 0,
      averageProcessingTime: 0
    };
    this.initialized = false;
  }

  /**
   * Create a new panel workflow
   * @param {string} panelId - Panel identifier
   * @param {string} barcode - Panel barcode
   * @param {string} panelType - Panel type
   * @param {string} operatorId - Operator identifier
   * @param {Object} metadata - Additional panel metadata
   * @returns {Object} Created workflow state
   */
  createPanelWorkflow(panelId, barcode, panelType, operatorId, metadata = {}) {
    if (!this.initialized) {
      throw new WorkflowError('PanelWorkflowEngine not initialized', panelId, 'CREATE', 'NOT_INITIALIZED');
    }

    if (this.activePanels.has(panelId)) {
      throw new WorkflowError('Panel workflow already exists', panelId, 'CREATE', 'DUPLICATE_WORKFLOW');
    }

    // Determine line assignment based on panel type
    const line = this.determineLineAssignment(panelType);
    
    const workflowState = {
      panelId,
      barcode,
      panelType,
      line,
      operatorId,
      metadata,
      currentState: PANEL_WORKFLOW_STATES.CREATED,
      currentStation: null,
      nextStation: 'STATION_1',
      startTime: new Date().toISOString(),
      lastUpdate: new Date().toISOString(),
      workflowProgress: 0,
      reworkCount: 0,
      reworkHistory: [],
      failureReasons: [],
      qualityScore: 0,
      processingTimes: {},
      status: 'ACTIVE'
    };

    this.activePanels.set(panelId, workflowState);
    this.workflowHistory.set(panelId, [{
      timestamp: new Date().toISOString(),
      action: 'WORKFLOW_CREATED',
      fromState: null,
      toState: PANEL_WORKFLOW_STATES.CREATED,
      details: { barcode, panelType, line, operatorId, metadata }
    }]);

    this.emit('workflowCreated', workflowState);
    return { ...workflowState };
  }

  /**
   * Process panel at station
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Station identifier
   * @param {Object} inspectionData - Inspection results and data
   * @returns {Object} Processing result
   */
  processPanelAtStation(panelId, stationId, inspectionData) {
    const workflow = this.activePanels.get(panelId);
    if (!workflow) {
      throw new WorkflowError('Panel workflow not found', panelId, 'PROCESS', 'WORKFLOW_NOT_FOUND');
    }

    const station = stationConfigService.getStationById(stationId);
    if (!station) {
      throw new WorkflowError('Station not found', panelId, 'PROCESS', 'STATION_NOT_FOUND', { stationId });
    }

    // Update current station and state
    this.updateWorkflowState(panelId, {
      currentStation: stationId,
      currentState: PANEL_WORKFLOW_STATES.IN_PROGRESS,
      lastUpdate: new Date().toISOString()
    });

    // Record processing start time
    const processingStartTime = new Date().toISOString();
    this.recordProcessingTime(panelId, stationId, 'start', processingStartTime);

    // Process inspection results
    const result = this.processInspectionResults(panelId, stationId, inspectionData);

    // Record processing end time
    const processingEndTime = new Date().toISOString();
    this.recordProcessingTime(panelId, stationId, 'end', processingEndTime);

    // Calculate processing duration
    const duration = this.calculateProcessingDuration(processingStartTime, processingEndTime);
    this.updateWorkflowState(panelId, {
      processingTimes: {
        ...workflow.processingTimes,
        [stationId]: {
          startTime: processingStartTime,
          endTime: processingEndTime,
          duration
        }
      }
    });

    this.emit('panelProcessed', {
      panelId,
      stationId,
      result,
      duration,
      timestamp: new Date().toISOString()
    });

    return result;
  }

  /**
   * Process inspection results and determine next action
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Station identifier
   * @param {Object} inspectionData - Inspection data
   * @returns {Object} Processing result
   */
  processInspectionResults(panelId, stationId, inspectionData) {
    const workflow = this.activePanels.get(panelId);
    const { result, criteria, notes, qualityScore } = inspectionData;

    // Update quality score
    if (qualityScore !== undefined) {
      this.updateWorkflowState(panelId, { qualityScore });
    }

    // Process based on inspection result
    switch (result) {
      case INSPECTION_RESULTS.PASS:
        return this.handlePassResult(panelId, stationId, inspectionData);
      
      case INSPECTION_RESULTS.FAIL:
        return this.handleFailResult(panelId, stationId, inspectionData);
      
      case INSPECTION_RESULTS.REWORK:
        return this.handleReworkResult(panelId, stationId, inspectionData);
      
      case INSPECTION_RESULTS.QUARANTINE:
        return this.handleQuarantineResult(panelId, stationId, inspectionData);
      
      default:
        throw new WorkflowError('Invalid inspection result', panelId, 'PROCESS', 'INVALID_RESULT', { result });
    }
  }

  /**
   * Handle pass inspection result
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Station identifier
   * @param {Object} inspectionData - Inspection data
   * @returns {Object} Processing result
   */
  handlePassResult(panelId, stationId, inspectionData) {
    const workflow = this.activePanels.get(panelId);
    const station = stationConfigService.getStationById(stationId);
    
    // Determine next station
    const nextStation = this.getNextStation(stationId, workflow.line);
    
    if (nextStation) {
      // Route to next station
      const routingResult = workflowRoutingService.routeToNextStation(
        panelId,
        stationId,
        'PASS',
        inspectionData
      );

      this.updateWorkflowState(panelId, {
        currentState: PANEL_WORKFLOW_STATES.ROUTING,
        nextStation: nextStation,
        workflowProgress: this.calculateProgress(nextStation)
      });

      return {
        success: true,
        action: 'ROUTE_TO_NEXT',
        nextStation,
        routingResult,
        workflow: this.activePanels.get(panelId)
      };
    } else {
      // Workflow completed
      return this.completeWorkflow(panelId, inspectionData);
    }
  }

  /**
   * Handle fail inspection result
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Station identifier
   * @param {Object} inspectionData - Inspection data
   * @returns {Object} Processing result
   */
  handleFailResult(panelId, stationId, inspectionData) {
    const workflow = this.activePanels.get(panelId);
    const failureReasons = inspectionData.failureReasons || ['Unknown failure'];

    // Update workflow state
    this.updateWorkflowState(panelId, {
      currentState: PANEL_WORKFLOW_STATES.FAILED,
      failureReasons: [...workflow.failureReasons, ...failureReasons],
      status: 'FAILED'
    });

    // Update completion stats
    this.completionStats.failed++;
    this.completionStats.totalProcessed++;

    this.emit('workflowFailed', {
      panelId,
      stationId,
      failureReasons,
      timestamp: new Date().toISOString()
    });

    return {
      success: false,
      action: 'WORKFLOW_FAILED',
      failureReasons,
      workflow: this.activePanels.get(panelId)
    };
  }

  /**
   * Handle rework inspection result
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Station identifier
   * @param {Object} inspectionData - Inspection data
   * @returns {Object} Processing result
   */
  handleReworkResult(panelId, stationId, inspectionData) {
    const workflow = this.activePanels.get(panelId);
    const reworkReason = inspectionData.reworkReason || REWORK_REASONS.QUALITY_ISSUE;
    const reworkStation = inspectionData.reworkStation || stationId;

    // Add to rework history
    const reworkEntry = {
      timestamp: new Date().toISOString(),
      stationId,
      reworkStation,
      reason: reworkReason,
      details: inspectionData.reworkDetails || {}
    };

    this.updateWorkflowState(panelId, {
      currentState: PANEL_WORKFLOW_STATES.REWORK_REQUIRED,
      reworkCount: (workflow.reworkCount || 0) + 1,
      reworkHistory: [...workflow.reworkHistory, reworkEntry],
      nextStation: reworkStation,
      status: 'REWORK_PENDING'
    });

    // Route to rework
    const routingResult = workflowRoutingService.routeToRework(
      panelId,
      stationId,
      inspectionData
    );

    this.emit('workflowReworked', {
      panelId,
      stationId,
      reworkStation,
      reworkReason,
      reworkCount: workflow.reworkCount + 1,
      timestamp: new Date().toISOString()
    });

    return {
      success: true,
      action: 'ROUTE_TO_REWORK',
      reworkStation,
      reworkReason,
      routingResult,
      workflow: this.activePanels.get(panelId)
    };
  }

  /**
   * Handle quarantine inspection result
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Station identifier
   * @param {Object} inspectionData - Inspection data
   * @returns {Object} Processing result
   */
  handleQuarantineResult(panelId, stationId, inspectionData) {
    const workflow = this.activePanels.get(panelId);
    const quarantineReason = inspectionData.quarantineReason || 'Quality issue requiring review';

    this.updateWorkflowState(panelId, {
      currentState: PANEL_WORKFLOW_STATES.QUARANTINED,
      status: 'QUARANTINED',
      quarantineReason
    });

    this.emit('workflowQuarantined', {
      panelId,
      stationId,
      quarantineReason,
      timestamp: new Date().toISOString()
    });

    return {
      success: false,
      action: 'QUARANTINED',
      quarantineReason,
      workflow: this.activePanels.get(panelId)
    };
  }

  /**
   * Complete workflow for a panel
   * @param {string} panelId - Panel identifier
   * @param {Object} completionData - Completion data
   * @returns {Object} Completion result
   */
  completeWorkflow(panelId, completionData = {}) {
    const workflow = this.activePanels.get(panelId);
    if (!workflow) {
      throw new WorkflowError('Panel workflow not found', panelId, 'COMPLETE', 'WORKFLOW_NOT_FOUND');
    }

    const completionTime = new Date().toISOString();
    const totalDuration = this.calculateTotalDuration(workflow.startTime, completionTime);

    const finalQualityScore = completionData.qualityScore ?? workflow.qualityScore ?? null;

    this.updateWorkflowState(panelId, {
      currentState: PANEL_WORKFLOW_STATES.COMPLETED,
      status: 'COMPLETED',
      completionTime,
      workflowProgress: 100,
      finalQualityScore
    });

    // Update completion stats
    this.completionStats.completed++;
    this.completionStats.totalProcessed++;
    this.updateAverageProcessingTime(totalDuration);

    // Remove from active workflows
    this.activePanels.delete(panelId);

    this.emit('workflowCompleted', {
      panelId,
      workflow,
      completionData,
      totalDuration,
      timestamp: completionTime
    });

    return {
      success: true,
      action: 'WORKFLOW_COMPLETED',
      completionTime,
      totalDuration,
      reworkCount: workflow.reworkCount || 0,
      finalQualityScore
    };
  }

  /**
   * Get next station in workflow
   * @param {string} currentStationId - Current station ID
   * @param {string} line - Line assignment
   * @returns {string|null} Next station ID or null if completed
   */
  getNextStation(currentStationId, line) {
    const station = stationConfigService.getStationById(currentStationId);
    if (!station) return null;

    const stationNumber = parseInt(station.logicalStation.replace('STATION_', ''));
    const nextStationNumber = stationNumber + 1;
    
    if (nextStationNumber > 4) return null; // Workflow completed
    
    return `STATION_${nextStationNumber}_${line}`;
  }

  /**
   * Calculate workflow progress percentage
   * @param {string} nextStation - Next station ID
   * @returns {number} Progress percentage (0-100)
   */
  calculateProgress(nextStation) {
    if (!nextStation) return 100;
    
    const stationNumber = parseInt(nextStation.replace('STATION_', '').split('_')[0]);
    return Math.round(((stationNumber - 1) / 4) * 100);
  }

  /**
   * Determine line assignment based on panel type
   * @param {string} panelType - Panel type
   * @returns {string} Line assignment
   */
  determineLineAssignment(panelType) {
    const lineMapping = {
      '200W': 'LINE_1',
      '220W': 'LINE_1',
      '220M6': 'LINE_1',
      '330W': 'LINE_1',
      '450W': 'LINE_2',
      // Panel types from barcode (36, 40, 60, 72, 144)
      '36': 'LINE_1',
      '40': 'LINE_1',
      '60': 'LINE_1',
      '72': 'LINE_1',
      '144': 'LINE_2'
    };
    
    return lineMapping[panelType] || 'LINE_1';
  }

  /**
   * Record processing time for station
   * @param {string} panelId - Panel identifier
   * @param {string} stationId - Station identifier
   * @param {string} event - Event type (start/end)
   * @param {string} timestamp - Timestamp
   */
  recordProcessingTime(panelId, stationId, event, timestamp) {
    const workflow = this.activePanels.get(panelId);
    if (!workflow) return;

    const processingTimes = workflow.processingTimes || {};
    if (!processingTimes[stationId]) {
      processingTimes[stationId] = {};
    }
    
    processingTimes[stationId][event] = timestamp;
    this.updateWorkflowState(panelId, { processingTimes });
  }

  /**
   * Calculate processing duration
   * @param {string} startTime - Start timestamp
   * @param {string} endTime - End timestamp
   * @returns {number} Duration in minutes
   */
  calculateProcessingDuration(startTime, endTime) {
    const start = new Date(startTime);
    const end = new Date(endTime);
    return Math.round((end - start) / (1000 * 60));
  }

  /**
   * Calculate total workflow duration
   * @param {string} startTime - Start timestamp
   * @param {string} endTime - End timestamp
   * @returns {number} Duration in minutes
   */
  calculateTotalDuration(startTime, endTime) {
    return this.calculateProcessingDuration(startTime, endTime);
  }

  /**
   * Update average processing time
   * @param {number} duration - Processing duration in minutes
   */
  updateAverageProcessingTime(duration) {
    const { totalProcessed, averageProcessingTime } = this.completionStats;
    this.completionStats.averageProcessingTime = 
      ((averageProcessingTime * (totalProcessed - 1)) + duration) / totalProcessed;
  }

  /**
   * Update workflow state
   * @param {string} panelId - Panel identifier
   * @param {Object} updates - State updates
   */
  updateWorkflowState(panelId, updates) {
    const workflow = this.activePanels.get(panelId);
    if (!workflow) return;

    const updatedWorkflow = { ...workflow, ...updates };
    this.activePanels.set(panelId, updatedWorkflow);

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
    return this.activePanels.get(panelId) || null;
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
    return Array.from(this.activePanels.values());
  }

  /**
   * Get workflows by station
   * @param {string} stationId - Station identifier
   * @returns {Array} Workflows at station
   */
  getWorkflowsByStation(stationId) {
    return Array.from(this.activePanels.values())
      .filter(workflow => workflow.currentStation === stationId);
  }

  /**
   * Get completion statistics
   * @returns {Object} Completion statistics
   */
  getCompletionStats() {
    return { ...this.completionStats };
  }

  /**
   * Get service status
   * @returns {Object} Service status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      activeWorkflows: this.activePanels.size,
      completionStats: this.completionStats,
      timestamp: new Date()
    };
  }
}

// Create and export singleton instance
const panelWorkflowEngine = new PanelWorkflowEngine();
export default panelWorkflowEngine;
