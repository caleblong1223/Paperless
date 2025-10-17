-- Fix barcode CHECK constraints on panels table
-- Drop the old constraints
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_format;
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_barcode_length;

-- Add new constraints that support 4-6 alphanumeric sequences
ALTER TABLE panels 
    ADD CONSTRAINT check_barcode_format 
    CHECK (barcode ~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$');

ALTER TABLE panels 
    ADD CONSTRAINT check_barcode_length 
    CHECK (char_length(barcode) >= 13 AND char_length(barcode) <= 16);
