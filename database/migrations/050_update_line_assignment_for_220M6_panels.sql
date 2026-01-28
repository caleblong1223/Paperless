-- Migration 050: Update line assignment for 220M6 and 220WT panels
-- Ensures that 220M6 and 220WT panels are assigned to LINE_1

-- Update the function to assign 220M6 and 220WT to LINE_1
CREATE OR REPLACE FUNCTION assign_line_from_panel_type()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-assign line based on panel type
    -- Line 1: Legacy cell-based types and new wattage-based types (220M6, 220WT)
    IF NEW.panel_type IN ('TYPE_36', 'TYPE_40', 'TYPE_60', 'TYPE_72', '220M6', '220WT') THEN
        NEW.line_assignment = 'LINE_1';
    -- Line 2: Large format panels
    ELSIF NEW.panel_type = 'TYPE_144' THEN
        NEW.line_assignment = 'LINE_2';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Update existing panels that might have incorrect line assignments
UPDATE panels
SET line_assignment = 'LINE_1'
WHERE panel_type IN ('220M6', '220WT')
  AND (line_assignment IS NULL OR line_assignment != 'LINE_1');

COMMENT ON FUNCTION assign_line_from_panel_type() IS 'Auto-assigns production line based on panel type. 220M6 and 220WT panels run on LINE_1.';

