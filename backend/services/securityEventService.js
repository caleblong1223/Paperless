/**
 * SecurityEventService - Database operations for security events
 */

import { databaseManager } from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';

class SecurityEventService {
  constructor() {
    this.tableName = 'security_events';
    this.logger = manufacturingLogger;
  }

  async storeEvent(event) {
    try {
      const query = `
        INSERT INTO ${this.tableName} (
          id, event_type, severity, category, message, event_data, context, timestamp, processed
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO NOTHING
      `;
      const values = [
        event.id,
        event.type,
        event.severity,
        event.category,
        event.message,
        JSON.stringify(event.data || {}),
        JSON.stringify(event.context?.toJSON ? event.context.toJSON() : event.context || {}),
        event.createdAt || new Date(),
        event.processed || false
      ];
      await databaseManager.query(query, values);
      return event;
    } catch (error) {
      this.logger.error('Error storing security event', { error: error.message, eventId: event.id });
      throw error;
    }
  }

  async getEventById(eventId) {
    try {
      const query = `SELECT * FROM ${this.tableName} WHERE id = $1`;
      const result = await databaseManager.query(query, [eventId]);
      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
      this.logger.error('Error getting event by ID', { error: error.message, eventId });
      throw error;
    }
  }

  async getEventsByType(type, limit = 100) {
    try {
      const query = `
        SELECT * FROM ${this.tableName}
        WHERE event_type = $1
        ORDER BY timestamp DESC
        LIMIT $2
      `;
      const result = await databaseManager.query(query, [type, limit]);
      return result.rows;
    } catch (error) {
      this.logger.error('Error getting events by type', { error: error.message, type });
      throw error;
    }
  }

  async getRecentEvents(limit = 100) {
    try {
      const query = `
        SELECT * FROM ${this.tableName}
        ORDER BY timestamp DESC
        LIMIT $1
      `;
      const result = await databaseManager.query(query, [limit]);
      return result.rows;
    } catch (error) {
      this.logger.error('Error getting recent events', { error: error.message });
      throw error;
    }
  }

  async getEventStatistics() {
    try {
      const query = `
        SELECT 
          event_type as type,
          severity,
          category,
          COUNT(*) as count
        FROM ${this.tableName}
        WHERE timestamp >= NOW() - INTERVAL '24 hours'
        GROUP BY event_type, severity, category
        ORDER BY count DESC
      `;
      const result = await databaseManager.query(query);
      return result.rows;
    } catch (error) {
      this.logger.error('Error getting event statistics', { error: error.message });
      throw error;
    }
  }

  /**
   * Get aggregated security metrics for dashboard
   */
  async getSecurityMetrics() {
    try {
      const query = `
        SELECT 
          COUNT(*) as total_events,
          COUNT(CASE WHEN severity = 'critical' THEN 1 END) as critical_events,
          COUNT(CASE WHEN severity = 'high' THEN 1 END) as warning_events,
          COUNT(CASE WHEN severity IN ('medium', 'low') THEN 1 END) as error_events,
          COUNT(CASE WHEN severity = 'info' THEN 1 END) as info_events,
          COUNT(CASE WHEN category = 'manufacturing' AND severity IN ('critical', 'high') THEN 1 END) as active_incidents,
          COUNT(CASE WHEN category = 'manufacturing' AND severity IN ('critical', 'high') AND timestamp < NOW() - INTERVAL '1 hour' THEN 1 END) as resolved_incidents
        FROM ${this.tableName}
        WHERE timestamp >= NOW() - INTERVAL '24 hours'
      `;
      const result = await databaseManager.query(query);
      const stats = result.rows[0] || {};
      
      // Calculate risk score (0-100, lower is better)
      const totalEvents = parseInt(stats.total_events) || 0;
      const criticalCount = parseInt(stats.critical_events) || 0;
      const highCount = parseInt(stats.warning_events) || 0;
      const riskScore = totalEvents > 0 
        ? Math.max(0, Math.min(100, 100 - (totalEvents - criticalCount * 10 - highCount * 5)))
        : 100;
      
      const riskLevel = riskScore >= 80 ? 'low' : riskScore >= 60 ? 'medium' : riskScore >= 40 ? 'high' : 'critical';
      
      return {
        totalEvents: totalEvents,
        criticalEvents: criticalCount,
        warningEvents: highCount,
        errorEvents: parseInt(stats.error_events) || 0,
        infoEvents: parseInt(stats.info_events) || 0,
        riskScore: Math.round(riskScore),
        riskLevel: riskLevel,
        complianceScore: Math.max(0, 100 - criticalCount * 5 - highCount * 2), // Rough compliance score
        activeIncidents: parseInt(stats.active_incidents) || 0,
        resolvedIncidents: parseInt(stats.resolved_incidents) || 0,
        lastUpdated: new Date().toISOString()
      };
    } catch (error) {
      this.logger.error('Error getting security metrics', { error: error.message });
      throw error;
    }
  }

  /**
   * Get manufacturing security status
   */
  async getManufacturingSecurity() {
    try {
      const query = `
        SELECT 
          COUNT(*) FILTER (WHERE category = 'manufacturing' AND severity = 'critical') as critical_issues,
          COUNT(*) FILTER (WHERE category = 'manufacturing' AND severity = 'high') as warnings,
          COUNT(DISTINCT CASE WHEN event_data->>'equipmentId' IS NOT NULL THEN event_data->>'equipmentId' END) as affected_equipment,
          COUNT(DISTINCT CASE WHEN event_data->>'stationId' IS NOT NULL THEN event_data->>'stationId' END) as affected_stations
        FROM ${this.tableName}
        WHERE category = 'manufacturing' 
          AND timestamp >= NOW() - INTERVAL '24 hours'
      `;
      const result = await databaseManager.query(query);
      const stats = result.rows[0] || {};
      
      // Get line and station details
      const lineQuery = `
        SELECT 
          event_data->>'lineId' as line_id,
          COUNT(*) as issue_count,
          MAX(severity) as max_severity
        FROM ${this.tableName}
        WHERE category = 'manufacturing' 
          AND timestamp >= NOW() - INTERVAL '24 hours'
          AND event_data->>'lineId' IS NOT NULL
        GROUP BY event_data->>'lineId'
      `;
      const lineResult = await databaseManager.query(lineQuery);
      
      const lines = lineResult.rows.map(row => ({
        lineId: row.line_id,
        status: row.max_severity === 'critical' ? 'critical' : row.max_severity === 'high' ? 'warning' : 'healthy',
        issueCount: parseInt(row.issue_count),
        lastIncident: new Date().toISOString(),
        securityScore: Math.max(0, 100 - parseInt(row.issue_count) * 10)
      }));
      
      // Default lines if none found
      const defaultLines = [
        { lineId: 'line_1', status: 'healthy', issueCount: 0, lastIncident: null, securityScore: 100 },
        { lineId: 'line_2', status: 'healthy', issueCount: 0, lastIncident: null, securityScore: 100 }
      ];
      
      return {
        overallStatus: stats.critical_issues > 0 ? 'critical' : stats.warnings > 0 ? 'warning' : 'healthy',
        overallSecurityScore: Math.max(0, 100 - parseInt(stats.critical_issues || 0) * 15 - parseInt(stats.warnings || 0) * 5),
        affectedEquipment: parseInt(stats.affected_equipment || 0),
        affectedStations: parseInt(stats.affected_stations || 0),
        lines: lines.length > 0 ? lines : defaultLines,
        lastUpdated: new Date().toISOString()
      };
    } catch (error) {
      this.logger.error('Error getting manufacturing security', { error: error.message });
      throw error;
    }
  }

  /**
   * Get security alerts (high-priority events that need attention)
   */
  async getSecurityAlerts(limit = 50) {
    try {
      const query = `
        SELECT 
          id,
          event_type as "eventType",
          severity,
          category,
          message,
          event_data as "eventData",
          context,
          timestamp,
          user_id as "userId",
          correlation_id as "correlationId"
        FROM ${this.tableName}
        WHERE severity IN ('critical', 'high')
          AND timestamp >= NOW() - INTERVAL '7 days'
        ORDER BY 
          CASE severity 
            WHEN 'critical' THEN 1 
            WHEN 'high' THEN 2 
            ELSE 3 
          END,
          timestamp DESC
        LIMIT $1
      `;
      const result = await databaseManager.query(query, [limit]);
      
      return result.rows.map(row => ({
        id: row.id,
        type: 'security',
        severity: row.severity,
        title: row.message || `${row.eventType} alert`,
        message: row.message || `Security ${row.severity} event detected`,
        timestamp: row.timestamp,
        acknowledged: false,
        actions: []
      }));
    } catch (error) {
      this.logger.error('Error getting security alerts', { error: error.message });
      throw error;
    }
  }
}

// Security event types
export const SECURITY_EVENT_TYPES = {
  AUTHENTICATION: 'authentication',
  AUTHORIZATION: 'authorization',
  DATA_ACCESS: 'data_access',
  SYSTEM_ACCESS: 'system_access',
  CONFIGURATION: 'configuration',
  NETWORK: 'network',
  APPLICATION: 'application',
  DATABASE: 'database',
  FILE_SYSTEM: 'file_system',
  EXTERNAL_API: 'external_api',
  USER_ACTION: 'user_action',
  SYSTEM_EVENT: 'system_event',
  SECURITY_VIOLATION: 'security_violation',
  COMPLIANCE: 'compliance',
  AUDIT: 'audit'
};

// Security severity levels
export const SECURITY_SEVERITY = {
  LOW: 'low',
  MEDIUM: 'medium',
  HIGH: 'high',
  CRITICAL: 'critical'
};

// Create and export service instance
const securityEventService = new SecurityEventService();
export { securityEventService };

export default SecurityEventService;
