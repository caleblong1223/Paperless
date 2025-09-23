// Station management routes for manufacturing workflow
// API endpoints for station operations and workflow management

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import stationCriteriaConfigService from '../services/stationCriteriaConfig.js';
import workflowRoutingService from '../services/workflowRoutingService.js';
import stationConfigService from '../services/stationConfigService.js';
import panelWorkflowEngine from '../services/panelWorkflowEngine.js';
import stationCriteriaValidationEngine from '../services/stationCriteriaValidation.js';
// import { stationController } from '../controllers/index.js'; // Will be implemented in Task 6-9

const router = express.Router();

// Minimal in-memory workflow state to support Station 1 integration
const inMemoryWorkflows = new Map(); // key: stationId, value: WorkflowState

function getDefaultStepsForType(type) {
  const stepsByType = {
    'ASSEMBLY_EL': [
      { id: 1001, name: 'Glass Placement', description: 'Place glass smooth side down and confirm alignment', status: 'PENDING', isRequired: true },
      { id: 1002, name: 'Barcode Application', description: 'Apply barcode and verify readability', status: 'PENDING', isRequired: true },
      { id: 1003, name: 'Initial Visual Inspection', description: 'Check solder joints, spacing, polarity, nubs, insulation', status: 'PENDING', isRequired: true }
    ],
    'FRAMING': [
      { id: 2001, name: 'Panel Trimming', description: 'Trim panel edges to exact specifications', status: 'PENDING', isRequired: true },
      { id: 2002, name: 'Panel Cleaning', description: 'Clean panel surfaces thoroughly', status: 'PENDING', isRequired: true },
      { id: 2003, name: 'Barcode Verification', description: 'Verify barcode readability and positioning', status: 'PENDING', isRequired: true },
      { id: 2004, name: 'Visual Inspection', description: 'Check for visible flaws and defects', status: 'PENDING', isRequired: true },
      { id: 2005, name: 'Frame Assembly', description: 'Assemble frame components securely', status: 'PENDING', isRequired: true },
      { id: 2006, name: 'Quality Validation', description: 'Final quality check and validation', status: 'PENDING', isRequired: true }
    ],
    'JUNCTION_BOX': [
      { id: 3001, name: 'Potting Gel Application', description: 'Apply potting gel to junction box area with correct coverage and thickness', status: 'PENDING', isRequired: true },
      { id: 3002, name: 'Junction Box Soldering', description: 'Solder junction box connections with good joint integrity', status: 'PENDING', isRequired: true },
      { id: 3003, name: 'Junction Box Capping', description: 'Secure junction box with proper cap and sealing', status: 'PENDING', isRequired: true },
      { id: 3004, name: 'EL Testing', description: 'Perform electroluminescence testing with no defects detected', status: 'PENDING', isRequired: true },
      { id: 3005, name: 'Barcode Verification', description: 'Verify barcode readability and positioning', status: 'PENDING', isRequired: true },
      { id: 3006, name: 'EVA and Backsheet Alignment', description: 'Check EVA and backsheet alignment within tolerance', status: 'PENDING', isRequired: true }
    ]
  };
  return stepsByType[type] ? stepsByType[type].map(s => ({ ...s })) : null;
}

/**
 * @route   GET /api/v1/stations
 * @desc    Get all stations with current status
 * @access  Private (All roles)
 * @query   ?line=1|2&status=active|inactive&type=ASSEMBLY_EL|FRAMING|JUNCTION_BOX|PERFORMANCE
 */
router.get('/', asyncHandler(async (req, res) => {
  const { line, status, type } = req.query;

  try {
    let stations = stationConfigService.getAllStations();

    if (line) {
      const normalizedLine = String(line).toUpperCase();
      if (!['LINE_1', 'LINE_2'].includes(normalizedLine)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid line identifier',
          code: 'INVALID_LINE',
          validValues: ['LINE_1', 'LINE_2']
        });
      }
      stations = stations.filter(s => s.line === normalizedLine);
    }

    if (status) {
      const normalizedStatus = String(status).toUpperCase();
      const validStatuses = ['IDLE', 'BUSY', 'MAINTENANCE', 'ERROR', 'OFFLINE'];
      if (!validStatuses.includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid status filter',
          code: 'INVALID_STATUS',
          validValues: validStatuses
        });
      }
      stations = stations.filter(s => s.status === normalizedStatus);
    }

    if (type) {
      const normalizedType = String(type).toUpperCase();
      const validTypes = ['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'];
      if (!validTypes.includes(normalizedType)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid station type filter',
          code: 'INVALID_TYPE',
          validValues: validTypes
        });
      }
      stations = stations.filter(s => s.stationType === normalizedType);
    }

    return res.status(200).json({
      success: true,
      data: stations
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to list stations',
      code: 'STATION_LIST_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/:id
 * @desc    Get specific station details and configuration
 * @access  Private (Inspector must be assigned to station)
 * @param   id - Station ID (1-8)
 */
router.get('/:id', asyncHandler(async (req, res) => {
  const idParam = String(req.params.id).trim();
  // Minimal implementation for Station 1 to unblock Station 1 workflow UI
  // Map numeric IDs to logical configs (default to LINE_1 for now)
  const stationMap = {
    '1': { id: 1, name: 'Station 1 - Assembly & EL', type: 'ASSEMBLY_EL', lineNumber: 1 },
    '2': { id: 2, name: 'Station 2 - Framing', type: 'FRAMING', lineNumber: 1 },
    '3': { id: 3, name: 'Station 3 - Junction Box', type: 'JUNCTION_BOX', lineNumber: 1 },
    'STATION_1': { id: 1, name: 'Station 1 - Assembly & EL', type: 'ASSEMBLY_EL', lineNumber: 1 },
    'STATION_2': { id: 2, name: 'Station 2 - Framing', type: 'FRAMING', lineNumber: 1 },
    'STATION_3': { id: 3, name: 'Station 3 - Junction Box', type: 'JUNCTION_BOX', lineNumber: 1 }
  };

  const station = stationMap[idParam];
  if (!station) {
    return res.status(404).json({
      success: false,
      error: 'Station not found',
      code: 'STATION_NOT_FOUND',
      stationId: idParam
    });
  }

  const data = {
    id: station.id,
    name: station.name,
    type: station.type,
    lineNumber: station.lineNumber,
    isActive: true,
    currentPanel: null,
    workflowState: inMemoryWorkflows.get(String(station.id)) || {
      currentStep: 0,
      totalSteps: 0,
      steps: [],
      isCompleted: false,
      canProceed: true
    }
  };

  return res.status(200).json({ success: true, data });
}));

/**
 * @route   GET /api/v1/stations/:id/criteria
 * @desc    Get station-specific criteria configuration (with line-specific differences)
 * @access  Private (Inspector must be assigned to station)
 * @param   id - Station ID (1-4 logical types; map physical to logical as needed)
 * @query   line=LINE_1|LINE_2 (defaults to LINE_1)
 */
router.get('/:id/criteria', asyncHandler(async (req, res) => {
  const stationIdParam = String(req.params.id).trim();
  const line = (req.query.line === 'LINE_2') ? 'LINE_2' : 'LINE_1';

  // Map numeric/alias IDs to logical station keys
  const stationIdMap = {
    '1': 'STATION_1', 'assembly': 'STATION_1', 'ASSEMBLY_EL': 'STATION_1',
    '2': 'STATION_2', 'framing': 'STATION_2', 'FRAMING': 'STATION_2',
    '3': 'STATION_3', 'junction': 'STATION_3', 'JUNCTION_BOX': 'STATION_3',
    '4': 'STATION_4', 'performance': 'STATION_4', 'PERFORMANCE_FINAL': 'STATION_4'
  };

  const logicalId = stationIdMap[stationIdParam] || stationIdParam;

  try {
    const config = stationCriteriaConfigService.getStationConfig(logicalId, line);
    if (!config) {
      return res.status(404).json({
        success: false,
        error: 'Station configuration not found',
        code: 'STATION_CONFIG_NOT_FOUND',
        stationId: logicalId
      });
    }

    // Build notApplicable list from the opposite line's additions
    const oppositeLine = line === 'LINE_1' ? 'LINE_2' : 'LINE_1';
    const opposite = stationCriteriaConfigService.getStationConfig(logicalId, oppositeLine);
    const notApplicable = {
      pass: (opposite?.criteria?.pass || [])
        .filter(item => !(config.criteria.pass || []).some(c => c.id === item.id))
        .map(item => ({ id: item.id, label: item.label })),
      fail: (opposite?.criteria?.fail || [])
        .filter(item => !(config.criteria.fail || []).some(c => c.id === item.id))
        .map(item => ({ id: item.id, label: item.label }))
    };

    return res.status(200).json({
      success: true,
      data: {
        stationId: logicalId,
        line,
        name: config.name,
        description: config.description,
        criteria: config.criteria,
        notApplicable,
        qualityThresholds: config.qualityThresholds,
        requiresOperatorConfirmation: config.requiresOperatorConfirmation
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve station criteria',
      code: 'CRITERIA_FETCH_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/:id/scan
 * @desc    Process barcode scan at station
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 * @body    { barcode: string, timestamp?: string }
 */
router.post('/:id/scan', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  const { barcode } = req.body || {};
  if (!barcode) {
    return res.status(400).json({ success: false, error: 'Missing barcode', code: 'MISSING_BARCODE' });
  }

  // Minimal mocked panel info to unblock frontend
  const panelData = {
    id: barcode,
    barcode,
    panelType: '60-cell',
    powerRating: '300W',
    status: 'SCANNED',
    manufacturingOrder: 'MO-TEST-001',
    lineNumber: 1,
    stationNumber: Number(stationId) || 1,
    scannedAt: new Date().toISOString(),
    assignedTo: 'operator.test'
  };

  // Initialize workflow steps for this station if not present
  const logicalStationType = 'ASSEMBLY_EL';
  const steps = getDefaultStepsForType(logicalStationType) || [];
  const workflowState = {
    currentStep: 0,
    totalSteps: steps.length,
    steps: steps.map((s, idx) => ({ ...s, status: idx === 0 ? 'IN_PROGRESS' : 'PENDING' })),
    isCompleted: false,
    canProceed: true,
    nextAction: 'Begin inspection workflow'
  };
  inMemoryWorkflows.set(stationId, workflowState);

  return res.status(200).json({ success: true, data: panelData });
}));

/**
 * @route   POST /api/v1/stations/:id/inspect
 * @desc    Submit inspection results for a panel
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 * @body    { panelId: string, result: 'PASS'|'FAIL', criteria: object, notes?: string }
 */
router.post('/:id/inspect', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  const { panelId, result, criteria = {}, notes } = req.body || {};
  if (!panelId || !result) {
    return res.status(400).json({ success: false, error: 'Missing panelId or result', code: 'MISSING_FIELDS' });
  }

  // Progress in in-memory workflow state
  const state = inMemoryWorkflows.get(stationId);
  if (!state) {
    return res.status(409).json({ success: false, error: 'Workflow not initialized', code: 'WORKFLOW_NOT_INITIALIZED' });
  }

  // Mark current IN_PROGRESS as COMPLETED, move next to IN_PROGRESS
  const currentIdx = state.steps.findIndex(s => s.status === 'IN_PROGRESS');
  if (currentIdx >= 0) {
    state.steps[currentIdx].status = 'COMPLETED';
    if (currentIdx + 1 < state.steps.length) {
      state.steps[currentIdx + 1].status = 'IN_PROGRESS';
      state.currentStep = currentIdx + 1;
      state.isCompleted = false;
    } else {
      state.currentStep = state.steps.length - 1;
      state.isCompleted = true;
    }
  }

  const nextStep = state.steps.find(s => s.status === 'IN_PROGRESS') || null;
  inMemoryWorkflows.set(stationId, state);
  return res.status(200).json({ success: true, data: { success: true, nextStep, workflowState: state } });
}));

/**
 * @route   GET /api/v1/stations/:id/queue
 * @desc    Get current panel queue for station
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 * @query   ?limit=number&status=pending|in_progress
 */
router.get('/:id/queue', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  return res.status(200).json({
    success: true,
    data: {
      stationId,
      pending: [],
      inProgress: [],
      stats: { pendingCount: 0, inProgressCount: 0 }
    }
  });
}));

/**
 * @route   POST /api/v1/stations/:id/manual-entry
 * @desc    Manual panel entry when barcode scanning fails
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 * @body    { barcode: string, reason: string }
 */
router.post('/:id/manual-entry', asyncHandler(async (req, res) => {
  // TODO: Implement in Task 4 - Barcode Processing
  res.status(501).json({
    success: false,
    error: 'Manual entry not yet implemented',
    code: 'NOT_IMPLEMENTED',
    message: 'Manual barcode entry will be implemented in Task 4',
    stationId: req.params.id
  });
}));

/**
 * @route   POST /api/v1/stations/:id/route-panel
 * @desc    Route panel to next station or handle rework
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 * @body    { panelId: string, result: 'PASS'|'FAIL', inspectionData?: object }
 */
router.post('/:id/route-panel', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  const { panelId, result, inspectionData = {} } = req.body;

  if (!panelId || !result) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
      code: 'MISSING_FIELDS',
      required: ['panelId', 'result']
    });
  }

  if (!['PASS', 'FAIL'].includes(result)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid result value',
      code: 'INVALID_RESULT',
      validValues: ['PASS', 'FAIL']
    });
  }

  try {
    const routingResult = workflowRoutingService.routeToNextStation(
      panelId, 
      stationId, 
      result, 
      inspectionData
    );

    return res.status(200).json({
      success: true,
      data: routingResult
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to route panel',
      code: 'ROUTING_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/:id/queue
 * @desc    Get current panel queue for station
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 */
router.get('/:id/queue', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  
  try {
    const queueStatus = workflowRoutingService.getStationQueueStatus(stationId);
    
    return res.status(200).json({
      success: true,
      data: queueStatus
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get station queue',
      code: 'QUEUE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/:id/next-panel
 * @desc    Get next panel from station queue
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 */
router.post('/:id/next-panel', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  // Minimal mock: none available
  return res.status(404).json({ success: false, error: 'No panels in queue', code: 'QUEUE_EMPTY', stationId });
}));

/**
 * @route   GET /api/v1/stations/config/all
 * @desc    Get all station configurations
 * @access  Private (Inspector role)
 */
router.get('/config/all', asyncHandler(async (req, res) => {
  try {
    const stations = stationConfigService.getAllStations();
    
    return res.status(200).json({
      success: true,
      data: stations
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get station configurations',
      code: 'CONFIG_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/config/line/:line
 * @desc    Get station configurations by line
 * @access  Private (Inspector role)
 * @param   line - Line identifier (LINE_1 or LINE_2)
 */
router.get('/config/line/:line', asyncHandler(async (req, res) => {
  const line = req.params.line.toUpperCase();
  
  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }
  
  try {
    const stations = stationConfigService.getStationsByLine(line);
    
    return res.status(200).json({
      success: true,
      data: stations
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get stations by line',
      code: 'LINE_STATIONS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/config/type/:type
 * @desc    Get station configurations by type
 * @access  Private (Inspector role)
 * @param   type - Station type (ASSEMBLY_EL, FRAMING, JUNCTION_BOX, PERFORMANCE_FINAL)
 */
router.get('/config/type/:type', asyncHandler(async (req, res) => {
  const type = req.params.type.toUpperCase();
  
  if (!['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL'].includes(type)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid station type',
      code: 'INVALID_TYPE',
      validValues: ['ASSEMBLY_EL', 'FRAMING', 'JUNCTION_BOX', 'PERFORMANCE_FINAL']
    });
  }
  
  try {
    const stations = stationConfigService.getStationsByType(type);
    
    return res.status(200).json({
      success: true,
      data: stations
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get stations by type',
      code: 'TYPE_STATIONS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/config/:id/workflow
 * @desc    Get station workflow configuration
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 */
router.get('/config/:id/workflow', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  
  try {
    let workflowConfig;
    try {
      workflowConfig = stationConfigService.getStationWorkflowConfig(stationId);
    } catch (e) {
      // Provide minimal default for Station 1 logical id to unblock front-end
      if (stationId === '1' || stationId === 'STATION_1') {
        workflowConfig = {
          station: { id: 'STATION_1_LINE_1', line: 'LINE_1', stationType: 'ASSEMBLY_EL' },
          stationType: { id: 'ASSEMBLY_EL', name: 'Assembly & EL' },
          lineConfig: { additionalChecks: ['MIRROR_EXAMINATION'] },
          qualityChecks: ['EL_TEST', 'VISUAL_INSPECTION', 'DIMENSIONS', 'MIRROR_EXAMINATION'],
          equipment: ['EL_TESTER', 'ASSEMBLY_TOOLS', 'MEASUREMENT_DEVICES', 'MIRROR_TEST_DEVICE'],
          safetyRequirements: ['SAFETY_GLASSES', 'ANTI_STATIC_WRISTBAND'],
          processingTime: 8,
          maxConcurrentPanels: 1,
          requiresOperator: true
        };
      } else {
        throw e;
      }
    }
    
    return res.status(200).json({
      success: true,
      data: workflowConfig
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get station workflow configuration',
      code: 'WORKFLOW_CONFIG_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   PUT /api/v1/stations/:id/status
 * @desc    Update station status
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 * @body    { status: string, updateData?: object }
 */
router.put('/:id/status', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  const { status, updateData = {} } = req.body;
  
  if (!status) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: status',
      code: 'MISSING_STATUS'
    });
  }
  
  try {
    const updatedStation = stationConfigService.updateStationStatus(stationId, status, updateData);
    
    return res.status(200).json({
      success: true,
      data: updatedStation
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to update station status',
      code: 'STATUS_UPDATE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/:id/assign-panel
 * @desc    Assign panel to station
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 * @body    { panelId: string, operatorId: string }
 */
router.post('/:id/assign-panel', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  const { panelId, operatorId } = req.body;
  
  if (!panelId || !operatorId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
      code: 'MISSING_FIELDS',
      required: ['panelId', 'operatorId']
    });
  }
  
  try {
    const updatedStation = stationConfigService.assignPanelToStation(stationId, panelId, operatorId);
    
    return res.status(200).json({
      success: true,
      data: updatedStation
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to assign panel to station',
      code: 'PANEL_ASSIGNMENT_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/:id/release-panel
 * @desc    Release panel from station
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID
 * @body    { panelId: string }
 */
router.post('/:id/release-panel', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  const { panelId } = req.body;
  
  if (!panelId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: panelId',
      code: 'MISSING_PANEL_ID'
    });
  }
  
  try {
    const updatedStation = stationConfigService.releasePanelFromStation(stationId, panelId);
    
    return res.status(200).json({
      success: true,
      data: updatedStation
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to release panel from station',
      code: 'PANEL_RELEASE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/maintenance/required
 * @desc    Get stations requiring maintenance
 * @access  Private (Admin role)
 * @query   daysThreshold - Days since last maintenance (default: 30)
 */
router.get('/maintenance/required', asyncHandler(async (req, res) => {
  const daysThreshold = parseInt(req.query.daysThreshold) || 30;
  
  try {
    const stations = stationConfigService.getStationsRequiringMaintenance(daysThreshold);
    
    return res.status(200).json({
      success: true,
      data: {
        stations,
        daysThreshold,
        count: stations.length
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get stations requiring maintenance',
      code: 'MAINTENANCE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   PUT /api/v1/stations/:id/maintenance
 * @desc    Update maintenance record for station
 * @access  Private (Admin role)
 * @param   id - Station ID
 * @body    { maintenanceData: object }
 */
router.put('/:id/maintenance', asyncHandler(async (req, res) => {
  const stationId = String(req.params.id).trim();
  const { maintenanceData } = req.body;
  
  if (!maintenanceData) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: maintenanceData',
      code: 'MISSING_MAINTENANCE_DATA'
    });
  }
  
  try {
    const updatedStation = stationConfigService.updateMaintenanceRecord(stationId, maintenanceData);
    
    return res.status(200).json({
      success: true,
      data: updatedStation
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to update maintenance record',
      code: 'MAINTENANCE_UPDATE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/events
 * @desc    Server-Sent Events stream for station and workflow updates
 * @access  Private (All roles)
 */
router.get('/events', asyncHandler(async (req, res) => {
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Heartbeat to keep connection alive
  const heartbeat = setInterval(() => sendEvent('heartbeat', { timestamp: new Date().toISOString() }), 25000);

  // Event handlers
  const onStationStatusChanged = (payload) => sendEvent('stationStatusChanged', payload);
  const onPanelAssigned = (payload) => sendEvent('panelAssigned', payload);
  const onPanelReleased = (payload) => sendEvent('panelReleased', payload);
  const onMaintenanceUpdated = (payload) => sendEvent('maintenanceUpdated', payload);

  const onWorkflowInitialized = (payload) => sendEvent('workflowInitialized', payload);
  const onPanelRouted = (payload) => sendEvent('panelRouted', payload);
  const onPanelReworked = (payload) => sendEvent('panelReworked', payload);
  const onWorkflowCompleted = (payload) => sendEvent('workflowCompleted', payload);

  // Subscribe to events
  stationConfigService.on('stationStatusChanged', onStationStatusChanged);
  stationConfigService.on('panelAssigned', onPanelAssigned);
  stationConfigService.on('panelReleased', onPanelReleased);
  stationConfigService.on('maintenanceUpdated', onMaintenanceUpdated);

  // workflowRoutingService emits
  workflowRoutingService.on('workflowInitialized', onWorkflowInitialized);
  workflowRoutingService.on('panelRouted', onPanelRouted);
  workflowRoutingService.on('panelReworked', onPanelReworked);
  workflowRoutingService.on('workflowCompleted', onWorkflowCompleted);

  // Initial payload: current status snapshot
  try {
    const stations = stationConfigService.getAllStations();
    sendEvent('snapshot', { stations, timestamp: new Date().toISOString() });
  } catch (e) {
    // ignore snapshot errors
  }

  // Cleanup on client disconnect
  req.on('close', () => {
    clearInterval(heartbeat);
    stationConfigService.off('stationStatusChanged', onStationStatusChanged);
    stationConfigService.off('panelAssigned', onPanelAssigned);
    stationConfigService.off('panelReleased', onPanelReleased);
    stationConfigService.off('maintenanceUpdated', onMaintenanceUpdated);

    workflowRoutingService.off('workflowInitialized', onWorkflowInitialized);
    workflowRoutingService.off('panelRouted', onPanelRouted);
    workflowRoutingService.off('panelReworked', onPanelReworked);
    workflowRoutingService.off('workflowCompleted', onWorkflowCompleted);

    res.end();
  });
}));

/**
 * @route   POST /api/v1/stations/workflow/create
 * @desc    Create new panel workflow
 * @access  Private (Inspector role)
 * @body    { panelId: string, barcode: string, panelType: string, operatorId: string, metadata?: object }
 */
router.post('/workflow/create', asyncHandler(async (req, res) => {
  const { panelId, barcode, panelType, operatorId, metadata = {} } = req.body;

  if (!panelId || !barcode || !panelType || !operatorId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields',
      code: 'MISSING_FIELDS',
      required: ['panelId', 'barcode', 'panelType', 'operatorId']
    });
  }

  try {
    const workflow = panelWorkflowEngine.createPanelWorkflow(
      panelId, 
      barcode, 
      panelType, 
      operatorId, 
      metadata
    );

    return res.status(201).json({
      success: true,
      data: workflow
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to create panel workflow',
      code: 'WORKFLOW_CREATE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/workflow/:panelId/process
 * @desc    Process panel at station
 * @access  Private (Inspector role, assigned to station)
 * @param   panelId - Panel identifier
 * @body    { stationId: string, inspectionData: object }
 */
router.post('/workflow/:panelId/process', asyncHandler(async (req, res) => {
  const panelId = req.params.panelId;
  const { stationId, inspectionData = {} } = req.body;

  if (!stationId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: stationId',
      code: 'MISSING_STATION_ID'
    });
  }

  try {
    const result = panelWorkflowEngine.processPanelAtStation(panelId, stationId, inspectionData);

    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to process panel at station',
      code: 'PANEL_PROCESS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/workflow/:panelId
 * @desc    Get panel workflow state
 * @access  Private (Inspector role)
 * @param   panelId - Panel identifier
 */
router.get('/workflow/:panelId', asyncHandler(async (req, res) => {
  const panelId = req.params.panelId;

  try {
    const workflow = panelWorkflowEngine.getWorkflowState(panelId);
    
    if (!workflow) {
      return res.status(404).json({
        success: false,
        error: 'Panel workflow not found',
        code: 'WORKFLOW_NOT_FOUND'
      });
    }

    return res.status(200).json({
      success: true,
      data: workflow
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get panel workflow',
      code: 'WORKFLOW_GET_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/workflow/:panelId/history
 * @desc    Get panel workflow history
 * @access  Private (Inspector role)
 * @param   panelId - Panel identifier
 */
router.get('/workflow/:panelId/history', asyncHandler(async (req, res) => {
  const panelId = req.params.panelId;

  try {
    const history = panelWorkflowEngine.getWorkflowHistory(panelId);

    return res.status(200).json({
      success: true,
      data: history
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get panel workflow history',
      code: 'WORKFLOW_HISTORY_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/workflow/:stationType/steps
 * @desc    Get workflow steps for a given station type
 * @access  Private (Inspector role)
 * @param   stationType - e.g., ASSEMBLY_EL, FRAMING, etc.
 */
router.get('/workflow/:stationType/steps', asyncHandler(async (req, res) => {
  const type = String(req.params.stationType).toUpperCase();

  // Workflow steps for all station types
  const defaultStepsByType = {
    'ASSEMBLY_EL': [
      { id: 1001, name: 'Glass Placement', description: 'Place glass smooth side down and confirm alignment', status: 'PENDING', isRequired: true },
      { id: 1002, name: 'Barcode Application', description: 'Apply barcode and verify readability', status: 'PENDING', isRequired: true },
      { id: 1003, name: 'Initial Visual Inspection', description: 'Check solder joints, spacing, polarity, nubs, insulation', status: 'PENDING', isRequired: true }
    ],
    'FRAMING': [
      { id: 2001, name: 'Panel Trimming', description: 'Trim panel edges to exact specifications', status: 'PENDING', isRequired: true },
      { id: 2002, name: 'Panel Cleaning', description: 'Clean panel surfaces thoroughly', status: 'PENDING', isRequired: true },
      { id: 2003, name: 'Barcode Verification', description: 'Verify barcode readability and positioning', status: 'PENDING', isRequired: true },
      { id: 2004, name: 'Visual Inspection', description: 'Check for visible flaws and defects', status: 'PENDING', isRequired: true },
      { id: 2005, name: 'Frame Assembly', description: 'Assemble frame components securely', status: 'PENDING', isRequired: true },
      { id: 2006, name: 'Quality Validation', description: 'Final quality check and validation', status: 'PENDING', isRequired: true }
    ],
    'JUNCTION_BOX': [
      { id: 3001, name: 'Potting Gel Application', description: 'Apply potting gel to junction box area with correct coverage and thickness', status: 'PENDING', isRequired: true },
      { id: 3002, name: 'Junction Box Soldering', description: 'Solder junction box connections with good joint integrity', status: 'PENDING', isRequired: true },
      { id: 3003, name: 'Junction Box Capping', description: 'Secure junction box with proper cap and sealing', status: 'PENDING', isRequired: true },
      { id: 3004, name: 'EL Testing', description: 'Perform electroluminescence testing with no defects detected', status: 'PENDING', isRequired: true },
      { id: 3005, name: 'Barcode Verification', description: 'Verify barcode readability and positioning', status: 'PENDING', isRequired: true },
      { id: 3006, name: 'EVA and Backsheet Alignment', description: 'Check EVA and backsheet alignment within tolerance', status: 'PENDING', isRequired: true }
    ]
  };

  const steps = defaultStepsByType[type];
  if (!steps) {
    return res.status(404).json({
      success: false,
      error: 'Workflow steps not found for station type',
      code: 'WORKFLOW_STEPS_NOT_FOUND',
      stationType: type
    });
  }

  return res.status(200).json({ success: true, data: steps });
}));

/**
 * @route   GET /api/v1/stations/workflow/steps/:stepId/criteria
 * @desc    Get criteria for a specific workflow step
 * @access  Private (Inspector role)
 * @param   stepId - Numeric step ID
 */
router.get('/workflow/steps/:stepId/criteria', asyncHandler(async (req, res) => {
  const stepId = parseInt(String(req.params.stepId));
  const line = (req.query.line === 'LINE_2') ? 'LINE_2' : 'LINE_1';
  if (Number.isNaN(stepId)) {
    return res.status(400).json({ success: false, error: 'Invalid stepId', code: 'INVALID_STEP_ID' });
  }

  let criteria = [];
  if (stepId === 1001) {
    criteria = [
      { id: 'glass_orientation', name: 'Glass Orientation', type: 'VISUAL', description: 'Smooth side down', isRequired: true, passCondition: 'Confirmed smooth side down' },
      { id: 'glass_alignment', name: 'Glass Alignment', type: 'VISUAL', description: 'Aligned with frame guides', isRequired: true, passCondition: 'Within guide boundaries' },
      { id: 'surface_clean', name: 'Surface Cleanliness', type: 'VISUAL', description: 'No debris/bubbles', isRequired: false, passCondition: 'Clean surface' }
    ];
  } else if (stepId === 1002) {
    criteria = [
      { id: 'barcode_applied', name: 'Barcode Applied', type: 'FUNCTIONAL', description: 'Barcode label properly applied', isRequired: true, passCondition: 'Firm adhesion' },
      { id: 'barcode_scannable', name: 'Barcode Scannable', type: 'FUNCTIONAL', description: 'Scanner reads barcode', isRequired: true, passCondition: 'Scans successfully' }
    ];
  } else if (stepId === 1003) {
    criteria = [
      { id: 'solder_joints', name: 'Solder Joints', type: 'VISUAL', description: 'Good solder joints', isRequired: true, passCondition: 'No cracks/bridges' },
      { id: 'string_spacing', name: 'String Spacing', type: 'MEASUREMENT', description: 'Correct spacing', isRequired: true, passCondition: 'Within tolerance' },
      { id: 'polarity', name: 'Polarity', type: 'FUNCTIONAL', description: 'Correct polarity', isRequired: true, passCondition: 'Verified' },
      { id: 'nubs_trimmed', name: 'Nubs Trimmed', type: 'VISUAL', description: 'No sharp nubs', isRequired: false, passCondition: 'Trimmed flush' },
      { id: 'insulation', name: 'Insulation', type: 'VISUAL', description: 'Insulation intact', isRequired: true, passCondition: 'No damage' }
    ];
    if (line === 'LINE_1') {
      criteria.push({ id: 'mirror_examination', name: 'Mirror Examination', type: 'VISUAL', description: 'Mirror examination on Line 1', isRequired: false, passCondition: 'No issues detected' });
    }
  } else if (stepId === 2001) {
    // Station 2 - Panel Trimming
    criteria = [
      { id: 'panel_trimmed', name: 'Panel Trimmed', type: 'VISUAL', description: 'Panel edges trimmed to specifications', isRequired: true, passCondition: 'Within tolerance limits' },
      { id: 'trim_quality', name: 'Trim Quality', type: 'VISUAL', description: 'Clean, smooth trim edges', isRequired: true, passCondition: 'No burrs or rough edges' },
      { id: 'dimension_check', name: 'Dimension Check', type: 'MEASUREMENT', description: 'Dimensions within specification', isRequired: true, passCondition: 'Within +/- 2mm tolerance' }
    ];
  } else if (stepId === 2002) {
    // Station 2 - Panel Cleaning
    criteria = [
      { id: 'panel_cleaned', name: 'Panel Cleaned', type: 'VISUAL', description: 'Panel surfaces thoroughly cleaned', isRequired: true, passCondition: 'No debris or contaminants' },
      { id: 'cleaning_quality', name: 'Cleaning Quality', type: 'VISUAL', description: 'Consistent cleaning across all surfaces', isRequired: true, passCondition: 'Uniform cleanliness' },
      { id: 'drying_complete', name: 'Drying Complete', type: 'VISUAL', description: 'Panel completely dry', isRequired: true, passCondition: 'No moisture present' }
    ];
  } else if (stepId === 2003) {
    // Station 2 - Barcode Verification
    criteria = [
      { id: 'barcode_verified', name: 'Barcode Verified', type: 'FUNCTIONAL', description: 'Barcode readability confirmed', isRequired: true, passCondition: 'Scans successfully' },
      { id: 'barcode_position', name: 'Barcode Position', type: 'VISUAL', description: 'Barcode properly positioned', isRequired: true, passCondition: 'Within placement guidelines' },
      { id: 'barcode_condition', name: 'Barcode Condition', type: 'VISUAL', description: 'Barcode undamaged', isRequired: true, passCondition: 'No tears or fading' }
    ];
  } else if (stepId === 2004) {
    // Station 2 - Visual Inspection
    criteria = [
      { id: 'no_visible_flaws', name: 'No Visible Flaws', type: 'VISUAL', description: 'No visible defects or flaws', isRequired: true, passCondition: 'Clean, defect-free appearance' },
      { id: 'surface_integrity', name: 'Surface Integrity', type: 'VISUAL', description: 'Surface integrity maintained', isRequired: true, passCondition: 'No scratches or damage' },
      { id: 'overall_quality', name: 'Overall Quality', type: 'VISUAL', description: 'Overall visual quality acceptable', isRequired: true, passCondition: 'Meets quality standards' }
    ];
  } else if (stepId === 2005) {
    // Station 2 - Frame Assembly
    criteria = [
      { id: 'frame_properly_assembled', name: 'Frame Properly Assembled', type: 'VISUAL', description: 'Frame components correctly assembled', isRequired: true, passCondition: 'All components in place' },
      { id: 'no_frame_damage', name: 'No Frame Damage', type: 'VISUAL', description: 'No frame damage detected', isRequired: true, passCondition: 'Frame intact and undamaged' },
      { id: 'corner_joints_secure', name: 'Corner Joints Secure', type: 'VISUAL', description: 'Corner joints properly secured', isRequired: true, passCondition: 'Joints tight and secure' },
      { id: 'frame_alignment_correct', name: 'Frame Alignment Correct', type: 'MEASUREMENT', description: 'Frame alignment within tolerance', isRequired: true, passCondition: 'Within 2mm tolerance' }
    ];
    if (line === 'LINE_1') {
      criteria.push({ id: 'mirror_examination_passed', name: 'Mirror Examination Passed', type: 'VISUAL', description: 'Mirror examination passed for Line 1', isRequired: true, passCondition: 'No issues detected' });
    } else if (line === 'LINE_2') {
      criteria.push({ id: 'large_panel_handling_verified', name: 'Large Panel Handling Verified', type: 'VISUAL', description: 'Large panel handling verified for Line 2', isRequired: true, passCondition: 'Handling procedures followed' });
    }
  } else if (stepId === 2006) {
    // Station 2 - Quality Validation
    criteria = [
      { id: 'final_quality_check', name: 'Final Quality Check', type: 'VISUAL', description: 'Final quality validation completed', isRequired: true, passCondition: 'Meets all quality standards' },
      { id: 'documentation_complete', name: 'Documentation Complete', type: 'ADMINISTRATIVE', description: 'All documentation completed', isRequired: true, passCondition: 'All forms filled correctly' },
      { id: 'ready_for_next_station', name: 'Ready for Next Station', type: 'ADMINISTRATIVE', description: 'Panel ready for next station', isRequired: true, passCondition: 'All criteria met' }
    ];
  } else {
    return res.status(404).json({ success: false, error: 'Criteria not found for step', code: 'CRITERIA_NOT_FOUND', stepId });
  }

  return res.status(200).json({ success: true, data: criteria });
}));

/**
 * @route   GET /api/v1/stations/workflow/active
 * @desc    Get all active workflows
 * @access  Private (Inspector role)
 */
router.get('/workflow/active', asyncHandler(async (req, res) => {
  try {
    let workflows = [];
    try {
      workflows = panelWorkflowEngine.getAllActiveWorkflows();
    } catch (e) {
      workflows = [];
    }

    return res.status(200).json({
      success: true,
      data: workflows
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get active workflows',
      code: 'ACTIVE_WORKFLOWS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/workflow/stats
 * @desc    Get workflow completion statistics
 * @access  Private (Admin role)
 */
router.get('/workflow/stats', asyncHandler(async (req, res) => {
  try {
    const stats = panelWorkflowEngine.getCompletionStats();

    return res.status(200).json({
      success: true,
      data: stats
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get workflow statistics',
      code: 'WORKFLOW_STATS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/:id/validate-criteria
 * @desc    Validate station-specific criteria
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID (STATION_1, STATION_2, etc.)
 * @body    { line: string, criteriaData: object }
 */
router.post('/:id/validate-criteria', asyncHandler(async (req, res) => {
  const stationId = req.params.id.toUpperCase();
  const { line, criteriaData = {} } = req.body;

  if (!line) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: line',
      code: 'MISSING_LINE'
    });
  }

  if (!criteriaData || Object.keys(criteriaData).length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: criteriaData',
      code: 'MISSING_CRITERIA_DATA'
    });
  }

  try {
    const validationResult = stationCriteriaValidationEngine.validateStationCriteria(
      stationId,
      line,
      criteriaData
    );

    return res.status(200).json({
      success: true,
      data: validationResult
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to validate criteria',
      code: 'CRITERIA_VALIDATION_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/:id/criteria-config
 * @desc    Get station criteria configuration
 * @access  Private (Inspector role, assigned to station)
 * @param   id - Station ID (STATION_1, STATION_2, etc.)
 * @query   line - Line identifier (LINE_1 or LINE_2)
 */
router.get('/:id/criteria-config', asyncHandler(async (req, res) => {
  const stationId = req.params.id.toUpperCase();
  const line = req.query.line?.toUpperCase() || 'LINE_1';

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const config = stationCriteriaValidationEngine.getStationCriteriaConfig(stationId, line);

    return res.status(200).json({
      success: true,
      data: config
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get station criteria configuration',
      code: 'CRITERIA_CONFIG_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/criteria-configs
 * @desc    Get all station criteria configurations
 * @access  Private (Inspector role)
 */
router.get('/criteria-configs', asyncHandler(async (req, res) => {
  try {
    const configs = stationCriteriaValidationEngine.getAllStationCriteriaConfigs();

    return res.status(200).json({
      success: true,
      data: configs
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get station criteria configurations',
      code: 'CRITERIA_CONFIGS_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/validate-batch
 * @desc    Validate multiple criteria at once
 * @access  Private (Inspector role)
 * @body    { validationRequests: array }
 */
router.post('/validate-batch', asyncHandler(async (req, res) => {
  const { validationRequests = [] } = req.body;

  if (!Array.isArray(validationRequests) || validationRequests.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Missing or invalid validationRequests array',
      code: 'MISSING_VALIDATION_REQUESTS'
    });
  }

  try {
    const results = stationCriteriaValidationEngine.validateBatchCriteria(validationRequests);
    const statistics = stationCriteriaValidationEngine.getValidationStatistics(results);

    return res.status(200).json({
      success: true,
      data: {
        results,
        statistics
      }
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to validate batch criteria',
      code: 'BATCH_VALIDATION_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

export default router;
