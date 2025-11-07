-- Migration 032: Update MO Status Functions
-- Solar Panel Production Tracking System
-- Created: 2025-11-06

-- This migration updates the enforce_mo_completion and update_mo_status functions
-- to fix enum validation issues and improve MO status management logic.

-- Update the enforce_mo_completion function
CREATE OR REPLACE FUNCTION enforce_mo_completion()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-complete MO when all panels are completed (only if status is ACTIVE)
    IF NEW.completed_quantity = NEW.target_quantity 
       AND NEW.status = 'ACTIVE' 
       AND NEW.completed_quantity > 0 
       AND NEW.target_quantity > 0 THEN
        NEW.status := 'COMPLETED';
        NEW.completed_at := CURRENT_TIMESTAMP;
    END IF;
    
    -- Prevent MO completion if panels are still in progress or quantities don't match
    IF NEW.status = 'COMPLETED' AND NEW.completed_quantity != NEW.target_quantity THEN
        IF NEW.completed_quantity < NEW.target_quantity THEN
            NEW.status := COALESCE(OLD.status, 'ACTIVE');
            NEW.completed_at := NULL;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Update the update_mo_status function
CREATE OR REPLACE FUNCTION update_mo_status()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-complete if all panels are done
    IF NEW.completed_quantity + NEW.failed_quantity >= NEW.target_quantity 
       AND NEW.status = 'ACTIVE' THEN
        NEW.status := 'COMPLETED';
        NEW.completed_at := CURRENT_TIMESTAMP;
        NEW.actual_completion_date := CURRENT_DATE;
    END IF;
    
    -- Auto-start if panels are in progress and status is DRAFT
    IF NEW.in_progress_quantity > 0 AND NEW.status = 'DRAFT' THEN
        NEW.status := 'ACTIVE';
        NEW.started_at := CURRENT_TIMESTAMP;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

