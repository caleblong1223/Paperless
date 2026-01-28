-- Migration 055: Remove Placeholder Printers
-- Description: Deletes placeholder printer configurations that were created during initial setup
-- These printers should be configured through the UI/API after connecting actual print servers

-- Delete placeholder printer configurations and their related data
-- This will cascade delete related records in printer_status, printer_capabilities, etc.

DELETE FROM printer_configurations 
WHERE name IN (
  'Zebra ZT410 - Line 1',
  'Zebra ZT410 - Line 2',
  'HP LaserJet - Office'
);

-- Note: The ON DELETE CASCADE constraints will automatically remove:
-- - printer_status records
-- - printer_capabilities records
-- - printer_maintenance records
-- - printer_alerts records
-- - printer_usage_stats records

-- Verify deletion (commented out - uncomment for debugging)
-- SELECT COUNT(*) as remaining_printers FROM printer_configurations;

