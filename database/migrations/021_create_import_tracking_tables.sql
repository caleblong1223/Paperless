-- Migration 021: Create external data import tracking system tables
-- Solar Panel Production Tracking System
-- Created: 2025-10-15

-- This migration implements: Comprehensive import tracking system for external
-- data sources (CSV/XLSX/PDF) with session management, record tracking, error
-- logging, and rollback capabilities.

-- ============================================================================
-- Table 1: import_sessions - Track each import session
-- ============================================================================

CREATE TABLE import_sessions (
    -- Primary identification
    id SERIAL PRIMARY KEY,
    import_id VARCHAR(50) UNIQUE NOT NULL, -- Format: IMP-{timestamp}-{random}
    
    -- Import metadata
    file_name VARCHAR(255) NOT NULL,
    file_format VARCHAR(10) NOT NULL CHECK (file_format IN ('CSV', 'XLSX', 'PDF')),
    file_size_bytes BIGINT,
    file_path TEXT,
    
    -- Import configuration
    mapping_template VARCHAR(50) DEFAULT 'GENERIC' CHECK (mapping_template IN (
        'GENERIC',
        'SUN_SIMULATOR',
        'CUSTOM'
    )),
    custom_mappings JSONB, -- Custom field mappings if used
    
    -- Manufacturing Order association
    mo_id INTEGER REFERENCES manufacturing_orders(id) ON DELETE SET NULL,
    mo_order_number VARCHAR(100), -- Cached for display
    
    -- Import status tracking
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN (
        'PENDING',
        'PARSING',
        'MAPPING',
        'VALIDATING',
        'PROCESSING',
        'COMPLETED',
        'FAILED',
        'ROLLED_BACK'
    )),
    
    -- Progress tracking
    total_records INTEGER DEFAULT 0,
    parsed_records INTEGER DEFAULT 0,
    mapped_records INTEGER DEFAULT 0,
    validated_records INTEGER DEFAULT 0,
    processed_records INTEGER DEFAULT 0,
    failed_records INTEGER DEFAULT 0,
    skipped_records INTEGER DEFAULT 0,
    
    -- Action breakdown
    created_panels INTEGER DEFAULT 0,
    updated_panels INTEGER DEFAULT 0,
    
    -- Quality metrics from import
    avg_wattage DECIMAL(6,2),
    min_wattage DECIMAL(6,2),
    max_wattage DECIMAL(6,2),
    grade_a_count INTEGER DEFAULT 0,
    grade_b_count INTEGER DEFAULT 0,
    grade_c_count INTEGER DEFAULT 0,
    
    -- Error summary
    total_errors INTEGER DEFAULT 0,
    total_warnings INTEGER DEFAULT 0,
    error_summary JSONB, -- {errorCode: count}
    
    -- Timing
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    duration_ms INTEGER, -- Total duration in milliseconds
    
    -- User tracking
    initiated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    initiated_by_username VARCHAR(100),
    
    -- Validation options used
    strict_mode BOOLEAN DEFAULT TRUE,
    allow_updates BOOLEAN DEFAULT FALSE,
    
    -- Rollback support
    can_rollback BOOLEAN DEFAULT TRUE,
    rolled_back_at TIMESTAMP,
    rolled_back_by UUID REFERENCES users(id) ON DELETE SET NULL,
    rollback_reason TEXT,
    
    -- Audit trail
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Metadata
    metadata JSONB -- Additional import context
);

-- Create indexes for import_sessions
CREATE INDEX IF NOT EXISTS idx_import_sessions_import_id ON import_sessions(import_id);
CREATE INDEX IF NOT EXISTS idx_import_sessions_status ON import_sessions(status);
CREATE INDEX IF NOT EXISTS idx_import_sessions_mo_id ON import_sessions(mo_id);
CREATE INDEX IF NOT EXISTS idx_import_sessions_started_at ON import_sessions(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_import_sessions_initiated_by ON import_sessions(initiated_by);
CREATE INDEX IF NOT EXISTS idx_import_sessions_file_format ON import_sessions(file_format);

-- ============================================================================
-- Table 2: import_records - Track individual panel records within each import
-- ============================================================================

CREATE TABLE import_records (
    -- Primary identification
    id SERIAL PRIMARY KEY,
    
    -- Session association
    import_session_id INTEGER NOT NULL REFERENCES import_sessions(id) ON DELETE CASCADE,
    
    -- Record identification
    row_number INTEGER NOT NULL, -- Original row number in file
    barcode VARCHAR(13) NOT NULL, -- Panel barcode
    
    -- Panel association
    panel_id UUID REFERENCES panels(id) ON DELETE SET NULL,
    
    -- Record action
    action VARCHAR(20) NOT NULL CHECK (action IN (
        'CREATED',      -- New panel created
        'UPDATED',      -- Existing panel updated
        'SKIPPED',      -- Skipped due to validation error
        'FAILED'        -- Processing failed
    )),
    
    -- Original data from import
    original_data JSONB NOT NULL, -- Raw data from file
    
    -- Mapped data
    mapped_data JSONB, -- After mapping transformation
    
    -- Electrical values
    wattage_pmax DECIMAL(6,2),
    vmp DECIMAL(5,2),
    imp DECIMAL(4,2),
    
    -- Panel quality
    quality_grade VARCHAR(5) CHECK (quality_grade IN ('A', 'B', 'C')),
    panel_status VARCHAR(20), -- Resulting panel status
    
    -- Processing result
    processed BOOLEAN DEFAULT FALSE,
    processing_duration_ms INTEGER,
    
    -- Error tracking
    has_errors BOOLEAN DEFAULT FALSE,
    has_warnings BOOLEAN DEFAULT FALSE,
    error_count INTEGER DEFAULT 0,
    warning_count INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP,
    
    -- Metadata
    notes TEXT
);

-- Create indexes for import_records
CREATE INDEX IF NOT EXISTS idx_import_records_session_id ON import_records(import_session_id);
CREATE INDEX IF NOT EXISTS idx_import_records_barcode ON import_records(barcode);
CREATE INDEX IF NOT EXISTS idx_import_records_panel_id ON import_records(panel_id);
CREATE INDEX IF NOT EXISTS idx_import_records_action ON import_records(action);
CREATE INDEX IF NOT EXISTS idx_import_records_has_errors ON import_records(has_errors);
CREATE INDEX IF NOT EXISTS idx_import_records_processed ON import_records(processed);

-- ============================================================================
-- Table 3: import_errors - Track errors and warnings during import
-- ============================================================================

CREATE TABLE import_errors (
    -- Primary identification
    id SERIAL PRIMARY KEY,
    
    -- Session and record association
    import_session_id INTEGER NOT NULL REFERENCES import_sessions(id) ON DELETE CASCADE,
    import_record_id INTEGER REFERENCES import_records(id) ON DELETE CASCADE,
    
    -- Error details
    severity VARCHAR(10) NOT NULL CHECK (severity IN (
        'ERROR',    -- Blocks processing
        'WARNING',  -- Allows processing but flagged
        'INFO'      -- Informational only
    )),
    
    -- Error classification
    error_code VARCHAR(100) NOT NULL, -- e.g., 'INVALID_BARCODE', 'DUPLICATE_RECORD'
    error_category VARCHAR(50) CHECK (error_category IN (
        'FORMAT',           -- File format, structure issues
        'MAPPING',          -- Data mapping errors
        'VALIDATION',       -- Business rule validation
        'DATABASE',         -- Database constraint violations
        'PROCESSING'        -- Processing errors
    )),
    
    -- Error context
    field_name VARCHAR(100), -- Field that caused error
    field_value TEXT, -- Value that caused error
    error_message TEXT NOT NULL,
    suggestion TEXT, -- How to fix the error
    
    -- Row context
    row_number INTEGER, -- Row in original file
    barcode VARCHAR(13), -- Panel barcode if available
    
    -- Timestamps
    occurred_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Additional context
    context JSONB -- Additional error context
);

-- Create indexes for import_errors
CREATE INDEX IF NOT EXISTS idx_import_errors_session_id ON import_errors(import_session_id);
CREATE INDEX IF NOT EXISTS idx_import_errors_record_id ON import_errors(import_record_id);
CREATE INDEX IF NOT EXISTS idx_import_errors_severity ON import_errors(severity);
CREATE INDEX IF NOT EXISTS idx_import_errors_error_code ON import_errors(error_code);
CREATE INDEX IF NOT EXISTS idx_import_errors_error_category ON import_errors(error_category);
CREATE INDEX IF NOT EXISTS idx_import_errors_occurred_at ON import_errors(occurred_at DESC);

-- ============================================================================
-- Table 4: import_file_archive - Archive uploaded files for audit trail
-- ============================================================================

CREATE TABLE import_file_archive (
    -- Primary identification
    id SERIAL PRIMARY KEY,
    
    -- Session association
    import_session_id INTEGER NOT NULL REFERENCES import_sessions(id) ON DELETE CASCADE,
    
    -- File information
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL, -- Path to archived file
    file_format VARCHAR(10) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    file_hash VARCHAR(64), -- SHA-256 hash for integrity
    
    -- Retention policy
    retention_days INTEGER DEFAULT 90,
    delete_after TIMESTAMP, -- Auto-calculated: uploaded_at + retention_days
    
    -- Timestamps
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Metadata
    metadata JSONB
);

-- Create indexes for import_file_archive
CREATE INDEX IF NOT EXISTS idx_import_file_archive_session_id ON import_file_archive(import_session_id);
CREATE INDEX IF NOT EXISTS idx_import_file_archive_delete_after ON import_file_archive(delete_after);

-- ============================================================================
-- Triggers for automatic updates
-- ============================================================================

-- Trigger to update import_sessions.updated_at
CREATE OR REPLACE FUNCTION update_import_session_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_import_sessions_timestamp ON import_sessions;
CREATE TRIGGER trigger_update_import_sessions_timestamp BEFORE UPDATE ON import_sessions
    FOR EACH ROW
    EXECUTE FUNCTION update_import_session_timestamp();

-- Trigger to update import_sessions summary when records are added
CREATE OR REPLACE FUNCTION update_import_session_summary()
RETURNS TRIGGER AS $$
BEGIN
    -- Update counts in import_sessions
    UPDATE import_sessions
    SET 
        total_records = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id
        ),
        processed_records = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND processed = TRUE
        ),
        created_panels = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND action = 'CREATED'
        ),
        updated_panels = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND action = 'UPDATED'
        ),
        failed_records = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND action = 'FAILED'
        ),
        skipped_records = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND action = 'SKIPPED'
        ),
        avg_wattage = (
            SELECT AVG(wattage_pmax) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND wattage_pmax IS NOT NULL
        ),
        min_wattage = (
            SELECT MIN(wattage_pmax) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND wattage_pmax IS NOT NULL
        ),
        max_wattage = (
            SELECT MAX(wattage_pmax) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND wattage_pmax IS NOT NULL
        ),
        grade_a_count = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND quality_grade = 'A'
        ),
        grade_b_count = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND quality_grade = 'B'
        ),
        grade_c_count = (
            SELECT COUNT(*) 
            FROM import_records 
            WHERE import_session_id = NEW.import_session_id 
            AND quality_grade = 'C'
        )
    WHERE id = NEW.import_session_id;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_import_session_summary
    AFTER INSERT OR UPDATE ON import_records
    FOR EACH ROW
    EXECUTE FUNCTION update_import_session_summary();

-- Trigger to update error counts when errors are added
CREATE OR REPLACE FUNCTION update_import_error_counts()
RETURNS TRIGGER AS $$
BEGIN
    -- Update error counts in import_sessions
    UPDATE import_sessions
    SET 
        total_errors = (
            SELECT COUNT(*) 
            FROM import_errors 
            WHERE import_session_id = NEW.import_session_id 
            AND severity = 'ERROR'
        ),
        total_warnings = (
            SELECT COUNT(*) 
            FROM import_errors 
            WHERE import_session_id = NEW.import_session_id 
            AND severity = 'WARNING'
        ),
        error_summary = (
            SELECT jsonb_object_agg(error_code, error_count)
            FROM (
                SELECT error_code, COUNT(*) as error_count
                FROM import_errors
                WHERE import_session_id = NEW.import_session_id
                GROUP BY error_code
            ) AS error_counts
        )
    WHERE id = NEW.import_session_id;
    
    -- Update error flags in import_records if record_id is provided
    IF NEW.import_record_id IS NOT NULL THEN
        UPDATE import_records
        SET 
            has_errors = (
                SELECT COUNT(*) > 0
                FROM import_errors
                WHERE import_record_id = NEW.import_record_id
                AND severity = 'ERROR'
            ),
            has_warnings = (
                SELECT COUNT(*) > 0
                FROM import_errors
                WHERE import_record_id = NEW.import_record_id
                AND severity = 'WARNING'
            ),
            error_count = (
                SELECT COUNT(*)
                FROM import_errors
                WHERE import_record_id = NEW.import_record_id
                AND severity = 'ERROR'
            ),
            warning_count = (
                SELECT COUNT(*)
                FROM import_errors
                WHERE import_record_id = NEW.import_record_id
                AND severity = 'WARNING'
            )
        WHERE id = NEW.import_record_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_import_error_counts ON import_errors;
CREATE TRIGGER trigger_update_import_error_counts AFTER INSERT ON import_errors
    FOR EACH ROW
    EXECUTE FUNCTION update_import_error_counts();

-- ============================================================================
-- Helper Functions
-- ============================================================================

-- Function to calculate file retention delete_after date
CREATE OR REPLACE FUNCTION calculate_delete_after()
RETURNS TRIGGER AS $$
BEGIN
    NEW.delete_after = NEW.uploaded_at + (NEW.retention_days || ' days')::INTERVAL;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_calculate_delete_after
    BEFORE INSERT OR UPDATE ON import_file_archive
    FOR EACH ROW
    EXECUTE FUNCTION calculate_delete_after();

-- ============================================================================
-- Comments
-- ============================================================================

COMMENT ON TABLE import_sessions IS 'Tracks external data import sessions with comprehensive metadata and statistics';
COMMENT ON TABLE import_records IS 'Tracks individual panel records within each import session';
COMMENT ON TABLE import_errors IS 'Logs validation and processing errors encountered during imports';
COMMENT ON TABLE import_file_archive IS 'Archives uploaded import files for audit trail and compliance';

COMMENT ON COLUMN import_sessions.import_id IS 'Unique import identifier in format IMP-{timestamp}-{random}';
COMMENT ON COLUMN import_sessions.status IS 'Current status of import: PENDING → PARSING → MAPPING → VALIDATING → PROCESSING → COMPLETED/FAILED';
COMMENT ON COLUMN import_sessions.can_rollback IS 'Whether this import can be rolled back (panels created can be deleted)';

COMMENT ON COLUMN import_records.action IS 'Action taken: CREATED (new panel), UPDATED (existing panel), SKIPPED (validation failed), FAILED (processing error)';
COMMENT ON COLUMN import_records.original_data IS 'Raw data from import file before mapping';
COMMENT ON COLUMN import_records.mapped_data IS 'Data after mapping to internal schema';

COMMENT ON COLUMN import_errors.severity IS 'ERROR blocks processing, WARNING allows with caution, INFO is informational only';
COMMENT ON COLUMN import_errors.error_category IS 'FORMAT (file issues), MAPPING (transformation), VALIDATION (business rules), DATABASE (constraints), PROCESSING (execution)';

-- ============================================================================
-- Initial Data (optional)
-- ============================================================================

-- No initial data required for import tracking tables

-- ============================================================================
-- Migration Complete
-- ============================================================================

-- This migration successfully creates:
-- 1. import_sessions table for tracking import sessions
-- 2. import_records table for tracking individual panel records
-- 3. import_errors table for logging errors and warnings
-- 4. import_file_archive table for archiving uploaded files
-- 5. Automated triggers for maintaining summary statistics
-- 6. Helper functions for data management
-- 7. Comprehensive indexing for query performance

