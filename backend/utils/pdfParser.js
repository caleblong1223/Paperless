// PDF Parser Utility
// Provides PDF text extraction and tabular data parsing
// Task 19.1 - File Parser Service for External Data Import

import { readFile } from 'fs/promises';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('PDFParser');

// Lazy load pdf-parse to keep it optional
let pdfParseModule = null;

async function ensurePDFParse() {
  if (!pdfParseModule) {
    pdfParseModule = (await import('pdf-parse/lib/pdf-parse.js')).default;
  }
  return pdfParseModule;
}

/**
 * PDF Parser Error
 */
export class PDFParserError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'PDFParserError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * PDF Parser Utility Class
 * Provides methods for extracting text and tabular data from PDF files
 */
export class PDFParser {
  constructor(options = {}) {
    this.options = {
      extractText: options.extractText !== false,
      extractTables: options.extractTables !== false,
      tableSeparator: options.tableSeparator || /\s{2,}|\t/, // Multiple spaces or tab
      maxPages: options.maxPages || null,
      ...options
    };
    this.logger = logger;
  }

  /**
   * Parse PDF file
   * @param {string} filePath - Path to PDF file
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Parsed data with metadata
   */
  async parseFile(filePath, options = {}) {
    const startTime = Date.now();
    const parseOptions = { ...this.options, ...options };

    try {
      this.logger.info('Starting PDF file parsing', {
        filePath: filePath.substring(filePath.lastIndexOf('/') + 1),
        options: parseOptions
      });

      const pdfParse = await ensurePDFParse();
      const dataBuffer = await readFile(filePath);
      
      const pdfData = await pdfParse(dataBuffer, {
        max: parseOptions.maxPages
      });

      const result = {
        text: pdfData.text,
        pages: pdfData.numpages,
        info: pdfData.info,
        metadata: pdfData.metadata,
        version: pdfData.version
      };

      // Extract tables if requested
      if (parseOptions.extractTables) {
        result.tables = this.extractTables(pdfData.text, parseOptions);
      }

      const duration = Date.now() - startTime;
      this.logger.info('PDF file parsing completed', {
        pages: result.pages,
        textLength: result.text.length,
        tableCount: result.tables ? result.tables.length : 0,
        duration: `${duration}ms`
      });

      return {
        success: true,
        ...result,
        metadata: {
          ...result.metadata,
          duration,
          filePath: filePath.substring(filePath.lastIndexOf('/') + 1)
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('PDF file parsing failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      throw new PDFParserError(
        `Failed to parse PDF file: ${error.message}`,
        'PDF_PARSE_ERROR',
        {
          filePath,
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Parse PDF from buffer
   * @param {Buffer} buffer - PDF file buffer
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Parsed data with metadata
   */
  async parseBuffer(buffer, options = {}) {
    const startTime = Date.now();
    const parseOptions = { ...this.options, ...options };

    try {
      this.logger.info('Starting PDF buffer parsing', {
        bufferSize: buffer.length,
        options: parseOptions
      });

      const pdfParse = await ensurePDFParse();
      const pdfData = await pdfParse(buffer, {
        max: parseOptions.maxPages
      });

      const result = {
        text: pdfData.text,
        pages: pdfData.numpages,
        info: pdfData.info,
        metadata: pdfData.metadata,
        version: pdfData.version
      };

      // Extract tables if requested
      if (parseOptions.extractTables) {
        result.tables = this.extractTables(pdfData.text, parseOptions);
      }

      const duration = Date.now() - startTime;
      this.logger.info('PDF buffer parsing completed', {
        pages: result.pages,
        textLength: result.text.length,
        tableCount: result.tables ? result.tables.length : 0,
        duration: `${duration}ms`
      });

      return {
        success: true,
        ...result,
        metadata: {
          ...result.metadata,
          duration
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('PDF buffer parsing failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      throw new PDFParserError(
        `Failed to parse PDF buffer: ${error.message}`,
        'PDF_BUFFER_PARSE_ERROR',
        {
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Extract tables from PDF text
   * @param {string} text - Extracted PDF text
   * @param {Object} options - Extraction options
   * @returns {Array} Array of extracted tables
   */
  extractTables(text, options = {}) {
    const tables = [];
    const lines = text.split('\n').filter(line => line.trim());

    let currentTable = [];
    let inTable = false;
    let columnCount = 0;

    for (const line of lines) {
      // Split line by separator (multiple spaces or tabs)
      const cells = line.split(options.tableSeparator || /\s{2,}|\t/)
        .map(cell => cell.trim())
        .filter(cell => cell);

      // Detect table start/end based on consistent column count
      if (cells.length >= 2) {
        if (!inTable) {
          // Starting a new table
          inTable = true;
          columnCount = cells.length;
          currentTable = [cells];
        } else if (cells.length === columnCount) {
          // Continue current table
          currentTable.push(cells);
        } else {
          // Column count changed, end current table
          if (currentTable.length > 1) {
            tables.push(this.formatTable(currentTable));
          }
          // Start new table
          columnCount = cells.length;
          currentTable = [cells];
        }
      } else if (inTable) {
        // End of table (non-table content)
        if (currentTable.length > 1) {
          tables.push(this.formatTable(currentTable));
        }
        currentTable = [];
        inTable = false;
      }
    }

    // Add last table if exists
    if (currentTable.length > 1) {
      tables.push(this.formatTable(currentTable));
    }

    this.logger.debug('Tables extracted from PDF', {
      tableCount: tables.length,
      tableSizes: tables.map(t => `${t.headers.length}x${t.rows.length}`)
    });

    return tables;
  }

  /**
   * Format table data with headers and rows
   * @param {Array} tableData - Raw table data
   * @returns {Object} Formatted table object
   */
  formatTable(tableData) {
    if (tableData.length === 0) {
      return { headers: [], rows: [] };
    }

    const headers = tableData[0];
    const rows = tableData.slice(1);

    return {
      headers,
      rows,
      rowCount: rows.length,
      columnCount: headers.length,
      data: rows.map(row => {
        const obj = {};
        headers.forEach((header, index) => {
          obj[header] = row[index] || '';
        });
        return obj;
      })
    };
  }

  /**
   * Extract specific section from PDF text
   * @param {string} text - PDF text
   * @param {string} startMarker - Start marker text
   * @param {string} endMarker - End marker text (optional)
   * @returns {string} Extracted section
   */
  extractSection(text, startMarker, endMarker = null) {
    try {
      const startIndex = text.indexOf(startMarker);
      if (startIndex === -1) {
        this.logger.warn('Start marker not found', { startMarker });
        return '';
      }

      if (endMarker) {
        const endIndex = text.indexOf(endMarker, startIndex + startMarker.length);
        if (endIndex === -1) {
          this.logger.warn('End marker not found', { endMarker });
          return text.substring(startIndex + startMarker.length);
        }
        return text.substring(startIndex + startMarker.length, endIndex);
      }

      return text.substring(startIndex + startMarker.length);

    } catch (error) {
      this.logger.error('Section extraction failed', {
        error: error.message,
        startMarker,
        endMarker
      });
      return '';
    }
  }

  /**
   * Search for patterns in PDF text
   * @param {string} text - PDF text
   * @param {RegExp|string} pattern - Search pattern
   * @returns {Array} Array of matches
   */
  search(text, pattern) {
    try {
      const regex = typeof pattern === 'string' ? new RegExp(pattern, 'gi') : pattern;
      const matches = text.match(regex) || [];

      this.logger.debug('Pattern search completed', {
        pattern: pattern.toString(),
        matchCount: matches.length
      });

      return matches;

    } catch (error) {
      this.logger.error('Pattern search failed', {
        error: error.message,
        pattern: pattern.toString()
      });
      return [];
    }
  }

  /**
   * Extract key-value pairs from PDF text
   * @param {string} text - PDF text
   * @param {Array} keys - Array of keys to extract
   * @param {string} separator - Separator between key and value (default: ':')
   * @returns {Object} Extracted key-value pairs
   */
  extractKeyValues(text, keys, separator = ':') {
    const result = {};

    for (const key of keys) {
      try {
        // Create pattern to match "Key: Value" or "Key:Value"
        const pattern = new RegExp(`${key}\\s*${separator}\\s*([^\\n]+)`, 'i');
        const match = text.match(pattern);

        if (match && match[1]) {
          result[key] = match[1].trim();
        } else {
          result[key] = null;
          this.logger.debug('Key not found in PDF', { key });
        }

      } catch (error) {
        this.logger.warn('Key extraction failed', {
          key,
          error: error.message
        });
        result[key] = null;
      }
    }

    this.logger.debug('Key-value extraction completed', {
      totalKeys: keys.length,
      extractedKeys: Object.values(result).filter(v => v !== null).length
    });

    return result;
  }

  /**
   * Validate PDF structure
   * @param {string} filePath - Path to PDF file
   * @param {Array} requiredText - Required text markers
   * @param {Object} options - Validation options
   * @returns {Promise<Object>} Validation result
   */
  async validate(filePath, requiredText = [], options = {}) {
    try {
      const result = await this.parseFile(filePath, options);

      const errors = [];
      const warnings = [];

      // Check if PDF has text content
      if (!result.text || result.text.trim().length === 0) {
        errors.push('PDF contains no extractable text');
      }

      // Check for required text markers
      for (const marker of requiredText) {
        if (!result.text.includes(marker)) {
          errors.push(`Required text not found: ${marker}`);
        }
      }

      // Check table extraction
      if (options.extractTables && (!result.tables || result.tables.length === 0)) {
        warnings.push('No tables detected in PDF');
      }

      return {
        valid: errors.length === 0,
        errors,
        warnings,
        pages: result.pages,
        textLength: result.text.length,
        tableCount: result.tables ? result.tables.length : 0,
        sample: result.text.substring(0, 500) // First 500 characters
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
 * Create a PDF parser instance
 * @param {Object} options - Parser options
 * @returns {PDFParser} PDF parser instance
 */
export function createPDFParser(options = {}) {
  return new PDFParser(options);
}

// Export default instance
export default new PDFParser();

