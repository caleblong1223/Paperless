-- Migration 044: Add new panel types to panel_type_enum
-- Adds the new wattage-based panel types: 200WT, 220WT, 220M6, 330WT, 450WT, 450BT
-- Created: 2026-01-17

-- Add new panel types to the enum
-- Note: PostgreSQL requires adding enum values one at a time
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '200WT';
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '220WT';
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '220M6';
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '330WT';
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '450WT';
ALTER TYPE panel_type_enum ADD VALUE IF NOT EXISTS '450BT';

-- Update the enum comment
COMMENT ON TYPE panel_type_enum IS 'Panel types handled by the system. Includes legacy cell-based types (TYPE_36, TYPE_40, TYPE_60, TYPE_72, TYPE_144) and new wattage-based types (200WT, 220WT, 220M6, 330WT, 450WT, 450BT).';

-- Migration notes:
-- - New panel types are wattage-based (200WT = 200W, etc.)
-- - Legacy types (TYPE_36, etc.) are kept for backward compatibility but should not be used for new manufacturing orders
-- - All new manufacturing orders should use the new panel types



