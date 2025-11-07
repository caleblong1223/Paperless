-- Migration 031: Fix MO Stats Trigger to Prevent Constraint Violations
-- Solar Panel Production Tracking System
-- Created: 2025-11-04

-- This migration updates the update_manufacturing_order_stats trigger function to prevent
-- constraint violations when updating manufacturing orders during panel status changes.

-- Update the update_manufacturing_order_stats function to handle constraint violations
CREATE OR REPLACE FUNCTION update_manufacturing_order_stats()
RETURNS TRIGGER AS $$
DECLARE
    new_completed_quantity INTEGER;
    new_failed_quantity INTEGER;
    raw_in_progress_quantity INTEGER;
    new_in_progress_quantity INTEGER;
    mo_status VARCHAR;
    mo_target_quantity INTEGER;
BEGIN
    -- Update panel counts when panel status changes
    IF TG_OP = 'UPDATE' AND OLD.status != NEW.status THEN
        -- Get current MO status and target quantity FIRST
        SELECT status, target_quantity
        INTO mo_status, mo_target_quantity
        FROM manufacturing_orders
        WHERE id = NEW.mo_id;
        
        -- Calculate new quantities (raw)
        SELECT 
            COUNT(*) FILTER (WHERE status = 'COMPLETED'),
            COUNT(*) FILTER (WHERE status = 'FAILED'),
            COUNT(*) FILTER (WHERE status = 'IN_PROGRESS')
        INTO 
            new_completed_quantity,
            new_failed_quantity,
            raw_in_progress_quantity
        FROM panels
        WHERE mo_id = NEW.mo_id;

        -- Cap in-progress so totals never exceed target
        new_in_progress_quantity := GREATEST(0, LEAST(raw_in_progress_quantity, mo_target_quantity - new_completed_quantity - new_failed_quantity));
        
        -- If MO is COMPLETED but quantities don't match, set status to ACTIVE in same UPDATE to avoid constraint violation
        IF mo_status = 'COMPLETED' AND new_completed_quantity != mo_target_quantity THEN
            UPDATE manufacturing_orders
            SET 
                status = 'ACTIVE',
                completed_at = NULL,
                completed_quantity = new_completed_quantity,
                failed_quantity = new_failed_quantity,
                in_progress_quantity = new_in_progress_quantity,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = NEW.mo_id;
        ELSIF mo_status = 'COMPLETED' AND new_completed_quantity = mo_target_quantity THEN
            -- MO is COMPLETED and quantities match - just update quantities
            UPDATE manufacturing_orders
            SET 
                completed_quantity = new_completed_quantity,
                failed_quantity = new_failed_quantity,
                in_progress_quantity = new_in_progress_quantity,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = NEW.mo_id;
        ELSIF new_completed_quantity = mo_target_quantity AND mo_status IN ('ACTIVE', 'IN_PROGRESS') THEN
            -- All panels completed - set to COMPLETED
            UPDATE manufacturing_orders
            SET 
                completed_quantity = new_completed_quantity,
                failed_quantity = new_failed_quantity,
                in_progress_quantity = new_in_progress_quantity,
                status = 'COMPLETED',
                completed_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = NEW.mo_id;
        ELSE
            -- Normal update when constraint won't be violated
            UPDATE manufacturing_orders
            SET 
                completed_quantity = new_completed_quantity,
                failed_quantity = new_failed_quantity,
                in_progress_quantity = new_in_progress_quantity,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = NEW.mo_id;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

