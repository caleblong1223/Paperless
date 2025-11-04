-- Migration 027: Fix pallet completion trigger to use correct enum values
-- Solar Panel Production Tracking System
-- Created: 2025-11-04

-- Fix the enforce_pallet_completion function to use valid pallet_status_type enum values
-- (OPEN, FULL, CLOSED, SHIPPED) instead of IN_PROGRESS

CREATE OR REPLACE FUNCTION enforce_pallet_completion()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-complete pallet when capacity is reached (if status is OPEN or FULL)
    IF NEW.current_panel_count = NEW.max_capacity AND NEW.status IN ('OPEN', 'FULL') THEN
        NEW.status := 'CLOSED';
        NEW.completed_at := CURRENT_TIMESTAMP;
    END IF;
    
    -- Auto-set to FULL when at capacity but not yet closed
    IF NEW.current_panel_count = NEW.max_capacity AND NEW.status = 'OPEN' THEN
        NEW.status := 'FULL';
    END IF;
    
    -- Prevent pallet completion if not at capacity
    IF NEW.status = 'CLOSED' AND NEW.current_panel_count < NEW.max_capacity THEN
        RAISE EXCEPTION 'Pallet cannot be completed until capacity is reached';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

