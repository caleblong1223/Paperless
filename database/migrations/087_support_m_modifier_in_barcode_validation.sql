-- Migration 087: Support optional "M" modifier in barcode validation
-- Purpose:
-- - Allow barcodes like CRS26WT72M00019 across DB constraints and trigger validation.
-- - Keep 4-6 alphanumeric sequence support.
--
-- Target format:
--   CRSYYFBPP[M]######
--   - YY: 2-digit year
--   - F: frame (W/B)
--   - B: backsheet (T/W/B)
--   - PP: panel code (36/40/60/72/144)
--   - [M]: optional modifier (e.g., 220M6 family)
--   - ######: 4-6 alphanumeric sequence

BEGIN;

-- 1) Update table-level barcode constraints
ALTER TABLE panels
  DROP CONSTRAINT IF EXISTS check_barcode_format_compliance;

ALTER TABLE panels
  ADD CONSTRAINT check_barcode_format_compliance
  CHECK (
    barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)M?[A-Z0-9]{4,6}$'
  ) NOT VALID;

ALTER TABLE mo_barcodes
  DROP CONSTRAINT IF EXISTS check_barcode_format;

ALTER TABLE mo_barcodes
  ADD CONSTRAINT check_barcode_format
  CHECK (
    barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)M?[A-Z0-9]{4,6}$'
  ) NOT VALID;

COMMENT ON CONSTRAINT check_barcode_format_compliance ON panels IS
'Validates barcode format CRSYYFBPP[M]##### where [M] is optional and sequence is 4-6 alphanumeric characters.';

COMMENT ON CONSTRAINT check_barcode_format ON mo_barcodes IS
'Validates barcode format CRSYYFBPP[M]##### where [M] is optional and sequence is 4-6 alphanumeric characters.';

-- 2) Update trigger function used on panel insert/update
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

    -- Validate barcode format (supports optional M modifier)
    IF NEW.barcode IS NOT NULL
       AND NEW.barcode !~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)M?[A-Z0-9]{4,6}$'
    THEN
        RAISE EXCEPTION
          'Invalid barcode format. Expected: CRSYYFBPP[M]#### (YY=year, PP=36/40/60/72/144, [M]=optional, ####=4-6 alphanumeric sequence)';
    END IF;

    -- Validate rework count
    IF NEW.rework_count < 0 THEN
        RAISE EXCEPTION 'Rework count cannot be negative';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3) Update parser function for consistency with new format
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
    IF NOT (
      barcode_input ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)M?[A-Z0-9]{4,6}$'
    ) THEN
        RAISE EXCEPTION
          'Invalid barcode format: %. Expected format: CRSYYFBPP[M]#### (#### is 4-6 alphanumeric characters)',
          barcode_input;
    END IF;

    -- Extract fixed components
    year_code := substring(barcode_input, 4, 2);
    frame_code := substring(barcode_input, 6, 1);
    backsheet_code := substring(barcode_input, 7, 1);

    -- Extract panel code before optional M modifier
    panel_code := substring(
      barcode_input FROM '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)M?[A-Z0-9]{4,6}$'
    );

    -- Extract sequence excluding optional M modifier
    sequence_str := substring(barcode_input FROM 'M?([A-Z0-9]{4,6})$');

    -- Convert sequence to integer when possible; fallback to deterministic hash
    BEGIN
        sequence_number := sequence_str::INTEGER;
    EXCEPTION
        WHEN OTHERS THEN
            sequence_number := abs(hashtext(sequence_str))::INTEGER;
    END;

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
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMIT;
