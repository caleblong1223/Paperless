-- Add ACTIVE status to pallet_status_type enum
-- This allows pallets to be marked as active for receiving panels even when not full

-- Add the new ACTIVE status to the enum
ALTER TYPE pallet_status_type ADD VALUE 'ACTIVE' AFTER 'OPEN';

-- Update the comment to reflect the new status
COMMENT ON TYPE pallet_status_type IS 'Pallet lifecycle status: OPEN (accepting panels), ACTIVE (explicitly active for receiving panels), FULL (at capacity), CLOSED (completed and sealed), SHIPPED (shipped to customer)';


