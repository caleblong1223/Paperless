-- Migration 026: Update pallet validation to accept panels with Station 4 PASS inspection
-- Solar Panel Production Tracking System
-- Created: 2025-11-04

-- Update the validate_panel_pallet_compatibility function to check for Station 4 PASS inspection
-- if panel status is not COMPLETED (allows panels that passed Station 4 but status hasn't updated yet)

CREATE OR REPLACE FUNCTION validate_panel_pallet_compatibility()
RETURNS TRIGGER AS $$
DECLARE
    pallet_info RECORD;
    panel_info RECORD;
    station4_id INTEGER;
    has_station4_pass BOOLEAN;
BEGIN
    -- Get pallet information
    SELECT panel_type, line_assignment, status, current_panel_count, max_capacity
    INTO pallet_info
    FROM pallets 
    WHERE id = NEW.pallet_id;
    
    -- Get panel information
    SELECT panel_type, line_assignment, status, line_assignment as panel_line
    INTO panel_info
    FROM panels 
    WHERE id = NEW.panel_id;
    
    -- Check if pallet can accept more panels
    IF pallet_info.status NOT IN ('OPEN', 'FULL') THEN
        RAISE EXCEPTION 'Cannot add panels to pallet with status: %', pallet_info.status;
    END IF;
    
    IF pallet_info.current_panel_count >= pallet_info.max_capacity THEN
        RAISE EXCEPTION 'Pallet is at maximum capacity (%)', pallet_info.max_capacity;
    END IF;
    
    -- Check panel status - allow if COMPLETED or has Station 4 PASS inspection
    IF panel_info.status != 'COMPLETED' THEN
        -- Check if panel has a PASS inspection at Station 4 (final station)
        SELECT id INTO station4_id
        FROM stations
        WHERE station_number = 4 AND line = COALESCE(panel_info.panel_line, 'LINE_1')
        LIMIT 1;
        
        IF station4_id IS NOT NULL THEN
            SELECT EXISTS(
                SELECT 1 FROM inspections
                WHERE panel_id = NEW.panel_id
                AND station_id = station4_id
                AND overall_result = true
            ) INTO has_station4_pass;
            
            IF NOT has_station4_pass THEN
                RAISE EXCEPTION 'Only completed panels can be added to pallets. Panel status: %', panel_info.status;
            END IF;
        ELSE
            -- No Station 4 found, require COMPLETED status
            RAISE EXCEPTION 'Only completed panels can be added to pallets. Panel status: %', panel_info.status;
        END IF;
    END IF;
    
    -- Check panel type compatibility (if pallet already has a type set)
    IF pallet_info.panel_type IS NOT NULL AND pallet_info.panel_type != panel_info.panel_type THEN
        RAISE EXCEPTION 'Panel type % does not match pallet type %', panel_info.panel_type, pallet_info.panel_type;
    END IF;
    
    -- Check line assignment compatibility
    IF pallet_info.line_assignment IS NOT NULL AND pallet_info.line_assignment != panel_info.line_assignment THEN
        RAISE EXCEPTION 'Panel line assignment % does not match pallet line %', panel_info.line_assignment, panel_info.line_assignment;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

