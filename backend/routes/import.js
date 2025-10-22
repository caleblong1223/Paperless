// Import API Routes
// Handles data import from external test equipment files
// Task 19.3 - File Upload Middleware and API Endpoints

import express from 'express';
import { singleFileUpload, multipleFileUpload, getUploadConfig } from '../middleware/fileUpload.js';
import fileParserService from '../services/fileParserService.js';
import { createDataMappingEngine } from '../services/dataMappingEngine.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { unlink } from 'fs/promises';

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
    
    logger.info('File upload initiated', {
      filename: req.uploadedFile.originalName,
      size: req.uploadedFile.size,
      extension: req.uploadedFile.extension
    });
    
    // Parse the uploaded file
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
    const { filename, mappingTemplate, customMappings, options } = req.body;
    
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
    
    // Construct file path
    const filePath = `backend/uploads/temp/${filename}`;
    
    // Parse file
    const parseResult = await fileParserService.parseFile(filePath);
    
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'File parsing failed',
        message: 'Unable to parse file',
        code: 'PARSE_ERROR'
      });
    }
    
    // Create mapping engine
    const engine = createDataMappingEngine({
      template: mappingTemplate || 'GENERIC',
      customMappings: customMappings || {},
      strictMode: options?.strictMode !== false
    });
    
    // Map all records
    const mappingResult = engine.mapRecords(parseResult.records);
    
    if (!mappingResult.success && options?.strictMode !== false) {
      return res.status(400).json({
        success: false,
        error: 'Mapping failed',
        message: 'Data mapping encountered errors',
        code: 'MAPPING_ERROR',
        errors: mappingResult.errors,
        summary: mappingResult.summary
      });
    }
    
    // At this point, we would typically:
    // 1. Validate against business rules (Subtask 19.4)
    // 2. Update MO data (Subtask 19.6)
    // 3. Save import history (Subtask 19.7)
    
    // For now, return the mapped data
    res.json({
      success: true,
      message: 'Import processing completed',
      result: {
        mappedRecords: mappingResult.records,
        summary: mappingResult.summary,
        duplicates: mappingResult.duplicates,
        errors: mappingResult.errors
      }
    });
    
    // Cleanup file after successful processing
    try {
      await unlink(filePath);
      logger.debug('Cleaned up processed file', { filename });
    } catch (cleanupError) {
      logger.error('Failed to cleanup file', { error: cleanupError.message });
    }
    
  } catch (error) {
    logger.error('Import processing failed', {
      error: error.message,
      stack: error.stack
    });
    
    res.status(500).json({
      success: false,
      error: 'Processing failed',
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
    
    // Placeholder response - will be implemented in Subtask 19.7
    res.json({
      success: true,
      message: 'Import history will be implemented in Subtask 19.7',
      imports: [],
      pagination: {
        total: 0,
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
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
    
    // Placeholder response - will be implemented in Subtask 19.7
    res.json({
      success: true,
      message: 'Import rollback will be implemented in Subtask 19.7',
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

export default router;

