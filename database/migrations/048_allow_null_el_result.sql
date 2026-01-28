-- Migration 048: Allow NULL result in el_tests for N/A cases
-- Solar Panel Production Tracking System
-- Created: 2026-01-21

-- Allow NULL result for cases where inspection hasn't happened yet or Line 2 EL 2
ALTER TABLE el_tests 
ALTER COLUMN result DROP NOT NULL;

-- Update check constraint to allow NULL
ALTER TABLE el_tests 
DROP CONSTRAINT IF EXISTS el_tests_result_check;

ALTER TABLE el_tests 
ADD CONSTRAINT el_tests_result_check 
CHECK (result IS NULL OR result IN ('PASS', 'FAIL', 'PENDING'));

-- Add comment
COMMENT ON COLUMN el_tests.result IS 'Test result: PASS, FAIL, PENDING, or NULL (N/A - no inspection yet or Line 2 EL 2)';
