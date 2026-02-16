/**
 * Offline Storage API Routes
 * Handles offline data operations for Station 3 and other offline scenarios
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import offlineStorageService from '../services/offlineStorageService.js';
import offlineOperationsService from '../services/offlineOperationsService.js';

const router = express.Router();

/**
 * @route   GET /api/v1/offline/health
 * @desc    Check offline storage service health
 * @access  Private (All roles)
 */
router.get('/health', asyncHandler(async (req, res) => {
  try {
    const health = await offlineOperationsService.healthCheck();
    
    return res.status(200).json({
      success: true,
      data: health
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Health check failed',
      code: 'OFFLINE_HEALTH_CHECK_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/offline/statistics
 * @desc    Get offline storage statistics
 * @access  Private (All roles)
 */
router.get('/statistics', asyncHandler(async (req, res) => {
  try {
    const stats = await offlineOperationsService.getOfflineStatistics();
    
    return res.status(200).json({
      success: true,
      data: stats
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get statistics',
      code: 'OFFLINE_STATS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/offline/integrity-check
 * @desc    Perform data integrity check
 * @access  Private (Admin role)
 */
router.get('/integrity-check', asyncHandler(async (req, res) => {
  try {
    const integrity = await offlineOperationsService.performDataIntegrityCheck();
    
    return res.status(200).json({
      success: true,
      data: integrity
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to perform integrity check',
      code: 'OFFLINE_INTEGRITY_CHECK_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/offline/batch-operations
 * @desc    Perform batch operations offline
 * @access  Private (Inspector role)
 * @body    { operations: Array<{type: string, data: object}> }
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
    const result = await offlineOperationsService.batchCreate(operations);
    
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to perform batch operations',
      code: 'OFFLINE_BATCH_OPERATIONS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/offline/panels
 * @desc    Store panel data offline
 * @access  Private (Inspector role)
 * @body    Panel data object
 */
router.post('/panels', asyncHandler(async (req, res) => {
  const panelData = req.body;

  // Validate required fields
  if (!panelData.barcode) {
    return res.status(400).json({
      success: false,
      error: 'Barcode is required',
      code: 'MISSING_BARCODE'
    });
  }

  try {
    const panelId = await offlineStorageService.storePanel(panelData);
    
    return res.status(201).json({
      success: true,
      data: {
        id: panelId,
        barcode: panelData.barcode,
        status: 'stored_offline',
        message: 'Panel data stored offline successfully'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to store panel offline',
      code: 'OFFLINE_STORE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/offline/station3/operations
 * @desc    Store Station 3 operation data offline
 * @access  Private (Inspector role)
 * @body    Station 3 operation data
 */
router.post('/station3/operations', asyncHandler(async (req, res) => {
  const operationData = req.body;

  // Validate required fields
  if (!operationData.panel_id || !operationData.operation_type || !operationData.result) {
    return res.status(400).json({
      success: false,
      error: 'panel_id, operation_type, and result are required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }

  // Validate operation type
  const validOperationTypes = [
    'potting_gel', 'soldering', 'capping', 'el_test', 'barcode_check', 'alignment'
  ];
  
  if (!validOperationTypes.includes(operationData.operation_type)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid operation type',
      code: 'INVALID_OPERATION_TYPE',
      validTypes: validOperationTypes
    });
  }

  try {
    const operationId = await offlineStorageService.storeStation3Operation(operationData);
    
    return res.status(201).json({
      success: true,
      data: {
        id: operationId,
        panel_id: operationData.panel_id,
        operation_type: operationData.operation_type,
        status: 'stored_offline',
        message: 'Station 3 operation stored offline successfully'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to store Station 3 operation offline',
      code: 'OFFLINE_STATION3_STORE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/offline/inspections
 * @desc    Store inspection data offline
 * @access  Private (Inspector role)
 * @body    Inspection data object
 */
router.post('/inspections', asyncHandler(async (req, res) => {
  const inspectionData = req.body;

  // Validate required fields
  if (!inspectionData.panel_id || !inspectionData.station_id || !inspectionData.result) {
    return res.status(400).json({
      success: false,
      error: 'panel_id, station_id, and result are required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }

  try {
    const inspectionId = await offlineStorageService.storeInspection(inspectionData);
    
    return res.status(201).json({
      success: true,
      data: {
        id: inspectionId,
        panel_id: inspectionData.panel_id,
        station_id: inspectionData.station_id,
        status: 'stored_offline',
        message: 'Inspection data stored offline successfully'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to store inspection offline',
      code: 'OFFLINE_INSPECTION_STORE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/offline/sync/pending
 * @desc    Get data pending sync
 * @access  Private (System role)
 */
router.get('/sync/pending', asyncHandler(async (req, res) => {
  const { table } = req.query;

  try {
    let pendingData = {};

    if (!table || table === 'panels') {
      pendingData.panels = await offlineStorageService.getPendingSyncPanels();
    }

    if (!table || table === 'station3_operations') {
      pendingData.station3Operations = await offlineStorageService.getPendingSyncStation3Operations();
    }

    if (!table || table === 'sync_queue') {
      pendingData.syncQueue = await offlineStorageService.getSyncQueue();
    }

    return res.status(200).json({
      success: true,
      data: pendingData
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get pending sync data',
      code: 'OFFLINE_SYNC_PENDING_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/offline/sync/mark-synced
 * @desc    Mark records as synced
 * @access  Private (System role)
 * @body    { tableName: string, recordIds: number[] }
 */
router.post('/sync/mark-synced', asyncHandler(async (req, res) => {
  const { tableName, recordIds } = req.body;

  if (!tableName || !recordIds || !Array.isArray(recordIds)) {
    return res.status(400).json({
      success: false,
      error: 'tableName and recordIds array are required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }

  try {
    for (const recordId of recordIds) {
      await offlineStorageService.markAsSynced(tableName, recordId);
    }

    return res.status(200).json({
      success: true,
      data: {
        message: `Marked ${recordIds.length} records as synced in table ${tableName}`
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to mark records as synced',
      code: 'OFFLINE_MARK_SYNCED_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/offline/export
 * @desc    Export offline data
 * @access  Private (Admin role)
 * @query   ?format=json|csv
 */
router.get('/export', asyncHandler(async (req, res) => {
  const { format = 'json' } = req.query;

  if (!['json', 'csv'].includes(format)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid format. Supported formats: json, csv',
      code: 'INVALID_EXPORT_FORMAT'
    });
  }

  try {
    const data = await offlineStorageService.exportData(format);
    
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="offline-data-${Date.now()}.csv"`);
    } else {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="offline-data-${Date.now()}.json"`);
    }

    return res.status(200).send(data);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to export offline data',
      code: 'OFFLINE_EXPORT_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/offline/sync/queue
 * @desc    Get sync queue status
 * @access  Private (System role)
 * @query   ?priority=low|medium|high&status=pending|processing|completed|failed
 */
router.get('/sync/queue', asyncHandler(async (req, res) => {
  const { priority, status = 'pending' } = req.query;

  try {
    const queueItems = await offlineStorageService.getSyncQueue(priority, status);
    
    return res.status(200).json({
      success: true,
      data: {
        items: queueItems,
        count: queueItems.length,
        filters: { priority, status }
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get sync queue',
      code: 'OFFLINE_SYNC_QUEUE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/offline/sync/queue/:id/complete
 * @desc    Mark sync queue item as completed
 * @access  Private (System role)
 * @param   id - Sync queue item ID
 */
router.post('/sync/queue/:id/complete', asyncHandler(async (req, res) => {
  const { id } = req.params;

  try {
    await offlineStorageService.markSyncCompleted(parseInt(id));
    
    return res.status(200).json({
      success: true,
      data: {
        message: 'Sync queue item marked as completed'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to mark sync queue item as completed',
      code: 'OFFLINE_SYNC_COMPLETE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/offline/sync/queue/:id/fail
 * @desc    Mark sync queue item as failed
 * @access  Private (System role)
 * @param   id - Sync queue item ID
 * @body    { errorMessage: string }
 */
router.post('/sync/queue/:id/fail', asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { errorMessage } = req.body;

  try {
    await offlineStorageService.markSyncFailed(parseInt(id), errorMessage);
    
    return res.status(200).json({
      success: true,
      data: {
        message: 'Sync queue item marked as failed'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to mark sync queue item as failed',
      code: 'OFFLINE_SYNC_FAILED_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

export default router;
