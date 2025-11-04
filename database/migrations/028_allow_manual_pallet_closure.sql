-- Migration 028: Allow manual closure of partial pallets
-- This migration updates the enforce_pallet_completion trigger to allow manual closure
-- of pallets that are not at full capacity (for partial shipments)

-- Update the enforce_pallet_completion function to allow manual closure
CREATE OR REPLACE FUNCTION enforce_pallet_completion()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-complete pallet when capacity is reached (only for OPEN status)
    IF NEW.current_panel_count >= NEW.max_capacity AND NEW.status = 'OPEN' THEN
        NEW.status := 'FULL';
        NEW.completed_at := CURRENT_TIMESTAMP;
    END IF;
    
    -- Allow manual closure: If status is being set to FULL or CLOSED manually,
    -- allow it regardless of capacity (for partial shipments)
    -- Only prevent if status is being set to COMPLETED (deprecated status)
    IF NEW.status = 'COMPLETED' AND NEW.current_panel_count < NEW.max_capacity THEN
        RAISE EXCEPTION 'Cannot set status to COMPLETED for partial pallet. Use FULL or CLOSED instead.';
    END IF;
    
    -- Set completed_at when manually closing (FULL or CLOSED)
    IF NEW.status IN ('FULL', 'CLOSED') AND OLD.status = 'OPEN' AND NEW.completed_at IS NULL THEN
        NEW.completed_at := CURRENT_TIMESTAMP;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add a comment to document the change
COMMENT ON FUNCTION enforce_pallet_completion() IS 
'Enforces pallet completion rules. Auto-completes when capacity is reached. Allows manual closure of partial pallets for shipping purposes.';

