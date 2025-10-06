-- Migration: Create Security Events Table
-- Task: 22.3 - Event Collection System
-- Description: Create foundation for real-time security monitoring
-- Date: 2025-08-28

-- Note: security_events table already exists from migration 014
-- This migration adds additional functionality to the existing table

-- Check if security_events table exists and has the correct structure
DO $$
BEGIN
    -- If the table doesn't exist or has wrong structure, skip this migration
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'security_events'
    ) THEN
        RAISE NOTICE 'security_events table does not exist, skipping migration 017';
        RETURN;
    END IF;
    
    -- If the table exists but has wrong event_type column, skip this migration
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'security_events' 
        AND column_name = 'event_type' 
        AND data_type = 'USER-DEFINED'
    ) THEN
        RAISE NOTICE 'security_events table has incorrect structure, skipping migration 017';
        RETURN;
    END IF;
END $$;

-- Create event_metrics table for performance monitoring
CREATE TABLE IF NOT EXISTS event_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_type VARCHAR(100) NOT NULL,
  metric_value NUMERIC NOT NULL,
  event_count INTEGER DEFAULT 0,
  time_period VARCHAR(20) NOT NULL, -- hour, day, week, month
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Performance indexes for security_events
CREATE INDEX IF NOT EXISTS idx_security_events_type ON security_events(event_type);
CREATE INDEX IF NOT EXISTS idx_security_events_timestamp ON security_events(event_timestamp);
CREATE INDEX IF NOT EXISTS idx_security_events_user ON security_events(user_id);
CREATE INDEX IF NOT EXISTS idx_security_events_severity ON security_events(severity);
CREATE INDEX IF NOT EXISTS idx_security_events_correlation ON security_events(correlation_id);

-- JSONB index for flexible queries on event_data
CREATE INDEX IF NOT EXISTS idx_security_events_data ON security_events USING GIN(event_data);

-- JSONB index for flexible queries on metadata
CREATE INDEX IF NOT EXISTS idx_security_events_context ON security_events USING GIN(metadata);

-- Composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_security_events_type_severity ON security_events(event_type, severity);
CREATE INDEX IF NOT EXISTS idx_security_events_user_timestamp ON security_events(user_id, event_timestamp);
CREATE INDEX IF NOT EXISTS idx_security_events_type_timestamp ON security_events(event_type, event_timestamp);

-- Indexes for event_metrics
CREATE INDEX IF NOT EXISTS idx_event_metrics_type ON event_metrics(metric_type);
CREATE INDEX IF NOT EXISTS idx_event_metrics_period ON event_metrics(period_start, period_end);
CREATE INDEX IF NOT EXISTS idx_event_metrics_type_period ON event_metrics(metric_type, period_start, period_end);

-- Add comments for documentation
COMMENT ON TABLE security_events IS 'Comprehensive security event collection for manufacturing operations';
COMMENT ON TABLE event_metrics IS 'Performance metrics for event processing and analysis';

COMMENT ON COLUMN security_events.id IS 'Unique identifier for each security event';
COMMENT ON COLUMN security_events.event_type IS 'Type of security event (e.g., user.login, quality.check)';
COMMENT ON COLUMN security_events.event_data IS 'JSON data containing event-specific information';
COMMENT ON COLUMN security_events.metadata IS 'Additional context information (correlation, source, etc.)';
COMMENT ON COLUMN security_events.event_timestamp IS 'When the event occurred';
COMMENT ON COLUMN security_events.correlation_id IS 'Correlation ID for tracing related events';
COMMENT ON COLUMN security_events.user_id IS 'User associated with the event';
COMMENT ON COLUMN security_events.ip_address IS 'Source IP address for the event';
COMMENT ON COLUMN security_events.severity IS 'Event severity level (info, warn, error)';
COMMENT ON COLUMN security_events.created_at IS 'When the event record was created';

COMMENT ON COLUMN event_metrics.id IS 'Unique identifier for each metric record';
COMMENT ON COLUMN event_metrics.metric_type IS 'Type of metric (e.g., event_count, processing_time)';
COMMENT ON COLUMN event_metrics.metric_value IS 'Numeric value of the metric';
COMMENT ON COLUMN event_metrics.event_count IS 'Number of events in the time period';
COMMENT ON COLUMN event_metrics.time_period IS 'Time period for the metric (hour, day, week, month)';
COMMENT ON COLUMN event_metrics.period_start IS 'Start of the time period';
COMMENT ON COLUMN event_metrics.period_end IS 'End of the time period';
COMMENT ON COLUMN event_metrics.created_at IS 'When the metric record was created';

-- Insert initial event types for reference
-- Insert sample event (only if security_events table exists with correct structure)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'security_events'
    ) THEN
        -- Insert sample event using correct enum value
        INSERT INTO security_events (event_type, event_data, metadata, severity, ip_address) VALUES
        ('SYSTEM_STARTUP', 
         '{"message": "Security events table created", "version": "1.0.0"}',
         '{"source": "migration", "task": "22.3", "component": "database"}',
         'medium',
         '127.0.0.1');
    END IF;
END $$;

-- Create view for common event queries (only if it doesn't exist)
CREATE OR REPLACE VIEW security_events_summary AS
SELECT 
  event_type,
  severity,
  COUNT(*) as event_count,
  MIN(event_timestamp) as first_occurrence,
  MAX(event_timestamp) as last_occurrence,
  AVG(EXTRACT(EPOCH FROM (NOW() - event_timestamp))) as avg_age_seconds
FROM security_events
GROUP BY event_type, severity
ORDER BY event_count DESC;

-- Grant permissions (adjust as needed for your setup)
-- GRANT SELECT, INSERT, UPDATE ON security_events TO your_app_user;
-- GRANT SELECT, INSERT, UPDATE ON event_metrics TO your_app_user;
-- GRANT SELECT ON security_events_summary TO your_app_user;
-- GRANT SELECT ON recent_security_events TO your_app_user;
