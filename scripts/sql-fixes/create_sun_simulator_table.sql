-- Create sun_simulator_measurements table for testing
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
    tester_name VARCHAR(100),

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

-- Add some mock data for testing
-- Using realistic wattage values based on MO dropdown: 300W, 320W, 350W, 400W, 500W
INSERT INTO sun_simulator_measurements (
    barcode, panel_type, wattage_pmax, vmp, imp, voc_measured, isc_measured,
    irradiance, temperature, test_date, within_spec, notes
) VALUES
-- CRS25WT14400001 - TYPE_144 (500W) - Multiple measurements, some in spec, some out
('CRS25WT14400001', 'TYPE_144', 505.5, 40.8, 12.4, 48.2, 13.1, 1000.0, 25.0, '2025-01-10 08:00:00', true, 'Initial test - within spec'),
('CRS25WT14400001', 'TYPE_144', 507.1, 40.9, 12.4, 48.3, 13.2, 1000.0, 25.0, '2025-01-10 10:30:00', true, 'Retest - still within spec'),
('CRS25WT14400001', 'TYPE_144', 498.8, 40.6, 12.3, 47.9, 13.0, 1000.0, 25.0, '2025-01-11 14:15:00', false, 'Out of spec - low power'),
('CRS25WT14400001', 'TYPE_144', 506.2, 40.8, 12.4, 48.1, 13.1, 1000.0, 25.0, '2025-01-12 09:45:00', true, 'Final test - back within spec'),

-- CRS25WT14400002 - TYPE_144 (500W) - Only one measurement
('CRS25WT14400002', 'TYPE_144', 504.8, 40.7, 12.4, 48.0, 13.0, 1000.0, 25.0, '2025-01-10 11:20:00', true, 'Single test'),

-- CRS25BW14400003 - TYPE_144 (500W) - Different frame type, out of spec
('CRS25BW14400003', 'TYPE_144', 485.0, 38.5, 12.6, 45.5, 12.2, 1000.0, 25.0, '2025-01-10 13:10:00', false, 'Low power output'),

-- CRS25WT06000004 - TYPE_60 (350W) - Different panel type
('CRS25WT06000004', 'TYPE_60', 355.5, 32.1, 11.1, 38.5, 11.8, 1000.0, 25.0, '2025-01-10 15:30:00', true, '60-cell panel test'),
('CRS25WT06000004', 'TYPE_60', 348.2, 31.9, 10.9, 38.2, 11.7, 1000.0, 25.0, '2025-01-11 08:45:00', false, 'Out of spec - low power'),

-- CRS25WT07200005 - TYPE_72 (400W) - Another panel type
('CRS25WT07200005', 'TYPE_72', 405.5, 36.1, 11.2, 42.5, 12.8, 1000.0, 25.0, '2025-01-10 16:30:00', true, '72-cell panel test'),
('CRS25WT07200005', 'TYPE_72', 398.2, 35.9, 11.1, 42.2, 12.7, 1000.0, 25.0, '2025-01-11 09:45:00', false, 'Out of spec - low power');

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON sun_simulator_measurements TO solar_panel_user;
