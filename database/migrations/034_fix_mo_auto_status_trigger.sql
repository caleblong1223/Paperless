-- Migration 034: Fix MO Auto-Status Trigger Logic
-- Created: 2025-11-05

-- Replace update_mo_status() to only mark COMPLETED when completed_quantity equals target_quantity
CREATE OR REPLACE FUNCTION update_mo_status()
RETURNS TRIGGER AS $$
BEGIN
  -- Auto-complete only if ALL panels are completed (no reliance on failed count)
  IF NEW.completed_quantity = NEW.target_quantity 
     AND NEW.status IN ('ACTIVE', 'IN_PROGRESS') THEN
    NEW.status := 'COMPLETED';
    NEW.completed_at := CURRENT_TIMESTAMP;
    NEW.actual_completion_date := CURRENT_DATE;
  END IF;
  
  -- Auto-start if any panels are in progress and status is DRAFT
  IF NEW.in_progress_quantity > 0 AND NEW.status = 'DRAFT' THEN
    NEW.status := 'ACTIVE';
    NEW.started_at := CURRENT_TIMESTAMP;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
