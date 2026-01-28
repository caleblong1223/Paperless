-- Migration 043: Add manufacturing order validation to pallet-panel compatibility check
-- Solar Panel Production Tracking System
-- Created: 2025-01-14
--
-- This migration updates the validate_panel_pallet_compatibility function to ensure
-- that panels can only be added to pallets if they belong to the same manufacturing order.
-- This prevents mixing panels from different MOs on the same pallet.

-- Update the validate_panel_pallet_compatibility function to include MO validation
CREATE OR REPLACE FUNCTION validate_panel_pallet_compatibility()
RETURNS TRIGGER AS $$
DECLARE
    pallet_info RECORD;
    panel_info RECORD;
    pallet_mo_number VARCHAR(50);
BEGIN
    -- Get pallet information including mo_id
    SELECT panel_type, line_assignment, status, current_panel_count, max_capacity, mo_id
    INTO pallet_info
    FROM pallets 
    WHERE id = NEW.pallet_id;
    
    -- Get panel information including mo_id
    SELECT panel_type, line_assignment, status, mo_id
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
    
    -- Check manufacturing order compatibility - panels must belong to the same MO as the pallet
    -- If pallet already has an MO assigned, panel must match it
    IF pallet_info.mo_id IS NOT NULL THEN
        IF panel_info.mo_id IS NULL THEN
            RAISE EXCEPTION 'Panel does not belong to a manufacturing order. This pallet is assigned to a specific manufacturing order and can only accept panels from that order.';
        END IF;
        
        IF pallet_info.mo_id != panel_info.mo_id THEN
            -- Get MO order number for better error message
            SELECT order_number INTO pallet_mo_number
            FROM manufacturing_orders
            WHERE id = pallet_info.mo_id;
            
            RAISE EXCEPTION 'Panel does not belong to this manufacturing order. This pallet is for MO %. Only panels from the same manufacturing order can be added to a pallet.', 
                COALESCE(pallet_mo_number, pallet_info.mo_id::text);
        END IF;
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

-- Update the comment to document the MO validation
COMMENT ON FUNCTION validate_panel_pallet_compatibility() IS 
'Validates panel compatibility when adding to pallets. Enforces that panels must belong to the same manufacturing order as the pallet. Allows adding panels to OPEN and CLOSED pallets for editing purposes.';



