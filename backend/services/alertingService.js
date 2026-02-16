// Alerting Service
// Production-ready alerting with multiple sink support (Slack, PagerDuty, DataDog)
// Manufacturing-optimized for critical system monitoring

import { config } from '../config/environment.js';
import { manufacturingLogger } from '../middleware/logger.js';

/**
 * Alert severity levels
 */
const ALERT_SEVERITY = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical'
};

/**
 * Alert categories for manufacturing system
 */
const ALERT_CATEGORIES = {
  DATABASE: 'database',
  REDIS: 'redis',
  SYSTEM: 'system',
  SECURITY: 'security',
  MANUFACTURING: 'manufacturing',
  PERFORMANCE: 'performance'
};

/**
 * Alerting Service
 * Handles notifications to multiple monitoring systems
 */
class AlertingService {
  constructor() {
    this.sinks = [];
    this.rateLimits = new Map();
    this.defaultRateLimit = 300000; // 5 minutes between duplicate alerts
  }

  /**
   * Initialize alerting service with configured sinks
   */
  async initialize() {
    // Slack integration
    if (config.alerting?.slack?.webhookUrl) {
      this.addSink('slack', this.sendSlackAlert.bind(this));
    }

    // PagerDuty integration
    if (config.alerting?.pagerduty?.apiKey) {
      this.addSink('pagerduty', this.sendPagerDutyAlert.bind(this));
    }

    // DataDog integration
    if (config.alerting?.datadog?.apiKey) {
      this.addSink('datadog', this.sendDataDogAlert.bind(this));
    }

    // Email integration (fallback)
    if (config.alerting?.email?.smtp) {
      this.addSink('email', this.sendEmailAlert.bind(this));
    }

    manufacturingLogger.info('Alerting service initialized', {
      sinks: this.sinks.length,
      enabledSinks: this.sinks.map(s => s.name),
      category: 'alerting'
    });
  }

  /**
   * Add an alert sink
   */
  addSink(name, handler) {
    this.sinks.push({ name, handler });
  }

  /**
   * Send alert to all configured sinks
   */
  async sendAlert(severity, category, title, message, metadata = {}) {
    const alertData = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      severity,
      category,
      title,
      message,
      metadata: {
        ...metadata,
        timestamp: new Date().toISOString(),
        environment: config.environment,
        service: 'solar-panel-manufacturing-api'
      }
    };

    // Check rate limiting
    const rateLimitKey = `${severity}:${category}:${title}`;
    const lastSent = this.rateLimits.get(rateLimitKey);
    const now = Date.now();

    if (lastSent && (now - lastSent) < this.defaultRateLimit) {
      manufacturingLogger.debug('Alert rate limited', {
        key: rateLimitKey,
        timeSinceLast: now - lastSent,
        category: 'alerting'
      });
      return;
    }

    // Send to all sinks
    const results = await Promise.allSettled(
      this.sinks.map(sink => sink.handler(alertData))
    );

    // Log results
    const successful = results.filter(r => r.status === 'fulfilled').length;
    const failed = results.filter(r => r.status === 'rejected').length;

    if (successful > 0) {
      this.rateLimits.set(rateLimitKey, now);
      manufacturingLogger.info('Alert sent successfully', {
        alertId: alertData.id,
        severity,
        category,
        sinks: successful,
        failed,
        category: 'alerting'
      });
    }

    if (failed > 0) {
      manufacturingLogger.error('Some alert sinks failed', {
        alertId: alertData.id,
        successful,
        failed,
        errors: results.filter(r => r.status === 'rejected').map(r => r.reason.message),
        category: 'alerting'
      });
    }
  }

  /**
   * Send alert to Slack
   */
  async sendSlackAlert(alertData) {
    const webhookUrl = config.alerting.slack.webhookUrl;

    const colorMap = {
      [ALERT_SEVERITY.LOW]: 'good',
      [ALERT_SEVERITY.MEDIUM]: 'warning',
      [ALERT_SEVERITY.HIGH]: 'danger',
      [ALERT_SEVERITY.CRITICAL]: 'danger'
    };

    const payload = {
      attachments: [{
        color: colorMap[alertData.severity] || 'warning',
        title: `[${alertData.severity.toUpperCase()}] ${alertData.title}`,
        text: alertData.message,
        fields: [
          {
            title: 'Category',
            value: alertData.category,
            short: true
          },
          {
            title: 'Environment',
            value: alertData.metadata.environment,
            short: true
          },
          {
            title: 'Service',
            value: alertData.metadata.service,
            short: true
          }
        ],
        footer: 'Solar Panel Manufacturing System',
        ts: Date.now() / 1000
      }]
    };

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`Slack webhook failed: ${response.status}`);
    }
  }

  /**
   * Send alert to PagerDuty
   */
  async sendPagerDutyAlert(alertData) {
    const apiKey = config.alerting.pagerduty.apiKey;
    const routingKey = config.alerting.pagerduty.routingKey;

    const severityMap = {
      [ALERT_SEVERITY.LOW]: 'info',
      [ALERT_SEVERITY.MEDIUM]: 'warning',
      [ALERT_SEVERITY.HIGH]: 'error',
      [ALERT_SEVERITY.CRITICAL]: 'critical'
    };

    const payload = {
      routing_key: routingKey,
      event_action: 'trigger',
      dedup_key: `solar-manufacturing-${alertData.category}-${alertData.title}`,
      payload: {
        summary: alertData.title,
        source: 'solar-panel-manufacturing-api',
        severity: severityMap[alertData.severity] || 'warning',
        component: alertData.category,
        group: 'manufacturing',
        class: 'system',
        custom_details: {
          message: alertData.message,
          metadata: alertData.metadata
        }
      }
    };

    const response = await fetch('https://events.pagerduty.com/v2/enqueue', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Token token=${apiKey}`
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`PagerDuty API failed: ${response.status}`);
    }
  }

  /**
   * Send alert to DataDog
   */
  async sendDataDogAlert(alertData) {
    const apiKey = config.alerting.datadog.apiKey;
    const tags = [
      `env:${alertData.metadata.environment}`,
      `service:${alertData.metadata.service}`,
      `severity:${alertData.severity}`,
      `category:${alertData.category}`
    ];

    const event = {
      title: alertData.title,
      text: alertData.message,
      alert_type: alertData.severity === ALERT_SEVERITY.CRITICAL ? 'error' : 'warning',
      tags,
      source_type_name: 'manufacturing-api',
      aggregation_key: `solar-${alertData.category}`,
      date_happened: Math.floor(Date.now() / 1000)
    };

    const response = await fetch(`https://api.datadoghq.com/api/v1/events?api_key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event)
    });

    if (!response.ok) {
      throw new Error(`DataDog API failed: ${response.status}`);
    }
  }

  /**
   * Send alert via email (fallback)
   */
  async sendEmailAlert(alertData) {
    try {
      const nodemailer = await import('nodemailer');

      // Create transporter
      const transporter = nodemailer.createTransporter({
        host: config.alerting.email.smtp.host,
        port: config.alerting.email.smtp.port,
        secure: config.alerting.email.smtp.secure,
        auth: {
          user: config.alerting.email.smtp.auth.user,
          pass: config.alerting.email.smtp.auth.pass
        }
      });

      // Prepare email content
      const severityColors = {
        [ALERT_SEVERITY.LOW]: '#28a745',
        [ALERT_SEVERITY.MEDIUM]: '#ffc107',
        [ALERT_SEVERITY.HIGH]: '#fd7e14',
        [ALERT_SEVERITY.CRITICAL]: '#dc3545'
      };

      const color = severityColors[alertData.severity] || '#6c757d';

      const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: ${color}; color: white; padding: 20px; border-radius: 5px 5px 0 0;">
            <h2 style="margin: 0;">🚨 ${alertData.title}</h2>
            <p style="margin: 5px 0 0 0; opacity: 0.9;">Severity: ${alertData.severity.toUpperCase()}</p>
          </div>

          <div style="background-color: #f8f9fa; padding: 20px; border-radius: 0 0 5px 5px;">
            <p><strong>Category:</strong> ${alertData.category}</p>
            <p><strong>Time:</strong> ${new Date(alertData.timestamp).toLocaleString()}</p>
            <p><strong>Message:</strong></p>
            <div style="background-color: white; padding: 15px; border-radius: 3px; border-left: 4px solid ${color};">
              ${alertData.message}
            </div>

            ${alertData.metadata ? `
              <p><strong>Details:</strong></p>
              <pre style="background-color: white; padding: 10px; border-radius: 3px; font-size: 12px; overflow-x: auto;">
${JSON.stringify(alertData.metadata, null, 2)}
              </pre>
            ` : ''}

            <hr style="border: none; border-top: 1px solid #dee2e6; margin: 20px 0;">
            <p style="color: #6c757d; font-size: 12px;">
              Solar Panel Manufacturing System Alert<br>
              Alert ID: ${alertData.id}
            </p>
          </div>
        </div>
      `;

      // Send email
      const mailOptions = {
        from: config.alerting.email.from,
        to: config.alerting.email.to,
        subject: `[${alertData.severity.toUpperCase()}] ${alertData.title} - Solar Manufacturing`,
        html: htmlContent,
        // Plain text fallback
        text: `
${alertData.title}

Severity: ${alertData.severity}
Category: ${alertData.category}
Time: ${new Date(alertData.timestamp).toLocaleString()}

${alertData.message}

${alertData.metadata ? `Details: ${JSON.stringify(alertData.metadata, null, 2)}` : ''}

Alert ID: ${alertData.id}
        `.trim()
      };

      await transporter.sendMail(mailOptions);

      manufacturingLogger.info('Email alert sent successfully', {
        alertId: alertData.id,
        recipients: config.alerting.email.to.length,
        category: 'alerting'
      });

    } catch (error) {
      manufacturingLogger.error('Failed to send email alert', {
        alertId: alertData.id,
        error: error.message,
        category: 'alerting'
      });

      // Don't throw - we don't want email failures to break the alerting system
    }
  }

  /**
   * Convenience methods for common alerts
   */
  async alertDatabaseFailure(error, metadata = {}) {
    await this.sendAlert(
      ALERT_SEVERITY.HIGH,
      ALERT_CATEGORIES.DATABASE,
      'Database Connection Failed',
      `Database connection lost: ${error.message}`,
      metadata
    );
  }

  async alertRedisFailure(error, metadata = {}) {
    await this.sendAlert(
      ALERT_SEVERITY.MEDIUM,
      ALERT_CATEGORIES.REDIS,
      'Redis Connection Failed',
      `Redis cache unavailable: ${error.message}`,
      metadata
    );
  }

  async alertSecurityEvent(eventType, details = {}) {
    await this.sendAlert(
      ALERT_SEVERITY.HIGH,
      ALERT_CATEGORIES.SECURITY,
      'Security Event Detected',
      `Security event: ${eventType}`,
      details
    );
  }

  async alertSystemCritical(component, message, metadata = {}) {
    await this.sendAlert(
      ALERT_SEVERITY.CRITICAL,
      ALERT_CATEGORIES.SYSTEM,
      `Critical System Issue: ${component}`,
      message,
      metadata
    );
  }

  async alertPerformanceIssue(metric, value, threshold, metadata = {}) {
    await this.sendAlert(
      ALERT_SEVERITY.MEDIUM,
      ALERT_CATEGORIES.PERFORMANCE,
      'Performance Threshold Exceeded',
      `${metric} (${value}) exceeded threshold (${threshold})`,
      metadata
    );
  }
}

// Create singleton instance
const alertingService = new AlertingService();

export default alertingService;
export { alertingService, ALERT_SEVERITY, ALERT_CATEGORIES };