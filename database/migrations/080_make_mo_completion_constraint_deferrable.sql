-- Migration 033: Fix MO Stats Trigger to Handle Constraint Violations
-- Solar Panel Production Tracking System
-- Created: 2025-11-05

-- This migration updates the trigger to handle constraint violations by using
-- a BEFORE UPDATE trigger that fixes the status before the constraint is checked.

-- Update the trigger function to fix status BEFORE constraint check
CREATE OR REPLACE FUNCTION update_manufacturing_order_stats()
RETURNS TRIGGER AS $$
DECLARE
    new_completed_quantity INTEGER;
    new_failed_quantity INTEGER;
    new_in_progress_quantity INTEGER;
    mo_target_quantity INTEGER;
BEGIN
    -- Update panel counts when panel status changes
    IF TG_OP = 'UPDATE' AND OLD.status != NEW.status THEN
        -- Get target quantity
        SELECT target_quantity INTO mo_target_quantity
        FROM manufacturing_orders
        WHERE id = NEW.mo_id;
        
        -- Calculate new quantities
        SELECT 
            COUNT(*) FILTER (WHERE status = 'COMPLETED'),
            COUNT(*) FILTER (WHERE status = 'FAILED'),
            COUNT(*) FILTER (WHERE status = 'IN_PROGRESS')
        INTO 
            new_completed_quantity,
            new_failed_quantity,
            new_in_progress_quantity
        FROM panels
        WHERE mo_id = NEW.mo_id;
        
        -- Always update quantities and status in a single atomic UPDATE
        -- If quantities don't match target when status is COMPLETED, set to ACTIVE
        -- If quantities match target and status is ACTIVE/IN_PROGRESS, set to COMPLETED
        UPDATE manufacturing_orders
        SET 
            completed_quantity = new_completed_quantity,
            failed_quantity = new_failed_quantity,
            in_progress_quantity = new_in_progress_quantity,
            status = CASE
                WHEN new_completed_quantity = mo_target_quantity AND status IN ('ACTIVE', 'IN_PROGRESS') THEN 'COMPLETED'
                WHEN status = 'COMPLETED' AND new_completed_quantity != mo_target_quantity THEN 'ACTIVE'
                ELSE status
            END,
            completed_at = CASE
                WHEN new_completed_quantity = mo_target_quantity AND status IN ('ACTIVE', 'IN_PROGRESS') THEN CURRENT_TIMESTAMP
                WHEN status = 'COMPLETED' AND new_completed_quantity != mo_target_quantity THEN NULL
                ELSE completed_at
            END,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.mo_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

