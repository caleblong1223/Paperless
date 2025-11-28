-- Migration 037: Align barcode validations with PRD-compliant format
-- Ensures all database constraints and triggers accept CRSYYFBPP##### (5-digit sequence)
-- and accommodate panel-type digit variance (36/40/60/72 vs 144).

BEGIN;

-- ============================================================================
-- Constraint updates
-- ============================================================================

-- Panels table constraints
-- Drop existing constraints (including ones that might have been added with wrong pattern)
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_format;
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_format_compliance;
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_length;

-- First, identify and report any invalid barcodes (for reference)
DO $$
DECLARE
    invalid_count INTEGER;
    invalid_barcodes TEXT;
BEGIN
    SELECT COUNT(*), string_agg(barcode, ', ' ORDER BY barcode)
    INTO invalid_count, invalid_barcodes
    FROM panels
    WHERE barcode IS NOT NULL
      AND NOT (barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$')
      AND NOT (char_length(barcode) BETWEEN 13 AND 17);
    
    IF invalid_count > 0 THEN
        RAISE NOTICE 'Found % panels with invalid barcode format. Sample barcodes: %', invalid_count, LEFT(invalid_barcodes, 200);
        RAISE NOTICE 'These panels will need to be updated before the constraint can be enforced.';
    END IF;
END $$;

-- Add constraint as NOT VALID first (allows existing invalid data)
-- This means the constraint will only be checked for new/updated rows
ALTER TABLE panels
    ADD CONSTRAINT check_barcode_format_compliance
    CHECK (
        barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$'
    ) NOT VALID;

ALTER TABLE panels
    ADD CONSTRAINT check_barcode_length
    CHECK (
        char_length(barcode) BETWEEN 13 AND 17
    ) NOT VALID;

-- Note: To fully enforce the constraint on existing data, run:
-- ALTER TABLE panels VALIDATE CONSTRAINT check_barcode_format_compliance;
-- ALTER TABLE panels VALIDATE CONSTRAINT check_barcode_length;
-- But only after fixing any invalid barcodes

-- Manufacturing order barcodes table constraints
ALTER TABLE mo_barcodes DROP CONSTRAINT IF EXISTS check_barcode_format;

-- First, identify and report any invalid barcodes in mo_barcodes (for reference)
DO $$
DECLARE
    invalid_count INTEGER;
    invalid_barcodes TEXT;
BEGIN
    SELECT COUNT(*), string_agg(barcode, ', ' ORDER BY barcode)
    INTO invalid_count, invalid_barcodes
    FROM mo_barcodes
    WHERE barcode IS NOT NULL
      AND NOT (barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$');
    
    IF invalid_count > 0 THEN
        RAISE NOTICE 'Found % MO barcodes with invalid format. Sample barcodes: %', invalid_count, LEFT(invalid_barcodes, 200);
        RAISE NOTICE 'These MO barcodes will need to be updated before the constraint can be enforced.';
    END IF;
END $$;

-- Add constraint as NOT VALID first (allows existing invalid data)
ALTER TABLE mo_barcodes
    ADD CONSTRAINT check_barcode_format
    CHECK (
        barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$'
    ) NOT VALID;

-- Note: To fully enforce the constraint on existing data, run:
-- ALTER TABLE mo_barcodes VALIDATE CONSTRAINT check_barcode_format;
-- But only after fixing any invalid barcodes

-- ============================================================================
-- Trigger/function updates
-- ============================================================================

-- Update panel validation trigger to reflect new regex
CREATE OR REPLACE FUNCTION validate_panel_data()
RETURNS TRIGGER AS $$
BEGIN
    -- Validate electrical measurements if provided
    IF NEW.wattage_pmax IS NOT NULL AND NEW.wattage_pmax <= 0 THEN
        RAISE EXCEPTION 'Panel power output must be positive';
    END IF;

    IF NEW.vmp IS NOT NULL AND NEW.vmp <= 0 THEN
        RAISE EXCEPTION 'Panel Vmp must be positive';
    END IF;

    IF NEW.imp IS NOT NULL AND NEW.imp <= 0 THEN
        RAISE EXCEPTION 'Panel Imp must be positive';
    END IF;

    -- Validate barcode format (CRSYYFBPP#####) - supports alphanumeric sequences
    IF NEW.barcode !~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$' THEN
        RAISE EXCEPTION 'Invalid barcode format';
    END IF;

    -- Validate rework count
    IF NEW.rework_count < 0 THEN
        RAISE EXCEPTION 'Rework count cannot be negative';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update manufacturing order barcode parser to support 5-digit sequences
CREATE OR REPLACE FUNCTION parse_barcode_components(barcode_input TEXT)
RETURNS TABLE(
    year_code VARCHAR(2),
    frame_code CHAR(1),
    backsheet_code CHAR(1),
    panel_code VARCHAR(3),
    sequence_number INTEGER,
    panel_type panel_type_enum,
    frame_type frame_type,
    backsheet_type backsheet_type
) AS $$
BEGIN
    -- Validate barcode format - supports alphanumeric sequences
    IF NOT (barcode_input ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$') THEN
        RAISE EXCEPTION 'Invalid barcode format: %. Expected format: CRSYYFBPP##### (##### can be 4-6 alphanumeric characters)', barcode_input;
    END IF;

    -- Extract components
    year_code := substring(barcode_input, 4, 2);
    frame_code := substring(barcode_input, 6, 1);
    backsheet_code := substring(barcode_input, 7, 1);
    panel_code := substring(barcode_input FROM '^CRS[0-9]{2}[WB][TWB]([0-9]{2,3})[A-Z0-9]{4,6}$');
    panel_code := ltrim(panel_code, '0');
    -- Extract sequence (alphanumeric, convert to integer if possible, otherwise use hash)
    sequence_number := CASE 
        WHEN substring(barcode_input FROM '([0-9]{4,6})$') IS NOT NULL 
        THEN substring(barcode_input FROM '([0-9]{4,6})$')::INTEGER
        ELSE abs(hashtext(substring(barcode_input FROM '([A-Z0-9]{4,6})$')))::INTEGER
    END;

    -- Convert to enum types
    CASE frame_code
        WHEN 'W' THEN frame_type := 'SILVER';
        WHEN 'B' THEN frame_type := 'BLACK';
    END CASE;

    CASE backsheet_code
        WHEN 'T' THEN backsheet_type := 'TRANSPARENT';
        WHEN 'W' THEN backsheet_type := 'WHITE';
        WHEN 'B' THEN backsheet_type := 'BLACK';
    END CASE;

    CASE panel_code
        WHEN '36' THEN panel_type := 'TYPE_36';
        WHEN '40' THEN panel_type := 'TYPE_40';
        WHEN '60' THEN panel_type := 'TYPE_60';
        WHEN '72' THEN panel_type := 'TYPE_72';
        WHEN '144' THEN panel_type := 'TYPE_144';
    END CASE;

    RETURN NEXT;
END;
$$ LANGUAGE plpgsql;

COMMIT;

