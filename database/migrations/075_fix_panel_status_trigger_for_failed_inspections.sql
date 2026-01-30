-- Migration 023: Fix Panel Status Trigger for Failed Inspections
-- Solar Panel Production Tracking System
-- Created: 2025-11-07
--
-- This migration fixes the trigger_update_panel_status_from_inspection trigger
-- to preserve current_station_id when a panel fails inspection.
-- 
-- The check_workflow_progression constraint requires that:
-- (status = 'FAILED' AND current_station_id IS NOT NULL)
--
-- Previously, the trigger was not explicitly preserving current_station_id
-- when marking panels as FAILED, causing constraint violations.

-- Drop and recreate the function to fix the issue
CREATE OR REPLACE FUNCTION update_panel_status_from_inspection()
RETURNS TRIGGER AS $$
DECLARE
    panel_info RECORD;
    next_station_info RECORD;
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
            UPDATE panels 
            SET 
                status = 'FAILED',
                -- Explicitly keep current_station_id - required by check_workflow_progression constraint
                current_station_id = panel_info.current_station_id,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = NEW.panel_id;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Comment explaining the fix
COMMENT ON FUNCTION update_panel_status_from_inspection() IS 
'Updates panel status based on inspection results. When a panel fails, current_station_id is preserved to satisfy the check_workflow_progression constraint which requires FAILED panels to have a station_id.';

