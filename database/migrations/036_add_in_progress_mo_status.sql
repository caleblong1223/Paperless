-- Migration 036: Add IN_PROGRESS status to manufacturing order enum

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum
    WHERE enumlabel = 'IN_PROGRESS'
      AND enumtypid = 'mo_status_type'::regtype
  ) THEN
    ALTER TYPE mo_status_type ADD VALUE 'IN_PROGRESS' AFTER 'ACTIVE';
  END IF;
END
$$;

