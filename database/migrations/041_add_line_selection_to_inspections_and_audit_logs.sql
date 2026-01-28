-- Migration 041: Add Line Selection to Inspections and Audit Logs
-- Solar Panel Production Tracking System
-- Created: 2026-01-08
--
-- This migration adds line selection capability for inspectors.
-- Inspectors can select LINE_1 or LINE_2 when performing inspections,
-- and this selection will be tracked in inspections and audit logs.

-- Add line field to inspections table
ALTER TABLE inspections 
ADD COLUMN IF NOT EXISTS inspector_line_selection line_type;

-- Add comment explaining the field
COMMENT ON COLUMN inspections.inspector_line_selection IS 
'Line selected by inspector during inspection (LINE_1 or LINE_2). This allows inspectors to work on different lines at the same station.';

-- Create index for line-based queries
CREATE INDEX IF NOT EXISTS idx_inspections_inspector_line_selection 
ON inspections(inspector_line_selection);

-- Add line field to audit_logs table
ALTER TABLE audit_logs 
ADD COLUMN IF NOT EXISTS inspector_line_selection line_type;

-- Add comment explaining the field
COMMENT ON COLUMN audit_logs.inspector_line_selection IS 
'Line selected by inspector when performing the action (LINE_1 or LINE_2). Used for tracking which production line the inspector was working on.';

-- Create index for line-based audit queries
CREATE INDEX IF NOT EXISTS idx_audit_logs_inspector_line_selection 
ON audit_logs(inspector_line_selection);

-- Note: The log_audit_event function already exists with a different signature.
-- We'll add an overloaded version that includes the line parameter.
-- The existing function will continue to work, and code can use the new signature when line is needed.

-- Create overloaded version of log_audit_event with line parameter
-- This uses function overloading based on parameter count/names
CREATE OR REPLACE FUNCTION log_audit_event(
    p_event_type audit_event_type,
    p_category audit_event_category,
    p_user_id UUID DEFAULT NULL,
    p_station_id INTEGER DEFAULT NULL,
    p_description TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT NULL,
    p_target_panel_id UUID DEFAULT NULL,
    p_target_barcode VARCHAR(50) DEFAULT NULL,
    p_inspector_line_selection line_type DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_audit_id UUID;
BEGIN
    INSERT INTO audit_logs (
        event_type,
        category,
        user_id,
        station_id,
        description,
        metadata,
        target_panel_id,
        target_barcode,
        inspector_line_selection,
        created_at
    ) VALUES (
        p_event_type,
        p_category,
        p_user_id,
        p_station_id,
        p_description,
        p_metadata,
        p_target_panel_id,
        p_target_barcode,
        p_inspector_line_selection,
        CURRENT_TIMESTAMP
    ) RETURNING id INTO v_audit_id;
    
    RETURN v_audit_id;
END;
$$ LANGUAGE plpgsql;

-- Note: PostgreSQL function overloading requires different parameter signatures.
-- Since the existing function has different parameters, this creates a separate overload.
-- Applications should use the appropriate function signature based on their needs.
