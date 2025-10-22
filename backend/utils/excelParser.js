// Excel Parser Utility
// Provides Excel file parsing using ExcelJS with streaming support
// Task 19.1 - File Parser Service for External Data Import

import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('ExcelParser');

// Lazy load ExcelJS to keep it optional
let ExcelJSModule = null;

async function ensureExcelJS() {
  if (!ExcelJSModule) {
    ExcelJSModule = await import('exceljs');
  }
  return ExcelJSModule.default;
}

/**
 * Excel Parser Error
 */
export class ExcelParserError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'ExcelParserError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Excel Parser Utility Class
 * Provides methods for parsing Excel files (.xlsx, .xls)
 */
export class ExcelParser {
  constructor(options = {}) {
    this.options = {
      sheetName: options.sheetName || null, // Parse specific sheet by name
      sheetIndex: options.sheetIndex !== undefined ? options.sheetIndex : 0, // Default to first sheet
      headerRow: options.headerRow || 1, // Row number containing headers
      skipEmptyRows: options.skipEmptyRows !== false,
      trim: options.trim !== false,
      maxRows: options.maxRows || null,
      dateFormat: options.dateFormat || 'MM/DD/YYYY',
      ...options
    };
    this.logger = logger;
  }

  /**
   * Parse Excel file
   * @param {string} filePath - Path to Excel file
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Parsed data with metadata
   */
  async parseFile(filePath, options = {}) {
    const startTime = Date.now();
    const parseOptions = { ...this.options, ...options };

    try {
      this.logger.info('Starting Excel file parsing', {
        filePath: filePath.substring(filePath.lastIndexOf('/') + 1),
        options: parseOptions
      });

      const ExcelJS = await ensureExcelJS();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);

      // Get target worksheet
      const worksheet = this.getWorksheet(workbook, parseOptions);
      
      if (!worksheet) {
        throw new ExcelParserError(
          'Worksheet not found',
          'WORKSHEET_NOT_FOUND',
          { sheetName: parseOptions.sheetName, sheetIndex: parseOptions.sheetIndex }
        );
      }

      // Parse worksheet data
      const result = this.parseWorksheet(worksheet, parseOptions);

      const duration = Date.now() - startTime;
      this.logger.info('Excel file parsing completed', {
        recordCount: result.records.length,
        sheetName: worksheet.name,
        duration: `${duration}ms`
      });

      return {
        success: true,
        ...result,
        metadata: {
          ...result.metadata,
          duration,
          filePath: filePath.substring(filePath.lastIndexOf('/') + 1),
          sheetName: worksheet.name,
          totalSheets: workbook.worksheets.length
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('Excel file parsing failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      throw new ExcelParserError(
        `Failed to parse Excel file: ${error.message}`,
        'EXCEL_PARSE_ERROR',
        {
          filePath,
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Parse Excel from buffer
   * @param {Buffer} buffer - Excel file buffer
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Parsed data with metadata
   */
  async parseBuffer(buffer, options = {}) {
    const startTime = Date.now();
    const parseOptions = { ...this.options, ...options };

    try {
      this.logger.info('Starting Excel buffer parsing', {
        bufferSize: buffer.length,
        options: parseOptions
      });

      const ExcelJS = await ensureExcelJS();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);

      // Get target worksheet
      const worksheet = this.getWorksheet(workbook, parseOptions);
      
      if (!worksheet) {
        throw new ExcelParserError(
          'Worksheet not found',
          'WORKSHEET_NOT_FOUND',
          { sheetName: parseOptions.sheetName, sheetIndex: parseOptions.sheetIndex }
        );
      }

      // Parse worksheet data
      const result = this.parseWorksheet(worksheet, parseOptions);

      const duration = Date.now() - startTime;
      this.logger.info('Excel buffer parsing completed', {
        recordCount: result.records.length,
        sheetName: worksheet.name,
        duration: `${duration}ms`
      });

      return {
        success: true,
        ...result,
        metadata: {
          ...result.metadata,
          duration,
          sheetName: worksheet.name,
          totalSheets: workbook.worksheets.length
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('Excel buffer parsing failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      throw new ExcelParserError(
        `Failed to parse Excel buffer: ${error.message}`,
        'EXCEL_BUFFER_PARSE_ERROR',
        {
          error: error.message,
          duration
        }
      );
    }
  }

  /**
   * Get worksheet from workbook
   * @param {Workbook} workbook - ExcelJS workbook
   * @param {Object} options - Parsing options
   * @returns {Worksheet} Excel worksheet
   */
  getWorksheet(workbook, options) {
    // Try to get worksheet by name first
    if (options.sheetName) {
      const worksheet = workbook.getWorksheet(options.sheetName);
      if (worksheet) {
        return worksheet;
      }
      this.logger.warn('Worksheet not found by name, trying index', {
        sheetName: options.sheetName
      });
    }

    // Get worksheet by index
    const worksheet = workbook.worksheets[options.sheetIndex];
    if (!worksheet) {
      this.logger.error('Worksheet not found by index', {
        sheetIndex: options.sheetIndex,
        availableSheets: workbook.worksheets.length
      });
    }

    return worksheet;
  }

  /**
   * Parse worksheet data
   * @param {Worksheet} worksheet - ExcelJS worksheet
   * @param {Object} options - Parsing options
   * @returns {Object} Parsed records and metadata
   */
  parseWorksheet(worksheet, options) {
    const records = [];
    let headers = [];
    let rowCount = 0;
    let emptyRowCount = 0;

    // Get headers from specified row
    const headerRow = worksheet.getRow(options.headerRow);
    headers = headerRow.values.slice(1).map(h => {
      if (h === null || h === undefined) return '';
      return options.trim ? String(h).trim() : String(h);
    }).filter(h => h !== ''); // Remove empty headers

    if (headers.length === 0) {
      throw new ExcelParserError(
        'No headers found in specified row',
        'NO_HEADERS_FOUND',
        { headerRow: options.headerRow }
      );
    }

    this.logger.debug('Headers extracted', {
      headerCount: headers.length,
      headers: headers.slice(0, 10) // Log first 10 headers
    });

    // Parse data rows (starting after header row)
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      // Skip header row and rows before it
      if (rowNumber <= options.headerRow) {
        return;
      }

      rowCount++;

      // Check max rows limit
      if (options.maxRows && records.length >= options.maxRows) {
        return;
      }

      // Build record object
      const record = {};
      let isEmpty = true;

      row.values.slice(1).forEach((cellValue, index) => {
        if (index >= headers.length) return; // Skip columns without headers

        const header = headers[index];
        let value = cellValue;

        // Handle different cell types
        if (value !== null && value !== undefined) {
          isEmpty = false;

          // Handle dates
          if (value instanceof Date) {
            value = value.toISOString();
          }
          // Handle rich text
          else if (typeof value === 'object' && value.richText) {
            value = value.richText.map(t => t.text).join('');
          }
          // Handle formulas
          else if (typeof value === 'object' && value.formula) {
            value = value.result;
          }
          // Convert to string and trim if needed
          else {
            value = String(value);
            if (options.trim) {
              value = value.trim();
            }
          }
        } else {
          value = '';
        }

        record[header] = value;
      });

      // Skip empty rows if configured
      if (options.skipEmptyRows && isEmpty) {
        emptyRowCount++;
        return;
      }

      records.push(record);
    });

    return {
      records,
      headers,
      rowCount,
      metadata: {
        totalRows: rowCount,
        recordCount: records.length,
        emptyRowCount,
        headerRow: options.headerRow,
        columnCount: headers.length
      }
    };
  }

  /**
   * Get all sheet names from Excel file
   * @param {string} filePath - Path to Excel file
   * @returns {Promise<Array>} Array of sheet names
   */
  async getSheetNames(filePath) {
    try {
      const ExcelJS = await ensureExcelJS();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);

      const sheetNames = workbook.worksheets.map(ws => ws.name);
      
      this.logger.info('Sheet names extracted', {
        filePath: filePath.substring(filePath.lastIndexOf('/') + 1),
        sheetCount: sheetNames.length,
        sheetNames
      });

      return sheetNames;

    } catch (error) {
      this.logger.error('Failed to get sheet names', {
        error: error.message
      });
      throw new ExcelParserError(
        `Failed to get sheet names: ${error.message}`,
        'GET_SHEETS_ERROR',
        { filePath, error: error.message }
      );
    }
  }

  /**
   * Validate Excel file structure
   * @param {string} filePath - Path to Excel file
   * @param {Array} requiredHeaders - Required column headers
   * @param {Object} options - Validation options
   * @returns {Promise<Object>} Validation result
   */
  async validate(filePath, requiredHeaders = [], options = {}) {
    try {
      const result = await this.parseFile(filePath, {
        ...options,
        maxRows: 10 // Only parse first 10 rows for validation
      });

      if (result.records.length === 0) {
        return {
          valid: false,
          errors: ['File contains no data'],
          warnings: []
        };
      }

      const errors = [];
      const warnings = [];
      const { headers } = result;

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
        rowCount: result.metadata.recordCount,
        sheetName: result.metadata.sheetName,
        sample: result.records.slice(0, 3)
      };

    } catch (error) {
      return {
        valid: false,
        errors: [`Validation failed: ${error.message}`],
        warnings: []
      };
    }
  }

  /**
   * Parse all sheets from Excel file
   * @param {string} filePath - Path to Excel file
   * @param {Object} options - Parsing options
   * @returns {Promise<Object>} Parsed data for all sheets
   */
  async parseAllSheets(filePath, options = {}) {
    const startTime = Date.now();

    try {
      this.logger.info('Starting multi-sheet Excel parsing', {
        filePath: filePath.substring(filePath.lastIndexOf('/') + 1)
      });

      const ExcelJS = await ensureExcelJS();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.readFile(filePath);

      const sheets = {};
      let totalRecords = 0;

      for (const worksheet of workbook.worksheets) {
        try {
          const result = this.parseWorksheet(worksheet, options);
          sheets[worksheet.name] = result;
          totalRecords += result.records.length;
        } catch (error) {
          this.logger.warn('Failed to parse worksheet', {
            sheetName: worksheet.name,
            error: error.message
          });
          sheets[worksheet.name] = {
            error: error.message,
            records: [],
            headers: []
          };
        }
      }

      const duration = Date.now() - startTime;
      this.logger.info('Multi-sheet Excel parsing completed', {
        sheetCount: Object.keys(sheets).length,
        totalRecords,
        duration: `${duration}ms`
      });

      return {
        success: true,
        sheets,
        metadata: {
          sheetCount: Object.keys(sheets).length,
          totalRecords,
          duration,
          filePath: filePath.substring(filePath.lastIndexOf('/') + 1)
        }
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      this.logger.error('Multi-sheet Excel parsing failed', {
        error: error.message,
        duration: `${duration}ms`
      });

      throw new ExcelParserError(
        `Failed to parse all sheets: ${error.message}`,
        'MULTI_SHEET_PARSE_ERROR',
        {
          filePath,
          error: error.message,
          duration
        }
      );
    }
  }
}

/**
 * Create an Excel parser instance
 * @param {Object} options - Parser options
 * @returns {ExcelParser} Excel parser instance
 */
export function createExcelParser(options = {}) {
  return new ExcelParser(options);
}

// Export default instance
export default new ExcelParser();

