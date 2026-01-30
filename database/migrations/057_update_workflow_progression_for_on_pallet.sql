-- Migration 057: Update workflow progression constraint to include ON_PALLET status
-- Solar Panel Production Tracking System
-- Created: 2026-01-29

-- This migration updates the check_workflow_progression constraint to include
-- the ON_PALLET status, which was added in migration 054 but not included
-- in the workflow progression constraint.

-- Drop the existing constraint
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_workflow_progression;

-- Recreate the constraint with ON_PALLET status included
-- ON_PALLET panels must have completed all stations (all timestamps present)
-- and have a current_station_id (typically station 4, the final station)
ALTER TABLE panels ADD CONSTRAINT check_workflow_progression
CHECK (
    (status = 'PENDING' AND current_station_id IS NULL) OR
    (status = 'IN_PROGRESS' AND current_station_id IS NOT NULL) OR
    (status = 'COMPLETED' AND current_station_id IS NOT NULL AND 
     station_1_completed_at IS NOT NULL AND
     station_2_completed_at IS NOT NULL AND
     station_3_completed_at IS NOT NULL AND
     station_4_completed_at IS NOT NULL) OR
    (status = 'ON_PALLET' AND current_station_id IS NOT NULL AND
     station_1_completed_at IS NOT NULL AND
     station_2_completed_at IS NOT NULL AND
     station_3_completed_at IS NOT NULL AND
     station_4_completed_at IS NOT NULL) OR
    (status = 'FAILED' AND current_station_id IS NOT NULL) OR
    (status = 'REWORK' AND current_station_id IS NOT NULL)
);

-- Add comment explaining the constraint update
COMMENT ON CONSTRAINT check_workflow_progression ON panels IS 
'Ensures panels follow correct workflow progression. ON_PALLET status requires all stations to be completed (all timestamps present) and a current_station_id (typically station 4).';

