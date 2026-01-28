// Data Import Service
// Orchestrates the complete import pipeline with transaction support
// Task 19.5 - Data Import Processing Service

import { ManufacturingLogger } from '../middleware/logger.js';
import fileParserService from './fileParserService.js';
import { createDataMappingEngine } from './dataMappingEngine.js';
import importValidationService from './importValidationService.js';
import moDataUpdateService from './moDataUpdateService.js';
import { databaseManager } from '../config/index.js';
import { EventEmitter } from 'events';
import importSessionService from './importSessionService.js';

const logger = new ManufacturingLogger('DataImportService');

/**
 * Import status enum
 */
export const IMPORT_STATUS = {
  PENDING: 'PENDING',
  PARSING: 'PARSING',
  MAPPING: 'MAPPING',
  VALIDATING: 'VALIDATING',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  ROLLED_BACK: 'ROLLED_BACK'
};

/**
 * Data Import Error
 */
export class DataImportError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'DataImportError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Data Import Service Class
 * Orchestrates the complete import pipeline
 */
export class DataImportService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.fileParser = fileParserService;
    this.validationService = importValidationService;
    this.logger = logger;
    this.batchSize = options.batchSize || 100; // Process in batches of 100
    this.maxConcurrent = options.maxConcurrent || 5; // Max concurrent operations
  }

  /**
   * Process import from file path
   * @param {string} filePath - Path to import file
   * @param {Object} options - Import options
   * @returns {Promise<Object>} Import result
   */
  async processImport(filePath, options = {}) {
    const startTime = Date.now();
    const importId = options.importId || this.generateImportId();

    this.logger.info('Starting import processing', {
      importId,
      filePath,
      options
    });

    try {
      // Step 1: Parse file
      await importSessionService.updateStatus(importId, IMPORT_STATUS.PARSING, {
        file_format: this.fileParser.detectFormatFromPath
          ? this.fileParser.detectFormatFromPath(filePath)
          : null
      });
      this.emit('progress', { importId, status: IMPORT_STATUS.PARSING, progress: 10 });
      const parseResult = await this.fileParser.parseFile(filePath, options.parseOptions);

      if (!parseResult.success) {
        throw new DataImportError(
          'File parsing failed',
          'PARSE_ERROR',
          { parseResult }
        );
      }

      this.logger.info('File parsed successfully', {
        importId,
        recordCount: parseResult.records?.length || 0,
        format: parseResult.format
      });

      await importSessionService.updateProgress(importId, {
        total_records: parseResult.records?.length || 0,
        parsed_records: parseResult.records?.length || 0,
        file_format: parseResult.format || null
      });

      // Step 2: Map data
      await importSessionService.updateStatus(importId, IMPORT_STATUS.MAPPING);
      this.emit('progress', { importId, status: IMPORT_STATUS.MAPPING, progress: 30 });
      const mappingEngine = createDataMappingEngine({
        template: options.mappingTemplate || 'GENERIC',
        customMappings: options.customMappings || {},
        strictMode: options.strictMode !== false
      });

      const mappingResult = mappingEngine.mapRecords(parseResult.records || []);

      if (!mappingResult.success && options.strictMode !== false) {
        throw new DataImportError(
          'Data mapping failed',
          'MAPPING_ERROR',
          { mappingResult }
        );
      }

      this.logger.info('Data mapped successfully', {
        importId,
        mappedRecords: mappingResult.summary.mappedRecords,
        errors: mappingResult.summary.errorRecords
      });

      await importSessionService.updateProgress(importId, {
        mapped_records: mappingResult.summary.mappedRecords,
        failed_records: mappingResult.summary.errorRecords,
        total_records: mappingResult.summary.totalRecords
      });

      // Step 3: Validate data
      await importSessionService.updateStatus(importId, IMPORT_STATUS.VALIDATING);
      this.emit('progress', { importId, status: IMPORT_STATUS.VALIDATING, progress: 50 });
      const validationResult = await this.validationService.validateImport(
        mappingResult.records,
        options.validationOptions || {}
      );

      if (!validationResult.success && options.strictMode !== false) {
        throw new DataImportError(
          'Data validation failed',
          'VALIDATION_ERROR',
          { validationResult }
        );
      }

      this.logger.info('Data validated successfully', {
        importId,
        validRecords: validationResult.summary.validRecords,
        invalidRecords: validationResult.summary.invalidRecords
      });

      await importSessionService.updateProgress(importId, {
        validated_records: validationResult.summary.validRecords,
        failed_records: validationResult.summary.invalidRecords,
        total_errors: validationResult.summary.totalErrors,
        total_warnings: validationResult.summary.totalWarnings
      });

      // Step 4: Process valid records
      await importSessionService.updateStatus(importId, IMPORT_STATUS.PROCESSING);
      this.emit('progress', { importId, status: IMPORT_STATUS.PROCESSING, progress: 70 });
      
      // Filter out invalid records
      const validRecords = validationResult.recordValidation.filter(r => r.valid);
      
      // Process in batches
      const processResult = await this.processBatch(validRecords, options);

      await importSessionService.updateProgress(importId, {
        processed_records: processResult.processedCount,
        failed_records: processResult.errorCount
      });

      this.emit('progress', { importId, status: IMPORT_STATUS.COMPLETED, progress: 100 });

      const duration = Date.now() - startTime;

      const result = {
        success: true,
        importId,
        status: IMPORT_STATUS.COMPLETED,
        summary: {
          totalRecords: parseResult.records?.length || 0,
          parsedRecords: parseResult.records?.length || 0,
          mappedRecords: mappingResult.summary.mappedRecords,
          validatedRecords: validationResult.summary.validRecords,
          processedRecords: processResult.processedCount,
          errorRecords: validationResult.summary.invalidRecords,
          duplicates: mappingResult.duplicates.length,
          duration
        },
        details: {
          parseResult: {
            format: parseResult.format,
            metadata: parseResult.metadata
          },
          mappingResult: {
            errors: mappingResult.errors,
            duplicates: mappingResult.duplicates
          },
          validationResult: {
            errors: validationResult.summary.totalErrors,
            warnings: validationResult.summary.totalWarnings
          },
          processResult
        }
      };

      this.logger.info('Import processing completed', {
        importId,
        ...result.summary
      });

      await importSessionService.completeSession(importId, {
        summary: result.summary,
        details: result.details,
        startedAt: options.sessionContext?.startedAt,
        options
      });

      return result;

    } catch (error) {
      const duration = Date.now() - startTime;

      this.emit('progress', { importId, status: IMPORT_STATUS.FAILED, progress: 0, error: error.message });

      this.logger.error('Import processing failed', {
        importId,
        error: error.message,
        duration: `${duration}ms`
      });

      await importSessionService.failSession(importId, error, {
        duration,
        options
      });

      if (error instanceof DataImportError) {
        throw error;
      }

      throw new DataImportError(
        `Import processing failed: ${error.message}`,
        'IMPORT_ERROR',
        {
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Process batch of records
   * @param {Array} records - Array of valid records
   * @param {Object} options - Processing options
   *   - mappingTemplate: string (e.g. 'SUN_SIMULATOR')
   *   - source: string (optional explicit source, falls back to mappingTemplate)
   * @returns {Promise<Object>} Processing result
   */
  async processBatch(records, options = {}) {
    const startTime = Date.now();
    const processedRecords = [];
    const errors = [];
    let processedCount = 0;

    this.logger.info('Starting batch processing', {
      recordCount: records.length,
      batchSize: this.batchSize
    });

    // Process in batches
    for (let i = 0; i < records.length; i += this.batchSize) {
      const batch = records.slice(i, i + this.batchSize);
      const batchNumber = Math.floor(i / this.batchSize) + 1;
      const totalBatches = Math.ceil(records.length / this.batchSize);

      try {
        this.logger.debug('Processing batch', {
          batchNumber,
          totalBatches,
          batchSize: batch.length
        });

        // Process batch records
        for (const record of batch) {
          try {
            // Update panel data using MODataUpdateService
            const updateResult = await moDataUpdateService.updatePanelData(
              record.mappedData,
              {
                moId: options.moId,
                dbClient: options.dbClient,
                // Indicate the logical source of this data (used for sun simulator history)
                source: options.source || options.mappingTemplate,
                machineIdentifier: options.machineIdentifier || null
              }
            );
            
            processedRecords.push({
              rowIndex: record.rowIndex,
              barcode: record.barcode,
              action: updateResult.action,
              panelId: updateResult.panel.id,
              status: 'processed'
            });
            
            processedCount++;

          } catch (recordError) {
            this.logger.error('Record processing failed', {
              rowIndex: record.rowIndex,
              error: recordError.message
            });

            errors.push({
              rowIndex: record.rowIndex,
              barcode: record.barcode,
              error: recordError.message,
              code: recordError.code || 'PROCESSING_ERROR'
            });

            // In strict mode, fail on first error
            if (options.strictMode !== false) {
              throw recordError;
            }
          }
        }

        // Emit batch progress
        const progress = Math.floor(((i + batch.length) / records.length) * 30) + 70; // 70-100%
        this.emit('batch-complete', {
          batchNumber,
          totalBatches,
          processedCount,
          progress
        });

      } catch (batchError) {
        this.logger.error('Batch processing failed', {
          batchNumber,
          error: batchError.message
        });

        if (options.strictMode !== false) {
          throw new DataImportError(
            `Batch ${batchNumber} processing failed: ${batchError.message}`,
            'BATCH_ERROR',
            { batchNumber, error: batchError.message }
          );
        }
      }
    }

    const duration = Date.now() - startTime;

    this.logger.info('Batch processing completed', {
      totalRecords: records.length,
      processedCount,
      errorCount: errors.length,
      duration: `${duration}ms`
    });

    return {
      success: errors.length === 0,
      processedCount,
      errorCount: errors.length,
      processedRecords,
      errors,
      duration
    };
  }

  /**
   * Process import with transaction support
   * @param {string} filePath - Path to import file
   * @param {Object} options - Import options
   * @returns {Promise<Object>} Import result
   */
  async processImportWithTransaction(filePath, options = {}) {
    const sessionContext = options.sessionContext || {};
    const importId = options.importId || sessionContext.importId;
    // Use provided client or get from database manager
    const client = options.dbClient || await databaseManager.pool.connect();
    
    try {
      // Begin transaction
      await client.query('BEGIN');

      this.logger.info('Started transaction for import', {
        filePath
      });

      // Process import (will use client for database operations)
      const result = await this.processImport(filePath, {
        ...options,
        importId,
        sessionContext,
        dbClient: client
      });

      // Commit transaction
      await client.query('COMMIT');

      this.logger.info('Transaction committed', {
        processedRecords: result.summary.processedRecords
      });

      return result;

    } catch (error) {
      // Rollback transaction on error
      await client.query('ROLLBACK');

      this.logger.error('Transaction rolled back', {
        error: error.message
      });

      await importSessionService.failSession(importId, error, {
        context: 'transaction'
      });

      throw error;

    } finally {
      // Only release if we created the client
      if (!options.dbClient) {
        client.release();
      }
    }
  }

  /**
   * Process import asynchronously (for large files)
   * @param {string} filePath - Path to import file
   * @param {Object} options - Import options
   * @returns {Promise<string>} Import ID for tracking
   */
  async processImportAsync(filePath, options = {}) {
    const importId = this.generateImportId();

    this.logger.info('Starting async import', {
      importId,
      filePath
    });

    // Process in background
    setImmediate(async () => {
      try {
        const result = await this.processImport(filePath, options);
        
        this.emit('import-complete', {
          importId,
          result
        });

        this.logger.info('Async import completed', {
          importId,
          processedRecords: result.summary.processedRecords
        });

      } catch (error) {
        this.emit('import-failed', {
          importId,
          error: error.message
        });

        this.logger.error('Async import failed', {
          importId,
          error: error.message
        });
      }
    });

    return importId;
  }

  /**
   * Get import progress
   * @param {string} importId - Import ID
   * @returns {Object} Current progress
   */
  getImportProgress(importId) {
    // Placeholder - will be implemented with database tracking (Subtask 19.7)
    return {
      importId,
      status: IMPORT_STATUS.PENDING,
      progress: 0,
      message: 'Import progress tracking will be implemented in Subtask 19.7'
    };
  }

  /**
   * Cancel ongoing import
   * @param {string} importId - Import ID to cancel
   * @returns {Promise<boolean>} Success status
   */
  async cancelImport(importId) {
    this.logger.info('Import cancellation requested', { importId });
    
    // Emit cancellation event
    this.emit('import-cancelled', { importId });

    // Placeholder - will be fully implemented with database tracking
    return true;
  }

  /**
   * Generate unique import ID
   * @returns {string} Import ID
   */
  generateImportId() {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `IMP-${timestamp}-${random}`.toUpperCase();
  }

  /**
   * Estimate import duration
   * @param {number} recordCount - Number of records to import
   * @returns {number} Estimated duration in milliseconds
   */
  estimateDuration(recordCount) {
    // Rough estimate: ~10ms per record
    const baseTime = recordCount * 10;
    
    // Add overhead for batching
    const batchCount = Math.ceil(recordCount / this.batchSize);
    const batchOverhead = batchCount * 50;
    
    return baseTime + batchOverhead;
  }

  /**
   * Get import statistics
   * @returns {Object} Service statistics
   */
  getStatistics() {
    // Placeholder - will be implemented with database tracking (Subtask 19.7)
    return {
      totalImports: 0,
      successfulImports: 0,
      failedImports: 0,
      totalRecordsProcessed: 0,
      averageDuration: 0,
      message: 'Import statistics will be implemented in Subtask 19.7'
    };
  }
}

/**
 * Create data import service instance
 * @param {Object} options - Configuration options
 * @returns {DataImportService} Import service instance
 */
export function createDataImportService(options = {}) {
  return new DataImportService(options);
}

// Export default instance
export default new DataImportService();

