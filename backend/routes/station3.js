/**
 * Station 3 - Junction Box API Routes
 * Handles Station 3 specific workflow operations, criteria validation, and offline data management
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import stationCriteriaValidationEngine from '../services/stationCriteriaValidation.js';
import offlineOperationsService from '../services/offlineOperationsService.js';
import syncEngineService from '../services/syncEngineService.js';
import station3Service from '../services/station3Service.js';

const router = express.Router();

/**
 * @route   GET /api/v1/stations/3
 * @desc    Get Station 3 configuration and current status
 * @access  Private (Inspector role, assigned to Station 3)
 */
router.get('/', asyncHandler(async (req, res) => {
  try {
    const lineNumber = req.query.line === '2' ? 2 : 1;
    const lineId = lineNumber === 2 ? 'LINE_2' : 'LINE_1';
    const criteriaConfig = stationCriteriaValidationEngine.getStationCriteriaConfig('STATION_3', lineId);

    const stationConfig = {
      id: 3,
      name: 'Station 3 - Junction Box',
      type: 'JUNCTION_BOX',
      lineNumber,
      status: 'active',
      workflowSteps: [
        {
          id: 3001,
          name: 'Potting Gel Application',
          description: 'Apply potting gel to junction box area with correct coverage and thickness',
          duration: '3-5 minutes',
          tools: ['Potting gel applicator', 'Measuring equipment'],
          status: 'pending'
        },
        {
          id: 3002,
          name: 'Junction Box Soldering',
          description: 'Solder junction box connections with good joint integrity',
          duration: '5-7 minutes',
          tools: ['Soldering equipment', 'Temperature control'],
          status: 'pending'
        },
        {
          id: 3003,
          name: 'Junction Box Capping',
          description: 'Secure junction box with proper cap and sealing',
          duration: '2-3 minutes',
          tools: ['Capping tools', 'Sealant'],
          status: 'pending'
        },
        {
          id: 3004,
          name: 'EL Testing',
          description: 'Perform electroluminescence testing with no defects detected',
          duration: '2-4 minutes',
          tools: ['EL test equipment'],
          status: 'pending'
        },
        {
          id: 3005,
          name: 'Barcode Verification',
          description: 'Verify barcode readability and positioning',
          duration: '30 seconds',
          tools: ['Barcode scanner'],
          status: 'pending'
        },
        {
          id: 3006,
          name: 'EVA and Backsheet Alignment',
          description: 'Check EVA and backsheet alignment within tolerance',
          duration: '1-2 minutes',
          tools: ['Measuring tools', 'Visual inspection'],
          status: 'pending'
        }
      ],
      criteria: criteriaConfig.allCriteria,
      capabilities: {
        offlineMode: true,
        syncEnabled: true,
        batchOperations: true,
        dataExport: true
      }
    };

    return res.status(200).json({
      success: true,
      data: stationConfig
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get Station 3 configuration',
      code: 'STATION3_CONFIG_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/3/scan
 * @desc    Process barcode scan at Station 3
 * @access  Private (Inspector role, assigned to Station 3)
 * @body    { barcode: string, line?: number }
 */
router.post('/scan', asyncHandler(async (req, res) => {
  const { barcode, line = 1 } = req.body;

  if (!barcode) {
    return res.status(400).json({
      success: false,
      error: 'Barcode is required',
      code: 'MISSING_BARCODE'
    });
  }

  // Validate barcode format (supports M modifier)
  const barcodePattern = /^CRS\d{2}[WB][TWB](36|40|60|72|144)(M)?[A-Z0-9]{4,6}$/;
  if (!barcodePattern.test(barcode)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid barcode format. Expected CRSYYFBPP[M]##### format (YY=year, PP=panel type, [M]=optional modifier, #####=4-6 alphanumeric sequence)',
      code: 'INVALID_BARCODE_FORMAT'
    });
  }

  try {
    // Use Station 3 service to process barcode scan
    const result = await station3Service.processBarcodeScan(
      barcode, 
      req.user?.id || 'system', 
      line
    );

    return res.status(200).json({
      success: true,
      data: {
        panel: result.panel,
        workflow: result.workflow,
        barcodeInfo: result.barcodeInfo,
        message: 'Panel scanned and ready for Station 3 processing'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to process barcode scan',
      code: 'STATION3_SCAN_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/3/operations
 * @desc    Record Station 3 operation (potting gel, soldering, capping, etc.)
 * @access  Private (Inspector role, assigned to Station 3)
 * @body    { panelId: number, operationType: string, result: string, data?: object, operatorId?: string }
 */
router.post('/operations', asyncHandler(async (req, res) => {
  const { panelId, operationType, result, data, operatorId } = req.body;

  // Validate required fields
  if (!panelId || !operationType || !result) {
    return res.status(400).json({
      success: false,
      error: 'panelId, operationType, and result are required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }

  // Validate operation type
  const validOperationTypes = [
    'potting_gel', 'soldering', 'capping', 'el_test', 'barcode_check', 'alignment'
  ];
  
  if (!validOperationTypes.includes(operationType)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid operation type',
      code: 'INVALID_OPERATION_TYPE',
      validTypes: validOperationTypes
    });
  }

  // Validate result
  if (!['pass', 'fail', 'pending'].includes(result)) {
    return res.status(400).json({
      success: false,
      error: 'Result must be pass, fail, or pending',
      code: 'INVALID_RESULT'
    });
  }

  try {
    // Use Station 3 service to record operation
    const result = await station3Service.recordOperation(
      panelId,
      operationType,
      result,
      data,
      operatorId || req.user?.id || 'system'
    );

    return res.status(201).json({
      success: true,
      data: {
        operationId: result.operationId,
        panelId: result.panelId,
        operationType: result.operationType,
        result: result.result,
        nextStep: result.nextStep,
        statistics: result.statistics,
        message: `Station 3 ${operationType} operation recorded successfully`
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to record Station 3 operation',
      code: 'STATION3_OPERATION_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/3/inspect
 * @desc    Submit complete Station 3 inspection with all criteria
 * @access  Private (Inspector role, assigned to Station 3)
 * @body    { panelId: number, criteria: object, result: string, notes?: string }
 */
router.post('/inspect', asyncHandler(async (req, res) => {
  const { panelId, criteria, result, notes } = req.body;

  // Validate required fields
  if (!panelId || !criteria || !result) {
    return res.status(400).json({
      success: false,
      error: 'panelId, criteria, and result are required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }

  // Validate result
  if (!['pass', 'fail'].includes(result)) {
    return res.status(400).json({
      success: false,
      error: 'Result must be pass or fail',
      code: 'INVALID_RESULT'
    });
  }

  try {
    // Use Station 3 service to submit inspection
    const result = await station3Service.submitInspection(
      panelId,
      criteria,
      result,
      notes,
      req.user?.id || 'system',
      req.query.line === '2' ? 2 : 1
    );

    return res.status(201).json({
      success: true,
      data: {
        inspectionId: result.inspectionId,
        panelId: result.panelId,
        result: result.result,
        validationScore: result.validationScore,
        nextStation: result.nextStation,
        syncTriggered: result.syncTriggered,
        qualityMetrics: result.qualityMetrics,
        message: `Station 3 inspection completed with result: ${result.result.toUpperCase()}`
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to submit Station 3 inspection',
      code: 'STATION3_INSPECTION_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/3/operations/:panelId
 * @desc    Get all operations for a specific panel at Station 3
 * @access  Private (Inspector role, assigned to Station 3)
 * @param   panelId - Panel ID
 */
router.get('/operations/:panelId', asyncHandler(async (req, res) => {
  const { panelId } = req.params;

  try {
    // This would typically query the offline database
    // For now, return a placeholder response
    const operations = {
      panelId: parseInt(panelId),
      operations: [
        {
          id: 1,
          operationType: 'potting_gel',
          result: 'pass',
          timestamp: new Date().toISOString(),
          operatorId: 'system'
        }
      ],
      totalOperations: 1,
      completedSteps: 1,
      totalSteps: 6,
      progress: 16.67
    };

    return res.status(200).json({
      success: true,
      data: operations
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get panel operations',
      code: 'STATION3_GET_OPERATIONS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/3/queue
 * @desc    Get current panel queue for Station 3
 * @access  Private (Inspector role, assigned to Station 3)
 * @query   ?status=pending|in_progress|completed&limit=number
 */
router.get('/queue', asyncHandler(async (req, res) => {
  const { status = 'pending', limit = 10 } = req.query;

  try {
    // This would typically query the offline database for pending panels
    // For now, return a placeholder response
    const queue = {
      stationId: 3,
      status: status,
      panels: [
        {
          id: 1,
          barcode: 'CRS25WB14400001',
          panelType: '144',
          status: 'at_station_3',
          arrivedAt: new Date().toISOString(),
          estimatedCompletion: new Date(Date.now() + 20 * 60 * 1000).toISOString() // 20 minutes
        }
      ],
      totalCount: 1,
      averageProcessingTime: '18 minutes'
    };

    return res.status(200).json({
      success: true,
      data: queue
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get Station 3 queue',
      code: 'STATION3_QUEUE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/3/statistics
 * @desc    Get Station 3 performance statistics
 * @access  Private (Supervisor role)
 * @query   ?period=today|week|month&line=1|2
 */
router.get('/statistics', asyncHandler(async (req, res) => {
  const { period = 'today', line = 1 } = req.query;

  try {
    // Use Station 3 service to get performance statistics
    const statistics = station3Service.getPerformanceStatistics(period, parseInt(line));
    const offlineStats = await offlineOperationsService.getOfflineStatistics();

    // Combine service statistics with offline stats
    const combinedStatistics = {
      ...statistics,
      offlineStats: {
        pendingSync: offlineStats.pendingSync,
        syncQueueHealth: offlineStats.syncQueueHealth,
        lastSyncAttempt: offlineStats.lastSyncAttempt
      }
    };

    return res.status(200).json({
      success: true,
      data: combinedStatistics
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get Station 3 statistics',
      code: 'STATION3_STATISTICS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/stations/3/batch-operations
 * @desc    Perform batch operations for multiple panels
 * @access  Private (Inspector role, assigned to Station 3)
 * @body    { operations: Array<{panelId: number, operationType: string, result: string, data?: object}> }
 */
router.post('/batch-operations', asyncHandler(async (req, res) => {
  const { operations } = req.body;

  if (!operations || !Array.isArray(operations)) {
    return res.status(400).json({
      success: false,
      error: 'Operations array is required',
      code: 'MISSING_OPERATIONS'
    });
  }

  try {
    // Convert to batch format for offline operations service
    const batchOperations = operations.map(op => ({
      type: 'station3Operation',
      data: {
        panel_id: op.panelId,
        operation_type: op.operationType,
        result: op.result,
        operation_data: op.data || {},
        operator_id: req.user?.id || 'system'
      }
    }));

    const result = await offlineOperationsService.batchCreate(batchOperations);

    return res.status(200).json({
      success: true,
      data: {
        processed: operations.length,
        successful: result.successCount,
        failed: result.failureCount,
        results: result.results,
        message: `Batch operations completed: ${result.successCount} successful, ${result.failureCount} failed`
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to perform batch operations',
      code: 'STATION3_BATCH_OPERATIONS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/stations/3/sync-status
 * @desc    Get Station 3 sync status and pending operations
 * @access  Private (All roles)
 */
router.get('/sync-status', asyncHandler(async (req, res) => {
  try {
    const syncStatus = syncEngineService.getSyncStatus();
    const pendingOps = await offlineOperationsService.getPendingSyncOperations();
    
    const station3SyncStatus = {
      isOnline: syncStatus.networkMonitor.isOnline,
      isSyncing: syncStatus.isSyncing,
      pendingOperations: {
        total: pendingOps.totalPending,
        station3Operations: pendingOps.station3Operations.length,
        panels: pendingOps.panels.length,
        inspections: pendingOps.inspections?.length || 0
      },
      lastSync: syncStatus.syncStats.lastSyncTime,
      syncStats: {
        totalSyncs: syncStatus.syncStats.totalSyncs,
        successfulSyncs: syncStatus.syncStats.successfulSyncs,
        failedSyncs: syncStatus.syncStats.failedSyncs
      },
      networkQuality: syncStatus.networkMonitor.connectionQuality
    };

    return res.status(200).json({
      success: true,
      data: station3SyncStatus
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get Station 3 sync status',
      code: 'STATION3_SYNC_STATUS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * Helper function to determine next step based on operation type and result
 */
function getNextStep(operationType, result) {
  const stepMap = {
    'potting_gel': 3002,
    'soldering': 3003,
    'capping': 3004,
    'el_test': 3005,
    'barcode_check': 3006,
    'alignment': null // Last step
  };

  if (result === 'fail') {
    return { action: 'rework', step: 'rework_required' };
  }

  const nextStepId = stepMap[operationType];
  if (nextStepId) {
    return { action: 'continue', step: nextStepId };
  } else {
    return { action: 'complete', step: 'station_3_complete' };
  }
}

export default router;
