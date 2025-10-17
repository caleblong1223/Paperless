-- Migration: Fix duplicate audit log entries on barcode deletion
-- This prevents the trigger from creating duplicate audit entries when admin manually deletes barcodes
-- The backend service already creates a proper audit entry with the deletion reason

-- Drop and recreate the log_barcode_audit function to skip deletion logging
-- (since the backend service already logs it with proper notes)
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
            -- Skip audit logging for deletions - backend service handles this
            -- This prevents duplicate audit entries with missing notes/reason
            RETURN NEW;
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
    
    -- Insert audit log entry (only if we didn't return early for deletions)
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

-- Add comment explaining the change
COMMENT ON FUNCTION log_barcode_audit() IS 'Automatic audit logging for barcode operations. Note: Deletion audit entries are created by the backend service with proper notes/reason, not by this trigger.';
