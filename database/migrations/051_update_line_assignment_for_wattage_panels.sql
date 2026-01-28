-- Migration 051: Update line assignment for wattage-based panel types
-- Line 1: 200WT, 220WT, 220M6, 330WT
-- Line 2: 450WT

-- Update the function to assign wattage-based panel types to correct lines
CREATE OR REPLACE FUNCTION assign_line_from_panel_type()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-assign line based on panel type
    -- Line 1: 200WT, 220WT, 220M6, 330WT
    IF NEW.panel_type IN ('200WT', '220WT', '220M6', '330WT') THEN
        NEW.line_assignment = 'LINE_1';
    -- Line 2: 450WT
    ELSIF NEW.panel_type = '450WT' THEN
        NEW.line_assignment = 'LINE_2';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Update existing panels that might have incorrect line assignments
UPDATE panels
SET line_assignment = 'LINE_1'
WHERE panel_type IN ('200WT', '220WT', '220M6', '330WT')
  AND (line_assignment IS NULL OR line_assignment != 'LINE_1');

UPDATE panels
SET line_assignment = 'LINE_2'
WHERE panel_type = '450WT'
  AND (line_assignment IS NULL OR line_assignment != 'LINE_2');

COMMENT ON FUNCTION assign_line_from_panel_type() IS 'Auto-assigns production line based on panel type. Line 1: 200WT, 220WT, 220M6, 330WT. Line 2: 450WT.';

