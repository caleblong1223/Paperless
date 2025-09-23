-- Migration: Create Performance Monitoring Tables
-- Task: 9.13 - Station 4 Performance Optimization and Monitoring
-- Description: Create tables for real-time performance monitoring and optimization
-- Date: 2025-01-27

-- Create performance_metrics table for storing real-time performance data
CREATE TABLE IF NOT EXISTS performance_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_name VARCHAR(100) NOT NULL,
  current_value NUMERIC NOT NULL,
  average_value NUMERIC NOT NULL,
  max_value NUMERIC NOT NULL,
  min_value NUMERIC NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  threshold NUMERIC NOT NULL,
  additional_data JSONB,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create performance_alerts table for storing performance alerts
CREATE TABLE IF NOT EXISTS performance_alerts (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  severity VARCHAR(20) NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  message TEXT NOT NULL,
  metric_data JSONB NOT NULL,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  action VARCHAR(100),
  status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved')),
  acknowledged_by UUID,
  acknowledged_at TIMESTAMPTZ,
  resolved_by UUID,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create performance_trends table for storing historical trend data
CREATE TABLE IF NOT EXISTS performance_trends (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_name VARCHAR(100) NOT NULL,
  time_period VARCHAR(20) NOT NULL CHECK (time_period IN ('hour', 'day', 'week', 'month')),
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  avg_value NUMERIC NOT NULL,
  max_value NUMERIC NOT NULL,
  min_value NUMERIC NOT NULL,
  count INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create equipment_utilization table for tracking equipment usage
CREATE TABLE IF NOT EXISTS equipment_utilization (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_name VARCHAR(100) NOT NULL,
  utilization_percentage NUMERIC NOT NULL CHECK (utilization_percentage >= 0 AND utilization_percentage <= 100),
  active_time_seconds INTEGER NOT NULL,
  total_time_seconds INTEGER NOT NULL,
  station_id INTEGER,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create performance_recommendations table for storing optimization recommendations
CREATE TABLE IF NOT EXISTS performance_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recommendation_id VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  priority VARCHAR(20) NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  estimated_impact VARCHAR(255),
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'dismissed')),
  implementation_notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance_metrics table
CREATE INDEX IF NOT EXISTS idx_performance_metrics_name ON performance_metrics(metric_name);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_timestamp ON performance_metrics(timestamp);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_name_timestamp ON performance_metrics(metric_name, timestamp);

-- Create indexes for performance_alerts table
CREATE INDEX IF NOT EXISTS idx_performance_alerts_status ON performance_alerts(status);
CREATE INDEX IF NOT EXISTS idx_performance_alerts_severity ON performance_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_performance_alerts_timestamp ON performance_alerts(timestamp);
CREATE INDEX IF NOT EXISTS idx_performance_alerts_status_severity ON performance_alerts(status, severity);

-- Create indexes for performance_trends table
CREATE INDEX IF NOT EXISTS idx_performance_trends_name ON performance_trends(metric_name);
CREATE INDEX IF NOT EXISTS idx_performance_trends_period ON performance_trends(time_period);
CREATE INDEX IF NOT EXISTS idx_performance_trends_period_start ON performance_trends(period_start);
CREATE INDEX IF NOT EXISTS idx_performance_trends_name_period ON performance_trends(metric_name, time_period);

-- Create indexes for equipment_utilization table
CREATE INDEX IF NOT EXISTS idx_equipment_utilization_name ON equipment_utilization(equipment_name);
CREATE INDEX IF NOT EXISTS idx_equipment_utilization_station ON equipment_utilization(station_id);
CREATE INDEX IF NOT EXISTS idx_equipment_utilization_timestamp ON equipment_utilization(timestamp);

-- Create indexes for performance_recommendations table
CREATE INDEX IF NOT EXISTS idx_performance_recommendations_priority ON performance_recommendations(priority);
CREATE INDEX IF NOT EXISTS idx_performance_recommendations_status ON performance_recommendations(status);
CREATE INDEX IF NOT EXISTS idx_performance_recommendations_created_at ON performance_recommendations(created_at);

-- Create partial indexes for active alerts (most frequently queried)
CREATE INDEX IF NOT EXISTS idx_performance_alerts_active ON performance_alerts(timestamp) 
  WHERE status = 'active';

-- Create partial indexes for critical alerts
CREATE INDEX IF NOT EXISTS idx_performance_alerts_critical ON performance_alerts(timestamp) 
  WHERE severity = 'critical' AND status = 'active';

-- Create composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_performance_metrics_name_timestamp_desc ON performance_metrics(metric_name, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_performance_trends_name_period_start ON performance_trends(metric_name, period_start);

-- Add foreign key constraints
ALTER TABLE performance_alerts 
  ADD CONSTRAINT fk_performance_alerts_acknowledged_by 
  FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE performance_alerts 
  ADD CONSTRAINT fk_performance_alerts_resolved_by 
  FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE performance_recommendations 
  ADD CONSTRAINT fk_performance_recommendations_created_by 
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE equipment_utilization 
  ADD CONSTRAINT fk_equipment_utilization_station 
  FOREIGN KEY (station_id) REFERENCES stations(id) ON DELETE SET NULL;

-- Create views for common queries
CREATE OR REPLACE VIEW performance_dashboard_summary AS
SELECT 
  pm.metric_name,
  pm.current_value,
  pm.average_value,
  pm.max_value,
  pm.min_value,
  pm.threshold,
  pm.timestamp as last_updated,
  CASE 
    WHEN pm.current_value > pm.threshold THEN 'warning'
    WHEN pm.current_value > pm.threshold * 0.8 THEN 'attention'
    ELSE 'normal'
  END as status
FROM performance_metrics pm
INNER JOIN (
  SELECT metric_name, MAX(timestamp) as max_timestamp
  FROM performance_metrics
  GROUP BY metric_name
) latest ON pm.metric_name = latest.metric_name AND pm.timestamp = latest.max_timestamp;

CREATE OR REPLACE VIEW active_performance_alerts AS
SELECT 
  id,
  name,
  severity,
  message,
  timestamp,
  action,
  status
FROM performance_alerts
WHERE status = 'active'
ORDER BY 
  CASE severity 
    WHEN 'critical' THEN 1
    WHEN 'warning' THEN 2
    WHEN 'info' THEN 3
  END,
  timestamp DESC;

-- Create function to clean up old performance data
CREATE OR REPLACE FUNCTION cleanup_old_performance_data()
RETURNS VOID AS $$
BEGIN
  -- Delete performance metrics older than 30 days
  DELETE FROM performance_metrics 
  WHERE timestamp < NOW() - INTERVAL '30 days';
  
  -- Delete resolved alerts older than 90 days
  DELETE FROM performance_alerts 
  WHERE status = 'resolved' AND timestamp < NOW() - INTERVAL '90 days';
  
  -- Delete old trend data (keep only monthly aggregates for trends older than 1 year)
  DELETE FROM performance_trends 
  WHERE time_period IN ('hour', 'day') 
  AND period_start < NOW() - INTERVAL '1 year';
END;
$$ LANGUAGE plpgsql;

-- Create function to get performance health score
CREATE OR REPLACE FUNCTION get_performance_health_score()
RETURNS NUMERIC AS $$
DECLARE
  response_time_score NUMERIC;
  error_rate_score NUMERIC;
  throughput_score NUMERIC;
  health_score NUMERIC;
BEGIN
  -- Get latest response time metric
  SELECT 
    CASE 
      WHEN current_value <= threshold THEN 100
      WHEN current_value <= threshold * 1.5 THEN 75
      WHEN current_value <= threshold * 2 THEN 50
      ELSE 25
    END
  INTO response_time_score
  FROM performance_metrics 
  WHERE metric_name = 'response_time' 
  ORDER BY timestamp DESC 
  LIMIT 1;
  
  -- Get latest error rate metric
  SELECT 
    CASE 
      WHEN current_value <= threshold THEN 100
      WHEN current_value <= threshold * 2 THEN 75
      WHEN current_value <= threshold * 3 THEN 50
      ELSE 25
    END
  INTO error_rate_score
  FROM performance_metrics 
  WHERE metric_name = 'error_rate' 
  ORDER BY timestamp DESC 
  LIMIT 1;
  
  -- Get latest throughput metric
  SELECT 
    CASE 
      WHEN current_value >= threshold THEN 100
      WHEN current_value >= threshold * 0.8 THEN 75
      WHEN current_value >= threshold * 0.6 THEN 50
      ELSE 25
    END
  INTO throughput_score
  FROM performance_metrics 
  WHERE metric_name = 'throughput' 
  ORDER BY timestamp DESC 
  LIMIT 1;
  
  -- Calculate weighted average health score
  health_score := COALESCE(response_time_score, 50) * 0.4 + 
                  COALESCE(error_rate_score, 50) * 0.4 + 
                  COALESCE(throughput_score, 50) * 0.2;
  
  RETURN ROUND(health_score, 2);
END;
$$ LANGUAGE plpgsql;

-- Insert initial performance monitoring configuration
INSERT INTO performance_metrics (metric_name, current_value, average_value, max_value, min_value, count, threshold, additional_data) VALUES
('response_time', 0, 0, 0, 999999, 0, 500, '{"unit": "ms", "description": "Average response time for Station 4 operations"}'),
('throughput', 0, 0, 0, 0, 0, 100, '{"unit": "panels/hour", "description": "Panels processed per hour"}'),
('error_rate', 0, 0, 0, 0, 0, 0.05, '{"unit": "percentage", "description": "Error rate as percentage of total operations"}'),
('equipment_utilization', 0, 0, 0, 0, 0, 0.85, '{"unit": "percentage", "description": "Overall equipment utilization rate"}');

-- Add comments for documentation
COMMENT ON TABLE performance_metrics IS 'Stores real-time performance metrics for Station 4 operations';
COMMENT ON TABLE performance_alerts IS 'Stores performance alerts and notifications';
COMMENT ON TABLE performance_trends IS 'Stores historical performance trend data for analysis';
COMMENT ON TABLE equipment_utilization IS 'Tracks equipment utilization rates across stations';
COMMENT ON TABLE performance_recommendations IS 'Stores optimization recommendations and their implementation status';

COMMENT ON FUNCTION cleanup_old_performance_data() IS 'Cleans up old performance data to maintain database performance';
COMMENT ON FUNCTION get_performance_health_score() IS 'Calculates overall system health score based on key performance metrics';
