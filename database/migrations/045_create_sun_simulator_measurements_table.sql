-- Migration 045: Create Sun Simulator Measurements Table
-- Solar Panel Production Tracking System
-- Created: 2025-01-21

-- Create sun_simulator_measurements table for storing sun simulator test results
CREATE TABLE IF NOT EXISTS sun_simulator_measurements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    barcode VARCHAR(255) NOT NULL,
    panel_type panel_type_enum NOT NULL,

    -- Measured electrical values
    wattage_pmax DECIMAL(8,3) NOT NULL,
    vmp DECIMAL(6,2),
    imp DECIMAL(6,2),
    voc_measured DECIMAL(6,2),
    isc_measured DECIMAL(6,2),

    -- Test conditions
    irradiance DECIMAL(6,2),  -- W/m² (typically 1000)
    temperature DECIMAL(4,1), -- °C (typically 25)

    -- Test metadata
    test_date TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    test_duration INTERVAL,  -- How long the test ran

    -- Quality flags
    within_spec BOOLEAN DEFAULT true,
    notes TEXT,

    -- Audit
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_sun_simulator_barcode ON sun_simulator_measurements (barcode);
CREATE INDEX IF NOT EXISTS idx_sun_simulator_panel_type ON sun_simulator_measurements (panel_type);
CREATE INDEX IF NOT EXISTS idx_sun_simulator_test_date ON sun_simulator_measurements (test_date DESC);
CREATE INDEX IF NOT EXISTS idx_sun_simulator_within_spec ON sun_simulator_measurements (within_spec);

-- Add comments for documentation
COMMENT ON TABLE sun_simulator_measurements IS 'Stores sun simulator electrical test measurements for panels';
COMMENT ON COLUMN sun_simulator_measurements.barcode IS 'Panel barcode (links to panels table)';
COMMENT ON COLUMN sun_simulator_measurements.wattage_pmax IS 'Maximum power output measured (W)';
COMMENT ON COLUMN sun_simulator_measurements.vmp IS 'Voltage at maximum power point (V)';
COMMENT ON COLUMN sun_simulator_measurements.imp IS 'Current at maximum power point (A)';
COMMENT ON COLUMN sun_simulator_measurements.voc_measured IS 'Measured open circuit voltage (V)';
COMMENT ON COLUMN sun_simulator_measurements.isc_measured IS 'Measured short circuit current (A)';
COMMENT ON COLUMN sun_simulator_measurements.within_spec IS 'Whether the measurement is within specification';

-- Grant permissions
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'solar_panel_user') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON sun_simulator_measurements TO solar_panel_user;
  END IF;
END
$$;