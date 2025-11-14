-- Migration 037: Align barcode validations with PRD-compliant format
-- Ensures all database constraints and triggers accept CRSYYFBPP##### (5-digit sequence)
-- and accommodate panel-type digit variance (36/40/60/72 vs 144).

BEGIN;

-- ============================================================================
-- Constraint updates
-- ============================================================================

-- Panels table constraints
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_format;
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_format_compliance;
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_length;

ALTER TABLE panels
    ADD CONSTRAINT check_barcode_format_compliance
    CHECK (
        barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[0-9]{4,5}$'
    );

ALTER TABLE panels
    ADD CONSTRAINT check_barcode_length
    CHECK (
        char_length(barcode) BETWEEN 13 AND 15
    );

-- Manufacturing order barcodes table constraints
ALTER TABLE mo_barcodes DROP CONSTRAINT IF EXISTS check_barcode_format;

ALTER TABLE mo_barcodes
    ADD CONSTRAINT check_barcode_format
    CHECK (
        barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[0-9]{4,5}$'
    );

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

    -- Validate barcode format (CRSYYFBPP#####)
    IF NEW.barcode !~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[0-9]{4,5}$' THEN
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
    -- Validate barcode format
    IF NOT (barcode_input ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[0-9]{4,5}$') THEN
        RAISE EXCEPTION 'Invalid barcode format: %. Expected format: CRSYYFBPP#### or #####', barcode_input;
    END IF;

    -- Extract components
    year_code := substring(barcode_input, 4, 2);
    frame_code := substring(barcode_input, 6, 1);
    backsheet_code := substring(barcode_input, 7, 1);
    panel_code := substring(barcode_input FROM '^CRS[0-9]{2}[WB][TWB]([0-9]{2,3})[0-9]{4,5}$');
    panel_code := ltrim(panel_code, '0');
    sequence_number := substring(barcode_input FROM '([0-9]{4,5})$')::INTEGER;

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

