/**
 * Station Configuration Service
 * Manages configuration for all 8 stations (4 per line) with station types, criteria, and workflow rules
 */

import { EventEmitter } from 'events';
import { WorkflowError } from '../middleware/errorHandler.js';

// Station types and their configurations
export const STATION_TYPES = {
  ASSEMBLY_EL: {
    id: 'ASSEMBLY_EL',
    name: 'Assembly & EL',
    description: 'Panel assembly and electroluminescence testing',
    stationNumber: 1,
    processingTime: 8, // minutes
    maxConcurrentPanels: 1,
    requiresOperator: true,
    qualityChecks: ['EL_TEST', 'VISUAL_INSPECTION', 'DIMENSIONS'],
    equipment: ['EL_TESTER', 'ASSEMBLY_TOOLS', 'MEASUREMENT_DEVICES'],
    safetyRequirements: ['SAFETY_GLASSES', 'ANTI_STATIC_WRISTBAND'],
    lineSpecific: {
      LINE_1: {
        additionalChecks: ['MIRROR_EXAMINATION'],
        equipment: ['MIRROR_TEST_DEVICE']
      },
      LINE_2: {
        additionalChecks: [],
        equipment: []
      }
    }
  },
  FRAMING: {
    id: 'FRAMING',
    name: 'Framing',
    description: 'Panel framing and structural assembly',
    stationNumber: 2,
    processingTime: 6,
    maxConcurrentPanels: 1,
    requiresOperator: true,
    qualityChecks: ['FRAME_ALIGNMENT', 'BOLT_TORQUE', 'CORNER_ANGLES'],
    equipment: ['FRAMING_JIG', 'TORQUE_WRENCH', 'SQUARE_GAUGE'],
    safetyRequirements: ['SAFETY_GLASSES', 'WORK_GLOVES'],
    lineSpecific: {
      LINE_1: {
        additionalChecks: [],
        equipment: []
      },
      LINE_2: {
        additionalChecks: [],
        equipment: []
      }
    }
  },
  JUNCTION_BOX: {
    id: 'JUNCTION_BOX',
    name: 'Junction Box',
    description: 'Junction box installation and wiring',
    stationNumber: 3,
    processingTime: 10,
    maxConcurrentPanels: 1,
    requiresOperator: true,
    qualityChecks: ['WIRING_CONNECTIONS', 'SEAL_INTEGRITY', 'VOLTAGE_TEST'],
    equipment: ['WIRING_TOOLS', 'VOLTAGE_METER', 'SEALANT_APPLICATOR'],
    safetyRequirements: ['SAFETY_GLASSES', 'ANTI_STATIC_WRISTBAND', 'VOLTAGE_GLOVES'],
    lineSpecific: {
      LINE_1: {
        additionalChecks: [],
        equipment: []
      },
      LINE_2: {
        additionalChecks: ['SECOND_EL_TEST'],
        equipment: ['SECONDARY_EL_TESTER']
      }
    }
  },
  PERFORMANCE_FINAL: {
    id: 'PERFORMANCE_FINAL',
    name: 'Performance & Final',
    description: 'Performance testing and final inspection',
    stationNumber: 4,
    processingTime: 12,
    maxConcurrentPanels: 1,
    requiresOperator: true,
    qualityChecks: ['POWER_OUTPUT', 'EFFICIENCY', 'FINAL_VISUAL', 'PACKAGING'],
    equipment: ['SOLAR_SIMULATOR', 'POWER_ANALYZER', 'PACKAGING_STATION'],
    safetyRequirements: ['SAFETY_GLASSES', 'ANTI_STATIC_WRISTBAND'],
    lineSpecific: {
      LINE_1: {
        additionalChecks: [],
        equipment: []
      },
      LINE_2: {
        additionalChecks: [],
        equipment: []
      }
    }
  }
};

// Physical station configuration
export const PHYSICAL_STATIONS = {
  // Line 1 Stations
  'STATION_1_LINE_1': {
    id: 'STATION_1_LINE_1',
    physicalId: 'S1L1',
    logicalStation: 'STATION_1',
    line: 'LINE_1',
    stationType: 'ASSEMBLY_EL',
    location: { x: 10, y: 20, zone: 'A' },
    status: 'IDLE',
    currentPanel: null,
    operator: null,
    lastMaintenance: null,
    nextMaintenance: null
  },
  'STATION_2_LINE_1': {
    id: 'STATION_2_LINE_1',
    physicalId: 'S2L1',
    logicalStation: 'STATION_2',
    line: 'LINE_1',
    stationType: 'FRAMING',
    location: { x: 30, y: 20, zone: 'A' },
    status: 'IDLE',
    currentPanel: null,
    operator: null,
    lastMaintenance: null,
    nextMaintenance: null
  },
  'STATION_3_LINE_1': {
    id: 'STATION_3_LINE_1',
    physicalId: 'S3L1',
    logicalStation: 'STATION_3',
    line: 'LINE_1',
    stationType: 'JUNCTION_BOX',
    location: { x: 50, y: 20, zone: 'A' },
    status: 'IDLE',
    currentPanel: null,
    operator: null,
    lastMaintenance: null,
    nextMaintenance: null
  },
  'STATION_4_LINE_1': {
    id: 'STATION_4_LINE_1',
    physicalId: 'S4L1',
    logicalStation: 'STATION_4',
    line: 'LINE_1',
    stationType: 'PERFORMANCE_FINAL',
    location: { x: 70, y: 20, zone: 'A' },
    status: 'IDLE',
    currentPanel: null,
    operator: null,
    lastMaintenance: null,
    nextMaintenance: null
  },
  // Line 2 Stations
  'STATION_1_LINE_2': {
    id: 'STATION_1_LINE_2',
    physicalId: 'S1L2',
    logicalStation: 'STATION_1',
    line: 'LINE_2',
    stationType: 'ASSEMBLY_EL',
    location: { x: 10, y: 40, zone: 'B' },
    status: 'IDLE',
    currentPanel: null,
    operator: null,
    lastMaintenance: null,
    nextMaintenance: null
  },
  'STATION_2_LINE_2': {
    id: 'STATION_2_LINE_2',
    physicalId: 'S2L2',
    logicalStation: 'STATION_2',
    line: 'LINE_2',
    stationType: 'FRAMING',
    location: { x: 30, y: 40, zone: 'B' },
    status: 'IDLE',
    currentPanel: null,
    operator: null,
    lastMaintenance: null,
    nextMaintenance: null
  },
  'STATION_3_LINE_2': {
    id: 'STATION_3_LINE_2',
    physicalId: 'S3L2',
    logicalStation: 'STATION_3',
    line: 'LINE_2',
    stationType: 'JUNCTION_BOX',
    location: { x: 50, y: 40, zone: 'B' },
    status: 'IDLE',
    currentPanel: null,
    operator: null,
    lastMaintenance: null,
    nextMaintenance: null
  },
  'STATION_4_LINE_2': {
    id: 'STATION_4_LINE_2',
    physicalId: 'S4L2',
    logicalStation: 'STATION_4',
    line: 'LINE_2',
    stationType: 'PERFORMANCE_FINAL',
    location: { x: 70, y: 40, zone: 'B' },
    status: 'IDLE',
    currentPanel: null,
    operator: null,
    lastMaintenance: null,
    nextMaintenance: null
  }
};

// Station status types
export const STATION_STATUS = {
  IDLE: 'IDLE',
  BUSY: 'BUSY',
  MAINTENANCE: 'MAINTENANCE',
  ERROR: 'ERROR',
  OFFLINE: 'OFFLINE'
};

/**
 * Station Configuration Service Class
 */
export class StationConfigService extends EventEmitter {
  constructor() {
    super();
    this.stations = new Map();
    this.stationTypes = new Map();
    this.initialized = false;
  }

  /**
   * Initialize the station configuration service
   */
  async initialize() {
    if (this.initialized) {
      return;
    }
    // Initialize station types
    Object.values(STATION_TYPES).forEach(stationType => {
      this.stationTypes.set(stationType.id, stationType);
    });

    // Initialize physical stations
    Object.values(PHYSICAL_STATIONS).forEach(station => {
      this.stations.set(station.id, { ...station });
    });

    this.initialized = true;
    this.emit('initialized', { 
      timestamp: new Date(),
      stationCount: this.stations.size,
      stationTypeCount: this.stationTypes.size
    });
  }

  /**
   * Reset service state (primarily for tests)
   */
  resetForTests() {
    this.removeAllListeners();
    this.stations.clear();
    this.stationTypes.clear();
    this.initialized = false;
  }

  /**
   * Get all stations
   * @returns {Array} All station configurations
   */
  getAllStations() {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'GET_STATIONS', 'NOT_INITIALIZED');
    }
    return Array.from(this.stations.values());
  }

  /**
   * Get stations by line
   * @param {string} line - Line identifier (LINE_1 or LINE_2)
   * @returns {Array} Stations for the specified line
   */
  getStationsByLine(line) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'GET_STATIONS_BY_LINE', 'NOT_INITIALIZED');
    }

    if (!['LINE_1', 'LINE_2'].includes(line)) {
      throw new WorkflowError('Invalid line identifier', null, 'GET_STATIONS_BY_LINE', 'INVALID_LINE', { line });
    }

    return Array.from(this.stations.values())
      .filter(station => station.line === line);
  }

  /**
   * Get stations by type
   * @param {string} stationType - Station type identifier
   * @returns {Array} Stations of the specified type
   */
  getStationsByType(stationType) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'GET_STATIONS_BY_TYPE', 'NOT_INITIALIZED');
    }

    if (!this.stationTypes.has(stationType)) {
      throw new WorkflowError('Invalid station type', null, 'GET_STATIONS_BY_TYPE', 'INVALID_TYPE', { stationType });
    }

    return Array.from(this.stations.values())
      .filter(station => station.stationType === stationType);
  }

  /**
   * Get station by ID
   * @param {string} stationId - Station identifier
   * @returns {Object|null} Station configuration or null if not found
   */
  getStationById(stationId) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'GET_STATION_BY_ID', 'NOT_INITIALIZED');
    }

    return this.stations.get(stationId) || null;
  }

  /**
   * Get station by physical ID
   * @param {string} physicalId - Physical station identifier (e.g., S1L1)
   * @returns {Object|null} Station configuration or null if not found
   */
  getStationByPhysicalId(physicalId) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'GET_STATION_BY_PHYSICAL_ID', 'NOT_INITIALIZED');
    }

    return Array.from(this.stations.values())
      .find(station => station.physicalId === physicalId) || null;
  }

  /**
   * Get station type configuration
   * @param {string} stationTypeId - Station type identifier
   * @returns {Object|null} Station type configuration or null if not found
   */
  getStationType(stationTypeId) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'GET_STATION_TYPE', 'NOT_INITIALIZED');
    }

    return this.stationTypes.get(stationTypeId) || null;
  }

  /**
   * Update station status
   * @param {string} stationId - Station identifier
   * @param {string} status - New status
   * @param {Object} updateData - Additional update data
   * @returns {Object} Updated station configuration
   */
  updateStationStatus(stationId, status, updateData = {}) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'UPDATE_STATION_STATUS', 'NOT_INITIALIZED');
    }

    const station = this.stations.get(stationId);
    if (!station) {
      throw new WorkflowError('Station not found', null, 'UPDATE_STATION_STATUS', 'STATION_NOT_FOUND', { stationId });
    }

    if (!Object.values(STATION_STATUS).includes(status)) {
      throw new WorkflowError('Invalid status', null, 'UPDATE_STATION_STATUS', 'INVALID_STATUS', { status });
    }

    const previousStatus = station.status;
    const updates = {
      status,
      lastUpdate: new Date().toISOString(),
      ...updateData
    };

    Object.assign(station, updates);

    this.emit('stationStatusChanged', {
      stationId,
      previousStatus,
      newStatus: status,
      station: { ...station },
      timestamp: new Date().toISOString()
    });

    return { ...station };
  }

  /**
   * Assign panel to station
   * @param {string} stationId - Station identifier
   * @param {string} panelId - Panel identifier
   * @param {string} operatorId - Operator identifier
   * @returns {Object} Updated station configuration
   */
  assignPanelToStation(stationId, panelId, operatorId) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'ASSIGN_PANEL', 'NOT_INITIALIZED');
    }

    const station = this.stations.get(stationId);
    if (!station) {
      throw new WorkflowError('Station not found', null, 'ASSIGN_PANEL', 'STATION_NOT_FOUND', { stationId });
    }

    if (station.status !== STATION_STATUS.IDLE) {
      throw new WorkflowError('Station not available', null, 'ASSIGN_PANEL', 'STATION_NOT_AVAILABLE', { 
        stationId, 
        currentStatus: station.status 
      });
    }

    const updates = {
      currentPanel: panelId,
      operator: operatorId,
      status: STATION_STATUS.BUSY,
      panelAssignedAt: new Date().toISOString(),
      lastUpdate: new Date().toISOString()
    };

    Object.assign(station, updates);

    this.emit('panelAssigned', {
      stationId,
      panelId,
      operatorId,
      station: { ...station },
      timestamp: new Date().toISOString()
    });

    return { ...station };
  }

  /**
   * Release panel from station
   * @param {string} stationId - Station identifier
   * @param {string} panelId - Panel identifier
   * @returns {Object} Updated station configuration
   */
  releasePanelFromStation(stationId, panelId) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'RELEASE_PANEL', 'NOT_INITIALIZED');
    }

    const station = this.stations.get(stationId);
    if (!station) {
      throw new WorkflowError('Station not found', null, 'RELEASE_PANEL', 'STATION_NOT_FOUND', { stationId });
    }

    if (station.currentPanel !== panelId) {
      throw new WorkflowError('Panel not assigned to station', null, 'RELEASE_PANEL', 'PANEL_NOT_ASSIGNED', { 
        stationId, 
        panelId, 
        currentPanel: station.currentPanel 
      });
    }

    const updates = {
      currentPanel: null,
      operator: null,
      status: STATION_STATUS.IDLE,
      panelReleasedAt: new Date().toISOString(),
      lastUpdate: new Date().toISOString()
    };

    Object.assign(station, updates);

    this.emit('panelReleased', {
      stationId,
      panelId,
      station: { ...station },
      timestamp: new Date().toISOString()
    });

    return { ...station };
  }

  /**
   * Get station configuration for workflow
   * @param {string} stationId - Station identifier
   * @returns {Object} Complete station configuration for workflow
   */
  getStationWorkflowConfig(stationId) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'GET_WORKFLOW_CONFIG', 'NOT_INITIALIZED');
    }

    const station = this.stations.get(stationId);
    if (!station) {
      throw new WorkflowError('Station not found', null, 'GET_WORKFLOW_CONFIG', 'STATION_NOT_FOUND', { stationId });
    }

    const stationType = this.stationTypes.get(station.stationType);
    if (!stationType) {
      throw new WorkflowError('Station type not found', null, 'GET_WORKFLOW_CONFIG', 'STATION_TYPE_NOT_FOUND', { 
        stationType: station.stationType 
      });
    }

    // Get line-specific configuration
    const lineConfig = stationType.lineSpecific[station.line] || {};

    return {
      station: { ...station },
      stationType: { ...stationType },
      lineConfig,
      qualityChecks: [
        ...stationType.qualityChecks,
        ...(lineConfig.additionalChecks || [])
      ],
      equipment: [
        ...stationType.equipment,
        ...(lineConfig.equipment || [])
      ],
      safetyRequirements: stationType.safetyRequirements,
      processingTime: stationType.processingTime,
      maxConcurrentPanels: stationType.maxConcurrentPanels,
      requiresOperator: stationType.requiresOperator
    };
  }

  /**
   * Get stations requiring maintenance
   * @param {number} daysThreshold - Days since last maintenance
   * @returns {Array} Stations requiring maintenance
   */
  getStationsRequiringMaintenance(daysThreshold = 30) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'GET_MAINTENANCE_STATIONS', 'NOT_INITIALIZED');
    }

    const thresholdDate = new Date();
    thresholdDate.setDate(thresholdDate.getDate() - daysThreshold);

    return Array.from(this.stations.values())
      .filter(station => {
        if (!station.lastMaintenance) return true;
        return new Date(station.lastMaintenance) < thresholdDate;
      });
  }

  /**
   * Update maintenance record
   * @param {string} stationId - Station identifier
   * @param {Object} maintenanceData - Maintenance details
   * @returns {Object} Updated station configuration
   */
  updateMaintenanceRecord(stationId, maintenanceData) {
    if (!this.initialized) {
      throw new WorkflowError('StationConfigService not initialized', null, 'UPDATE_MAINTENANCE', 'NOT_INITIALIZED');
    }

    const station = this.stations.get(stationId);
    if (!station) {
      throw new WorkflowError('Station not found', null, 'UPDATE_MAINTENANCE', 'STATION_NOT_FOUND', { stationId });
    }

    const nextMaintenance = new Date();
    nextMaintenance.setDate(nextMaintenance.getDate() + 30); // Next maintenance in 30 days

    const updates = {
      lastMaintenance: new Date().toISOString(),
      nextMaintenance: nextMaintenance.toISOString(),
      maintenanceRecord: maintenanceData,
      lastUpdate: new Date().toISOString()
    };

    Object.assign(station, updates);

    this.emit('maintenanceUpdated', {
      stationId,
      maintenanceData,
      station: { ...station },
      timestamp: new Date().toISOString()
    });

    return { ...station };
  }

  /**
   * Get service status
   * @returns {Object} Service status
   */
  getStatus() {
    return {
      initialized: this.initialized,
      stationCount: this.stations.size,
      stationTypeCount: this.stationTypes.size,
      stationsByStatus: this.getStationsByStatus(),
      timestamp: new Date()
    };
  }

  /**
   * Get stations grouped by status
   * @returns {Object} Stations grouped by status
   */
  getStationsByStatus() {
    const statusGroups = {};
    Object.values(STATION_STATUS).forEach(status => {
      statusGroups[status] = [];
    });

    Array.from(this.stations.values()).forEach(station => {
      if (statusGroups[station.status]) {
        statusGroups[station.status].push(station.id);
      }
    });

    return statusGroups;
  }
}

// Create and export singleton instance
const stationConfigService = new StationConfigService();
export default stationConfigService;
