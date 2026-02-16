// Import API Routes
// Handles data import from external test equipment files
// Task 19.3 - File Upload Middleware and API Endpoints

import express from 'express';
import path from 'path';
import { constants as fsConstants } from 'fs';
import { access, unlink } from 'fs/promises';
import { singleFileUpload, multipleFileUpload, getUploadConfig, UPLOAD_CONFIG } from '../middleware/fileUpload.js';
import fileParserService from '../services/fileParserService.js';
import { createDataMappingEngine } from '../services/dataMappingEngine.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import dataImportService, { DataImportError } from '../services/dataImportService.js';
import importSessionService from '../services/importSessionService.js';
import importSettingsController from '../controllers/importSettingsController.js';
import elImportService from '../services/elImportService.js';
import { BARCODE_PATTERNS } from '../middleware/validation.js';
import { databaseManager } from '../config/database.js';

const router = express.Router();
const logger = new ManufacturingLogger('ImportRoutes');

/**
 * GET /api/v1/import/config
 * Get upload configuration
 */
router.get('/config', async (req, res) => {
  try {
    const config = getUploadConfig();
    
    res.json({
      success: true,
      config
    });
  } catch (error) {
    logger.error('Failed to get upload config', {
      error: error.message
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to get configuration',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/import/upload
 * Upload file for import
 */
router.post('/upload', singleFileUpload, async (req, res) => {
  try {
    const { file } = req.uploadedFile;
    const ext = req.uploadedFile.extension?.toLowerCase() || '';
    const isImage = ['.jpg', '.jpeg', '.png'].includes(ext);
    
    logger.info('File upload initiated', {
      filename: req.uploadedFile.originalName,
      size: req.uploadedFile.size,
      extension: req.uploadedFile.extension,
      isImage
    });
    
    // Handle image files differently (EL images)
    if (isImage) {
      return res.json({
        success: true,
        file: {
          filename: req.uploadedFile.filename,
          originalName: req.uploadedFile.originalName,
          size: req.uploadedFile.size,
          format: 'IMAGE',
          type: 'el_image'
        },
        preview: {
          isImage: true,
          requiresBarcode: true,
          message: 'EL image uploaded. Please provide panel barcode to associate this image.'
        }
      });
    }
    
    // Parse non-image files (CSV, XLSX, PDF)
    const parseResult = await fileParserService.parseFile(req.uploadedFile.path);
    
    if (!parseResult.success) {
      // Cleanup file
      await unlink(req.uploadedFile.path);
      
      return res.status(400).json({
        success: false,
        error: 'File parsing failed',
        message: parseResult.error || 'Unable to parse file',
        code: 'PARSE_ERROR'
      });
    }
    
    // Return parsed result with file info
    res.json({
      success: true,
      file: {
        filename: req.uploadedFile.filename,
        originalName: req.uploadedFile.originalName,
        size: req.uploadedFile.size,
        format: parseResult.format
      },
      preview: {
        records: parseResult.records?.slice(0, 5) || [], // First 5 records
        totalRecords: parseResult.records?.length || parseResult.rowCount || 0,
        headers: parseResult.headers || (parseResult.records?.length > 0 ? Object.keys(parseResult.records[0]) : []),
        metadata: parseResult.metadata
      }
    });
    
  } catch (error) {
    logger.error('File upload failed', {
      error: error.message,
      stack: error.stack
    });
    
    // Cleanup file on error
    if (req.uploadedFile) {
      try {
        await unlink(req.uploadedFile.path);
      } catch (cleanupError) {
        logger.error('Failed to cleanup file', { error: cleanupError.message });
      }
    }
    
    res.status(500).json({
      success: false,
      error: 'Upload processing failed',
      message: error.message,
      code: 'PROCESSING_ERROR'
    });
  }
});

/**
 * POST /api/v1/import/validate
 * Validate uploaded file data
 */
router.post('/validate', async (req, res) => {
  try {
    const { filename, mappingTemplate, customMappings, requiredHeaders } = req.body;
    
    if (!filename) {
      return res.status(400).json({
        success: false,
        error: 'Missing filename',
        message: 'Please provide filename to validate',
        code: 'MISSING_FILENAME'
      });
    }
    
    logger.info('File validation initiated', {
      filename,
      template: mappingTemplate
    });
    
    // Construct file path
    const filePath = `backend/uploads/temp/${filename}`;
    
    // Parse file
    const parseResult = await fileParserService.parseFile(filePath);
    
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'File parsing failed',
        message: 'Unable to parse file for validation',
        code: 'PARSE_ERROR'
      });
    }
    
    // Create mapping engine
    const engine = createDataMappingEngine({
      template: mappingTemplate || 'GENERIC',
      customMappings: customMappings || {},
      strictMode: false // Use non-strict for validation preview
    });
    
    // Get column mapping suggestions
    const headers = parseResult.headers || (parseResult.records?.length > 0 ? Object.keys(parseResult.records[0]) : []);
    const mappingSuggestions = engine.suggestMappings(headers);
    
    // Validate file structure
    const fileValidation = await fileParserService.validateFile(filePath, {
      requiredHeaders: requiredHeaders || []
    });
    
    // Map sample records
    const sampleRecords = parseResult.records?.slice(0, 10) || [];
    const mappingResult = engine.mapRecords(sampleRecords);
    
    res.json({
      success: true,
      validation: {
        fileValid: fileValidation.valid,
        fileErrors: fileValidation.errors || [],
        fileWarnings: fileValidation.warnings || [],
        headers,
        mappingSuggestions: mappingSuggestions.suggestions,
        unmappedColumns: mappingSuggestions.unmapped,
        mappingCoverage: mappingSuggestions.coverage,
        sampleMappedRecords: mappingResult.records.slice(0, 3),
        duplicates: mappingResult.duplicates,
        mappingErrors: mappingResult.errors,
        summary: {
          totalRecords: parseResult.records?.length || 0,
          sampleSize: sampleRecords.length,
          mappedSuccessfully: mappingResult.summary.mappedRecords,
          mappingErrorCount: mappingResult.summary.errorRecords,
          duplicateCount: mappingResult.duplicates.length
        }
      }
    });
    
  } catch (error) {
    logger.error('File validation failed', {
      error: error.message,
      stack: error.stack
    });
    
    res.status(500).json({
      success: false,
      error: 'Validation failed',
      message: error.message,
      code: 'VALIDATION_ERROR'
    });
  }
});

/**
 * POST /api/v1/import/process
 * Process validated import data
 */
router.post('/process', async (req, res) => {
  try {
    const {
      filename,
      mappingTemplate = 'GENERIC',
      customMappings = {},
      options = {}
    } = req.body || {};

    if (!filename) {
      return res.status(400).json({
        success: false,
        error: 'Missing filename',
        message: 'Please provide filename to process',
        code: 'MISSING_FILENAME'
      });
    }

    logger.info('Import processing initiated', {
      filename,
      template: mappingTemplate,
      options
    });

    const filePath = path.join(UPLOAD_CONFIG.TEMP_DIR, filename);

    try {
      await access(filePath, fsConstants.F_OK);
    } catch {
      logger.warn('Import processing aborted - file missing', { filename });
      return res.status(404).json({
        success: false,
        error: 'File not found',
        message: 'The uploaded file could not be located for processing',
        code: 'FILE_NOT_FOUND'
      });
    }

    const sessionContext = await importSessionService.startSession({
      filename,
      originalName: req.body?.originalName || filename,
      filePath,
      mappingTemplate,
      customMappings,
      options,
      initiatedBy: req.user?.id || null,
      moId: options?.moId || null,
      metadata: {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'] || null
      }
    });

    const serviceOptions = {
      mappingTemplate,
      customMappings,
      strictMode: options?.strictMode !== false,
      validationOptions: options?.validationOptions || {},
      moId: options?.moId || null,
      initiatedBy: req.user?.id || null,
      importId: sessionContext.importId,
      sessionContext
    };

    let importResult;
    try {
      importResult = await dataImportService.processImportWithTransaction(filePath, serviceOptions);
    } catch (error) {
      await importSessionService.archiveFile(sessionContext.importId, {
        sessionId: sessionContext.sessionId,
        tempPath: filePath,
        originalName: req.body?.originalName || filename,
        fileFormat: sessionContext.fileFormat || 'CSV',
        retentionDays: sessionContext.retentionDays,
        metadata: {
          status: 'failed'
        }
      });

      if (error instanceof DataImportError) {
        logger.warn('Import processing failed due to data error', {
          filename,
          code: error.code,
          message: error.message
        });

        return res.status(400).json({
          success: false,
          error: error.code || 'IMPORT_ERROR',
          message: error.message,
          context: error.context || {},
          importId: sessionContext.importId
        });
      }

      logger.error('Import processing failed unexpectedly', {
        filename,
        error: error.message
      });

      return res.status(500).json({
        success: false,
        error: 'PROCESSING_ERROR',
        message: 'Import processing failed unexpectedly',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined,
        importId: sessionContext.importId
      });
    }

    await importSessionService.archiveFile(sessionContext.importId, {
      sessionId: sessionContext.sessionId,
      tempPath: filePath,
      originalName: req.body?.originalName || filename,
      fileFormat: importResult?.details?.parseResult?.format || sessionContext.fileFormat || 'CSV',
      retentionDays: sessionContext.retentionDays,
      metadata: {
        status: 'completed'
      }
    });

    const { importId, summary, details } = importResult;
    const processDetails = details?.processResult || {};

    const responsePayload = {
      success: true,
      message: 'Import processing completed',
      importId,
      file: {
        filename,
        format: details?.parseResult?.format || null,
        metadata: details?.parseResult?.metadata || null
      },
      summary,
      details,
      result: {
        processedRecords: summary?.processedRecords ?? processDetails.processedCount ?? 0,
        parsedRecords: summary?.parsedRecords ?? 0,
        mappedRecords: summary?.mappedRecords ?? 0,
        validatedRecords: summary?.validatedRecords ?? 0,
        errorRecords: summary?.errorRecords ?? processDetails.errorCount ?? 0,
        duplicates: details?.mappingResult?.duplicates ?? [],
        errors: processDetails.errors ?? [],
        strictMode: serviceOptions.strictMode
      },
      sessionId: sessionContext.sessionId || null
    };

    return res.json(responsePayload);

  } catch (error) {
    logger.error('Import processing failed', {
      error: error.message,
      stack: error.stack
    });

    return res.status(500).json({
      success: false,
      error: 'Processing failed',
      message: error.message,
      code: 'PROCESSING_ERROR'
    });
  }
});

/**
 * POST /api/v1/import/el-image
 * Import EL test image from wizard (fallback when automatic import fails)
 */
router.post('/el-image', async (req, res) => {
  try {
    const { filename, barcode, testDate, side = 'front' } = req.body;
    
    if (!filename) {
      return res.status(400).json({
        success: false,
        error: 'Missing filename',
        message: 'Please provide filename of uploaded image',
        code: 'MISSING_FILENAME'
      });
    }

    if (!barcode) {
      return res.status(400).json({
        success: false,
        error: 'Missing barcode',
        message: 'Please provide panel barcode to associate with this image',
        code: 'MISSING_BARCODE'
      });
    }

    // Validate barcode format (e.g., CRS25WT14400001)
    if (!BARCODE_PATTERNS.FULL.test(barcode)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid barcode format',
        message: 'Barcode must match format CRSYY[WB][TWB](36|40|60|72|144)#####',
        code: 'INVALID_BARCODE'
      });
    }

    logger.info('EL image import initiated', {
      filename,
      barcode,
      testDate,
      side,
      userId: req.user?.id
    });

    const filePath = path.join(UPLOAD_CONFIG.TEMP_DIR, filename);

    // Check if file exists
    try {
      await access(filePath, fsConstants.F_OK);
    } catch {
      logger.warn('EL image import aborted - file missing', { filename });
      return res.status(404).json({
        success: false,
        error: 'File not found',
        message: 'The uploaded image file could not be located',
        code: 'FILE_NOT_FOUND'
      });
    }

    // Parse test date or use current date
    const testDateObj = testDate ? new Date(testDate) : new Date();

    // Store EL image using elImportService
    try {
      const storageResult = await elImportService.storeELImage(
        filePath,
        barcode,
        testDateObj,
        side
      );

      // Verify panel exists
      const panelQuery = 'SELECT id, barcode, line_number FROM panels WHERE barcode = $1';
      const panelResult = await databaseManager.query(panelQuery, [barcode]);
      const panelRows = panelResult?.rows || panelResult || [];

      if (!panelRows || panelRows.length === 0) {
        logger.warn('EL image imported but panel not found in database', { barcode });
        // Don't fail - image is stored, panel may be imported later
      }

      // Cleanup temp file
      try {
        await unlink(filePath);
      } catch (cleanupError) {
        logger.warn('Failed to cleanup temp file after EL image import', {
          filename,
          error: cleanupError.message
        });
      }

      res.json({
        success: true,
        message: 'EL image imported successfully',
        result: {
          barcode,
          imagePath: storageResult.relativePath,
          size: storageResult.size,
          testDate: testDateObj.toISOString(),
          side,
          panelExists: panelRows && panelRows.length > 0
        }
      });

    } catch (error) {
      logger.error('EL image import failed', {
        filename,
        barcode,
        error: error.message,
        stack: error.stack
      });

      // Cleanup temp file on error
      try {
        await unlink(filePath);
      } catch (cleanupError) {
        logger.warn('Failed to cleanup temp file after error', {
          filename,
          error: cleanupError.message
        });
      }

      return res.status(500).json({
        success: false,
        error: 'EL_IMAGE_IMPORT_ERROR',
        message: error.message || 'Failed to import EL image',
        code: 'STORAGE_ERROR'
      });
    }

  } catch (error) {
    logger.error('EL image import endpoint error', {
      error: error.message,
      stack: error.stack
    });

    return res.status(500).json({
      success: false,
      error: 'PROCESSING_ERROR',
      message: error.message,
      code: 'PROCESSING_ERROR'
    });
  }
});

/**
 * GET /api/v1/import/history
 * Get import history (placeholder for Subtask 19.7)
 */
router.get('/history', async (req, res) => {
  try {
    const { limit = 20, offset = 0, status } = req.query;
    
    logger.info('Import history requested', {
      limit,
      offset,
      status
    });
    
    const history = await importSessionService.getHistory({
      limit: parseInt(limit, 10) || 20,
      offset: parseInt(offset, 10) || 0,
      status
    });

    res.json({
      success: true,
      imports: history.items,
      pagination: history.pagination,
      message: history.message
    });
    
  } catch (error) {
    logger.error('Failed to get import history', {
      error: error.message
    });
    
    res.status(500).json({
      success: false,
      error: 'Failed to get history',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/import/rollback
 * Rollback failed import (placeholder for Subtask 19.7)
 */
router.post('/rollback', async (req, res) => {
  try {
    const { importId } = req.body;
    
    if (!importId) {
      return res.status(400).json({
        success: false,
        error: 'Missing import ID',
        message: 'Please provide importId to rollback',
        code: 'MISSING_IMPORT_ID'
      });
    }
    
    logger.info('Import rollback requested', {
      importId
    });
    
    await importSessionService.markRolledBack(importId, {
      userId: req.user?.id || null,
      reason: req.body?.reason || null
    });

    res.json({
      success: true,
      message: 'Import session marked as rolled back',
      importId
    });
    
  } catch (error) {
    logger.error('Import rollback failed', {
      error: error.message
    });
    
    res.status(500).json({
      success: false,
      error: 'Rollback failed',
      message: error.message
    });
  }
});

/**
 * DELETE /api/v1/import/cleanup
 * Cleanup temporary files
 */
router.delete('/cleanup/:filename', async (req, res) => {
  try {
    const { filename } = req.params;
    
    if (!filename) {
      return res.status(400).json({
        success: false,
        error: 'Missing filename',
        code: 'MISSING_FILENAME'
      });
    }
    
    // Construct file path
    const filePath = `backend/uploads/temp/${filename}`;
    
    // Delete file
    await unlink(filePath);
    
    logger.info('Temporary file cleaned up', { filename });
    
    res.json({
      success: true,
      message: 'File deleted successfully',
      filename
    });
    
  } catch (error) {
    if (error.code === 'ENOENT') {
      return res.status(404).json({
        success: false,
        error: 'File not found',
        code: 'FILE_NOT_FOUND'
      });
    }
    
    logger.error('File cleanup failed', {
      error: error.message
    });
    
    res.status(500).json({
      success: false,
      error: 'Cleanup failed',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/import/settings
 * Get automatic import (Sun Simulator & EL) settings
 */
router.get('/settings', async (req, res) => {
  return importSettingsController.getImportSettings(req, res);
});

/**
 * PUT /api/v1/import/settings
 * Update automatic import (Sun Simulator & EL) settings
 */
router.put('/settings', async (req, res) => {
  return importSettingsController.updateImportSettings(req, res);
});

export default router;

