-- Migration 030: Fix MO Completion Trigger to Prevent Constraint Violations
-- Solar Panel Production Tracking System
-- Created: 2025-11-04

-- This migration updates the enforce_mo_completion trigger function to prevent
-- constraint violations when updating manufacturing orders during panel status changes.

-- Update the enforce_mo_completion function to handle constraint violations gracefully
CREATE OR REPLACE FUNCTION enforce_mo_completion()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-complete MO when all panels are completed (only if status is ACTIVE or IN_PROGRESS)
    -- Check both completed_quantity and ensure it matches target_quantity before setting COMPLETED
    IF NEW.completed_quantity = NEW.target_quantity 
       AND NEW.status IN ('ACTIVE', 'IN_PROGRESS') 
       AND NEW.completed_quantity > 0 
       AND NEW.target_quantity > 0 THEN
        NEW.status := 'COMPLETED';
        NEW.completed_at := CURRENT_TIMESTAMP;
    END IF;
    
    -- Prevent MO completion if panels are still in progress or quantities don't match
    IF NEW.status = 'COMPLETED' AND NEW.completed_quantity != NEW.target_quantity THEN
        -- If constraint would fail, revert status to previous value or ACTIVE
        IF NEW.completed_quantity < NEW.target_quantity THEN
            NEW.status := COALESCE(OLD.status, 'ACTIVE');
            NEW.completed_at := NULL;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

