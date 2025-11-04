-- Migration 029: Allow editing CLOSED pallets (add/remove panels)
-- This migration updates the validate_panel_pallet_compatibility trigger to allow
-- adding panels to CLOSED pallets (for editing partial pallets)

-- Update the validate_panel_pallet_compatibility function to allow CLOSED pallets
CREATE OR REPLACE FUNCTION validate_panel_pallet_compatibility()
RETURNS TRIGGER AS $$
DECLARE
    pallet_info RECORD;
    panel_info RECORD;
BEGIN
    -- Get pallet information
    SELECT panel_type, line_assignment, status, current_panel_count, max_capacity
    INTO pallet_info
    FROM pallets 
    WHERE id = NEW.pallet_id;
    
    -- Get panel information
    SELECT panel_type, line_assignment, status
    INTO panel_info
    FROM panels 
    WHERE id = NEW.panel_id;
    
    -- Check if pallet can accept more panels
    -- Allow OPEN, CLOSED, and FULL pallets to be edited (for adding/removing panels)
    -- Only prevent SHIPPED pallets from being edited
    IF pallet_info.status = 'SHIPPED' THEN
        RAISE EXCEPTION 'Cannot add panels to pallet with status: %. Shipped pallets cannot be edited.', pallet_info.status;
    END IF;
    
    IF pallet_info.current_panel_count >= pallet_info.max_capacity THEN
        RAISE EXCEPTION 'Pallet is at maximum capacity (%)', pallet_info.max_capacity;
    END IF;
    
    -- Check panel status
    IF panel_info.status != 'COMPLETED' THEN
        RAISE EXCEPTION 'Only completed panels can be added to pallets. Panel status: %', panel_info.status;
    END IF;
    
    -- Check panel type compatibility (if pallet already has a type set)
    IF pallet_info.panel_type IS NOT NULL AND pallet_info.panel_type != panel_info.panel_type THEN
        RAISE EXCEPTION 'Panel type % does not match pallet type %', panel_info.panel_type, pallet_info.panel_type;
    END IF;
    
    -- Check line assignment compatibility
    IF pallet_info.line_assignment IS NOT NULL AND pallet_info.line_assignment != panel_info.line_assignment THEN
        RAISE EXCEPTION 'Panel line assignment % does not match pallet line %', panel_info.line_assignment, pallet_info.line_assignment;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add a comment to document the change
COMMENT ON FUNCTION validate_panel_pallet_compatibility() IS 
'Validates panel compatibility when adding to pallets. Allows adding panels to OPEN and CLOSED pallets for editing purposes.';

