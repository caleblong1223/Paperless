// Frontend Error Tracking Service
// Captures and reports user-facing errors to backend monitoring

import { USER_ERROR_SEVERITY, USER_ERROR_CATEGORIES } from '../../../backend/services/userErrorMonitoringService.js';

interface ErrorData {
  message: string;
  stack?: string;
  type: 'javascript' | 'api' | 'network' | 'validation' | 'performance';
  url?: string;
  userAgent?: string;
  timestamp: string;
  userId?: string;
  sessionId?: string;
  additionalData?: Record<string, any>;
}

interface ApiErrorData extends ErrorData {
  statusCode?: number;
  endpoint?: string;
  method?: string;
  requestData?: any;
  responseData?: any;
}

class ErrorTrackingService {
  private apiBaseUrl: string;
  private userId: string | null = null;
  private sessionId: string | null = null;
  private isInitialized = false;

  constructor() {
    this.apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
    this.initializeUserTracking();
  }

  /**
   * Initialize user and session tracking
   */
  private initializeUserTracking() {
    // Get user ID from localStorage or auth context
    try {
      const authTokens = localStorage.getItem('auth_tokens');
      if (authTokens) {
        const tokens = JSON.parse(authTokens);
        // Extract user ID from token or user data if available
        this.userId = tokens.userId || tokens.sub || 'anonymous';
      }
    } catch (error) {
      console.warn('[ErrorTracking] Failed to get user ID:', error);
    }

    // Generate session ID
    this.sessionId = this.generateSessionId();

    this.isInitialized = true;
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `session_${timestamp}_${random}`;
  }

  /**
   * Report a JavaScript error
   */
  reportJavaScriptError(error: Error, context?: Record<string, any>) {
    const errorData: ErrorData = {
      message: error.message,
      stack: error.stack,
      type: 'javascript',
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
      userId: this.userId || undefined,
      sessionId: this.sessionId || undefined,
      additionalData: {
        ...context,
        errorName: error.name,
        filename: (error as any).filename,
        lineno: (error as any).lineno,
        colno: (error as any).colno
      }
    };

    this.sendErrorToBackend(errorData);
  }

  /**
   * Report an API error
   */
  reportApiError(
    statusCode: number,
    message: string,
    endpoint: string,
    method: string = 'GET',
    requestData?: any,
    responseData?: any
  ) {
    const errorData: ApiErrorData = {
      message,
      type: 'api',
      statusCode,
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
      userId: this.userId || undefined,
      sessionId: this.sessionId || undefined,
      additionalData: {
        endpoint,
        method,
        requestData: this.sanitizeData(requestData),
        responseData: this.sanitizeData(responseData)
      }
    };

    this.sendErrorToBackend(errorData);
  }

  /**
   * Report a network error
   */
  reportNetworkError(message: string, url?: string) {
    const errorData: ErrorData = {
      message,
      type: 'network',
      url: url || window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
      userId: this.userId || undefined,
      sessionId: this.sessionId || undefined,
      additionalData: {
        onlineStatus: navigator.onLine,
        connectionType: (navigator as any).connection?.effectiveType || 'unknown'
      }
    };

    this.sendErrorToBackend(errorData);
  }

  /**
   * Report a validation error
   */
  reportValidationError(message: string, field?: string, value?: any) {
    const errorData: ErrorData = {
      message,
      type: 'validation',
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
      userId: this.userId || undefined,
      sessionId: this.sessionId || undefined,
      additionalData: {
        field,
        value: this.sanitizeData(value)
      }
    };

    this.sendErrorToBackend(errorData);
  }

  /**
   * Report a performance issue
   */
  reportPerformanceIssue(metric: string, value: number, threshold: number) {
    const errorData: ErrorData = {
      message: `Performance threshold exceeded: ${metric}`,
      type: 'performance',
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
      userId: this.userId || undefined,
      sessionId: this.sessionId || undefined,
      additionalData: {
        metric,
        value,
        threshold,
        deviation: ((value - threshold) / threshold * 100).toFixed(1) + '%'
      }
    };

    this.sendErrorToBackend(errorData);
  }

  /**
   * Send error data to backend
   */
  private async sendErrorToBackend(errorData: ErrorData | ApiErrorData) {
    try {
      const response = await fetch(`${this.apiBaseUrl}/debug-user-errors/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Include auth token if available
          ...this.getAuthHeaders()
        },
        body: JSON.stringify(errorData)
      });

      if (!response.ok) {
        console.warn('[ErrorTracking] Failed to report error to backend:', response.status);
      }
    } catch (error) {
      // Don't log this error to avoid infinite loops
      console.warn('[ErrorTracking] Network error while reporting error');
    }
  }

  /**
   * Get authentication headers
   */
  private getAuthHeaders(): Record<string, string> {
    try {
      const authTokens = localStorage.getItem('auth_tokens');
      if (authTokens) {
        const tokens = JSON.parse(authTokens);
        if (tokens.accessToken) {
          return { Authorization: `Bearer ${tokens.accessToken}` };
        }
      }
    } catch (error) {
      // Ignore auth header errors
    }
    return {};
  }

  /**
   * Sanitize sensitive data before sending
   */
  private sanitizeData(data: any): any {
    if (!data) return data;

    if (typeof data === 'object') {
      const sanitized = { ...data };

      // Remove sensitive fields
      const sensitiveFields = ['password', 'token', 'secret', 'key', 'auth'];
      for (const field of sensitiveFields) {
        if (sanitized[field]) {
          sanitized[field] = '[REDACTED]';
        }
      }

      return sanitized;
    }

    return data;
  }

  /**
   * Update user context (call when user logs in/out)
   */
  updateUserContext(userId: string | null) {
    this.userId = userId;
  }

  /**
   * Start automatic error tracking
   */
  startAutoTracking() {
    // Global JavaScript error handler
    window.addEventListener('error', (event) => {
      this.reportJavaScriptError(event.error || new Error(event.message), {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno
      });
    });

    // Unhandled promise rejection handler
    window.addEventListener('unhandledrejection', (event) => {
      const error = event.reason instanceof Error ? event.reason : new Error(String(event.reason));
      this.reportJavaScriptError(error, {
        type: 'unhandled_promise_rejection'
      });
    });

    // Network status monitoring
    window.addEventListener('online', () => {
      // User came back online - could report recovery
    });

    window.addEventListener('offline', () => {
      this.reportNetworkError('User device went offline', window.location.href);
    });

    console.log('[ErrorTracking] Automatic error tracking started');
  }

  /**
   * Stop automatic error tracking
   */
  stopAutoTracking() {
    // Remove event listeners if needed
    console.log('[ErrorTracking] Automatic error tracking stopped');
  }
}

// Create singleton instance
const errorTrackingService = new ErrorTrackingService();

export default errorTrackingService;
export { errorTrackingService, USER_ERROR_SEVERITY, USER_ERROR_CATEGORIES };