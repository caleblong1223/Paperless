-- Migration 088: Backfill 72M barcode panels to 220W
-- Purpose:
-- - Existing records created before 72M handling may have TYPE_72 + 360W.
-- - For barcodes with 72M modifier, default wattage should be 220W.
--
-- Safe to re-run: only updates rows that match current incorrect default.

BEGIN;

UPDATE panels
SET wattage_pmax = 220
WHERE barcode ~ '^CRS[0-9]{2}[WB][TWB]72M[A-Z0-9]{4,6}$'
  AND panel_type = 'TYPE_72'
  AND wattage_pmax = 360;

COMMIT;

