-- Migration 047: Add tester_name column to sun_simulator_measurements table
-- Solar Panel Production Tracking System
-- Created: 2025-01-21

-- Add tester_name column to store machine identifier (e.g., "Sun Simulator 1", "Sun Simulator 2")
ALTER TABLE sun_simulator_measurements 
ADD COLUMN IF NOT EXISTS tester_name VARCHAR(100);

-- Add comment for documentation
COMMENT ON COLUMN sun_simulator_measurements.tester_name IS 'Machine identifier for the sun simulator (e.g., "Sun Simulator 1", "Sun Simulator 2")';

-- Create index for queries filtering by tester
CREATE INDEX IF NOT EXISTS idx_sun_simulator_measurements_tester_name 
ON sun_simulator_measurements(tester_name) 
WHERE tester_name IS NOT NULL;


