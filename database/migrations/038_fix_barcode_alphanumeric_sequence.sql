-- Migration 038: Fix barcode validation to support alphanumeric sequences
-- Fixes issue where barcode sequences like A00224 were rejected
-- Updates constraints and trigger functions to use [A-Z0-9]{4,6} instead of [0-9]{4,5}

BEGIN;

-- Drop and recreate constraints with correct pattern
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_format_compliance;
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_length;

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

-- Drop and recreate mo_barcodes constraint
ALTER TABLE mo_barcodes DROP CONSTRAINT IF EXISTS check_barcode_format;

ALTER TABLE mo_barcodes
    ADD CONSTRAINT check_barcode_format
    CHECK (
        barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$'
    ) NOT VALID;

-- Update trigger function to support alphanumeric sequences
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

    -- Validate barcode format (CRSYYFBPP#####) - supports alphanumeric sequences (4-6 chars)
    IF NEW.barcode IS NOT NULL AND NEW.barcode !~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$' THEN
        RAISE EXCEPTION 'Invalid barcode format. Expected: CRSYYFBPP##### where ##### is 4-6 alphanumeric characters';
    END IF;

    -- Validate rework count
    IF NEW.rework_count < 0 THEN
        RAISE EXCEPTION 'Rework count cannot be negative';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Update barcode parser function to handle alphanumeric sequences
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
DECLARE
    sequence_str TEXT;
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
    sequence_str := substring(barcode_input FROM '([A-Z0-9]{4,6})$');
    
    -- Convert sequence to integer if it's numeric, otherwise use hash
    BEGIN
        sequence_number := sequence_str::INTEGER;
    EXCEPTION
        WHEN OTHERS THEN
            -- If sequence contains letters, use hash of the string
            sequence_number := abs(hashtext(sequence_str))::INTEGER;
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

