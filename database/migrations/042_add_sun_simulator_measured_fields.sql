-- Migration 042: Add measured Voc and Isc fields for sun simulator data
-- Solar Panel Production Tracking System
-- Created: 2025-01-14

-- Add measured electrical parameters from sun simulator data
ALTER TABLE panels ADD COLUMN IF NOT EXISTS voc_measured DECIMAL(6,2);
ALTER TABLE panels ADD COLUMN IF NOT EXISTS isc_measured DECIMAL(6,2);

-- Add index for performance on electrical data queries
CREATE INDEX IF NOT EXISTS idx_panels_electrical_measured ON panels(voc_measured, isc_measured) WHERE voc_measured IS NOT NULL OR isc_measured IS NOT NULL;

-- Add comments for documentation
COMMENT ON COLUMN panels.voc_measured IS 'Measured open circuit voltage from sun simulator (V)';
COMMENT ON COLUMN panels.isc_measured IS 'Measured short circuit current from sun simulator (A)';

-- Update data mapping engine to include new fields
-- This will be handled by the existing data mapping engine in the application code
