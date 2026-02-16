// Environment Validation Service
// Validates only secrets actually used in runtime code paths
// Manufacturing-optimized to prevent deployment with missing critical secrets

import { config } from '../config/environment.js';
import { manufacturingLogger } from '../middleware/logger.js';

/**
 * Environment validation configuration
 * Only validates secrets that are actually used in runtime code
 */
const RUNTIME_SECRET_VALIDATION = {
  // JWT secrets (used in auth middleware)
  jwt: [
    { key: 'JWT_SECRET', required: true, description: 'JWT signing secret for authentication tokens' }
  ],

  // Database secrets (used in database.js)
  database: [
    { key: 'DB_PASSWORD', required: true, description: 'PostgreSQL database password' }
  ],

  // Redis secrets (used in sessionManager and cacheService)
  redis: [
    { key: 'REDIS_PASSWORD', required: false, description: 'Redis authentication password (optional)' }
  ],

  // Alerting secrets (used in alertingService)
  alerting: [
    { key: 'SLACK_WEBHOOK_URL', required: false, description: 'Slack webhook URL for alerts' },
    { key: 'PAGERDUTY_API_KEY', required: false, description: 'PagerDuty API key for incident management' },
    { key: 'DATADOG_API_KEY', required: false, description: 'DataDog API key for monitoring' },
    { key: 'SMTP_HOST', required: false, description: 'SMTP server host for email alerts' },
    { key: 'SMTP_USER', required: false, description: 'SMTP authentication username' },
    { key: 'SMTP_PASS', required: false, description: 'SMTP authentication password' }
  ]
};

/**
 * Environment Validation Service
 */
class EnvValidationService {
  constructor() {
    this.validationResults = {
      valid: true,
      errors: [],
      warnings: [],
      validatedSecrets: []
    };
  }

  /**
   * Validate environment variables used in runtime code paths
   */
  validateRuntimeSecrets() {
    this.validationResults = {
      valid: true,
      errors: [],
      warnings: [],
      validatedSecrets: []
    };

    // Validate each category of runtime secrets
    Object.entries(RUNTIME_SECRET_VALIDATION).forEach(([category, secrets]) => {
      this.validateCategory(category, secrets);
    });

    // Log results
    if (!this.validationResults.valid) {
      manufacturingLogger.error('Environment validation failed', {
        errors: this.validationResults.errors.length,
        warnings: this.validationResults.warnings.length,
        category: 'environment'
      });
    } else if (this.validationResults.warnings.length > 0) {
      manufacturingLogger.warn('Environment validation completed with warnings', {
        warnings: this.validationResults.warnings.length,
        category: 'environment'
      });
    } else {
      manufacturingLogger.info('Environment validation passed', {
        validatedSecrets: this.validationResults.validatedSecrets.length,
        category: 'environment'
      });
    }

    return this.validationResults;
  }

  /**
   * Validate secrets for a specific category
   */
  validateCategory(category, secrets) {
    secrets.forEach(secret => {
      const value = process.env[secret.key];

      if (secret.required && (!value || value.trim() === '')) {
        this.validationResults.valid = false;
        this.validationResults.errors.push({
          category,
          key: secret.key,
          message: `Required secret missing: ${secret.description}`,
          severity: 'error'
        });
      } else if (!secret.required && (!value || value.trim() === '')) {
        this.validationResults.warnings.push({
          category,
          key: secret.key,
          message: `Optional secret not configured: ${secret.description}`,
          severity: 'warning'
        });
      } else if (value) {
        // Validate secret format/strength for known patterns
        this.validateSecretFormat(secret.key, value, category);
        this.validationResults.validatedSecrets.push({
          category,
          key: secret.key,
          configured: true
        });
      }
    });
  }

  /**
   * Validate secret format and strength
   */
  validateSecretFormat(key, value, category) {
    // JWT secret validation
    if (key === 'JWT_SECRET') {
      if (value.length < 32) {
        this.validationResults.warnings.push({
          category,
          key,
          message: 'JWT secret is shorter than recommended (32+ characters)',
          severity: 'warning'
        });
      }
      // Check for common weak patterns
      if (value.includes('password') || value.includes('secret') || value.includes('default')) {
        this.validationResults.warnings.push({
          category,
          key,
          message: 'JWT secret contains common weak patterns',
          severity: 'warning'
        });
      }
    }

    // Database password validation
    if (key === 'DB_PASSWORD') {
      if (value.length < 12) {
        this.validationResults.warnings.push({
          category,
          key,
          message: 'Database password is shorter than recommended (12+ characters)',
          severity: 'warning'
        });
      }
    }

    // Slack webhook URL validation
    if (key === 'SLACK_WEBHOOK_URL') {
      if (!value.startsWith('https://hooks.slack.com/')) {
        this.validationResults.warnings.push({
          category,
          key,
          message: 'Slack webhook URL does not match expected format',
          severity: 'warning'
        });
      }
    }

    // SMTP validation
    if (key === 'SMTP_HOST' && !value.includes('.') && !value.includes(':')) {
      this.validationResults.warnings.push({
        category,
        key,
        message: 'SMTP host format appears invalid',
        severity: 'warning'
      });
    }
  }

  /**
   * Get validation results
   */
  getResults() {
    return this.validationResults;
  }

  /**
   * Check if environment is valid for production deployment
   */
  isValidForProduction() {
    // Re-validate to ensure current state
    this.validateRuntimeSecrets();

    // In production, all required secrets must be present
    if (config.environment === 'production') {
      return this.validationResults.valid;
    }

    // In development, allow missing optional secrets
    return this.validationResults.errors.length === 0;
  }

  /**
   * Get summary of validation status
   */
  getSummary() {
    return {
      environment: config.environment,
      valid: this.validationResults.valid,
      errors: this.validationResults.errors.length,
      warnings: this.validationResults.warnings.length,
      validatedSecrets: this.validationResults.validatedSecrets.length,
      productionReady: this.isValidForProduction()
    };
  }
}

// Create singleton instance
const envValidationService = new EnvValidationService();

export default envValidationService;
export { envValidationService };