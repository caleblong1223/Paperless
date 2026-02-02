-- Migration 020: Create MO Barcode Management and Audit Tables
-- Solar Panel Production Tracking System
-- Purpose: Track individual barcodes associated with MOs and audit all barcode operations
-- Created: 2025-10-15

-- Create mo_barcodes table for tracking generated barcodes per MO
CREATE TABLE mo_barcodes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    barcode VARCHAR(255) NOT NULL UNIQUE,
    mo_id INTEGER NOT NULL,
    
    -- Barcode specifications (extracted from barcode)
    panel_type panel_type_enum NOT NULL,
    frame_type frame_type NOT NULL,
    backsheet_type backsheet_type NOT NULL,
    year_code VARCHAR(2) NOT NULL,
    sequence_number INTEGER NOT NULL,
    
    -- Status tracking
    status VARCHAR(50) DEFAULT 'GENERATED', -- GENERATED, SCANNED, IN_PROGRESS, COMPLETED, FAILED, DELETED
    panel_id UUID,  -- FK to panels (NULL until scanned)
    
    -- Generation tracking
    generation_method VARCHAR(50) DEFAULT 'AUTO', -- AUTO (bulk generation), MANUAL (admin added)
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP, -- Soft delete timestamp
    first_scanned_at TIMESTAMP, -- When barcode was first scanned
    
    -- Audit fields
    created_by UUID, -- FK to users (admin who created/generated)
    deleted_by UUID, -- FK to users (admin who deleted)
    
    -- Additional info
    notes TEXT
);

-- Create barcode_audit_log table for tracking all barcode operations
CREATE TABLE barcode_audit_log (
    id BIGSERIAL PRIMARY KEY,
    barcode VARCHAR(255) NOT NULL,
    mo_id INTEGER,
    barcode_id UUID, -- FK to mo_barcodes (NULL if barcode doesn't exist yet)
    
    -- Action details
    action VARCHAR(50) NOT NULL, -- GENERATED, ADDED, UPDATED, DELETED, SCANNED, STATUS_CHANGED
    action_category VARCHAR(50), -- ADMIN_ACTION, SYSTEM_ACTION, STATION_SCAN
    
    -- Previous and new values (JSON)
    previous_values JSONB,
    new_values JSONB,
    changes_summary TEXT, -- Human-readable summary of changes
    
    -- Context
    performed_by UUID, -- FK to users
    performed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ip_address INET,
    user_agent TEXT,
    station_id INTEGER, -- FK to stations (if action was at a station)
    
    -- Additional metadata
    metadata JSONB,
    notes TEXT
);

-- Create indexes for performance
CREATE UNIQUE INDEX IF NOT EXISTS idx_mo_barcodes_barcode ON mo_barcodes(barcode);
CREATE INDEX IF NOT EXISTS idx_mo_barcodes_mo_id ON mo_barcodes(mo_id);
CREATE INDEX IF NOT EXISTS idx_mo_barcodes_status ON mo_barcodes(status);
CREATE INDEX IF NOT EXISTS idx_mo_barcodes_panel_id ON mo_barcodes(panel_id);
CREATE INDEX IF NOT EXISTS idx_mo_barcodes_created_at ON mo_barcodes(created_at);
CREATE INDEX IF NOT EXISTS idx_mo_barcodes_deleted_at ON mo_barcodes(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_mo_barcodes_active ON mo_barcodes(mo_id, status) WHERE deleted_at IS NULL;

-- Composite index for common queries
CREATE INDEX IF NOT EXISTS idx_mo_barcodes_mo_status_active ON mo_barcodes(mo_id, status) 
    WHERE deleted_at IS NULL;

-- Indexes for audit log
CREATE INDEX IF NOT EXISTS idx_barcode_audit_barcode ON barcode_audit_log(barcode);
CREATE INDEX IF NOT EXISTS idx_barcode_audit_mo_id ON barcode_audit_log(mo_id);
CREATE INDEX IF NOT EXISTS idx_barcode_audit_action ON barcode_audit_log(action);
CREATE INDEX IF NOT EXISTS idx_barcode_audit_performed_by ON barcode_audit_log(performed_by);
CREATE INDEX IF NOT EXISTS idx_barcode_audit_performed_at ON barcode_audit_log(performed_at);
CREATE INDEX IF NOT EXISTS idx_barcode_audit_station_id ON barcode_audit_log(station_id);
CREATE INDEX IF NOT EXISTS idx_barcode_audit_action_category ON barcode_audit_log(action_category);

-- Composite index for filtering
CREATE INDEX IF NOT EXISTS idx_barcode_audit_filters ON barcode_audit_log(mo_id, action, performed_at DESC);

-- Add foreign key constraints
ALTER TABLE mo_barcodes ADD CONSTRAINT fk_mo_barcodes_mo_id 
    FOREIGN KEY (mo_id) REFERENCES manufacturing_orders(id) 
    ON DELETE CASCADE;

ALTER TABLE mo_barcodes ADD CONSTRAINT fk_mo_barcodes_panel_id 
    FOREIGN KEY (panel_id) REFERENCES panels(id) 
    ON DELETE SET NULL;

ALTER TABLE mo_barcodes ADD CONSTRAINT fk_mo_barcodes_created_by 
    FOREIGN KEY (created_by) REFERENCES users(id) 
    ON DELETE SET NULL;

ALTER TABLE mo_barcodes ADD CONSTRAINT fk_mo_barcodes_deleted_by 
    FOREIGN KEY (deleted_by) REFERENCES users(id) 
    ON DELETE SET NULL;

ALTER TABLE barcode_audit_log ADD CONSTRAINT fk_barcode_audit_mo_id 
    FOREIGN KEY (mo_id) REFERENCES manufacturing_orders(id) 
    ON DELETE CASCADE;

ALTER TABLE barcode_audit_log ADD CONSTRAINT fk_barcode_audit_barcode_id 
    FOREIGN KEY (barcode_id) REFERENCES mo_barcodes(id) 
    ON DELETE SET NULL;

ALTER TABLE barcode_audit_log ADD CONSTRAINT fk_barcode_audit_performed_by 
    FOREIGN KEY (performed_by) REFERENCES users(id) 
    ON DELETE SET NULL;

ALTER TABLE barcode_audit_log ADD CONSTRAINT fk_barcode_audit_station_id 
    FOREIGN KEY (station_id) REFERENCES stations(id) 
    ON DELETE SET NULL;

-- Add validation constraints
ALTER TABLE mo_barcodes ADD CONSTRAINT check_barcode_format 
    CHECK (barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[0-9]{4}$');

ALTER TABLE mo_barcodes ADD CONSTRAINT check_sequence_number_positive 
    CHECK (sequence_number > 0);

ALTER TABLE mo_barcodes ADD CONSTRAINT check_year_code_format 
    CHECK (year_code ~ '^[0-9]{2}$');

-- Add unique constraint for MO + sequence number
CREATE UNIQUE INDEX IF NOT EXISTS idx_mo_barcodes_mo_sequence ON mo_barcodes(mo_id, sequence_number) 
    WHERE deleted_at IS NULL;

-- Create trigger to automatically update updated_at timestamp
DROP TRIGGER IF EXISTS update_mo_barcodes_updated_at ON mo_barcodes;
CREATE TRIGGER update_mo_barcodes_updated_at BEFORE UPDATE ON mo_barcodes 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Create function to log barcode changes
CREATE OR REPLACE FUNCTION log_barcode_audit()
RETURNS TRIGGER AS $$
DECLARE
    action_type VARCHAR(50);
    changes TEXT;
    old_vals JSONB;
    new_vals JSONB;
BEGIN
    -- Determine action type
    IF (TG_OP = 'INSERT') THEN
        action_type = CASE 
            WHEN NEW.generation_method = 'AUTO' THEN 'GENERATED'
            WHEN NEW.generation_method = 'MANUAL' THEN 'ADDED'
            ELSE 'CREATED'
        END;
        new_vals = to_jsonb(NEW);
        changes = 'Barcode created: ' || NEW.barcode;
        
    ELSIF (TG_OP = 'UPDATE') THEN
        -- Detect type of update
        IF (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL) THEN
            action_type = 'DELETED';
            changes = 'Barcode deleted: ' || NEW.barcode;
        ELSIF (NEW.status != OLD.status) THEN
            action_type = 'STATUS_CHANGED';
            changes = 'Status changed from ' || OLD.status || ' to ' || NEW.status;
        ELSIF (NEW.panel_id IS NOT NULL AND OLD.panel_id IS NULL) THEN
            action_type = 'SCANNED';
            changes = 'Barcode scanned and linked to panel ' || NEW.panel_id;
            NEW.first_scanned_at = CURRENT_TIMESTAMP;
        ELSE
            action_type = 'UPDATED';
            changes = 'Barcode updated';
        END IF;
        
        old_vals = to_jsonb(OLD);
        new_vals = to_jsonb(NEW);
        
    ELSIF (TG_OP = 'DELETE') THEN
        action_type = 'HARD_DELETED';
        old_vals = to_jsonb(OLD);
        changes = 'Barcode permanently deleted: ' || OLD.barcode;
    END IF;
    
    -- Insert audit log entry
    INSERT INTO barcode_audit_log (
        barcode,
        mo_id,
        barcode_id,
        action,
        action_category,
        previous_values,
        new_values,
        changes_summary,
        performed_by,
        metadata
    ) VALUES (
        COALESCE(NEW.barcode, OLD.barcode),
        COALESCE(NEW.mo_id, OLD.mo_id),
        COALESCE(NEW.id, OLD.id),
        action_type,
        'SYSTEM_ACTION',
        old_vals,
        new_vals,
        changes,
        COALESCE(NEW.created_by, NEW.deleted_by, OLD.created_by),
        jsonb_build_object(
            'generation_method', COALESCE(NEW.generation_method, OLD.generation_method),
            'trigger_op', TG_OP
        )
    );
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create trigger for automatic audit logging
CREATE TRIGGER trigger_log_barcode_audit
    AFTER INSERT OR UPDATE OR DELETE ON mo_barcodes
    FOR EACH ROW
    EXECUTE FUNCTION log_barcode_audit();

-- Create function to extract barcode components
CREATE OR REPLACE FUNCTION parse_barcode_components(barcode_input TEXT)
RETURNS TABLE(
    year_code VARCHAR(2),
    frame_code CHAR(1),
    backsheet_code CHAR(1),
    panel_code VARCHAR(3),
    sequence_number INTEGER,
    panel_type panel_type_enum,
    frame_type frame_type,
    backsheet_type backsheet_type
) AS $$
BEGIN
    -- Validate barcode format
    IF NOT (barcode_input ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[0-9]{4}$') THEN
        RAISE EXCEPTION 'Invalid barcode format: %. Expected format: CRSYYFBPP####', barcode_input;
    END IF;
    
    -- Extract components
    year_code := substring(barcode_input, 4, 2);
    frame_code := substring(barcode_input, 6, 1);
    backsheet_code := substring(barcode_input, 7, 1);
    panel_code := substring(barcode_input, 8, 3);
    sequence_number := substring(barcode_input, 11, 4)::INTEGER;
    
    -- Convert to enum types
    CASE frame_code
        WHEN 'W' THEN frame_type := 'SILVER';
        WHEN 'B' THEN frame_type := 'BLACK';
    END CASE;
    
    CASE backsheet_code
        WHEN 'T' THEN backsheet_type := 'TRANSPARENT';
        WHEN 'W' THEN backsheet_type := 'WHITE';
        WHEN 'B' THEN backsheet_type := 'BLACK';
    END CASE;
    
    CASE panel_code
        WHEN '36' THEN panel_type := 'TYPE_36';
        WHEN '40' THEN panel_type := 'TYPE_40';
        WHEN '60' THEN panel_type := 'TYPE_60';
        WHEN '72' THEN panel_type := 'TYPE_72';
        WHEN '144' THEN panel_type := 'TYPE_144';
    END CASE;
    
    RETURN NEXT;
END;
$$ LANGUAGE plpgsql;

-- Comments for documentation
COMMENT ON TABLE mo_barcodes IS 'Individual barcodes generated for manufacturing orders';
COMMENT ON COLUMN mo_barcodes.id IS 'Unique identifier for the barcode record';
COMMENT ON COLUMN mo_barcodes.barcode IS 'The actual barcode string (format: CRSYYFBPP####)';
COMMENT ON COLUMN mo_barcodes.mo_id IS 'Manufacturing order this barcode belongs to';
COMMENT ON COLUMN mo_barcodes.status IS 'Current status of the barcode in production workflow';
COMMENT ON COLUMN mo_barcodes.panel_id IS 'Linked panel record after barcode is scanned';
COMMENT ON COLUMN mo_barcodes.generation_method IS 'How the barcode was created (AUTO or MANUAL)';
COMMENT ON COLUMN mo_barcodes.deleted_at IS 'Soft delete timestamp (NULL = active)';
COMMENT ON COLUMN mo_barcodes.first_scanned_at IS 'Timestamp of first scan at any station';

COMMENT ON TABLE barcode_audit_log IS 'Audit trail for all barcode operations';
COMMENT ON COLUMN barcode_audit_log.action IS 'Type of action performed';
COMMENT ON COLUMN barcode_audit_log.action_category IS 'Category of action (ADMIN/SYSTEM/STATION)';
COMMENT ON COLUMN barcode_audit_log.previous_values IS 'State before the change (JSON)';
COMMENT ON COLUMN barcode_audit_log.new_values IS 'State after the change (JSON)';
COMMENT ON COLUMN barcode_audit_log.changes_summary IS 'Human-readable summary of what changed';

-- Grant permissions (adjust as needed)
-- GRANT SELECT, INSERT, UPDATE ON mo_barcodes TO manufacturing_app;
-- GRANT SELECT, INSERT ON barcode_audit_log TO manufacturing_app;

