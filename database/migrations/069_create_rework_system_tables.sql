-- Migration 019: Create rework flow management system tables
-- Solar Panel Production Tracking System
-- Created: 2025-10-09

-- This migration implements: Comprehensive rework flow management system with
-- failure classification, re-entry point determination, process cycle tracking,
-- and complete audit trail for quality control and compliance.

-- ============================================================================
-- Table 1: failure_reasons - Master table of failure codes and classifications
-- ============================================================================

CREATE TABLE failure_reasons (
    -- Primary identification
    code VARCHAR(50) PRIMARY KEY,
    
    -- Classification
    category VARCHAR(50) NOT NULL CHECK (category IN (
        'COSMETIC',      -- Surface defects, scratches, discoloration
        'FUNCTIONAL',    -- Performance issues, output below spec
        'ELECTRICAL',    -- Connection issues, voltage problems, short circuits
        'STRUCTURAL'     -- Frame damage, broken cells, delamination
    )),
    
    -- Severity levels
    severity VARCHAR(20) NOT NULL CHECK (severity IN (
        'CRITICAL',      -- Production-blocking, safety issues
        'MAJOR',         -- Significant quality issues
        'MINOR'          -- Cosmetic or minor issues
    )),
    
    -- Failure details
    description TEXT NOT NULL,
    root_cause_category VARCHAR(100), -- e.g., 'MATERIAL_DEFECT', 'PROCESS_ISSUE', 'OPERATOR_ERROR'
    
    -- Rework planning
    typical_rework_time_minutes INTEGER DEFAULT 30,
    requires_specialist BOOLEAN DEFAULT FALSE,
    specialist_certification_required VARCHAR(100), -- e.g., 'ELECTRICAL_CERTIFIED', 'SENIOR_TECH'
    
    -- Routing logic
    restart_from_station_1 BOOLEAN DEFAULT FALSE, -- TRUE if must restart entire process
    can_skip_to_next_station BOOLEAN DEFAULT FALSE, -- TRUE if cosmetic and can skip ahead
    
    -- Parts and materials
    common_parts_needed JSONB, -- Array of commonly needed parts: [{part_number, description, typical_qty}]
    estimated_parts_cost DECIMAL(10,2),
    
    -- Statistical tracking
    occurrence_count INTEGER DEFAULT 0, -- Auto-incremented when failure logged
    
    -- Status
    is_active BOOLEAN DEFAULT TRUE,
    
    -- Audit fields
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id),
    
    -- Documentation
    resolution_instructions TEXT,
    prevention_notes TEXT
);

-- Create indexes for failure_reasons
CREATE INDEX IF NOT EXISTS idx_failure_reasons_category ON failure_reasons(category);
CREATE INDEX IF NOT EXISTS idx_failure_reasons_severity ON failure_reasons(severity);
CREATE INDEX IF NOT EXISTS idx_failure_reasons_active ON failure_reasons(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_failure_reasons_specialist ON failure_reasons(requires_specialist) WHERE requires_specialist = TRUE;

-- ============================================================================
-- Table 2: rework_queue - Active rework queue with priority management
-- ============================================================================

CREATE TABLE rework_queue (
    -- Primary identification
    id SERIAL PRIMARY KEY,
    
    -- Panel relationship
    panel_id UUID NOT NULL REFERENCES panels(id) ON DELETE CASCADE,
    
    -- Failure details
    failure_station_id INTEGER NOT NULL REFERENCES stations(id),
    failure_reason_code VARCHAR(50) NOT NULL REFERENCES failure_reasons(code),
    failure_category VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    failure_notes TEXT,
    inspection_id UUID REFERENCES inspections(id), -- Link to original inspection
    
    -- Re-entry determination
    re_entry_station_id INTEGER REFERENCES stations(id),
    re_entry_validation_checklist JSONB, -- Required checks before re-entry
    
    -- Queue management
    queued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    priority INTEGER NOT NULL DEFAULT 5 CHECK (priority BETWEEN 1 AND 10),
    -- Priority calculation: (severity * 3) + (customer_sla * 2) + (aging_days * 1)
    priority_reason VARCHAR(100), -- e.g., 'HIGH_VALUE_CUSTOMER', 'AGING_ESCALATION'
    
    -- Rework planning
    estimated_rework_time_minutes INTEGER,
    scheduled_start_time TIMESTAMP,
    scheduled_completion_time TIMESTAMP,
    
    -- Assignment
    rework_station_id INTEGER REFERENCES stations(id), -- Specific rework station
    assigned_to_operator_id UUID REFERENCES users(id),
    assigned_at TIMESTAMP,
    
    -- Status tracking
    status VARCHAR(20) NOT NULL DEFAULT 'QUEUED' CHECK (status IN (
        'QUEUED',           -- Waiting for assignment
        'ASSIGNED',         -- Assigned to operator
        'IN_PROGRESS',      -- Active rework
        'PENDING_QC',       -- Awaiting QC verification
        'QC_PASSED',        -- QC passed, ready for re-entry
        'QC_FAILED',        -- QC failed, needs more work
        'COMPLETED',        -- Successfully completed
        'CANCELLED',        -- Rework cancelled
        'ESCALATED'         -- Escalated to engineering/management
    )),
    
    -- Completion tracking
    rework_started_at TIMESTAMP,
    rework_completed_at TIMESTAMP,
    actual_rework_time_minutes INTEGER,
    qc_verified_by UUID REFERENCES users(id),
    qc_verified_at TIMESTAMP,
    qc_notes TEXT,
    
    -- Cost tracking
    total_parts_cost DECIMAL(10,2) DEFAULT 0.00,
    labor_cost DECIMAL(10,2) DEFAULT 0.00,
    
    -- Metadata
    customer_priority_level INTEGER DEFAULT 0, -- For SLA-based prioritization
    manufacturing_order_id INTEGER REFERENCES manufacturing_orders(id),
    line_assignment VARCHAR(10), -- LINE_1 or LINE_2
    
    -- Audit fields
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    cancelled_by UUID REFERENCES users(id),
    cancellation_reason TEXT
);

-- Create indexes for rework_queue
CREATE INDEX IF NOT EXISTS idx_rework_queue_panel_id ON rework_queue(panel_id);
CREATE INDEX IF NOT EXISTS idx_rework_queue_status ON rework_queue(status);
CREATE INDEX IF NOT EXISTS idx_rework_queue_priority ON rework_queue(priority DESC, queued_at ASC);
CREATE INDEX IF NOT EXISTS idx_rework_queue_failure_category ON rework_queue(failure_category);
CREATE INDEX IF NOT EXISTS idx_rework_queue_severity ON rework_queue(severity);
CREATE INDEX IF NOT EXISTS idx_rework_queue_assigned_to ON rework_queue(assigned_to_operator_id);
CREATE INDEX IF NOT EXISTS idx_rework_queue_rework_station ON rework_queue(rework_station_id);
CREATE INDEX IF NOT EXISTS idx_rework_queue_queued_at ON rework_queue(queued_at);
CREATE INDEX IF NOT EXISTS idx_rework_queue_mo_id ON rework_queue(manufacturing_order_id);

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_rework_queue_status_priority ON rework_queue(status, priority DESC) 
    WHERE status IN ('QUEUED', 'ASSIGNED');
CREATE INDEX IF NOT EXISTS idx_rework_queue_category_status ON rework_queue(failure_category, status);
CREATE INDEX IF NOT EXISTS idx_rework_queue_line_status ON rework_queue(line_assignment, status);
CREATE INDEX IF NOT EXISTS idx_rework_queue_aging ON rework_queue(queued_at, status) 
    WHERE status IN ('QUEUED', 'ASSIGNED', 'IN_PROGRESS');

-- ============================================================================
-- Table 3: panel_process_cycles - Complete panel lifecycle tracking
-- ============================================================================

CREATE TABLE panel_process_cycles (
    -- Primary identification
    id SERIAL PRIMARY KEY,
    
    -- Panel relationship
    panel_id UUID NOT NULL REFERENCES panels(id) ON DELETE CASCADE,
    
    -- Cycle identification
    cycle_number INTEGER NOT NULL, -- 1, 2, 3... for initial + rework attempts
    cycle_type VARCHAR(20) NOT NULL CHECK (cycle_type IN (
        'INITIAL',          -- First production attempt
        'REWORK'            -- Rework attempt after failure
    )),
    
    -- Cycle timing
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    total_cycle_time_minutes INTEGER,
    
    -- Status
    cycle_status VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS' CHECK (cycle_status IN (
        'IN_PROGRESS',      -- Currently being processed
        'COMPLETED',        -- Successfully completed
        'FAILED',           -- Failed inspection/test
        'CANCELLED'         -- Cancelled/scrapped
    )),
    
    -- Station tracking
    stations_visited JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- Format: [{station_id, station_name, entered_at, exited_at, operator_id, action_performed}]
    
    -- Failure tracking
    failure_points JSONB DEFAULT '[]'::jsonb,
    -- Format: [{station_id, failure_reason_code, severity, inspection_id, timestamp}]
    
    -- Rework tracking (for REWORK cycle_type)
    rework_queue_id INTEGER REFERENCES rework_queue(id),
    original_failure_station_id INTEGER REFERENCES stations(id),
    original_failure_reason_code VARCHAR(50) REFERENCES failure_reasons(code),
    rework_actions_summary JSONB DEFAULT '[]'::jsonb,
    -- Format: [{action_type, description, performed_by, timestamp}]
    
    -- Performance metrics
    first_pass_yield BOOLEAN, -- TRUE if completed without rework in this cycle
    total_inspection_count INTEGER DEFAULT 0,
    passed_inspection_count INTEGER DEFAULT 0,
    failed_inspection_count INTEGER DEFAULT 0,
    
    -- Notes and documentation
    operator_notes TEXT,
    quality_notes TEXT,
    special_handling_notes TEXT,
    
    -- Outcome
    final_outcome VARCHAR(20), -- PASS, FAIL, REWORK_REQUIRED, QUARANTINE, SCRAP
    next_action VARCHAR(100), -- Description of what happens next
    
    -- Audit fields
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_by UUID REFERENCES users(id),
    
    -- Ensure one cycle per number per panel
    CONSTRAINT unique_panel_cycle UNIQUE (panel_id, cycle_number)
);

-- Create indexes for panel_process_cycles
CREATE INDEX IF NOT EXISTS idx_process_cycles_panel_id ON panel_process_cycles(panel_id);
CREATE INDEX IF NOT EXISTS idx_process_cycles_cycle_number ON panel_process_cycles(panel_id, cycle_number);
CREATE INDEX IF NOT EXISTS idx_process_cycles_status ON panel_process_cycles(cycle_status);
CREATE INDEX IF NOT EXISTS idx_process_cycles_type ON panel_process_cycles(cycle_type);
CREATE INDEX IF NOT EXISTS idx_process_cycles_started_at ON panel_process_cycles(started_at);
CREATE INDEX IF NOT EXISTS idx_process_cycles_completed_at ON panel_process_cycles(completed_at);
CREATE INDEX IF NOT EXISTS idx_process_cycles_rework_queue ON panel_process_cycles(rework_queue_id);
CREATE INDEX IF NOT EXISTS idx_process_cycles_first_pass ON panel_process_cycles(first_pass_yield) 
    WHERE first_pass_yield = FALSE;

-- JSONB indexes for complex queries
CREATE INDEX IF NOT EXISTS idx_process_cycles_stations_visited ON panel_process_cycles USING gin(stations_visited);
CREATE INDEX IF NOT EXISTS idx_process_cycles_failure_points ON panel_process_cycles USING gin(failure_points);

-- ============================================================================
-- Table 4: rework_actions - Detailed rework action logging
-- ============================================================================

CREATE TABLE rework_actions (
    -- Primary identification
    id SERIAL PRIMARY KEY,
    
    -- Relationships
    process_cycle_id INTEGER NOT NULL REFERENCES panel_process_cycles(id) ON DELETE CASCADE,
    rework_queue_id INTEGER NOT NULL REFERENCES rework_queue(id) ON DELETE CASCADE,
    panel_id UUID NOT NULL REFERENCES panels(id) ON DELETE CASCADE,
    
    -- Action details
    action_type VARCHAR(50) NOT NULL CHECK (action_type IN (
        'REPAIR',           -- Fix existing component
        'REPLACE',          -- Swap component with new one
        'ADJUST',           -- Calibration or alignment
        'CLEAN',            -- Cleaning or preparation
        'TEST',             -- Verification testing
        'REWORK_ASSEMBLY',  -- Redo assembly steps
        'INSPECT',          -- Additional inspection
        'OTHER'             -- Other actions
    )),
    
    action_description TEXT NOT NULL,
    root_cause_analysis TEXT,
    
    -- Who performed the action
    performed_by UUID NOT NULL REFERENCES users(id),
    operator_name VARCHAR(100),
    operator_certification_level VARCHAR(50),
    
    -- Timing
    action_started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    action_completed_at TIMESTAMP,
    time_spent_minutes INTEGER,
    
    -- Parts and materials
    parts_used JSONB DEFAULT '[]'::jsonb,
    -- Format: [{part_number, description, quantity, unit_cost, total_cost, lot_number}]
    total_parts_cost DECIMAL(10,2) DEFAULT 0.00,
    
    -- Documentation
    before_photos JSONB DEFAULT '[]'::jsonb,
    -- Format: [{url, filename, uploaded_at, description}]
    after_photos JSONB DEFAULT '[]'::jsonb,
    -- Format: [{url, filename, uploaded_at, description}]
    
    work_instructions_followed VARCHAR(200),
    work_order_reference VARCHAR(100),
    
    -- Verification
    verification_required BOOLEAN DEFAULT TRUE,
    verification_result VARCHAR(20) CHECK (verification_result IN ('PASS', 'FAIL', 'PENDING', 'N/A')),
    verified_by UUID REFERENCES users(id),
    verified_at TIMESTAMP,
    verification_notes TEXT,
    
    -- Quality and effectiveness
    effectiveness_rating INTEGER CHECK (effectiveness_rating BETWEEN 1 AND 5),
    -- 1 = Poor, 2 = Fair, 3 = Good, 4 = Very Good, 5 = Excellent
    issue_resolved BOOLEAN,
    additional_work_needed BOOLEAN DEFAULT FALSE,
    additional_work_description TEXT,
    
    -- Metadata
    station_id INTEGER REFERENCES stations(id),
    is_critical_path BOOLEAN DEFAULT FALSE, -- TRUE if this action is on critical path
    requires_escalation BOOLEAN DEFAULT FALSE,
    escalation_reason TEXT,
    
    -- Audit fields
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for rework_actions
CREATE INDEX IF NOT EXISTS idx_rework_actions_cycle_id ON rework_actions(process_cycle_id);
CREATE INDEX IF NOT EXISTS idx_rework_actions_queue_id ON rework_actions(rework_queue_id);
CREATE INDEX IF NOT EXISTS idx_rework_actions_panel_id ON rework_actions(panel_id);
CREATE INDEX IF NOT EXISTS idx_rework_actions_type ON rework_actions(action_type);
CREATE INDEX IF NOT EXISTS idx_rework_actions_performed_by ON rework_actions(performed_by);
CREATE INDEX IF NOT EXISTS idx_rework_actions_started_at ON rework_actions(action_started_at);
CREATE INDEX IF NOT EXISTS idx_rework_actions_completed_at ON rework_actions(action_completed_at);
CREATE INDEX IF NOT EXISTS idx_rework_actions_verification ON rework_actions(verification_result);
CREATE INDEX IF NOT EXISTS idx_rework_actions_verified_by ON rework_actions(verified_by);

-- Composite indexes for analytics
CREATE INDEX IF NOT EXISTS idx_rework_actions_type_time ON rework_actions(action_type, time_spent_minutes);
CREATE INDEX IF NOT EXISTS idx_rework_actions_operator_effectiveness ON rework_actions(performed_by, effectiveness_rating);
CREATE INDEX IF NOT EXISTS idx_rework_actions_date_type ON rework_actions(DATE(action_started_at), action_type);

-- JSONB indexes
CREATE INDEX IF NOT EXISTS idx_rework_actions_parts_used ON rework_actions USING gin(parts_used);
CREATE INDEX IF NOT EXISTS idx_rework_actions_before_photos ON rework_actions USING gin(before_photos);
CREATE INDEX IF NOT EXISTS idx_rework_actions_after_photos ON rework_actions USING gin(after_photos);

-- ============================================================================
-- Triggers for automated updates
-- ============================================================================

-- Trigger to update failure_reasons occurrence count
CREATE OR REPLACE FUNCTION update_failure_reason_count()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE failure_reasons
    SET occurrence_count = occurrence_count + 1,
        updated_at = CURRENT_TIMESTAMP
    WHERE code = NEW.failure_reason_code;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_failure_count ON rework_queue;
CREATE TRIGGER trigger_update_failure_count AFTER INSERT ON rework_queue
FOR EACH ROW
EXECUTE FUNCTION update_failure_reason_count();

-- Trigger to update rework_queue timestamps
CREATE OR REPLACE FUNCTION update_rework_queue_timestamps()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    
    -- Calculate actual rework time when completed
    IF NEW.status IN ('COMPLETED', 'QC_PASSED') AND OLD.status != NEW.status THEN
        IF NEW.rework_started_at IS NOT NULL AND NEW.rework_completed_at IS NOT NULL THEN
            NEW.actual_rework_time_minutes = EXTRACT(EPOCH FROM (NEW.rework_completed_at - NEW.rework_started_at)) / 60;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_rework_queue_timestamps ON rework_queue;
CREATE TRIGGER trigger_rework_queue_timestamps BEFORE UPDATE ON rework_queue
FOR EACH ROW
EXECUTE FUNCTION update_rework_queue_timestamps();

-- Trigger to update panel_process_cycles timestamps
CREATE OR REPLACE FUNCTION update_process_cycle_timestamps()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    
    -- Calculate total cycle time when completed
    IF NEW.cycle_status IN ('COMPLETED', 'FAILED', 'CANCELLED') AND OLD.cycle_status != NEW.cycle_status THEN
        IF NEW.started_at IS NOT NULL AND NEW.completed_at IS NOT NULL THEN
            NEW.total_cycle_time_minutes = EXTRACT(EPOCH FROM (NEW.completed_at - NEW.started_at)) / 60;
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_process_cycle_timestamps ON panel_process_cycles;
CREATE TRIGGER trigger_process_cycle_timestamps BEFORE UPDATE ON panel_process_cycles
FOR EACH ROW
EXECUTE FUNCTION update_process_cycle_timestamps();

-- Trigger to calculate action duration
CREATE OR REPLACE FUNCTION update_rework_action_duration()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    
    -- Calculate time spent when action completed
    IF NEW.action_completed_at IS NOT NULL AND OLD.action_completed_at IS NULL THEN
        NEW.time_spent_minutes = EXTRACT(EPOCH FROM (NEW.action_completed_at - NEW.action_started_at)) / 60;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_rework_action_duration ON rework_actions;
CREATE TRIGGER trigger_rework_action_duration BEFORE UPDATE ON rework_actions
FOR EACH ROW
EXECUTE FUNCTION update_rework_action_duration();

-- ============================================================================
-- Views for common queries
-- ============================================================================

-- Active rework queue with priority and aging
CREATE OR REPLACE VIEW v_active_rework_queue AS
SELECT 
    rq.*,
    p.barcode,
    p.panel_type,
    p.status as panel_status,
    fr.description as failure_description,
    fr.typical_rework_time_minutes as estimated_time,
    s.name as failure_station_name,
    rs.name as rework_station_name,
    u.username as assigned_operator_name,
    EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - rq.queued_at)) / 3600 as hours_in_queue,
    CASE 
        WHEN EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - rq.queued_at)) / 3600 > 24 THEN 'AGED'
        WHEN rq.priority >= 8 THEN 'HIGH'
        WHEN rq.priority >= 4 THEN 'MEDIUM'
        ELSE 'LOW'
    END as priority_category
FROM rework_queue rq
JOIN panels p ON rq.panel_id = p.id
JOIN failure_reasons fr ON rq.failure_reason_code = fr.code
JOIN stations s ON rq.failure_station_id = s.id
LEFT JOIN stations rs ON rq.rework_station_id = rs.id
LEFT JOIN users u ON rq.assigned_to_operator_id = u.id
WHERE rq.status IN ('QUEUED', 'ASSIGNED', 'IN_PROGRESS', 'PENDING_QC');

-- Panel rework history summary
CREATE OR REPLACE VIEW v_panel_rework_history AS
SELECT 
    p.id as panel_id,
    p.barcode,
    p.panel_type,
    COUNT(DISTINCT pc.id) as total_cycles,
    SUM(CASE WHEN pc.cycle_type = 'REWORK' THEN 1 ELSE 0 END) as rework_count,
    SUM(pc.total_cycle_time_minutes) as total_processing_time_minutes,
    MAX(pc.started_at) as last_cycle_started,
    MAX(pc.completed_at) as last_cycle_completed,
    BOOL_OR(pc.first_pass_yield) as ever_passed_first_time,
    STRING_AGG(DISTINCT fr.description, ', ') as all_failure_reasons
FROM panels p
LEFT JOIN panel_process_cycles pc ON p.id = pc.panel_id
LEFT JOIN rework_queue rq ON p.id = rq.panel_id
LEFT JOIN failure_reasons fr ON rq.failure_reason_code = fr.code
GROUP BY p.id, p.barcode, p.panel_type;

-- Rework performance metrics
CREATE OR REPLACE VIEW v_rework_performance_metrics AS
SELECT 
    DATE(rq.queued_at) as date,
    rq.failure_category,
    rq.severity,
    COUNT(*) as total_rework_items,
    AVG(rq.actual_rework_time_minutes) as avg_rework_time,
    SUM(rq.total_parts_cost + rq.labor_cost) as total_cost,
    COUNT(CASE WHEN rq.status = 'COMPLETED' THEN 1 END) as completed_count,
    COUNT(CASE WHEN rq.status = 'QC_PASSED' THEN 1 END) as qc_passed_count,
    COUNT(CASE WHEN rq.status = 'QC_FAILED' THEN 1 END) as qc_failed_count,
    AVG(EXTRACT(EPOCH FROM (rq.rework_completed_at - rq.queued_at)) / 3600) as avg_queue_to_completion_hours
FROM rework_queue rq
WHERE rq.queued_at IS NOT NULL
GROUP BY DATE(rq.queued_at), rq.failure_category, rq.severity;

-- ============================================================================
-- Comments for documentation
-- ============================================================================

COMMENT ON TABLE failure_reasons IS 'Master table of failure codes with classification and rework planning data';
COMMENT ON TABLE rework_queue IS 'Active rework queue with priority management and assignment tracking';
COMMENT ON TABLE panel_process_cycles IS 'Complete panel lifecycle tracking through initial and rework cycles';
COMMENT ON TABLE rework_actions IS 'Detailed logging of specific rework actions with parts, photos, and verification';

COMMENT ON VIEW v_active_rework_queue IS 'Real-time view of active rework queue with priority and aging information';
COMMENT ON VIEW v_panel_rework_history IS 'Summary of each panel''s rework history and cycle count';
COMMENT ON VIEW v_rework_performance_metrics IS 'Daily rework performance metrics for analytics and reporting';

-- ============================================================================
-- Initial seed data for common failure reasons
-- ============================================================================

INSERT INTO failure_reasons (code, category, severity, description, typical_rework_time_minutes, restart_from_station_1, can_skip_to_next_station) VALUES
-- Cosmetic failures
('COSMETIC_SCRATCH', 'COSMETIC', 'MINOR', 'Surface scratch on panel face', 15, FALSE, TRUE),
('COSMETIC_DISCOLOR', 'COSMETIC', 'MINOR', 'Discoloration or staining', 20, FALSE, TRUE),
('COSMETIC_FRAME_MARK', 'COSMETIC', 'MINOR', 'Frame damage or marking', 25, FALSE, TRUE),

-- Functional failures
('FUNC_LOW_OUTPUT', 'FUNCTIONAL', 'MAJOR', 'Power output below specification', 45, FALSE, FALSE),
('FUNC_INCONSISTENT', 'FUNCTIONAL', 'MAJOR', 'Inconsistent power output', 60, FALSE, FALSE),
('FUNC_NO_OUTPUT', 'FUNCTIONAL', 'CRITICAL', 'No power output detected', 90, TRUE, FALSE),

-- Electrical failures
('ELEC_SHORT_CIRCUIT', 'ELECTRICAL', 'CRITICAL', 'Short circuit detected', 60, TRUE, FALSE),
('ELEC_POOR_CONNECTION', 'ELECTRICAL', 'MAJOR', 'Poor electrical connection', 30, FALSE, FALSE),
('ELEC_JBOX_FAULT', 'ELECTRICAL', 'MAJOR', 'Junction box fault', 45, FALSE, FALSE),
('ELEC_HIGHPOT_FAIL', 'ELECTRICAL', 'CRITICAL', 'High pot test failure', 75, TRUE, FALSE),

-- Structural failures  
('STRUCT_FRAME_DAMAGE', 'STRUCTURAL', 'CRITICAL', 'Frame structural damage', 120, TRUE, FALSE),
('STRUCT_CELL_CRACK', 'STRUCTURAL', 'CRITICAL', 'Cracked solar cells', 150, TRUE, FALSE),
('STRUCT_DELAMINATION', 'STRUCTURAL', 'CRITICAL', 'Layer delamination', 180, TRUE, FALSE),
('STRUCT_BACKSHEET_ISSUE', 'STRUCTURAL', 'MAJOR', 'Backsheet defect', 90, TRUE, FALSE);

-- Migration complete

