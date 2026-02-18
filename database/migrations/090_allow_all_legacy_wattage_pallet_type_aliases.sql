-- Migration 090: Allow legacy/wattage panel type aliases for pallet compatibility
-- Solar Panel Production Tracking System
-- Created: 2026-02-16
--
-- Purpose:
-- Ensure pallet-panel compatibility accepts equivalent aliases across all families:
--   TYPE_36  <-> 200W / 200WT
--   TYPE_40  <-> 220W / 220WT
--   TYPE_60  <-> 330W / 330WT
--   TYPE_72  <-> 220M6
--   TYPE_144 <-> 450W / 450WT / 450BT

CREATE OR REPLACE FUNCTION validate_panel_pallet_compatibility()
RETURNS TRIGGER AS $$
DECLARE
    pallet_info RECORD;
    panel_info RECORD;
    station4_id INTEGER;
    has_station4_pass BOOLEAN;
    pallet_family TEXT;
    panel_family TEXT;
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
            RAISE EXCEPTION 'Only completed panels can be added to pallets. Panel status: %', panel_info.status;
        END IF;
    END IF;

    -- Check panel type compatibility (if pallet already has a type set)
    -- Normalize both pallet and panel types to the same family before comparing.
    IF pallet_info.panel_type IS NOT NULL THEN
        pallet_family := CASE
            WHEN pallet_info.panel_type IN ('TYPE_36', '200W', '200WT') THEN 'FAMILY_200W'
            WHEN pallet_info.panel_type IN ('TYPE_40', '220W', '220WT') THEN 'FAMILY_220W'
            WHEN pallet_info.panel_type IN ('TYPE_60', '330W', '330WT') THEN 'FAMILY_330W'
            WHEN pallet_info.panel_type IN ('TYPE_72', '220M6') THEN 'FAMILY_220M6'
            WHEN pallet_info.panel_type IN ('TYPE_144', '450W', '450WT', '450BT') THEN 'FAMILY_450W'
            ELSE pallet_info.panel_type::text
        END;

        panel_family := CASE
            WHEN panel_info.panel_type IN ('TYPE_36', '200W', '200WT') THEN 'FAMILY_200W'
            WHEN panel_info.panel_type IN ('TYPE_40', '220W', '220WT') THEN 'FAMILY_220W'
            WHEN panel_info.panel_type IN ('TYPE_60', '330W', '330WT') THEN 'FAMILY_330W'
            WHEN panel_info.panel_type IN ('TYPE_72', '220M6') THEN 'FAMILY_220M6'
            WHEN panel_info.panel_type IN ('TYPE_144', '450W', '450WT', '450BT') THEN 'FAMILY_450W'
            ELSE panel_info.panel_type::text
        END;

        IF pallet_family != panel_family THEN
            RAISE EXCEPTION 'Panel type % does not match pallet type %', panel_info.panel_type, pallet_info.panel_type;
        END IF;
    END IF;

    -- Check line assignment compatibility
    IF pallet_info.line_assignment IS NOT NULL AND pallet_info.line_assignment != panel_info.line_assignment THEN
        RAISE EXCEPTION 'Panel line assignment % does not match pallet line %', panel_info.line_assignment, pallet_info.line_assignment;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION validate_panel_pallet_compatibility() IS
'Validates panel compatibility when adding to pallets. Allows Station 4 PASS panels and treats legacy/wattage panel type aliases as equivalent by panel family.';
