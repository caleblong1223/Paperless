-- Migration 024: Relax Criteria Validation for FAIL Results
-- Solar Panel Production Tracking System
-- Created: 2025-11-07
--
-- This migration updates the validate_criteria_results_format function
-- to skip required criteria validation when the inspection result is FAIL.
--
-- When a panel fails inspection, we only need to know which criteria failed,
-- not all the criteria that were checked. This allows the frontend to send
-- only the selected fail criteria without triggering validation errors.

-- Update the validation function to skip required criteria check for FAIL results
CREATE OR REPLACE FUNCTION validate_criteria_results_format()
RETURNS TRIGGER AS $$
DECLARE
    station_info RECORD;
    required_criteria TEXT[];
    provided_criteria TEXT[];
    missing_criteria TEXT[];
BEGIN
    -- Skip required criteria validation if the overall result is FAIL
    -- For FAIL results, we only care about which criteria failed, not all criteria
    IF NEW.overall_result = FALSE THEN
        -- Only validate that criteria_results is a JSONB object (not array)
        IF NEW.criteria_results IS NOT NULL AND jsonb_typeof(NEW.criteria_results) != 'object' THEN
            RAISE EXCEPTION 'criteria_results must be a JSONB object';
        END IF;
        
        -- Validate that all criteria values are boolean (if any are provided)
        IF NEW.criteria_results IS NOT NULL AND (
            SELECT bool_and(jsonb_typeof(value) = 'boolean')
            FROM jsonb_each(NEW.criteria_results)
        ) = FALSE THEN
            RAISE EXCEPTION 'All criteria results must be boolean (true/false)';
        END IF;
        
        RETURN NEW;
    END IF;
    
    -- For PASS results, validate all required criteria are present
    -- Get station information to determine required criteria
    SELECT station_type, line INTO station_info
    FROM stations 
    WHERE id = NEW.station_id;
    
    -- Define required criteria based on station type
    CASE station_info.station_type
        WHEN 'ASSEMBLY_EL' THEN
            required_criteria := ARRAY['solder_joints', 'string_spacing', 'polarity', 'nubs_trimmed', 'insulation'];
            -- Add mirror_examination only for LINE_1
            IF station_info.line = 'LINE_1' THEN
                required_criteria := required_criteria || ARRAY['mirror_examination'];
            END IF;
            
        WHEN 'FRAMING' THEN
            required_criteria := ARRAY['panel_trimmed', 'panel_cleaned', 'barcode_verified', 'no_visible_flaws'];
            
        WHEN 'JUNCTION_BOX' THEN
            required_criteria := ARRAY['potting_gel_applied', 'jbox_soldered', 'jbox_capped', 'el_tested', 'barcode_verified', 'eva_backsheet_alignment'];
            
        WHEN 'PERFORMANCE_FINAL' THEN
            required_criteria := ARRAY['wattage_verification', 'high_pot_test', 'sticker_applied', 'labeling_verification', 'cell_integrity', 'frame_inspection', 'frame_continuity', 'glass_clean', 'line_ribbon_spacing', 'busbar_insulation', 'jbox_inspection', 'lamination_backsheet'];
            -- Add second_el_test only for LINE_2
            IF station_info.line = 'LINE_2' THEN
                required_criteria := required_criteria || ARRAY['second_el_test'];
            END IF;
    END CASE;
    
    -- Get criteria keys from JSONB
    SELECT ARRAY(SELECT jsonb_object_keys(NEW.criteria_results)) INTO provided_criteria;
    
    -- Check for missing required criteria
    SELECT ARRAY(
        SELECT unnest(required_criteria) 
        EXCEPT 
        SELECT unnest(provided_criteria)
    ) INTO missing_criteria;
    
    -- Raise exception if required criteria are missing
    IF array_length(missing_criteria, 1) > 0 THEN
        RAISE EXCEPTION 'Missing required criteria for station %: %', 
            station_info.station_type, array_to_string(missing_criteria, ', ');
    END IF;
    
    -- Validate that all criteria values are boolean
    IF NOT (
        SELECT bool_and(jsonb_typeof(value) = 'boolean')
        FROM jsonb_each(NEW.criteria_results)
    ) THEN
        RAISE EXCEPTION 'All criteria results must be boolean (true/false)';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Comment explaining the change
COMMENT ON FUNCTION validate_criteria_results_format() IS 
'Validates criteria results format. For FAIL results, only validates format (JSONB object with boolean values). For PASS results, validates that all required criteria are present.';

