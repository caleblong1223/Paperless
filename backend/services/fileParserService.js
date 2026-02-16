// File Parser Service
// Orchestrates CSV, Excel, and PDF parsing with auto-format detection
// Task 19.1 - File Parser Service for External Data Import

import path from 'path';
import { readFile } from 'fs/promises';
import { ManufacturingLogger } from '../middleware/logger.js';
import csvParser from '../utils/csvParser.js';
import excelParser from '../utils/excelParser.js';
import pdfParser from '../utils/pdfParser.js';

const logger = new ManufacturingLogger('FileParserService');

/**
 * Supported file formats
 */
export const FILE_FORMATS = {
  CSV: 'csv',
  EXCEL: 'excel',
  PDF: 'pdf',
  UNKNOWN: 'unknown'
};

/**
 * File Parser Service Error
 */
export class FileParserError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'FileParserError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * File Parser Service Class
 * Main orchestrator for all file parsing operations
 */
export class FileParserService {
  constructor() {
    this.csvParser = csvParser;
    this.excelParser = excelParser;
    this.pdfParser = pdfParser;
    this.logger = logger;
  }

  /**
   * Detect file format from file path
   * @param {string} filePath - Path to file
   * @returns {string} Detected format
   */
  detectFormatFromPath(filePath) {
    const ext = path.extname(filePath).toLowerCase();

    switch (ext) {
      case '.csv':
      case '.txt':
        return FILE_FORMATS.CSV;
      case '.xlsx':
      case '.xls':
        return FILE_FORMATS.EXCEL;
      case '.pdf':
        return FILE_FORMATS.PDF;
      default:
        return FILE_FORMATS.UNKNOWN;
    }
  }

  /**
   * Detect file format from buffer (magic number detection)
   * @param {Buffer} buffer - File buffer
   * @returns {string} Detected format
   */
  detectFormatFromBuffer(buffer) {
    if (!buffer || buffer.length < 4) {
      return FILE_FORMATS.UNKNOWN;
    }

    // Check for Excel (XLSX) - PK\x03\x04 (ZIP signature)
    if (buffer[0] === 0x50 && buffer[1] === 0x4B && 
        buffer[2] === 0x03 && buffer[3] === 0x04) {
      return FILE_FORMATS.EXCEL;
    }

    // Check for PDF - %PDF
    if (buffer[0] === 0x25 && buffer[1] === 0x50 && 
        buffer[2] === 0x44 && buffer[3] === 0x46) {
      return FILE_FORMATS.PDF;
    }

    // Check for older Excel (XLS) - D0 CF 11 E0 (OLE2 signature)
    if (buffer[0] === 0xD0 && buffer[1] === 0xCF && 
        buffer[2] === 0x11 && buffer[3] === 0xE0) {
      return FILE_FORMATS.EXCEL;
    }

    // Default to CSV for text-like content
    const sample = buffer.slice(0, 1024).toString('utf8', 0, Math.min(1024, buffer.length));
    if (this.looksLikeCSV(sample)) {
      return FILE_FORMATS.CSV;
    }

    return FILE_FORMATS.UNKNOWN;
  }

  /**
   * Check if content looks like CSV
   * @param {string} sample - Sample text
   * @returns {boolean} True if content looks like CSV
   */
  looksLikeCSV(sample) {
    // Check for common delimiters
    const delimiters = [',', ';', '\t', '|'];
    const lines = sample.split('\n').filter(l => l.trim());
    
    if (lines.length < 2) return false;

    for (const delimiter of delimiters) {
      const firstLineCount = (lines[0].match(new RegExp(`\\${delimiter}`, 'g')) || []).length;
      if (firstLineCount > 0) {
        // Check if other lines have similar delimiter count
        const similarLines = lines.slice(1, 5).filter(line => {
          const count = (line.match(new RegExp(`\\${delimiter}`, 'g')) || []).length;
          return Math.abs(count - firstLineCount) <= 1;
        });
        
        if (similarLines.length >= Math.min(2, lines.length - 1)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Parse file with auto-format detection
   * @param {string} filePath - Path to file
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Parsed data
   */
  async parseFile(filePath, options = {}) {
    const startTime = Date.now();

    try {
      this.logger.info('Starting file parsing', {
        filePath: path.basename(filePath),
        options
      });

      // Detect format from path
      let format = this.detectFormatFromPath(filePath);

      // If unknown or forced detection, read file to detect format
      if (format === FILE_FORMATS.UNKNOWN || options.autoDetect) {
        const buffer = await readFile(filePath);
        format = this.detectFormatFromBuffer(buffer);
      }

      if (format === FILE_FORMATS.UNKNOWN) {
        throw new FileParserError(
          'Unable to determine file format',
          'UNKNOWN_FORMAT',
          { filePath: path.basename(filePath) }
        );
      }

      this.logger.info('File format detected', {
        filePath: path.basename(filePath),
        format
      });

      // Parse based on detected format
      let result;
      switch (format) {
        case FILE_FORMATS.CSV:
          result = await this.csvParser.parseFile(filePath, options.csv || options);
          break;
        case FILE_FORMATS.EXCEL:
          result = await this.excelParser.parseFile(filePath, options.excel || options);
          break;
        case FILE_FORMATS.PDF:
          result = await this.pdfParser.parseFile(filePath, options.pdf || options);
          break;
        default:
          throw new FileParserError(
            `Unsupported file format: ${format}`,
            'UNSUPPORTED_FORMAT',
            { format }
          );
      }

      const duration = Date.now() - startTime;
      this.logger.info('File parsing completed', {
        filePath: path.basename(filePath),
        format,
        duration: `${duration}ms`
      });

      return {
        ...result,
        format,
        filePath: path.basename(filePath),
        parseTime: duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('File parsing failed', {
        filePath: path.basename(filePath),
        error: error.message,
        duration: `${duration}ms`
      });

      if (error instanceof FileParserError) {
        throw error;
      }

      throw new FileParserError(
        `File parsing failed: ${error.message}`,
        'PARSE_ERROR',
        {
          filePath: path.basename(filePath),
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Parse buffer with format detection
   * @param {Buffer} buffer - File buffer
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Parsed data
   */
  async parseBuffer(buffer, options = {}) {
    const startTime = Date.now();

    try {
      this.logger.info('Starting buffer parsing', {
        bufferSize: buffer.length,
        options
      });

      // Detect format from buffer
      const format = this.detectFormatFromBuffer(buffer);

      if (format === FILE_FORMATS.UNKNOWN) {
        throw new FileParserError(
          'Unable to determine buffer format',
          'UNKNOWN_FORMAT',
          { bufferSize: buffer.length }
        );
      }

      this.logger.info('Buffer format detected', { format });

      // Parse based on detected format
      let result;
      switch (format) {
        case FILE_FORMATS.CSV:
          result = await this.csvParser.parseBuffer(buffer, options.csv || options);
          break;
        case FILE_FORMATS.EXCEL:
          result = await this.excelParser.parseBuffer(buffer, options.excel || options);
          break;
        case FILE_FORMATS.PDF:
          result = await this.pdfParser.parseBuffer(buffer, options.pdf || options);
          break;
        default:
          throw new FileParserError(
            `Unsupported buffer format: ${format}`,
            'UNSUPPORTED_FORMAT',
            { format }
          );
      }

      const duration = Date.now() - startTime;
      this.logger.info('Buffer parsing completed', {
        format,
        duration: `${duration}ms`
      });

      return {
        ...result,
        format,
        parseTime: duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('Buffer parsing failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      if (error instanceof FileParserError) {
        throw error;
      }

      throw new FileParserError(
        `Buffer parsing failed: ${error.message}`,
        'PARSE_ERROR',
        {
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Validate file before parsing
   * @param {string} filePath - Path to file
   * @param {Object} validationRules - Validation rules
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Validation result
   */
  async validateFile(filePath, validationRules = {}, options = {}) {
    try {
      this.logger.info('Starting file validation', {
        filePath: path.basename(filePath),
        rules: validationRules
      });

      // Detect format
      const format = this.detectFormatFromPath(filePath);

      if (format === FILE_FORMATS.UNKNOWN) {
        return {
          valid: false,
          errors: ['Unknown file format'],
          warnings: [],
          format
        };
      }

      // Validate based on format
      let result;
      const requiredHeaders = validationRules.requiredHeaders || [];

      switch (format) {
        case FILE_FORMATS.CSV:
          result = await this.csvParser.validate(filePath, requiredHeaders, options.csv || options);
          break;
        case FILE_FORMATS.EXCEL:
          result = await this.excelParser.validate(filePath, requiredHeaders, options.excel || options);
          break;
        case FILE_FORMATS.PDF:
          const requiredText = validationRules.requiredText || [];
          result = await this.pdfParser.validate(filePath, requiredText, options.pdf || options);
          break;
        default:
          result = {
            valid: false,
            errors: [`Unsupported format for validation: ${format}`],
            warnings: []
          };
      }

      this.logger.info('File validation completed', {
        filePath: path.basename(filePath),
        valid: result.valid,
        errorCount: result.errors.length,
        warningCount: result.warnings.length
      });

      return {
        ...result,
        format,
        filePath: path.basename(filePath)
      };

    } catch (error) {
      this.logger.error('File validation failed', {
        filePath: path.basename(filePath),
        error: error.message
      });

      return {
        valid: false,
        errors: [`Validation failed: ${error.message}`],
        warnings: [],
        format: FILE_FORMATS.UNKNOWN
      };
    }
  }

  /**
   * Get file information without parsing
   * @param {string} filePath - Path to file
   * @returns {Promise<Object>} File information
   */
  async getFileInfo(filePath) {
    try {
      const fs = await import('fs/promises');
      const stats = await fs.stat(filePath);
      const buffer = await fs.readFile(filePath);
      const format = this.detectFormatFromBuffer(buffer);

      const info = {
        fileName: path.basename(filePath),
        fileSize: stats.size,
        format,
        extension: path.extname(filePath).toLowerCase(),
        created: stats.birthtime,
        modified: stats.mtime,
        accessible: true
      };

      // Add format-specific info
      if (format === FILE_FORMATS.EXCEL) {
        try {
          const sheetNames = await this.excelParser.getSheetNames(filePath);
          info.sheetCount = sheetNames.length;
          info.sheetNames = sheetNames;
        } catch (error) {
          this.logger.warn('Failed to get Excel sheet info', { error: error.message });
        }
      }

      this.logger.info('File info retrieved', info);

      return info;

    } catch (error) {
      this.logger.error('Failed to get file info', {
        filePath: path.basename(filePath),
        error: error.message
      });

      throw new FileParserError(
        `Failed to get file info: ${error.message}`,
        'FILE_INFO_ERROR',
        {
          filePath: path.basename(filePath),
          error: error.message
        }
      );
    }
  }

  /**
   * Parse multiple files in batch
   * @param {Array<string>} filePaths - Array of file paths
   * @param {Object} options - Parsing options
   * @returns {Promise<Array>} Array of parsed results
   */
  async parseMultipleFiles(filePaths, options = {}) {
    const startTime = Date.now();
    const results = [];

    this.logger.info('Starting batch file parsing', {
      fileCount: filePaths.length
    });

    for (const filePath of filePaths) {
      try {
        const result = await this.parseFile(filePath, options);
        results.push({
          success: true,
          filePath: path.basename(filePath),
          data: result
        });
      } catch (error) {
        this.logger.error('File parsing failed in batch', {
          filePath: path.basename(filePath),
          error: error.message
        });
        results.push({
          success: false,
          filePath: path.basename(filePath),
          error: error.message,
          code: error.code || 'PARSE_ERROR'
        });
      }
    }

    const duration = Date.now() - startTime;
    const successCount = results.filter(r => r.success).length;

    this.logger.info('Batch file parsing completed', {
      total: filePaths.length,
      succeeded: successCount,
      failed: filePaths.length - successCount,
      duration: `${duration}ms`
    });

    return {
      results,
      summary: {
        total: filePaths.length,
        succeeded: successCount,
        failed: filePaths.length - successCount,
        duration
      }
    };
  }
}

// Create and export singleton instance
const fileParserService = new FileParserService();
export default fileParserService;

// Named exports
export { csvParser, excelParser, pdfParser };

