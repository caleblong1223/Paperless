-- Migration 021: Fix MO Deletion to Keep Barcodes
-- Solar Panel Production Tracking System
-- Created: 2025-10-16
-- Purpose: Allow deleting MOs while preserving associated barcodes by changing CASCADE to SET NULL

-- Drop existing foreign key constraint on mo_barcodes
ALTER TABLE mo_barcodes 
    DROP CONSTRAINT IF EXISTS fk_mo_barcodes_mo_id;

-- Make mo_id nullable in mo_barcodes table
ALTER TABLE mo_barcodes 
    ALTER COLUMN mo_id DROP NOT NULL;

-- Add new foreign key constraint with SET NULL instead of CASCADE
ALTER TABLE mo_barcodes 
    ADD CONSTRAINT fk_mo_barcodes_mo_id 
    FOREIGN KEY (mo_id) 
    REFERENCES manufacturing_orders(id) 
    ON DELETE SET NULL;

-- Also update barcode_audit_log foreign keys
-- The audit log should keep its records even when MO is deleted (CASCADE is OK)
-- But we need to ensure the constraint exists and is CASCADE
ALTER TABLE barcode_audit_log 
    DROP CONSTRAINT IF EXISTS fk_barcode_audit_mo_id;

ALTER TABLE barcode_audit_log 
    ADD CONSTRAINT fk_barcode_audit_mo_id 
    FOREIGN KEY (mo_id) 
    REFERENCES manufacturing_orders(id) 
    ON DELETE CASCADE;

-- Also update barcode_id constraint to CASCADE for cleanup
ALTER TABLE barcode_audit_log 
    DROP CONSTRAINT IF EXISTS fk_barcode_audit_barcode_id;

ALTER TABLE barcode_audit_log 
    ADD CONSTRAINT fk_barcode_audit_barcode_id 
    FOREIGN KEY (barcode_id) 
    REFERENCES mo_barcodes(id) 
    ON DELETE CASCADE;

-- Update panels foreign key to also use SET NULL instead of RESTRICT
-- This allows deleting MOs even if panels exist
ALTER TABLE panels 
    DROP CONSTRAINT IF EXISTS fk_panels_mo_id;

ALTER TABLE panels 
    ADD CONSTRAINT fk_panels_mo_id 
    FOREIGN KEY (mo_id) 
    REFERENCES manufacturing_orders(id) 
    ON DELETE SET NULL;

-- Make mo_id nullable in panels table if not already
ALTER TABLE panels 
    ALTER COLUMN mo_id DROP NOT NULL;

-- Add index on mo_id for performance (will be NULL for orphaned panels)
CREATE INDEX IF NOT EXISTS idx_panels_mo_id_null ON panels(mo_id) WHERE mo_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_mo_barcodes_mo_id_null ON mo_barcodes(mo_id) WHERE mo_id IS NULL;

-- Add comment explaining the behavior
COMMENT ON CONSTRAINT fk_mo_barcodes_mo_id ON mo_barcodes IS 
    'Deleting an MO will set mo_id to NULL, preserving the barcode for historical reference';

COMMENT ON CONSTRAINT fk_panels_mo_id ON panels IS 
    'Deleting an MO will set mo_id to NULL, preserving the panel record for historical reference';

-- Rollback instructions:
/*
-- To rollback this migration:
ALTER TABLE mo_barcodes DROP CONSTRAINT fk_mo_barcodes_mo_id;
ALTER TABLE mo_barcodes ADD CONSTRAINT fk_mo_barcodes_mo_id 
    FOREIGN KEY (mo_id) REFERENCES manufacturing_orders(id) ON DELETE CASCADE;

ALTER TABLE panels DROP CONSTRAINT fk_panels_mo_id;
ALTER TABLE panels ADD CONSTRAINT fk_panels_mo_id 
    FOREIGN KEY (mo_id) REFERENCES manufacturing_orders(id) ON DELETE RESTRICT;
    
ALTER TABLE panels ALTER COLUMN mo_id SET NOT NULL;

DROP INDEX IF EXISTS idx_panels_mo_id_null;
DROP INDEX IF EXISTS idx_mo_barcodes_mo_id_null;
*/
