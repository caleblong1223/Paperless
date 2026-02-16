// User-Facing Error Monitoring Service
// Monitors, categorizes, and alerts on user experience errors
// Implements tiered alerting: immediate vs aggregated

import { config } from '../config/environment.js';
import { manufacturingLogger } from '../middleware/logger.js';
import { alertingService } from './alertingService.js';

/**
 * Error severity levels for user-facing errors
 */
const USER_ERROR_SEVERITY = {
  CRITICAL: 'critical',     // Immediate alert: breaks functionality
  HIGH: 'high',            // Immediate alert: major user impact
  MEDIUM: 'medium',        // Aggregated: consistent issues
  LOW: 'low'              // Logged only: minor issues
};

/**
 * Error categories for user-facing errors
 */
const USER_ERROR_CATEGORIES = {
  JAVASCRIPT: 'javascript',
  API_FAILURE: 'api_failure',
  NETWORK: 'network',
  AUTHENTICATION: 'authentication',
  VALIDATION: 'validation',
  PERFORMANCE: 'performance',
  OFFLINE_SYNC: 'offline_sync',
  BROWSER_COMPATIBILITY: 'browser_compatibility'
};

/**
 * Error aggregation windows
 */
const AGGREGATION_WINDOWS = {
  SHORT: 5 * 60 * 1000,    // 5 minutes
  MEDIUM: 60 * 60 * 1000,  // 1 hour
  LONG: 24 * 60 * 60 * 1000 // 24 hours
};

/**
 * User Error Monitoring Service
 * Handles frontend error tracking, categorization, and tiered alerting
 */
class UserErrorMonitoringService {
  constructor() {
    this.errorBuffer = [];
    this.aggregationTimers = new Map();
    this.immediateAlertCooldowns = new Map();

    // Error patterns that trigger immediate alerts
    this.immediateAlertPatterns = [
      // Critical JavaScript errors
      { category: USER_ERROR_CATEGORIES.JAVASCRIPT, severity: USER_ERROR_SEVERITY.CRITICAL },
      // API 5xx errors
      { category: USER_ERROR_CATEGORIES.API_FAILURE, pattern: /5\d{2}/, severity: USER_ERROR_SEVERITY.CRITICAL },
      // Authentication failures
      { category: USER_ERROR_CATEGORIES.AUTHENTICATION, severity: USER_ERROR_SEVERITY.HIGH },
      // Network connectivity loss
      { category: USER_ERROR_CATEGORIES.NETWORK, pattern: /network|offline|timeout/i, severity: USER_ERROR_SEVERITY.HIGH }
    ];

    // Error patterns that get aggregated
    this.aggregatedPatterns = [
      // API 4xx errors (user errors, not system errors)
      { category: USER_ERROR_CATEGORIES.API_FAILURE, pattern: /4\d{2}/, severity: USER_ERROR_SEVERITY.MEDIUM },
      // Validation errors
      { category: USER_ERROR_CATEGORIES.VALIDATION, severity: USER_ERROR_SEVERITY.MEDIUM },
      // Performance issues
      { category: USER_ERROR_CATEGORIES.PERFORMANCE, severity: USER_ERROR_SEVERITY.LOW },
      // Browser compatibility issues
      { category: USER_ERROR_CATEGORIES.BROWSER_COMPATIBILITY, severity: USER_ERROR_SEVERITY.LOW }
    ];
  }

  /**
   * Initialize the user error monitoring service
   */
  async initialize() {
    manufacturingLogger.info('User error monitoring service initialized', {
      immediatePatterns: this.immediateAlertPatterns.length,
      aggregatedPatterns: this.aggregatedPatterns.length,
      category: 'user_monitoring'
    });

    // Start periodic aggregation processing
    this.startAggregationProcessor();
  }

  /**
   * Process and categorize a user error
   */
  async processUserError(errorData) {
    try {
      const categorizedError = this.categorizeError(errorData);
      const errorId = this.generateErrorId(categorizedError);

      // Store error for aggregation
      this.errorBuffer.push({
        ...categorizedError,
        id: errorId,
        timestamp: new Date().toISOString(),
        userAgent: errorData.userAgent,
        url: errorData.url,
        userId: errorData.userId,
        sessionId: errorData.sessionId
      });

      // Check if this should trigger immediate alert
      if (this.shouldTriggerImmediateAlert(categorizedError)) {
        await this.sendImmediateAlert(categorizedError, errorData);
      }

      // Log the error
      manufacturingLogger.warn('User error captured', {
        errorId,
        category: categorizedError.category,
        severity: categorizedError.severity,
        message: categorizedError.message,
        url: errorData.url,
        userAgent: errorData.userAgent,
        category: 'user_monitoring'
      });

    } catch (error) {
      manufacturingLogger.error('Failed to process user error', {
        error: error.message,
        originalError: errorData,
        category: 'user_monitoring'
      });
    }
  }

  /**
   * Categorize an error based on its characteristics
   */
  categorizeError(errorData) {
    const { message, stack, statusCode, type, category } = errorData;

    // Default categorization
    let errorCategory = USER_ERROR_CATEGORIES.JAVASCRIPT;
    let severity = USER_ERROR_SEVERITY.MEDIUM;

    // API errors
    if (statusCode) {
      errorCategory = USER_ERROR_CATEGORIES.API_FAILURE;
      if (statusCode >= 500) {
        severity = USER_ERROR_SEVERITY.CRITICAL;
      } else if (statusCode >= 400) {
        severity = USER_ERROR_SEVERITY.MEDIUM;
      }
    }

    // Authentication errors
    else if (message && /auth|login|token|unauthorized/i.test(message)) {
      errorCategory = USER_ERROR_CATEGORIES.AUTHENTICATION;
      severity = USER_ERROR_SEVERITY.HIGH;
    }

    // Network errors
    else if (message && /network|offline|timeout|fetch/i.test(message)) {
      errorCategory = USER_ERROR_CATEGORIES.NETWORK;
      severity = USER_ERROR_SEVERITY.HIGH;
    }

    // Validation errors
    else if (message && /validation|invalid|required/i.test(message)) {
      errorCategory = USER_ERROR_CATEGORIES.VALIDATION;
      severity = USER_ERROR_SEVERITY.MEDIUM;
    }

    // Performance errors
    else if (message && /performance|slow|timeout/i.test(message)) {
      errorCategory = USER_ERROR_CATEGORIES.PERFORMANCE;
      severity = USER_ERROR_SEVERITY.LOW;
    }

    // JavaScript errors (unhandled exceptions)
    else if (type === 'javascript' || stack) {
      errorCategory = USER_ERROR_CATEGORIES.JAVASCRIPT;
      severity = USER_ERROR_SEVERITY.CRITICAL;
    }

    return {
      category: errorCategory,
      severity,
      message: message || 'Unknown error',
      stack,
      statusCode,
      type: type || 'unknown'
    };
  }

  /**
   * Determine if an error should trigger an immediate alert
   */
  shouldTriggerImmediateAlert(categorizedError) {
    const { category, severity, message } = categorizedError;

    // Check immediate alert patterns
    for (const pattern of this.immediateAlertPatterns) {
      if (pattern.category === category &&
          pattern.severity === severity &&
          (!pattern.pattern || pattern.pattern.test(message))) {

        // Check cooldown to prevent alert spam
        const cooldownKey = `${category}-${severity}`;
        const lastAlert = this.immediateAlertCooldowns.get(cooldownKey);
        const cooldownMs = 5 * 60 * 1000; // 5 minutes cooldown

        if (!lastAlert || (Date.now() - lastAlert) > cooldownMs) {
          this.immediateAlertCooldowns.set(cooldownKey, Date.now());
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Send an immediate alert for critical errors
   */
  async sendImmediateAlert(categorizedError, originalError) {
    const alertTitle = this.getAlertTitle(categorizedError);
    const alertMessage = this.buildAlertMessage(categorizedError, originalError);

    await alertingService.sendAlert(
      categorizedError.severity.toUpperCase(),
      `USER_${categorizedError.category.toUpperCase()}`,
      alertTitle,
      alertMessage,
      {
        errorCategory: categorizedError.category,
        errorSeverity: categorizedError.severity,
        userAgent: originalError.userAgent,
        url: originalError.url,
        userId: originalError.userId,
        sessionId: originalError.sessionId,
        stack: categorizedError.stack,
        statusCode: categorizedError.statusCode,
        alertType: 'immediate'
      }
    );
  }

  /**
   * Start the aggregation processor
   */
  startAggregationProcessor() {
    // Process aggregations every 5 minutes
    setInterval(() => {
      this.processAggregatedErrors();
    }, AGGREGATION_WINDOWS.SHORT);

    // Send daily summary
    setInterval(() => {
      this.sendDailyErrorSummary();
    }, AGGREGATION_WINDOWS.LONG);
  }

  /**
   * Process and send aggregated error alerts
   */
  async processAggregatedErrors() {
    try {
      const now = Date.now();
      const windowStart = now - AGGREGATION_WINDOWS.MEDIUM; // Last hour

      // Group errors by category and severity
      const errorGroups = {};

      for (const error of this.errorBuffer) {
        if (new Date(error.timestamp).getTime() < windowStart) continue;

        const key = `${error.category}-${error.severity}`;
        if (!errorGroups[key]) {
          errorGroups[key] = {
            category: error.category,
            severity: error.severity,
            count: 0,
            errors: [],
            uniqueUsers: new Set(),
            uniqueUrls: new Set()
          };
        }

        errorGroups[key].count++;
        errorGroups[key].errors.push(error);
        if (error.userId) errorGroups[key].uniqueUsers.add(error.userId);
        if (error.url) errorGroups[key].uniqueUrls.add(error.url);
      }

      // Send alerts for groups that exceed thresholds
      for (const [key, group] of Object.entries(errorGroups)) {
        const threshold = this.getAggregationThreshold(group.category, group.severity);

        if (group.count >= threshold) {
          await this.sendAggregatedAlert(group);
        }
      }

      // Clean up old errors from buffer (keep last 24 hours)
      const dayAgo = now - AGGREGATION_WINDOWS.LONG;
      this.errorBuffer = this.errorBuffer.filter(
        error => new Date(error.timestamp).getTime() > dayAgo
      );

    } catch (error) {
      manufacturingLogger.error('Failed to process aggregated errors', {
        error: error.message,
        category: 'user_monitoring'
      });
    }
  }

  /**
   * Send aggregated alert for consistent error patterns
   */
  async sendAggregatedAlert(errorGroup) {
    const { category, severity, count, uniqueUsers, uniqueUrls } = errorGroup;

    const alertTitle = `Consistent ${severity.toUpperCase()} User Errors: ${category.replace('_', ' ').toUpperCase()}`;
    const alertMessage = `
${count} ${severity} errors in the last hour across ${category}
Affected users: ${uniqueUsers.size}
Affected pages: ${uniqueUrls.size}

Top error messages:
${this.getTopErrorMessages(errorGroup.errors, 3).join('\n')}

This indicates a consistent user experience issue that should be investigated.
    `.trim();

    await alertingService.sendAlert(
      severity.toUpperCase(),
      `USER_${category.toUpperCase()}_AGGREGATED`,
      alertTitle,
      alertMessage,
      {
        errorCount: count,
        uniqueUsers: uniqueUsers.size,
        uniqueUrls: uniqueUrls.size,
        timeWindow: '1_hour',
        alertType: 'aggregated',
        topErrors: this.getTopErrorMessages(errorGroup.errors, 5)
      }
    );
  }

  /**
   * Send daily error summary
   */
  async sendDailyErrorSummary() {
    try {
      const yesterday = new Date(Date.now() - AGGREGATION_WINDOWS.LONG);
      const todayErrors = this.errorBuffer.filter(
        error => new Date(error.timestamp) > yesterday
      );

      if (todayErrors.length === 0) return;

      // Group by category and severity
      const summary = {};
      for (const error of todayErrors) {
        const key = `${error.category}-${error.severity}`;
        summary[key] = (summary[key] || 0) + 1;
      }

      const summaryMessage = Object.entries(summary)
        .map(([key, count]) => `${key}: ${count} errors`)
        .join('\n');

      await alertingService.sendAlert(
        'INFO',
        'USER_ERROR_SUMMARY',
        'Daily User Error Summary',
        `Total user errors in last 24 hours: ${todayErrors.length}\n\nBreakdown:\n${summaryMessage}`,
        {
          totalErrors: todayErrors.length,
          breakdown: summary,
          timeWindow: '24_hours',
          alertType: 'daily_summary'
        }
      );

    } catch (error) {
      manufacturingLogger.error('Failed to send daily error summary', {
        error: error.message,
        category: 'user_monitoring'
      });
    }
  }

  /**
   * Get aggregation threshold for error category/severity
   */
  getAggregationThreshold(category, severity) {
    const thresholds = {
      [USER_ERROR_SEVERITY.MEDIUM]: 10,  // 10 errors/hour trigger alert
      [USER_ERROR_SEVERITY.LOW]: 50      // 50 errors/hour trigger alert
    };

    return thresholds[severity] || 100; // Very high threshold for unknown severities
  }

  /**
   * Get alert title for categorized error
   */
  getAlertTitle(categorizedError) {
    const { category, severity } = categorizedError;
    const categoryName = category.replace('_', ' ').toUpperCase();
    const severityName = severity.toUpperCase();

    return `${severityName}: User ${categoryName} Error`;
  }

  /**
   * Build detailed alert message
   */
  buildAlertMessage(categorizedError, originalError) {
    const { message, stack, statusCode } = categorizedError;
    const { url, userAgent, userId } = originalError;

    let alertMessage = `Error: ${message}\n`;
    if (url) alertMessage += `URL: ${url}\n`;
    if (userAgent) alertMessage += `Browser: ${userAgent}\n`;
    if (userId) alertMessage += `User ID: ${userId}\n`;
    if (statusCode) alertMessage += `Status Code: ${statusCode}\n`;

    if (stack && stack.length < 1000) {
      alertMessage += `\nStack Trace:\n${stack}`;
    }

    return alertMessage;
  }

  /**
   * Get top error messages from error list
   */
  getTopErrorMessages(errors, limit = 5) {
    const messageCounts = {};
    for (const error of errors) {
      const msg = error.message.substring(0, 100);
      messageCounts[msg] = (messageCounts[msg] || 0) + 1;
    }

    return Object.entries(messageCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, limit)
      .map(([msg, count]) => `- ${msg} (${count} times)`);
  }

  /**
   * Generate unique error ID
   */
  generateErrorId(categorizedError) {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `user_err_${timestamp}_${random}`;
  }

  /**
   * Get error statistics for monitoring
   */
  getErrorStatistics() {
    const now = Date.now();
    const hourAgo = now - AGGREGATION_WINDOWS.MEDIUM;
    const dayAgo = now - AGGREGATION_WINDOWS.LONG;

    const recentErrors = this.errorBuffer.filter(
      error => new Date(error.timestamp).getTime() > hourAgo
    );

    const dailyErrors = this.errorBuffer.filter(
      error => new Date(error.timestamp).getTime() > dayAgo
    );

    // Group by category and severity
    const stats = {
      lastHour: this.groupErrorsByCategory(recentErrors),
      last24Hours: this.groupErrorsByCategory(dailyErrors),
      totalBuffered: this.errorBuffer.length
    };

    return stats;
  }

  /**
   * Group errors by category and severity
   */
  groupErrorsByCategory(errors) {
    const groups = {};

    for (const error of errors) {
      const key = `${error.category}-${error.severity}`;
      if (!groups[key]) {
        groups[key] = {
          category: error.category,
          severity: error.severity,
          count: 0,
          uniqueUsers: new Set(),
          uniqueUrls: new Set()
        };
      }

      groups[key].count++;
      if (error.userId) groups[key].uniqueUsers.add(error.userId);
      if (error.url) groups[key].uniqueUrls.add(error.url);
    }

    return groups;
  }
}

// Create singleton instance
const userErrorMonitoringService = new UserErrorMonitoringService();

export default userErrorMonitoringService;
export { userErrorMonitoringService, USER_ERROR_SEVERITY, USER_ERROR_CATEGORIES };