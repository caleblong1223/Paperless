-- Migration 057: Update workflow progression constraint to include ON_PALLET status
-- Solar Panel Production Tracking System
-- Created: 2026-01-29

-- This migration updates the check_workflow_progression constraint to include
-- the ON_PALLET status, which was added in migration 054 but not included
-- in the workflow progression constraint.

-- Step 1: Fix existing ON_PALLET panels that don't meet the constraint requirements
-- ON_PALLET panels must have completed all stations and have a current_station_id

-- First, update ON_PALLET panels missing current_station_id
-- Set to station 4 (final station) if missing
UPDATE panels p
SET current_station_id = (
    SELECT id FROM stations s
    WHERE s.station_number = 4 
    AND s.line = COALESCE(p.line_assignment, 'LINE_1')
    LIMIT 1
)
WHERE p.status = 'ON_PALLET' 
  AND p.current_station_id IS NULL;

-- Update ON_PALLET panels missing station completion timestamps
-- Derive timestamps from inspection records if available, otherwise use completed_at or updated_at
UPDATE panels p
SET 
    station_1_completed_at = COALESCE(
        p.station_1_completed_at,
        (SELECT MAX(i.inspection_completed_at) FROM inspections i 
         INNER JOIN stations s ON i.station_id = s.id
         WHERE i.panel_id = p.id 
           AND s.station_number = 1
           AND s.line = COALESCE(p.line_assignment, 'LINE_1')
           AND i.overall_result = TRUE),
        p.completed_at,
        p.updated_at
    ),
    station_2_completed_at = COALESCE(
        p.station_2_completed_at,
        (SELECT MAX(i.inspection_completed_at) FROM inspections i 
         INNER JOIN stations s ON i.station_id = s.id
         WHERE i.panel_id = p.id 
           AND s.station_number = 2
           AND s.line = COALESCE(p.line_assignment, 'LINE_1')
           AND i.overall_result = TRUE),
        p.completed_at,
        p.updated_at
    ),
    station_3_completed_at = COALESCE(
        p.station_3_completed_at,
        (SELECT MAX(i.inspection_completed_at) FROM inspections i 
         INNER JOIN stations s ON i.station_id = s.id
         WHERE i.panel_id = p.id 
           AND s.station_number = 3
           AND s.line = COALESCE(p.line_assignment, 'LINE_1')
           AND i.overall_result = TRUE),
        p.completed_at,
        p.updated_at
    ),
    station_4_completed_at = COALESCE(
        p.station_4_completed_at,
        (SELECT MAX(i.inspection_completed_at) FROM inspections i 
         INNER JOIN stations s ON i.station_id = s.id
         WHERE i.panel_id = p.id 
           AND s.station_number = 4
           AND s.line = COALESCE(p.line_assignment, 'LINE_1')
           AND i.overall_result = TRUE),
        p.completed_at,
        p.updated_at
    )
WHERE p.status = 'ON_PALLET'
  AND (
      p.station_1_completed_at IS NULL OR
      p.station_2_completed_at IS NULL OR
      p.station_3_completed_at IS NULL OR
      p.station_4_completed_at IS NULL
  );

-- Final safety check: Set any remaining NULL timestamps to updated_at
-- This handles edge cases where panels don't have inspection records
UPDATE panels p
SET 
    station_1_completed_at = COALESCE(p.station_1_completed_at, p.updated_at, CURRENT_TIMESTAMP),
    station_2_completed_at = COALESCE(p.station_2_completed_at, p.updated_at, CURRENT_TIMESTAMP),
    station_3_completed_at = COALESCE(p.station_3_completed_at, p.updated_at, CURRENT_TIMESTAMP),
    station_4_completed_at = COALESCE(p.station_4_completed_at, p.updated_at, CURRENT_TIMESTAMP)
WHERE p.status = 'ON_PALLET'
  AND (
      p.station_1_completed_at IS NULL OR
      p.station_2_completed_at IS NULL OR
      p.station_3_completed_at IS NULL OR
      p.station_4_completed_at IS NULL
  );

-- Step 2: Fix any other status violations before applying constraint
-- Ensure COMPLETED panels have all required timestamps
UPDATE panels p
SET 
    station_1_completed_at = COALESCE(
        p.station_1_completed_at,
        (SELECT MAX(i.inspection_completed_at) FROM inspections i 
         INNER JOIN stations s ON i.station_id = s.id
         WHERE i.panel_id = p.id 
           AND s.station_number = 1
           AND s.line = COALESCE(p.line_assignment, 'LINE_1')
           AND i.overall_result = TRUE),
        p.completed_at,
        p.updated_at
    ),
    station_2_completed_at = COALESCE(
        p.station_2_completed_at,
        (SELECT MAX(i.inspection_completed_at) FROM inspections i 
         INNER JOIN stations s ON i.station_id = s.id
         WHERE i.panel_id = p.id 
           AND s.station_number = 2
           AND s.line = COALESCE(p.line_assignment, 'LINE_1')
           AND i.overall_result = TRUE),
        p.completed_at,
        p.updated_at
    ),
    station_3_completed_at = COALESCE(
        p.station_3_completed_at,
        (SELECT MAX(i.inspection_completed_at) FROM inspections i 
         INNER JOIN stations s ON i.station_id = s.id
         WHERE i.panel_id = p.id 
           AND s.station_number = 3
           AND s.line = COALESCE(p.line_assignment, 'LINE_1')
           AND i.overall_result = TRUE),
        p.completed_at,
        p.updated_at
    ),
    station_4_completed_at = COALESCE(
        p.station_4_completed_at,
        (SELECT MAX(i.inspection_completed_at) FROM inspections i 
         INNER JOIN stations s ON i.station_id = s.id
         WHERE i.panel_id = p.id 
           AND s.station_number = 4
           AND s.line = COALESCE(p.line_assignment, 'LINE_1')
           AND i.overall_result = TRUE),
        p.completed_at,
        p.updated_at
    )
WHERE p.status = 'COMPLETED'
  AND (
      p.station_1_completed_at IS NULL OR
      p.station_2_completed_at IS NULL OR
      p.station_3_completed_at IS NULL OR
      p.station_4_completed_at IS NULL
  );

-- Ensure COMPLETED panels have current_station_id (set to station 4 if missing)
UPDATE panels p
SET current_station_id = (
    SELECT id FROM stations s
    WHERE s.station_number = 4 
    AND s.line = COALESCE(p.line_assignment, 'LINE_1')
    LIMIT 1
)
WHERE p.status = 'COMPLETED' 
  AND p.current_station_id IS NULL;

-- Ensure FAILED and REWORK panels have current_station_id
UPDATE panels p
SET current_station_id = COALESCE(
    p.current_station_id,
    (SELECT id FROM stations s
     WHERE s.station_number = (
         SELECT COALESCE(MAX(s2.station_number), 1)
         FROM inspections i2
         INNER JOIN stations s2 ON i2.station_id = s2.id
         WHERE i2.panel_id = p.id
     )
     AND s.line = COALESCE(p.line_assignment, 'LINE_1')
     LIMIT 1),
    (SELECT id FROM stations s
     WHERE s.station_number = 1
     AND s.line = COALESCE(p.line_assignment, 'LINE_1')
     LIMIT 1)
)
WHERE p.status IN ('FAILED', 'REWORK')
  AND p.current_station_id IS NULL;

-- Ensure IN_PROGRESS panels have current_station_id
UPDATE panels p
SET current_station_id = COALESCE(
    p.current_station_id,
    (SELECT id FROM stations s
     WHERE s.station_number = 1
     AND s.line = COALESCE(p.line_assignment, 'LINE_1')
     LIMIT 1)
)
WHERE p.status = 'IN_PROGRESS'
  AND p.current_station_id IS NULL;

-- Step 3: Diagnostic - Identify any remaining violating rows
DO $$
DECLARE
    violating_count INTEGER;
    violating_info TEXT;
BEGIN
    SELECT COUNT(*), string_agg(
        'ID: ' || id::text || ', Status: ' || status || 
        ', current_station_id: ' || COALESCE(current_station_id::text, 'NULL') ||
        ', station_1: ' || COALESCE(station_1_completed_at::text, 'NULL') ||
        ', station_2: ' || COALESCE(station_2_completed_at::text, 'NULL') ||
        ', station_3: ' || COALESCE(station_3_completed_at::text, 'NULL') ||
        ', station_4: ' || COALESCE(station_4_completed_at::text, 'NULL'),
        E'\n'
    )
    INTO violating_count, violating_info
    FROM panels
    WHERE NOT (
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
    
    IF violating_count > 0 THEN
        RAISE NOTICE 'Found % violating rows. Details:', violating_count;
        RAISE NOTICE '%', LEFT(violating_info, 2000);
    END IF;
END $$;

-- Step 4: Final fix for any remaining COMPLETED/ON_PALLET panels missing timestamps
UPDATE panels p
SET 
    station_1_completed_at = COALESCE(p.station_1_completed_at, p.updated_at, CURRENT_TIMESTAMP),
    station_2_completed_at = COALESCE(p.station_2_completed_at, p.updated_at, CURRENT_TIMESTAMP),
    station_3_completed_at = COALESCE(p.station_3_completed_at, p.updated_at, CURRENT_TIMESTAMP),
    station_4_completed_at = COALESCE(p.station_4_completed_at, p.updated_at, CURRENT_TIMESTAMP)
WHERE p.status IN ('COMPLETED', 'ON_PALLET')
  AND (
      p.station_1_completed_at IS NULL OR
      p.station_2_completed_at IS NULL OR
      p.station_3_completed_at IS NULL OR
      p.station_4_completed_at IS NULL
  );

-- Step 5: Drop the existing constraint
ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_workflow_progression;

-- Step 6: Recreate the constraint with ON_PALLET status included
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

