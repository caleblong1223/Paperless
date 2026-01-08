-- Migration 040: Fix Failed Panel Quality Notes Constraint
-- Solar Panel Production Tracking System
-- Created: 2026-01-08
--
-- This migration fixes the trigger_update_panel_status_from_inspection trigger
-- to set quality_notes when a panel fails inspection.
-- 
-- The check_failed_panel_documentation constraint requires that:
-- (status = 'FAILED' AND quality_notes IS NOT NULL AND trim(quality_notes) != '')
--
-- Previously, the trigger was not setting quality_notes when marking panels as FAILED,
-- causing constraint violations.

-- Drop and recreate the function to fix the issue
CREATE OR REPLACE FUNCTION update_panel_status_from_inspection()
RETURNS TRIGGER AS $$
DECLARE
    panel_info RECORD;
    next_station_info RECORD;
    quality_notes_value TEXT;
BEGIN
    -- Get current panel information
    SELECT status, current_station_id INTO panel_info
    FROM panels 
    WHERE id = NEW.panel_id;
    
    -- Update panel based on inspection result
    IF NEW.overall_result = TRUE THEN
        -- Inspection passed
        IF NEW.next_station_id IS NOT NULL THEN
            -- Move to next station
            UPDATE panels 
            SET 
                current_station_id = NEW.next_station_id,
                status = 'IN_PROGRESS',
                updated_at = CURRENT_TIMESTAMP
            WHERE id = NEW.panel_id;
        ELSE
            -- Panel completed all stations
            UPDATE panels 
            SET 
                current_station_id = NULL,
                status = 'COMPLETED',
                completed_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP,
                -- Update electrical measurements if this is Station 4
                wattage_pmax = COALESCE(NEW.wattage_pmax, wattage_pmax),
                vmp = COALESCE(NEW.vmp, vmp),
                imp = COALESCE(NEW.imp, imp)
            WHERE id = NEW.panel_id;
        END IF;
    ELSE
        -- Inspection failed
        -- Build quality_notes from inspection notes or failure_reason
        -- Prefer notes if available, otherwise use failure_reason
        quality_notes_value := COALESCE(
            NULLIF(TRIM(NEW.notes), ''),
            NULLIF(TRIM(NEW.failure_reason), ''),
            'Inspection failed at station ' || NEW.station_id::text
        );
        
        IF NEW.requires_rework THEN
            -- Send to rework (KEEP current_station_id)
            UPDATE panels 
            SET 
                status = 'REWORK',
                rework_count = rework_count + 1,
                rework_reason = NEW.failure_reason,
                -- Explicitly keep current_station_id - don't clear it
                current_station_id = panel_info.current_station_id,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = NEW.panel_id;
        ELSE
            -- Mark as failed (KEEP current_station_id - required by constraint)
            -- Set quality_notes - required by check_failed_panel_documentation constraint
            UPDATE panels 
            SET 
                status = 'FAILED',
                -- Explicitly keep current_station_id - required by check_workflow_progression constraint
                current_station_id = panel_info.current_station_id,
                -- Set quality_notes - required by check_failed_panel_documentation constraint
                quality_notes = quality_notes_value,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = NEW.panel_id;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Comment explaining the fix
COMMENT ON FUNCTION update_panel_status_from_inspection() IS 
'Updates panel status based on inspection results. When a panel fails, current_station_id is preserved to satisfy the check_workflow_progression constraint, and quality_notes is set from inspection notes or failure_reason to satisfy the check_failed_panel_documentation constraint.';
