-- Migration 023: Extend Barcode Sequence Format
-- Allow 4-6 character alphanumeric sequences in barcodes
-- This supports both legacy 4-digit sequences and new formats like A00224

-- Drop existing barcode format constraints
ALTER TABLE panels 
    DROP CONSTRAINT IF EXISTS check_barcode_format_compliance;

ALTER TABLE mo_barcodes 
    DROP CONSTRAINT IF EXISTS check_barcode_format;

-- Add updated constraints with extended sequence format
-- New format: CRS + YY + [WB] + [TWB] + (36|40|60|72|144) + [A-Z0-9]{4,6}
ALTER TABLE panels 
    ADD CONSTRAINT check_barcode_format_compliance 
    CHECK (barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$');

ALTER TABLE mo_barcodes 
    ADD CONSTRAINT check_barcode_format 
    CHECK (barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$');

-- Add comment explaining the change
COMMENT ON CONSTRAINT check_barcode_format_compliance ON panels IS 
'Validates barcode format: CRSYYFBPP##### where ##### is 4-6 alphanumeric characters. Updated to support extended sequence formats like A00224.';

COMMENT ON CONSTRAINT check_barcode_format ON mo_barcodes IS 
'Validates barcode format: CRSYYFBPP##### where ##### is 4-6 alphanumeric characters. Updated to support extended sequence formats like A00224.';
