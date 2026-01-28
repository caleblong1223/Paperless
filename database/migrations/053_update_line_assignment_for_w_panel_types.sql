-- Migration 053: Update line assignment for W panel types (200W, 220W, 330W, 450W)
-- Line 1: 200W, 220W, 220M6, 330W
-- Line 2: 450W

-- Update the function to assign W panel types to correct lines
CREATE OR REPLACE FUNCTION assign_line_from_panel_type()
RETURNS TRIGGER AS $$
BEGIN
    -- Auto-assign line based on panel type
    -- Line 1: 200W, 220W, 220M6, 330W
    IF NEW.panel_type IN ('200W', '220W', '220M6', '330W') THEN
        NEW.line_assignment = 'LINE_1';
    -- Line 2: 450W
    ELSIF NEW.panel_type = '450W' THEN
        NEW.line_assignment = 'LINE_2';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Update existing panels that might have incorrect line assignments
UPDATE panels
SET line_assignment = 'LINE_1'
WHERE panel_type IN ('200W', '220W', '220M6', '330W')
  AND (line_assignment IS NULL OR line_assignment != 'LINE_1');

UPDATE panels
SET line_assignment = 'LINE_2'
WHERE panel_type = '450W'
  AND (line_assignment IS NULL OR line_assignment != 'LINE_2');

COMMENT ON FUNCTION assign_line_from_panel_type() IS 'Auto-assigns production line based on panel type. Line 1: 200W, 220W, 220M6, 330W. Line 2: 450W.';

