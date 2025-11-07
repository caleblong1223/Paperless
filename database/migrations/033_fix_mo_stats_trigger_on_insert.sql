-- Migration 033: Fix MO Stats Trigger to Fire on INSERT
-- Solar Panel Production Tracking System
-- Created: 2025-11-06

-- This migration updates the update_manufacturing_order_stats trigger to also fire on INSERT
-- so that when a panel is first created, the MO stats are updated immediately.

-- Update the update_manufacturing_order_stats function to handle INSERT operations
CREATE OR REPLACE FUNCTION update_manufacturing_order_stats()
RETURNS TRIGGER AS $$
BEGIN
    -- Handle INSERT (new panel created)
    IF TG_OP = 'INSERT' THEN
        UPDATE manufacturing_orders
        SET 
            completed_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'COMPLETED'
            ),
            failed_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'FAILED'
            ),
            in_progress_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'IN_PROGRESS'
            ),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.mo_id;
    -- Handle UPDATE (panel status changed)
    ELSIF TG_OP = 'UPDATE' AND OLD.status != NEW.status THEN
        UPDATE manufacturing_orders
        SET 
            completed_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'COMPLETED'
            ),
            failed_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'FAILED'
            ),
            in_progress_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'IN_PROGRESS'
            ),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.mo_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Note: The trigger already exists and will use this updated function
-- No need to recreate the trigger

