/**
 * Printer Error Utilities
 * Custom error classes and error handling for printer operations
 */

/**
 * Base Printer Error Class
 */
export class PrinterError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'PrinterError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Printer Service Error
 */
export class PrinterServiceError extends PrinterError {
  constructor(message, code, details = null) {
    super(message, code, details);
    this.name = 'PrinterServiceError';
  }
}

/**
 * ZPL Generator Error
 */
export class ZPLGeneratorError extends PrinterError {
  constructor(message, code, details = null) {
    super(message, code, details);
    this.name = 'ZPLGeneratorError';
  }
}

/**
 * Printer Communication Error
 */
export class PrinterCommunicationError extends PrinterError {
  constructor(message, code, details = null) {
    super(message, code, details);
    this.name = 'PrinterCommunicationError';
  }
}

/**
 * Print Job Error
 */
export class PrintJobError extends PrinterError {
  constructor(message, code, details = null) {
    super(message, code, details);
    this.name = 'PrintJobError';
  }
}

/**
 * Printer Configuration Error
 */
export class PrinterConfigurationError extends PrinterError {
  constructor(message, code, details = null) {
    super(message, code, details);
    this.name = 'PrinterConfigurationError';
  }
}

/**
 * Error codes for printer operations
 */
export const PRINTER_ERROR_CODES = {
  // General errors
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
  INVALID_INPUT: 'INVALID_INPUT',
  OPERATION_FAILED: 'OPERATION_FAILED',
  
  // Printer service errors
  PRINTER_NOT_FOUND: 'PRINTER_NOT_FOUND',
  PRINTER_OFFLINE: 'PRINTER_OFFLINE',
  PRINTER_ERROR: 'PRINTER_ERROR',
  QUEUE_FULL: 'QUEUE_FULL',
  JOB_NOT_FOUND: 'JOB_NOT_FOUND',
  JOB_IN_PROGRESS: 'JOB_IN_PROGRESS',
  REGISTRATION_FAILED: 'REGISTRATION_FAILED',
  STATUS_UPDATE_FAILED: 'STATUS_UPDATE_FAILED',
  JOB_ADD_FAILED: 'JOB_ADD_FAILED',
  PRINT_FAILED: 'PRINT_FAILED',
  UNSUPPORTED_PRINTER_TYPE: 'UNSUPPORTED_PRINTER_TYPE',
  INVALID_JOB_TYPE: 'INVALID_JOB_TYPE',
  
  // ZPL generator errors
  TEMPLATE_NOT_FOUND: 'TEMPLATE_NOT_FOUND',
  GENERATION_FAILED: 'GENERATION_FAILED',
  ZPL_GENERATION_FAILED: 'ZPL_GENERATION_FAILED',
  TEMPLATE_CREATION_FAILED: 'TEMPLATE_CREATION_FAILED',
  TEMPLATE_UPDATE_FAILED: 'TEMPLATE_UPDATE_FAILED',
  TEMPLATE_DELETION_FAILED: 'TEMPLATE_DELETION_FAILED',
  DEFAULT_TEMPLATE_PROTECTED: 'DEFAULT_TEMPLATE_PROTECTED',
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  PREVIEW_FAILED: 'PREVIEW_FAILED',
  INVALID_ZPL_START: 'INVALID_ZPL_START',
  INVALID_ZPL_END: 'INVALID_ZPL_END',
  UNBALANCED_COMMANDS: 'UNBALANCED_COMMANDS',
  
  // Communication errors
  CONNECTION_TIMEOUT: 'CONNECTION_TIMEOUT',
  CONNECTION_REFUSED: 'CONNECTION_REFUSED',
  NETWORK_ERROR: 'NETWORK_ERROR',
  PROTOCOL_ERROR: 'PROTOCOL_ERROR',
  
  // Configuration errors
  INVALID_CONFIG: 'INVALID_CONFIG',
  MISSING_CONFIG: 'MISSING_CONFIG',
  CONFIG_VALIDATION_FAILED: 'CONFIG_VALIDATION_FAILED'
};

/**
 * Error handler for printer operations
 */
export class PrinterErrorHandler {
  constructor() {
    this.errorCounts = new Map();
    this.errorThresholds = {
      maxErrorsPerMinute: 10,
      maxErrorsPerHour: 100,
      maxErrorsPerDay: 1000
    };
  }

  /**
   * Handle printer error
   */
  handleError(error, context = {}) {
    const errorKey = `${error.code}_${context.printerId || 'unknown'}`;
    const now = Date.now();
    
    // Track error counts
    if (!this.errorCounts.has(errorKey)) {
      this.errorCounts.set(errorKey, {
        count: 0,
        firstError: now,
        lastError: now,
        errors: []
      });
    }
    
    const errorData = this.errorCounts.get(errorKey);
    errorData.count++;
    errorData.lastError = now;
    errorData.errors.push({
      timestamp: now,
      error: error.message,
      context
    });
    
    // Clean up old errors (keep only last hour)
    const oneHourAgo = now - (60 * 60 * 1000);
    errorData.errors = errorData.errors.filter(e => e.timestamp > oneHourAgo);
    
    // Check error thresholds
    this.checkErrorThresholds(errorKey, errorData);
    
    return {
      error,
      context,
      errorCount: errorData.count,
      shouldRetry: this.shouldRetry(error, errorData),
      retryDelay: this.getRetryDelay(errorData.count)
    };
  }

  /**
   * Check if error should trigger threshold alerts
   */
  checkErrorThresholds(errorKey, errorData) {
    const now = Date.now();
    const oneMinuteAgo = now - (60 * 1000);
    const oneHourAgo = now - (60 * 60 * 1000);
    const oneDayAgo = now - (24 * 60 * 60 * 1000);
    
    // Count errors in different time windows
    const errorsLastMinute = errorData.errors.filter(e => e.timestamp > oneMinuteAgo).length;
    const errorsLastHour = errorData.errors.filter(e => e.timestamp > oneHourAgo).length;
    const errorsLastDay = errorData.errors.filter(e => e.timestamp > oneDayAgo).length;
    
    // Check thresholds
    if (errorsLastMinute >= this.errorThresholds.maxErrorsPerMinute) {
      console.warn(`High error rate detected: ${errorsLastMinute} errors in last minute for ${errorKey}`);
    }
    
    if (errorsLastHour >= this.errorThresholds.maxErrorsPerHour) {
      console.warn(`High error rate detected: ${errorsLastHour} errors in last hour for ${errorKey}`);
    }
    
    if (errorsLastDay >= this.errorThresholds.maxErrorsPerDay) {
      console.warn(`High error rate detected: ${errorsLastDay} errors in last day for ${errorKey}`);
    }
  }

  /**
   * Determine if operation should be retried
   */
  shouldRetry(error, errorData) {
    // Don't retry certain error types
    const nonRetryableErrors = [
      PRINTER_ERROR_CODES.INVALID_INPUT,
      PRINTER_ERROR_CODES.PRINTER_NOT_FOUND,
      PRINTER_ERROR_CODES.TEMPLATE_NOT_FOUND,
      PRINTER_ERROR_CODES.INVALID_CONFIG
    ];
    
    if (nonRetryableErrors.includes(error.code)) {
      return false;
    }
    
    // Don't retry if too many errors recently
    if (errorData.count > 5) {
      return false;
    }
    
    return true;
  }

  /**
   * Get retry delay based on error count
   */
  getRetryDelay(errorCount) {
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s
    return Math.min(1000 * Math.pow(2, errorCount - 1), 30000);
  }

  /**
   * Get error statistics
   */
  getErrorStatistics() {
    const stats = {
      totalErrors: 0,
      errorTypes: new Map(),
      printerErrors: new Map(),
      recentErrors: []
    };
    
    for (const [errorKey, errorData] of this.errorCounts) {
      stats.totalErrors += errorData.count;
      
      // Group by error type
      const errorType = errorKey.split('_')[0];
      stats.errorTypes.set(errorType, (stats.errorTypes.get(errorType) || 0) + errorData.count);
      
      // Group by printer
      const printerId = errorKey.split('_').slice(1).join('_');
      stats.printerErrors.set(printerId, (stats.printerErrors.get(printerId) || 0) + errorData.count);
      
      // Recent errors (last hour)
      const oneHourAgo = Date.now() - (60 * 60 * 1000);
      const recentErrors = errorData.errors.filter(e => e.timestamp > oneHourAgo);
      stats.recentErrors.push(...recentErrors);
    }
    
    return stats;
  }

  /**
   * Clear error counts
   */
  clearErrorCounts() {
    this.errorCounts.clear();
  }
}

// Export singleton error handler
export const printerErrorHandler = new PrinterErrorHandler();
