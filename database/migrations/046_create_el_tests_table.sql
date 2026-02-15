-- Migration 046: Create EL (Electroluminescence) Tests Table
-- Solar Panel Production Tracking System
-- Created: 2026-01-21

-- Create EL tests table to store EL test results and image paths
CREATE TABLE IF NOT EXISTS el_tests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    panel_id UUID REFERENCES panels(id) ON DELETE CASCADE,
    barcode VARCHAR(255) NOT NULL,
    
    -- Test metadata
    test_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    result VARCHAR(20) NOT NULL CHECK (result IN ('PASS', 'FAIL', 'PENDING')),
    
    -- Defect information
    defects TEXT, -- JSON array of defect codes (e.g., ["CRACK", "DEAD_CELL"])
    notes TEXT,
    
    -- Image storage
    image_path VARCHAR(500) NOT NULL, -- Relative path: panels/<BARCODE>/<TIMESTAMP>.jpg
    image_size_bytes BIGINT,
    image_mime_type VARCHAR(50), -- image/jpeg, image/png, etc.
    
    -- Test conditions (optional)
    test_equipment VARCHAR(100), -- Equipment identifier
    operator_name VARCHAR(100),
    
    -- Audit
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_el_tests_panel_id ON el_tests (panel_id);
CREATE INDEX IF NOT EXISTS idx_el_tests_barcode ON el_tests (barcode);
CREATE INDEX IF NOT EXISTS idx_el_tests_test_date ON el_tests (test_date DESC);
CREATE INDEX IF NOT EXISTS idx_el_tests_result ON el_tests (result);

-- Add comments for documentation
COMMENT ON TABLE el_tests IS 'Stores EL (Electroluminescence) test results and image paths for panels';
COMMENT ON COLUMN el_tests.barcode IS 'Panel barcode (denormalized for faster queries)';
COMMENT ON COLUMN el_tests.image_path IS 'Relative path to EL image file (e.g., panels/CRS25WT14400001/2026-01-21_123000.jpg)';
COMMENT ON COLUMN el_tests.defects IS 'JSON array or comma-separated list of defect codes found during EL test';

-- Grant permissions
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'solar_panel_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON el_tests TO solar_panel_user;
  END IF;
END
$$;

