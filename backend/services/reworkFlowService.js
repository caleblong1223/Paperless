/**
 * Rework Flow Service
 * Handles rework routing for failed panels, re-entry at point of failure, and failure reason tracking
 */

import { EventEmitter } from 'events';
import { WorkflowError } from '../middleware/errorHandler.js';

// Rework status types
export const REWORK_STATUS = {
  PENDING: 'PENDING',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED'
};

// Rework priority levels
export const REWORK_PRIORITY = {
  LOW: 'LOW',
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
  URGENT: 'URGENT'
};

// Failure categories
export const FAILURE_CATEGORIES = {
  QUALITY: 'QUALITY',
  EQUIPMENT: 'EQUIPMENT',
  OPERATOR: 'OPERATOR',
  MATERIAL: 'MATERIAL',
  PROCESS: 'PROCESS',
  ENVIRONMENTAL: 'ENVIRONMENTAL'
};

/**
 * Rework Flow Service Class
 */
export class ReworkFlowService extends EventEmitter {
  constructor() {
    super();
    this.reworkQueue = new Map(); // stationId -> rework queue
    this.reworkHistory = new Map(); // panelId -> rework history
    this.failureReasons = new Map(); // panelId -> failure reasons
    this.initialized = false;
  }

  /**
   * Initialize the rework flow service
   */
  async initialize() {
    this.initialized = true;
    this.emit('initialized', { timestamp: new Date() });
  }

  /**
   * Test helper to reset internal state without re-instantiating singleton.
   * Keeps initialization flag true so routes can operate during unit tests.
   */
  resetForTests() {
    this.reworkQueue.clear();
    this.reworkHistory.clear();
    this.failureReasons.clear();
    this.initialized = true;
  }

  /**
   * Create rework entry for failed panel
   * @param {string} panelId - Panel identifier
   * @param {string} failureStationId - Station where failure occurred
   * @param {string} line - Line identifier
   * @param {Array} failureReasons - Array of failure reasons
   * @param {string} operatorId - Operator who detected failure
   * @param {Object} metadata - Additional metadata
   * @returns {Object} Rework entry
   */
  createReworkEntry(panelId, failureStationId, line, failureReasons, operatorId, metadata = {}) {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', panelId, 'CREATE_REWORK', 'NOT_INITIALIZED');
    }

    const reworkEntry = {
      panelId,
      failureStationId,
      line,
      failureReasons,
      operatorId,
      metadata,
      reworkId: this.generateReworkId(),
      status: REWORK_STATUS.PENDING,
      priority: this.calculatePriority(failureReasons),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      reworkStationId: this.determineReworkStation(failureStationId, failureReasons),
      estimatedDuration: this.estimateReworkDuration(failureReasons),
      actualDuration: null,
      reworkCount: this.getReworkCount(panelId) + 1,
      assignedOperator: null,
      startedAt: null,
      completedAt: null,
      notes: []
    };

    // Add to rework queue
    this.addToReworkQueue(reworkEntry);
    
    // Store failure reasons
    this.failureReasons.set(panelId, {
      panelId,
      failureReasons,
      failureStationId,
      line,
      operatorId,
      timestamp: new Date().toISOString()
    });

    // Add to rework history
    this.addToReworkHistory(panelId, reworkEntry);

    this.emit('reworkCreated', reworkEntry);
    return reworkEntry;
  }

  /**
   * Assign rework to operator
   * @param {string} reworkId - Rework identifier
   * @param {string} operatorId - Operator identifier
   * @returns {Object} Updated rework entry
   */
  assignRework(reworkId, operatorId) {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', null, 'ASSIGN_REWORK', 'NOT_INITIALIZED');
    }

    const reworkEntry = this.findReworkEntry(reworkId);
    if (!reworkEntry) {
      const error = new WorkflowError('Rework entry not found', reworkId, 'ASSIGN_REWORK', 'REWORK_NOT_FOUND');
      error.code = 'REWORK_NOT_FOUND';
      throw error;
    }

    reworkEntry.assignedOperator = operatorId;
    reworkEntry.status = REWORK_STATUS.IN_PROGRESS;
    reworkEntry.startedAt = new Date().toISOString();
    reworkEntry.updatedAt = new Date().toISOString();

    this.emit('reworkAssigned', { reworkId, operatorId, reworkEntry });
    return reworkEntry;
  }

  /**
   * Complete rework
   * @param {string} reworkId - Rework identifier
   * @param {boolean} success - Whether rework was successful
   * @param {string} operatorId - Operator identifier
   * @param {Object} completionData - Completion data
   * @returns {Object} Updated rework entry
   */
  completeRework(reworkId, success, operatorId, completionData = {}) {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', null, 'COMPLETE_REWORK', 'NOT_INITIALIZED');
    }

    const reworkEntry = this.findReworkEntry(reworkId);
    if (!reworkEntry) {
      const error = new WorkflowError('Rework entry not found', reworkId, 'COMPLETE_REWORK', 'REWORK_NOT_FOUND');
      error.code = 'REWORK_NOT_FOUND';
      throw error;
    }

    reworkEntry.status = success ? REWORK_STATUS.COMPLETED : REWORK_STATUS.FAILED;
    reworkEntry.completedAt = new Date().toISOString();
    reworkEntry.updatedAt = new Date().toISOString();
    reworkEntry.actualDuration = this.calculateDuration(reworkEntry.startedAt, reworkEntry.completedAt);
    reworkEntry.completionData = completionData;

    // Remove from rework queue
    this.removeFromReworkQueue(reworkEntry);

    this.emit('reworkCompleted', { reworkId, success, reworkEntry });
    return reworkEntry;
  }

  /**
   * Cancel rework
   * @param {string} reworkId - Rework identifier
   * @param {string} reason - Cancellation reason
   * @returns {Object} Updated rework entry
   */
  cancelRework(reworkId, reason) {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', null, 'CANCEL_REWORK', 'NOT_INITIALIZED');
    }

    const reworkEntry = this.findReworkEntry(reworkId);
    if (!reworkEntry) {
      const error = new WorkflowError('Rework entry not found', reworkId, 'CANCEL_REWORK', 'REWORK_NOT_FOUND');
      error.code = 'REWORK_NOT_FOUND';
      throw error;
    }

    reworkEntry.status = REWORK_STATUS.CANCELLED;
    reworkEntry.cancelledAt = new Date().toISOString();
    reworkEntry.updatedAt = new Date().toISOString();
    reworkEntry.cancellationReason = reason;

    // Remove from rework queue
    this.removeFromReworkQueue(reworkEntry);

    this.emit('reworkCancelled', { reworkId, reason, reworkEntry });
    return reworkEntry;
  }

  /**
   * Get rework queue for station
   * @param {string} stationId - Station identifier
   * @returns {Array} Rework queue
   */
  getReworkQueue(stationId) {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', null, 'GET_QUEUE', 'NOT_INITIALIZED');
    }

    return this.reworkQueue.get(stationId) || [];
  }

  /**
   * Get all rework queues
   * @returns {Object} All rework queues
   */
  getAllReworkQueues() {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', null, 'GET_ALL_QUEUES', 'NOT_INITIALIZED');
    }

    const queues = {};
    for (const [stationId, queue] of this.reworkQueue.entries()) {
      queues[stationId] = queue;
    }
    return queues;
  }

  /**
   * Get rework history for panel
   * @param {string} panelId - Panel identifier
   * @returns {Array} Rework history
   */
  getReworkHistory(panelId) {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', null, 'GET_HISTORY', 'NOT_INITIALIZED');
    }

    return this.reworkHistory.get(panelId) || [];
  }

  /**
   * Get failure reasons for panel
   * @param {string} panelId - Panel identifier
   * @returns {Object} Failure reasons
   */
  getFailureReasons(panelId) {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', null, 'GET_FAILURE_REASONS', 'NOT_INITIALIZED');
    }

    return this.failureReasons.get(panelId) || null;
  }

  /**
   * Get rework statistics
   * @returns {Object} Rework statistics
   */
  getReworkStatistics() {
    if (!this.initialized) {
      throw new WorkflowError('ReworkFlowService not initialized', null, 'GET_STATS', 'NOT_INITIALIZED');
    }

    const stats = {
      totalReworks: 0,
      pendingReworks: 0,
      inProgressReworks: 0,
      completedReworks: 0,
      failedReworks: 0,
      cancelledReworks: 0,
      averageReworkTime: 0,
      reworkByStation: {},
      reworkByPriority: {},
      reworkByCategory: {}
    };

    // Calculate statistics from all rework entries
    for (const [stationId, queue] of this.reworkQueue.entries()) {
      stats.reworkByStation[stationId] = queue.length;
      
      for (const rework of queue) {
        stats.totalReworks++;
        
        switch (rework.status) {
          case REWORK_STATUS.PENDING:
            stats.pendingReworks++;
            break;
          case REWORK_STATUS.IN_PROGRESS:
            stats.inProgressReworks++;
            break;
          case REWORK_STATUS.COMPLETED:
            stats.completedReworks++;
            break;
          case REWORK_STATUS.FAILED:
            stats.failedReworks++;
            break;
          case REWORK_STATUS.CANCELLED:
            stats.cancelledReworks++;
            break;
        }

        // Count by priority
        stats.reworkByPriority[rework.priority] = (stats.reworkByPriority[rework.priority] || 0) + 1;

        // Count by failure category
        rework.failureReasons.forEach(reason => {
          const category = this.categorizeFailureReason(reason);
          stats.reworkByCategory[category] = (stats.reworkByCategory[category] || 0) + 1;
        });

        // Calculate average rework time
        if (rework.actualDuration) {
          stats.averageReworkTime = (stats.averageReworkTime + rework.actualDuration) / 2;
        }
      }
    }

    return stats;
  }

  /**
   * Add to rework queue
   * @param {Object} reworkEntry - Rework entry
   */
  addToReworkQueue(reworkEntry) {
    const stationId = reworkEntry.reworkStationId;
    if (!this.reworkQueue.has(stationId)) {
      this.reworkQueue.set(stationId, []);
    }
    
    const queue = this.reworkQueue.get(stationId);
    queue.push(reworkEntry);
    
    // Sort by priority and creation time
    queue.sort((a, b) => {
      const priorityOrder = { URGENT: 4, HIGH: 3, NORMAL: 2, LOW: 1 };
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[b.priority] - priorityOrder[a.priority];
      }
      return new Date(a.createdAt) - new Date(b.createdAt);
    });
  }

  /**
   * Remove from rework queue
   * @param {Object} reworkEntry - Rework entry
   */
  removeFromReworkQueue(reworkEntry) {
    const stationId = reworkEntry.reworkStationId;
    const queue = this.reworkQueue.get(stationId);
    if (queue) {
      const index = queue.findIndex(r => r.reworkId === reworkEntry.reworkId);
      if (index !== -1) {
        queue.splice(index, 1);
      }
    }
  }

  /**
   * Add to rework history
   * @param {string} panelId - Panel identifier
   * @param {Object} reworkEntry - Rework entry
   */
  addToReworkHistory(panelId, reworkEntry) {
    if (!this.reworkHistory.has(panelId)) {
      this.reworkHistory.set(panelId, []);
    }
    
    const history = this.reworkHistory.get(panelId);
    history.push(reworkEntry);
  }

  /**
   * Find rework entry by ID
   * @param {string} reworkId - Rework identifier
   * @returns {Object|null} Rework entry
   */
  findReworkEntry(reworkId) {
    for (const queue of this.reworkQueue.values()) {
      const rework = queue.find(r => r.reworkId === reworkId);
      if (rework) {
        return rework;
      }
    }
    return null;
  }

  /**
   * Generate unique rework ID
   * @returns {string} Rework ID
   */
  generateReworkId() {
    return `REWORK_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Calculate rework priority based on failure reasons
   * @param {Array} failureReasons - Failure reasons
   * @returns {string} Priority level
   */
  calculatePriority(failureReasons) {
    const urgentKeywords = ['critical', 'safety', 'urgent', 'immediate'];
    const highKeywords = ['major', 'significant', 'important'];
    
    const reasonsText = failureReasons.join(' ').toLowerCase();
    
    if (urgentKeywords.some(keyword => reasonsText.includes(keyword))) {
      return REWORK_PRIORITY.URGENT;
    }
    
    if (highKeywords.some(keyword => reasonsText.includes(keyword))) {
      return REWORK_PRIORITY.HIGH;
    }
    
    return REWORK_PRIORITY.NORMAL;
  }

  /**
   * Determine rework station based on failure station and reasons
   * @param {string} failureStationId - Station where failure occurred
   * @param {Array} failureReasons - Failure reasons
   * @returns {string} Rework station ID
   */
  determineReworkStation(failureStationId, failureReasons) {
    // For now, return the same station where failure occurred
    // In a more complex system, this could route to specialized rework stations
    return failureStationId;
  }

  /**
   * Estimate rework duration based on failure reasons
   * @param {Array} failureReasons - Failure reasons
   * @returns {number} Estimated duration in minutes
   */
  estimateReworkDuration(failureReasons) {
    // Base duration
    let duration = 30; // 30 minutes base
    
    // Add time based on failure complexity
    const complexKeywords = ['complex', 'major', 'significant', 'multiple'];
    const reasonsText = failureReasons.join(' ').toLowerCase();
    
    if (complexKeywords.some(keyword => reasonsText.includes(keyword))) {
      duration += 30; // Add 30 minutes for complex issues
    }
    
    // Add time based on number of failure reasons
    duration += failureReasons.length * 10; // 10 minutes per failure reason
    
    return duration;
  }

  /**
   * Get rework count for panel
   * @param {string} panelId - Panel identifier
   * @returns {number} Rework count
   */
  getReworkCount(panelId) {
    const history = this.reworkHistory.get(panelId) || [];
    return history.length;
  }

  /**
   * Calculate duration between two timestamps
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
   * Categorize failure reason
   * @param {string} reason - Failure reason
   * @returns {string} Failure category
   */
  categorizeFailureReason(reason) {
    const reasonText = reason.toLowerCase();
    
    if (reasonText.includes('quality') || reasonText.includes('defect')) {
      return FAILURE_CATEGORIES.QUALITY;
    }
    
    if (reasonText.includes('equipment') || reasonText.includes('machine')) {
      return FAILURE_CATEGORIES.EQUIPMENT;
    }
    
    if (reasonText.includes('operator') || reasonText.includes('human')) {
      return FAILURE_CATEGORIES.OPERATOR;
    }
    
    if (reasonText.includes('material') || reasonText.includes('component')) {
      return FAILURE_CATEGORIES.MATERIAL;
    }
    
    if (reasonText.includes('process') || reasonText.includes('procedure')) {
      return FAILURE_CATEGORIES.PROCESS;
    }
    
    return FAILURE_CATEGORIES.QUALITY; // Default category
  }

  /**
   * Get service status
   * @returns {Object} Service status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      totalReworkQueues: this.reworkQueue.size,
      totalReworkHistory: this.reworkHistory.size,
      totalFailureReasons: this.failureReasons.size,
      timestamp: new Date()
    };
  }
}

// Create and export singleton instance
const reworkFlowService = new ReworkFlowService();
export default reworkFlowService;
