-- Migration 052: Add W panel types (200W, 220W, 330W, 450W) to panel_type_enum
-- These are the actual panel types used in production (without the 'T' suffix)

-- Add new panel types to the enum
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '200W';
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '220W';
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '330W';
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '450W';

-- Update the enum comment
COMMENT ON TYPE panel_type_enum IS 'Panel types handled by the system. Includes legacy cell-based types (TYPE_36, TYPE_40, TYPE_60, TYPE_72, TYPE_144) and wattage-based types (200W, 200WT, 220W, 220WT, 220M6, 330W, 330WT, 450W, 450WT, 450BT).';

