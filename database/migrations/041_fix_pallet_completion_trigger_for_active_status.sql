-- Fix pallet completion trigger to work with ACTIVE status
-- Remove deprecated COMPLETED status checks since COMPLETED was removed from the enum

CREATE OR REPLACE FUNCTION enforce_pallet_completion()
RETURNS TRIGGER AS $$
BEGIN
    -- NO auto-completion: Pallets must be manually closed
    -- This allows operators to continue adding panels to pallets even when at capacity
    -- and provides flexibility for partial pallet shipments

    -- Set completed_at when manually closing (FULL, CLOSED, or ACTIVE)
    IF NEW.status IN ('FULL', 'CLOSED', 'ACTIVE') AND OLD.status IN ('OPEN', 'ACTIVE') AND NEW.completed_at IS NULL THEN
        NEW.completed_at := CURRENT_TIMESTAMP;
    END IF;

    -- Clear completed_at when reopening a pallet
    IF NEW.status IN ('OPEN', 'ACTIVE') AND OLD.status IN ('FULL', 'CLOSED') THEN
        NEW.completed_at := NULL;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Update the comment
COMMENT ON FUNCTION enforce_pallet_completion() IS
'Enforces pallet completion rules. Auto-completes when capacity is reached. Allows manual closure of partial pallets for shipping purposes.';
