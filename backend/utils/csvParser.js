// CSV Parser Utility
// Provides streaming CSV parsing with encoding detection and error handling
// Task 19.1 - File Parser Service for External Data Import

import csv from 'csv-parser';
import { createReadStream } from 'fs';
import { Readable } from 'stream';
import fastCsv from 'fast-csv';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('CSVParser');

/**
 * CSV Parser Error
 */
export class CSVParserError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'CSVParserError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * CSV Parser Utility Class
 * Provides methods for parsing CSV files with various options
 */
export class CSVParser {
  constructor(options = {}) {
    this.options = {
      separator: options.separator || ',',
      skipEmptyLines: options.skipEmptyLines !== false,
      trim: options.trim !== false,
      maxRows: options.maxRows || null,
      encoding: options.encoding || 'utf8',
      ...options
    };

    if (options.headers !== undefined) {
      this.options.headers = options.headers;
    }
    this.logger = logger;
  }

  /**
   * Parse CSV file from file path
   * @param {string} filePath - Path to CSV file
   * @param {Object} options - Parsing options
   * @returns {Promise<Array>} Array of parsed records
   */
  async parseFile(filePath, options = {}) {
    const startTime = Date.now();
    const records = [];
    let rowCount = 0;
    const parseOptions = { ...this.options, ...options };

    try {
      this.logger.info('Starting CSV file parsing', {
        filePath: filePath.substring(filePath.lastIndexOf('/') + 1),
        options: parseOptions
      });

      const fileStream = createReadStream(filePath, { encoding: parseOptions.encoding });
      const csvStream = csv({
        separator: parseOptions.separator,
        skipLines: parseOptions.skipLines || 0,
        headers: parseOptions.headers !== undefined ? parseOptions.headers : undefined,
        mapValues: ({ value }) => parseOptions.trim ? value.trim() : value
      });

      // Handle file read errors
      fileStream.on('error', (error) => {
        // Error will be caught in the try-catch below
        throw error;
      });

      const stream = fileStream.pipe(csvStream);

      try {
        for await (const row of stream) {
          rowCount++;
          
          // Skip empty rows
          if (parseOptions.skipEmptyLines && isEmptyRow(row)) {
            continue;
          }

          // Check max rows limit
          if (parseOptions.maxRows && records.length >= parseOptions.maxRows) {
            this.logger.warn('Max rows limit reached', { maxRows: parseOptions.maxRows });
            // Properly destroy streams
            stream.destroy();
            fileStream.destroy();
            break;
          }

          records.push(row);
        }
      } catch (streamError) {
        // Handle abort errors gracefully
        if (streamError.code !== 'ABORT_ERR' && streamError.code !== 'ERR_STREAM_PREMATURE_CLOSE') {
          throw streamError;
        }
      }

      const duration = Date.now() - startTime;
      this.logger.info('CSV file parsing completed', {
        rowCount,
        recordCount: records.length,
        duration: `${duration}ms`
      });

      return {
        success: true,
        records,
        rowCount,
        metadata: {
          totalRows: rowCount,
          recordCount: records.length,
          duration,
          encoding: parseOptions.encoding,
          separator: parseOptions.separator
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('CSV file parsing failed', {
        error: error.message,
        rowCount,
        duration: `${duration}ms`
      });

      throw new CSVParserError(
        `Failed to parse CSV file: ${error.message}`,
        'CSV_PARSE_ERROR',
        {
          filePath,
          rowCount,
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Parse CSV from buffer or string
   * @param {Buffer|string} data - CSV data
   * @param {Object} options - Parsing options
   * @returns {Promise<Array>} Array of parsed records
   */
  async parseBuffer(data, options = {}) {
    const startTime = Date.now();
    const records = [];
    let rowCount = 0;
    const parseOptions = { ...this.options, ...options };

    try {
      this.logger.info('Starting CSV buffer parsing', {
        dataSize: data.length,
        options: parseOptions
      });

      return new Promise((resolve, reject) => {
        const stream = Readable.from([data]);
        
        stream
          .pipe(csv({
            separator: parseOptions.separator,
            skipLines: parseOptions.skipLines || 0,
            headers: parseOptions.headers !== undefined ? parseOptions.headers : undefined,
            mapValues: ({ value }) => parseOptions.trim ? value.trim() : value
          }))
          .on('data', (row) => {
            rowCount++;

            // Skip empty rows
            if (parseOptions.skipEmptyLines && isEmptyRow(row)) {
              return;
            }

            // Check max rows limit
            if (parseOptions.maxRows && records.length >= parseOptions.maxRows) {
              stream.destroy();
              return;
            }

            records.push(row);
          })
          .on('end', () => {
            const duration = Date.now() - startTime;
            this.logger.info('CSV buffer parsing completed', {
              rowCount,
              recordCount: records.length,
              duration: `${duration}ms`
            });

            resolve({
              success: true,
              records,
              rowCount,
              metadata: {
                totalRows: rowCount,
                recordCount: records.length,
                duration,
                encoding: parseOptions.encoding,
                separator: parseOptions.separator
              }
            });
          })
          .on('error', (error) => {
            this.logger.error('CSV buffer parsing failed', {
              error: error.message,
              rowCount
            });
            reject(new CSVParserError(
              `Failed to parse CSV buffer: ${error.message}`,
              'CSV_BUFFER_PARSE_ERROR',
              { rowCount, error: error.message }
            ));
          });
      });

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('CSV buffer parsing failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      throw new CSVParserError(
        `Failed to parse CSV buffer: ${error.message}`,
        'CSV_BUFFER_PARSE_ERROR',
        {
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Parse CSV with streaming (for large files)
   * @param {string} filePath - Path to CSV file
   * @param {Function} onData - Callback for each row
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Parsing summary
   */
  async parseStream(filePath, onData, options = {}) {
    const startTime = Date.now();
    let rowCount = 0;
    let processedCount = 0;
    const parseOptions = { ...this.options, ...options };

    try {
      this.logger.info('Starting CSV streaming parse', {
        filePath: filePath.substring(filePath.lastIndexOf('/') + 1)
      });

      await new Promise((resolve, reject) => {
        createReadStream(filePath, { encoding: parseOptions.encoding })
          .pipe(csv({
            separator: parseOptions.separator,
            skipLines: parseOptions.skipLines || 0,
            headers: parseOptions.headers,
            mapValues: ({ value }) => parseOptions.trim ? value.trim() : value
          }))
          .on('data', async (row) => {
            rowCount++;

            // Skip empty rows
            if (parseOptions.skipEmptyLines && isEmptyRow(row)) {
              return;
            }

            // Check max rows limit
            if (parseOptions.maxRows && processedCount >= parseOptions.maxRows) {
              this.destroy();
              return;
            }

            try {
              await onData(row, rowCount);
              processedCount++;
            } catch (error) {
              this.logger.warn('Error processing row', {
                rowCount,
                error: error.message
              });
            }
          })
          .on('end', () => {
            const duration = Date.now() - startTime;
            this.logger.info('CSV streaming parse completed', {
              rowCount,
              processedCount,
              duration: `${duration}ms`
            });
            resolve();
          })
          .on('error', (error) => {
            this.logger.error('CSV streaming parse failed', {
              error: error.message,
              rowCount
            });
            reject(error);
          });
      });

      const duration = Date.now() - startTime;

      return {
        success: true,
        rowCount,
        processedCount,
        metadata: {
          totalRows: rowCount,
          processedCount,
          duration,
          encoding: parseOptions.encoding
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('CSV streaming parse failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      throw new CSVParserError(
        `Failed to stream parse CSV file: ${error.message}`,
        'CSV_STREAM_PARSE_ERROR',
        {
          filePath,
          rowCount,
          processedCount,
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Detect CSV delimiter
   * @param {string} filePath - Path to CSV file
   * @param {Array} delimiters - Possible delimiters to test
   * @returns {Promise<string>} Detected delimiter
   */
  async detectDelimiter(filePath, delimiters = [',', ';', '\t', '|']) {
    try {
      const sampleSize = 1000; // Read first 1000 characters
      const buffer = Buffer.alloc(sampleSize);
      
      const fs = await import('fs/promises');
      const fileHandle = await fs.open(filePath, 'r');
      await fileHandle.read(buffer, 0, sampleSize, 0);
      await fileHandle.close();
      
      const sample = buffer.toString('utf8');
      
      // Count occurrences of each delimiter
      const counts = delimiters.map(delimiter => ({
        delimiter,
        count: (sample.match(new RegExp(`\\${delimiter}`, 'g')) || []).length
      }));
      
      // Return delimiter with highest count
      counts.sort((a, b) => b.count - a.count);
      const detected = counts[0].delimiter;
      
      this.logger.info('CSV delimiter detected', {
        detected,
        counts: counts.map(c => `${c.delimiter}:${c.count}`)
      });
      
      return detected;

    } catch (error) {
      this.logger.warn('Failed to detect delimiter, using default comma', {
        error: error.message
      });
      return ',';
    }
  }

  /**
   * Validate CSV structure
   * @param {string} filePath - Path to CSV file
   * @param {Array} requiredHeaders - Required column headers
   * @param {Object} options - Validation options
   * @returns {Promise<Object>} Validation result
   */
  async validate(filePath, requiredHeaders = [], options = {}) {
    try {
      const { records, metadata } = await this.parseFile(filePath, {
        ...options,
        maxRows: 10 // Only parse first 10 rows for validation
      });

      if (records.length === 0) {
        return {
          valid: false,
          errors: ['File contains no data'],
          warnings: []
        };
      }

      const errors = [];
      const warnings = [];
      const headers = Object.keys(records[0]);

      // Check required headers
      for (const requiredHeader of requiredHeaders) {
        if (!headers.includes(requiredHeader)) {
          errors.push(`Missing required header: ${requiredHeader}`);
        }
      }

      // Check for empty headers
      if (headers.some(h => !h || h.trim() === '')) {
        warnings.push('File contains empty column headers');
      }

      // Check for duplicate headers
      const duplicates = headers.filter((h, i) => headers.indexOf(h) !== i);
      if (duplicates.length > 0) {
        warnings.push(`Duplicate headers found: ${duplicates.join(', ')}`);
      }

      return {
        valid: errors.length === 0,
        errors,
        warnings,
        headers,
        rowCount: metadata.recordCount,
        sample: records.slice(0, 3)
      };

    } catch (error) {
      return {
        valid: false,
        errors: [`Validation failed: ${error.message}`],
        warnings: []
      };
    }
  }
}

/**
 * Helper function to check if a row is empty
 * @param {Object} row - Row object
 * @returns {boolean} True if row is empty
 */
function isEmptyRow(row) {
  return Object.values(row).every(value => 
    value === null || value === undefined || value === ''
  );
}

/**
 * Create a CSV parser instance
 * @param {Object} options - Parser options
 * @returns {CSVParser} CSV parser instance
 */
export function createCSVParser(options = {}) {
  return new CSVParser(options);
}

// Export default instance
export default new CSVParser();

