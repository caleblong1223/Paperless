-- Migration 054: Add ON_PALLET status to panel_status_type enum
-- Solar Panel Production Tracking System
-- Created: 2026-01-26

-- Add ON_PALLET status to panel_status_type enum
DO $$
BEGIN
    -- Check if ON_PALLET already exists in the enum
    IF NOT EXISTS (
        SELECT 1 
        FROM pg_enum 
        WHERE enumlabel = 'ON_PALLET' 
        AND enumtypid = (SELECT oid FROM pg_type WHERE typname = 'panel_status_type')
    ) THEN
        ALTER TYPE panel_status_type ADD VALUE 'ON_PALLET' AFTER 'COMPLETED';
    END IF;
END $$;

-- Update the enum comment to include ON_PALLET
COMMENT ON TYPE panel_status_type IS 'Panel lifecycle status: PENDING (newly created), SCANNED (barcode scanned at station), IN_PROGRESS (currently being inspected), PASSED (passed current station), FAILED (failed current station), REWORK (sent for rework), COMPLETED (finished all stations), ON_PALLET (placed on pallet after final inspection), CANCELLED (cancelled/scrapped)';

