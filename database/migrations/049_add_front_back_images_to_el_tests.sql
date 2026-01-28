-- Migration 049: Add front and back image support to el_tests table
-- Solar Panel Production Tracking System
-- Created: 2026-01-21

-- Add front and back image columns
ALTER TABLE el_tests 
ADD COLUMN IF NOT EXISTS front_image_path VARCHAR(500),
ADD COLUMN IF NOT EXISTS back_image_path VARCHAR(500);

-- Migrate existing image_path to front_image_path for backward compatibility
UPDATE el_tests 
SET front_image_path = image_path 
WHERE front_image_path IS NULL AND image_path IS NOT NULL;

-- Add comments
COMMENT ON COLUMN el_tests.front_image_path IS 'Relative path to front EL image (e.g., panels/CRS25WT14400001/2026-01-21_123000_front.jpg)';
COMMENT ON COLUMN el_tests.back_image_path IS 'Relative path to back EL image (e.g., panels/CRS25WT14400001/2026-01-21_123000_back.jpg)';

-- Note: image_path is kept for backward compatibility but front_image_path should be used going forward


