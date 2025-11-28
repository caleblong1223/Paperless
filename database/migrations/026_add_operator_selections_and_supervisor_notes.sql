-- Migration 026: Add operator selections and supervisor notes to rework_queue
-- Solar Panel Production Tracking System
-- Stores operator failure selections separately from supervisor decisions

-- Add columns for operator selections (from StationWorkflow)
ALTER TABLE rework_queue
ADD COLUMN IF NOT EXISTS operator_failure_type VARCHAR(50), -- 'investigate_framed', 'investigate_unframed', 'rework'
ADD COLUMN IF NOT EXISTS operator_jbox_option VARCHAR(50), -- 'jboxed', 'not_jboxed'
ADD COLUMN IF NOT EXISTS operator_grid_location VARCHAR(100),
ADD COLUMN IF NOT EXISTS operator_failure_checklist JSONB, -- Array of selected checklist items
ADD COLUMN IF NOT EXISTS operator_notes TEXT, -- Operator's original notes

-- Add columns for supervisor decisions and edits
ADD COLUMN IF NOT EXISTS supervisor_failure_checklist JSONB, -- Supervisor's edited checklist
ADD COLUMN IF NOT EXISTS supervisor_notes TEXT, -- Supervisor's notes (separate from operator notes)
ADD COLUMN IF NOT EXISTS supervisor_decision VARCHAR(1) CHECK (supervisor_decision IN ('F', 'B', 'R', 'L')), -- F=Fail, B=Buyback, R=Rework, L=Back in line
ADD COLUMN IF NOT EXISTS supervisor_decided_by UUID REFERENCES users(id),
ADD COLUMN IF NOT EXISTS supervisor_decided_at TIMESTAMP;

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
    'BACK_TO_LINE',     -- Admin decision: Back to line for rework (B)
    'BUYBACK',          -- Supervisor decision: Buyback (B)
    'REWORK',           -- Supervisor decision: Rework (R)
    'INVESTIGATION'     -- Supervisor decision: Back in line for investigation (L)
));

-- Create indexes for supervisor decisions
CREATE INDEX IF NOT EXISTS idx_rework_queue_supervisor_decision ON rework_queue(supervisor_decision) 
    WHERE supervisor_decision IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_rework_queue_supervisor_decided_by ON rework_queue(supervisor_decided_by) 
    WHERE supervisor_decided_by IS NOT NULL;

-- Add comments
COMMENT ON COLUMN rework_queue.operator_failure_type IS 'Operator selection: investigate_framed, investigate_unframed, or rework';
COMMENT ON COLUMN rework_queue.operator_jbox_option IS 'Operator selection: jboxed or not_jboxed';
COMMENT ON COLUMN rework_queue.operator_grid_location IS 'Grid location entered by operator';
COMMENT ON COLUMN rework_queue.operator_failure_checklist IS 'JSONB array of failure checklist items selected by operator';
COMMENT ON COLUMN rework_queue.operator_notes IS 'Original notes from operator at failure time';
COMMENT ON COLUMN rework_queue.supervisor_failure_checklist IS 'Supervisor edited failure checklist (can modify operator selections)';
COMMENT ON COLUMN rework_queue.supervisor_notes IS 'Supervisor notes (displayed separately from operator notes)';
COMMENT ON COLUMN rework_queue.supervisor_decision IS 'Supervisor decision: F (Fail), B (Buyback), R (Rework), L (Back in line)';
COMMENT ON COLUMN rework_queue.supervisor_decided_by IS 'User ID of supervisor who made the decision';
COMMENT ON COLUMN rework_queue.supervisor_decided_at IS 'Timestamp when supervisor made the decision';

