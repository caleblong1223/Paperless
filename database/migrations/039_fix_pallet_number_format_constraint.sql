-- Migration 039: Fix pallet number format constraint
-- The constraint was too restrictive - it only allowed PLT followed by digits,
-- but the generate_pallet_number function creates PLT + MO_NUMBER + SEQUENCE
-- which includes letters and dashes (e.g., PLTMO-2025-001001)

-- Drop the old constraint
ALTER TABLE pallets DROP CONSTRAINT IF EXISTS check_pallet_number_format;

-- Add new constraint that matches the actual format: PLT + MO_NUMBER + SEQUENCE
-- Format: PLT followed by MO number (which can contain letters, numbers, dashes) + sequence number
-- Examples: PLTMO-2025-001001, PLTMO-2025-001002
ALTER TABLE pallets ADD CONSTRAINT check_pallet_number_format 
    CHECK (pallet_number ~ '^PLT.+[0-9]{3,}$'); -- PLT followed by any characters, ending with at least 3 digits

-- Update comment to reflect actual format
COMMENT ON COLUMN pallets.pallet_number IS 'Unique pallet number in format PLT + MO_NUMBER + SEQUENCE (e.g., PLTMO-2025-001001)';





