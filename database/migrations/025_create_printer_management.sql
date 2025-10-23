-- Migration 025: Create Printer Management System
-- Description: Creates tables for managing printers, configurations, and printer status

-- Create printer types table
CREATE TABLE IF NOT EXISTS printer_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    supported_formats JSONB DEFAULT '["ZPL", "PDF"]',
    default_port INTEGER DEFAULT 9100,
    connection_type VARCHAR(50) NOT NULL CHECK (connection_type IN ('NETWORK', 'USB', 'SERIAL', 'BLUETOOTH')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create printer configurations table
CREATE TABLE IF NOT EXISTS printer_configurations (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    printer_type_id INTEGER REFERENCES printer_types(id) ON DELETE CASCADE,
    ip_address INET,
    port INTEGER DEFAULT 9100,
    connection_string TEXT,
    connection_timeout INTEGER DEFAULT 5000,
    retry_attempts INTEGER DEFAULT 3,
    retry_delay INTEGER DEFAULT 1000,
    is_active BOOLEAN DEFAULT true,
    is_default BOOLEAN DEFAULT false,
    location VARCHAR(200),
    department VARCHAR(100),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(name, printer_type_id)
);

-- Create printer status table for real-time status tracking
CREATE TABLE IF NOT EXISTS printer_status (
    id SERIAL PRIMARY KEY,
    printer_config_id INTEGER NOT NULL REFERENCES printer_configurations(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL CHECK (status IN ('ONLINE', 'OFFLINE', 'PRINTING', 'PAUSED', 'ERROR', 'UNKNOWN')),
    last_heartbeat TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    error_message TEXT,
    jobs_in_queue INTEGER DEFAULT 0,
    total_jobs_printed INTEGER DEFAULT 0,
    last_job_completed TIMESTAMP WITH TIME ZONE,
    uptime_seconds INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create printer capabilities table
CREATE TABLE IF NOT EXISTS printer_capabilities (
    id SERIAL PRIMARY KEY,
    printer_config_id INTEGER NOT NULL REFERENCES printer_configurations(id) ON DELETE CASCADE,
    max_width_mm DECIMAL(8,2),
    max_height_mm DECIMAL(8,2),
    supported_resolutions JSONB DEFAULT '["203", "300", "600"]',
    supported_colors JSONB DEFAULT '["BLACK"]',
    supported_materials JSONB DEFAULT '["PAPER", "LABEL", "CARD"]',
    max_speed_mm_per_sec INTEGER,
    memory_mb INTEGER,
    firmware_version VARCHAR(50),
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create printer maintenance table
CREATE TABLE IF NOT EXISTS printer_maintenance (
    id SERIAL PRIMARY KEY,
    printer_config_id INTEGER NOT NULL REFERENCES printer_configurations(id) ON DELETE CASCADE,
    maintenance_type VARCHAR(50) NOT NULL CHECK (maintenance_type IN ('CLEANING', 'CALIBRATION', 'REPAIR', 'UPGRADE', 'INSPECTION')),
    description TEXT,
    performed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    performed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    next_maintenance_due TIMESTAMP WITH TIME ZONE,
    notes TEXT,
    cost DECIMAL(10,2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create printer alerts table
CREATE TABLE IF NOT EXISTS printer_alerts (
    id SERIAL PRIMARY KEY,
    printer_config_id INTEGER NOT NULL REFERENCES printer_configurations(id) ON DELETE CASCADE,
    alert_type VARCHAR(50) NOT NULL CHECK (alert_type IN ('ERROR', 'WARNING', 'INFO', 'MAINTENANCE')),
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    is_resolved BOOLEAN DEFAULT false,
    resolved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create printer usage statistics table
CREATE TABLE IF NOT EXISTS printer_usage_stats (
    id SERIAL PRIMARY KEY,
    printer_config_id INTEGER NOT NULL REFERENCES printer_configurations(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    total_jobs INTEGER DEFAULT 0,
    successful_jobs INTEGER DEFAULT 0,
    failed_jobs INTEGER DEFAULT 0,
    total_pages INTEGER DEFAULT 0,
    total_labels INTEGER DEFAULT 0,
    avg_job_time_seconds DECIMAL(8,2),
    peak_usage_hour INTEGER,
    downtime_minutes INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(printer_config_id, date)
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_printer_configs_type ON printer_configurations(printer_type_id);
CREATE INDEX IF NOT EXISTS idx_printer_configs_active ON printer_configurations(is_active);
CREATE INDEX IF NOT EXISTS idx_printer_configs_location ON printer_configurations(location);
CREATE INDEX IF NOT EXISTS idx_printer_status_config ON printer_status(printer_config_id);
CREATE INDEX IF NOT EXISTS idx_printer_status_status ON printer_status(status);
CREATE INDEX IF NOT EXISTS idx_printer_status_heartbeat ON printer_status(last_heartbeat);
CREATE INDEX IF NOT EXISTS idx_printer_capabilities_config ON printer_capabilities(printer_config_id);
CREATE INDEX IF NOT EXISTS idx_printer_maintenance_config ON printer_maintenance(printer_config_id);
CREATE INDEX IF NOT EXISTS idx_printer_maintenance_type ON printer_maintenance(maintenance_type);
CREATE INDEX IF NOT EXISTS idx_printer_maintenance_due ON printer_maintenance(next_maintenance_due);
CREATE INDEX IF NOT EXISTS idx_printer_alerts_config ON printer_alerts(printer_config_id);
CREATE INDEX IF NOT EXISTS idx_printer_alerts_type ON printer_alerts(alert_type);
CREATE INDEX IF NOT EXISTS idx_printer_alerts_severity ON printer_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_printer_alerts_resolved ON printer_alerts(is_resolved);
CREATE INDEX IF NOT EXISTS idx_printer_usage_config ON printer_usage_stats(printer_config_id);
CREATE INDEX IF NOT EXISTS idx_printer_usage_date ON printer_usage_stats(date);

-- Insert default printer types
INSERT INTO printer_types (name, description, supported_formats, default_port, connection_type) VALUES
('Zebra ZT410', 'Industrial thermal printer for labels and tags', '["ZPL", "EPL"]', 9100, 'NETWORK'),
('Zebra ZD420', 'Desktop thermal printer for small labels', '["ZPL", "EPL"]', 9100, 'NETWORK'),
('Zebra ZD620', 'Desktop thermal printer for medium labels', '["ZPL", "EPL"]', 9100, 'NETWORK'),
('HP LaserJet', 'Laser printer for documents and sheets', '["PDF", "PCL", "PostScript"]', 9100, 'NETWORK'),
('Canon ImageCLASS', 'Multifunction laser printer', '["PDF", "PCL", "PostScript"]', 9100, 'NETWORK'),
('Brother QL', 'Label printer for small labels', '["ZPL", "EPL"]', 9100, 'NETWORK')
ON CONFLICT (name) DO NOTHING;

-- Insert default printer configurations
INSERT INTO printer_configurations (name, description, printer_type_id, ip_address, port, location, department, is_default, created_by) VALUES
('Zebra ZT410 - Line 1', 'Main production line thermal printer', 
 (SELECT id FROM printer_types WHERE name = 'Zebra ZT410'),
 '192.168.1.101', 9100, 'Production Floor - Line 1', 'Manufacturing', true,
 (SELECT id FROM users WHERE role = 'SYSTEM_ADMIN' LIMIT 1)),
('Zebra ZT410 - Line 2', 'Secondary production line thermal printer',
 (SELECT id FROM printer_types WHERE name = 'Zebra ZT410'),
 '192.168.1.102', 9100, 'Production Floor - Line 2', 'Manufacturing', false,
 (SELECT id FROM users WHERE role = 'SYSTEM_ADMIN' LIMIT 1)),
('HP LaserJet - Office', 'Office document printer for pallet sheets',
 (SELECT id FROM printer_types WHERE name = 'HP LaserJet'),
 '192.168.1.200', 9100, 'Admin Office', 'Administration', true,
 (SELECT id FROM users WHERE role = 'SYSTEM_ADMIN' LIMIT 1))
ON CONFLICT (name, printer_type_id) DO NOTHING;

-- Insert initial printer status records
INSERT INTO printer_status (printer_config_id, status, last_heartbeat, jobs_in_queue, total_jobs_printed) VALUES
((SELECT id FROM printer_configurations WHERE name = 'Zebra ZT410 - Line 1'), 'ONLINE', CURRENT_TIMESTAMP, 0, 0),
((SELECT id FROM printer_configurations WHERE name = 'Zebra ZT410 - Line 2'), 'OFFLINE', CURRENT_TIMESTAMP, 0, 0),
((SELECT id FROM printer_configurations WHERE name = 'HP LaserJet - Office'), 'ONLINE', CURRENT_TIMESTAMP, 0, 0);

-- Insert printer capabilities
INSERT INTO printer_capabilities (printer_config_id, max_width_mm, max_height_mm, supported_resolutions, supported_colors, supported_materials, max_speed_mm_per_sec, memory_mb, firmware_version) VALUES
((SELECT id FROM printer_configurations WHERE name = 'Zebra ZT410 - Line 1'), 104, 152, '["203", "300"]', '["BLACK"]', '["LABEL", "TAG"]', 152, 256, 'V60.20.14Z'),
((SELECT id FROM printer_configurations WHERE name = 'Zebra ZT410 - Line 2'), 104, 152, '["203", "300"]', '["BLACK"]', '["LABEL", "TAG"]', 152, 256, 'V60.20.14Z'),
((SELECT id FROM printer_configurations WHERE name = 'HP LaserJet - Office'), 210, 297, '["600", "1200"]', '["BLACK"]', '["PAPER", "CARD"]', 0, 512, '20201015');

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_printer_config_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_printer_configs_updated_at
    BEFORE UPDATE ON printer_configurations
    FOR EACH ROW
    EXECUTE FUNCTION update_printer_config_updated_at();

CREATE TRIGGER trigger_update_printer_status_updated_at
    BEFORE UPDATE ON printer_status
    FOR EACH ROW
    EXECUTE FUNCTION update_printer_config_updated_at();

-- Add comments for documentation
COMMENT ON TABLE printer_types IS 'Supported printer types and their capabilities';
COMMENT ON TABLE printer_configurations IS 'Printer configurations and connection settings';
COMMENT ON TABLE printer_status IS 'Real-time printer status and health monitoring';
COMMENT ON TABLE printer_capabilities IS 'Printer technical specifications and capabilities';
COMMENT ON TABLE printer_maintenance IS 'Printer maintenance history and scheduling';
COMMENT ON TABLE printer_alerts IS 'Printer alerts and notifications';
COMMENT ON TABLE printer_usage_stats IS 'Daily printer usage statistics and metrics';

COMMENT ON COLUMN printer_configurations.connection_string IS 'Alternative connection string for non-network printers';
COMMENT ON COLUMN printer_configurations.connection_timeout IS 'Connection timeout in milliseconds';
COMMENT ON COLUMN printer_status.uptime_seconds IS 'Total uptime in seconds since last restart';
COMMENT ON COLUMN printer_capabilities.supported_resolutions IS 'JSON array of supported DPI resolutions';
COMMENT ON COLUMN printer_capabilities.supported_colors IS 'JSON array of supported color options';
COMMENT ON COLUMN printer_capabilities.supported_materials IS 'JSON array of supported media types';
COMMENT ON COLUMN printer_usage_stats.peak_usage_hour IS 'Hour of day with highest usage (0-23)';
