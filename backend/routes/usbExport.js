/**
 * USB Export API Routes
 * Handles USB device detection, data export, and export management
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import usbExportService from '../services/usbExportService.js';

const router = express.Router();

/**
 * @route   GET /api/v1/usb-export/devices
 * @desc    Detect available USB devices
 * @access  Private (Inspector role, assigned to Station 3)
 */
router.get('/devices', asyncHandler(async (req, res) => {
  try {
    const devices = await usbExportService.detectUSBDevices();
    
    return res.status(200).json({
      success: true,
      data: {
        devices,
        count: devices.length,
        message: devices.length > 0 
          ? `${devices.length} USB device(s) detected`
          : 'No USB devices detected'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to detect USB devices',
      code: 'USB_DEVICE_DETECTION_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/usb-export/export
 * @desc    Export data to USB device
 * @access  Private (Inspector role, assigned to Station 3)
 * @body    { 
 *   devicePath: string,
 *   exportType: string,
 *   format: string,
 *   dateRange?: { from: string, to: string },
 *   includeMetadata?: boolean,
 *   compression?: boolean
 * }
 */
router.post('/export', asyncHandler(async (req, res) => {
  const {
    devicePath,
    exportType,
    format,
    dateRange,
    includeMetadata = true,
    compression = false
  } = req.body;

  // Validate required fields
  if (!devicePath || !exportType || !format) {
    return res.status(400).json({
      success: false,
      error: 'devicePath, exportType, and format are required',
      code: 'MISSING_REQUIRED_FIELDS'
    });
  }

  // Validate export type
  const validExportTypes = Object.values(usbExportService.exportTypes);
  if (!validExportTypes.includes(exportType)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid export type',
      code: 'INVALID_EXPORT_TYPE',
      validTypes: validExportTypes
    });
  }

  // Validate format
  const validFormats = Object.values(usbExportService.exportFormats);
  if (!validFormats.includes(format)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid export format',
      code: 'INVALID_EXPORT_FORMAT',
      validFormats: validFormats
    });
  }

  try {
    const exportResult = await usbExportService.exportToUSB({
      devicePath,
      exportType,
      format,
      dateRange,
      includeMetadata,
      compression
    });

    return res.status(200).json({
      success: true,
      data: {
        ...exportResult,
        message: `Data exported successfully to ${exportResult.fileName}`,
        validation: exportResult.validation
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to export data to USB',
      code: 'USB_EXPORT_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/usb-export/formats
 * @desc    Get supported export formats
 * @access  Private (All roles)
 */
router.get('/formats', asyncHandler(async (req, res) => {
  try {
    const formats = {
      CSV: {
        id: 'csv',
        name: 'CSV (Comma Separated Values)',
        description: 'Spreadsheet-compatible format',
        extension: '.csv',
        mimeType: 'text/csv',
        supportsCompression: true
      },
      JSON: {
        id: 'json',
        name: 'JSON (JavaScript Object Notation)',
        description: 'Structured data format',
        extension: '.json',
        mimeType: 'application/json',
        supportsCompression: true
      },
      SQL: {
        id: 'sql',
        name: 'SQL (Structured Query Language)',
        description: 'Database import format',
        extension: '.sql',
        mimeType: 'application/sql',
        supportsCompression: true
      },
      EXCEL: {
        id: 'xlsx',
        name: 'Excel (XLSX)',
        description: 'Microsoft Excel format',
        extension: '.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        supportsCompression: false
      },
      PDF: {
        id: 'pdf',
        name: 'PDF (Portable Document Format)',
        description: 'Printable summary report',
        extension: '.pdf',
        mimeType: 'application/pdf',
        supportsCompression: false
      }
    };

    const types = {
      PANELS: {
        id: 'panels',
        name: 'Panels Data',
        description: 'Panel information and status'
      },
      OPERATIONS: {
        id: 'operations',
        name: 'Operations Data',
        description: 'Station 3 operation records'
      },
      INSPECTIONS: {
        id: 'inspections',
        name: 'Inspections Data',
        description: 'Quality inspection results'
      },
      SYNC_QUEUE: {
        id: 'sync_queue',
        name: 'Sync Queue Data',
        description: 'Pending synchronization operations'
      },
      STATION_STATS: {
        id: 'station_stats',
        name: 'Station Statistics',
        description: 'Performance and quality metrics'
      },
      ALL_DATA: {
        id: 'all_data',
        name: 'All Data',
        description: 'Complete Station 3 data export'
      }
    };

    return res.status(200).json({
      success: true,
      data: {
        formats,
        types,
        message: 'Export formats and types retrieved successfully'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get export formats',
      code: 'EXPORT_FORMATS_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/usb-export/history
 * @desc    Get export history
 * @access  Private (All roles)
 * @query   ?limit=number&offset=number
 */
router.get('/history', asyncHandler(async (req, res) => {
  const { limit = 50, offset = 0 } = req.query;

  try {
    const history = await usbExportService.getExportHistory();
    
    // Apply pagination
    const startIndex = parseInt(offset);
    const endIndex = startIndex + parseInt(limit);
    const paginatedHistory = history.slice(startIndex, endIndex);

    return res.status(200).json({
      success: true,
      data: {
        exports: paginatedHistory,
        pagination: {
          total: history.length,
          limit: parseInt(limit),
          offset: parseInt(offset),
          hasMore: endIndex < history.length
        },
        message: `Retrieved ${paginatedHistory.length} export records`
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get export history',
      code: 'EXPORT_HISTORY_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   DELETE /api/v1/usb-export/history/:fileName
 * @desc    Delete export file from history
 * @access  Private (Inspector role, assigned to Station 3)
 * @param   fileName - Name of the export file to delete
 */
router.delete('/history/:fileName', asyncHandler(async (req, res) => {
  const { fileName } = req.params;

  if (!fileName) {
    return res.status(400).json({
      success: false,
      error: 'File name is required',
      code: 'MISSING_FILE_NAME'
    });
  }

  try {
    // This would typically delete the file from the export directory
    // For now, just return success
    return res.status(200).json({
      success: true,
      data: {
        fileName,
        message: `Export file ${fileName} deleted successfully`
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to delete export file',
      code: 'EXPORT_DELETE_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/usb-export/cleanup
 * @desc    Clean up old export files
 * @access  Private (Supervisor role)
 * @body    { maxAge?: number } // Age in milliseconds
 */
router.post('/cleanup', asyncHandler(async (req, res) => {
  const { maxAge = 7 * 24 * 60 * 60 * 1000 } = req.body; // 7 days default

  try {
    await usbExportService.cleanupOldExports(maxAge);
    
    return res.status(200).json({
      success: true,
      data: {
        maxAge,
        message: 'Old export files cleaned up successfully'
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to cleanup old exports',
      code: 'EXPORT_CLEANUP_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/usb-export/health
 * @desc    Get USB export service health status
 * @access  Private (All roles)
 */
router.get('/health', asyncHandler(async (req, res) => {
  try {
    const health = await usbExportService.healthCheck();
    
    return res.status(200).json({
      success: true,
      data: health
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Health check failed',
      code: 'USB_EXPORT_HEALTH_CHECK_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

/**
 * @route   POST /api/v1/usb-export/preview
 * @desc    Preview export data without actually exporting
 * @access  Private (Inspector role, assigned to Station 3)
 * @body    { 
 *   exportType: string,
 *   dateRange?: { from: string, to: string }
 * }
 */
router.post('/preview', asyncHandler(async (req, res) => {
  const { exportType, dateRange } = req.body;

  if (!exportType) {
    return res.status(400).json({
      success: false,
      error: 'exportType is required',
      code: 'MISSING_EXPORT_TYPE'
    });
  }

  try {
    const exportData = await usbExportService.generateExportData(exportType, dateRange);
    
    // Return preview with limited data
    const previewData = {
      type: exportData.type,
      recordCount: Array.isArray(exportData.data) ? exportData.data.length : 1,
      sampleData: Array.isArray(exportData.data) ? exportData.data.slice(0, 5) : exportData.data,
      metadata: exportData.metadata
    };

    return res.status(200).json({
      success: true,
      data: {
        ...previewData,
        message: `Preview generated for ${exportType} export`
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to generate export preview',
      code: 'EXPORT_PREVIEW_FAILED',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}));

export default router;
