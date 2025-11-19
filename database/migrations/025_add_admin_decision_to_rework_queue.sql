-- Migration 025: Add admin decision columns to rework_queue
-- Solar Panel Production Tracking System
-- Adds support for admin decisions: F (Failed) or B (Back to Line)

-- Add admin decision columns
ALTER TABLE rework_queue
ADD COLUMN IF NOT EXISTS admin_decision VARCHAR(1) CHECK (admin_decision IN ('F', 'B')),
ADD COLUMN IF NOT EXISTS admin_decided_by VARCHAR(100),
ADD COLUMN IF NOT EXISTS admin_decision_notes TEXT,
ADD COLUMN IF NOT EXISTS admin_decided_at TIMESTAMP;

-- Update status CHECK constraint to include new statuses
ALTER TABLE rework_queue
DROP CONSTRAINT IF EXISTS rework_queue_status_check;

ALTER TABLE rework_queue
ADD CONSTRAINT rework_queue_status_check CHECK (status IN (
    'QUEUED',           -- Waiting for assignment
    'ASSIGNED',         -- Assigned to operator
    'IN_PROGRESS',      -- Active rework
    'PENDING_QC',       -- Awaiting QC verification
    'QC_PASSED',        -- QC passed, ready for re-entry
    'QC_FAILED',        -- QC failed, needs more work
    'COMPLETED',        -- Successfully completed
    'CANCELLED',        -- Rework cancelled
    'ESCALATED',        -- Escalated to engineering/management
    'FINAL_FAILED',     -- Admin decision: Final failure (F)
    'BACK_TO_LINE'      -- Admin decision: Back to line for rework (B)
));

-- Create index for admin decisions
CREATE INDEX IF NOT EXISTS idx_rework_queue_admin_decision ON rework_queue(admin_decision) 
    WHERE admin_decision IS NOT NULL;

-- Add comment
COMMENT ON COLUMN rework_queue.admin_decision IS 'Admin decision: F (Failed - Final) or B (Back to Line)';
COMMENT ON COLUMN rework_queue.admin_decided_by IS 'Username of admin who made the decision';
COMMENT ON COLUMN rework_queue.admin_decision_notes IS 'Notes from admin about the decision';
COMMENT ON COLUMN rework_queue.admin_decided_at IS 'Timestamp when admin made the decision';

