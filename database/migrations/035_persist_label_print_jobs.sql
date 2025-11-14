-- Migration 035: Persist Label Printing Job History
-- Description:
--   Enhances label printing support with persistent job storage, lifecycle event tracking,
--   printer event logging, and preview artifact retention so the system can recover state
--   across restarts and provide rich history in the UI.

BEGIN;

----------------------------------------------------------------------
-- 1. Extend label_print_jobs for richer metadata
----------------------------------------------------------------------
ALTER TABLE label_print_jobs
    ADD COLUMN IF NOT EXISTS priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM'
        CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
    ADD COLUMN IF NOT EXISTS submitted_by UUID REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS status_details JSONB DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS last_error TEXT,
    ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';

-- Ensure status enum still upper-case for consistency
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'label_print_jobs_status_check'
          AND table_schema = 'public'
          AND table_name = 'label_print_jobs'
    ) THEN
        ALTER TABLE label_print_jobs
            DROP CONSTRAINT label_print_jobs_status_check;
    END IF;
END
$$;

ALTER TABLE label_print_jobs
    ADD CONSTRAINT label_print_jobs_status_check
        CHECK (status IN ('PENDING', 'QUEUED', 'PRINTING', 'COMPLETED', 'FAILED', 'CANCELED', 'RETRYING'));

CREATE INDEX IF NOT EXISTS idx_label_print_jobs_printer
    ON label_print_jobs(printer_id);

CREATE INDEX IF NOT EXISTS idx_label_print_jobs_completed_at
    ON label_print_jobs(completed_at)
    WHERE completed_at IS NOT NULL;

----------------------------------------------------------------------
-- 2. Track lifecycle events per job
----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS label_print_job_events (
    id BIGSERIAL PRIMARY KEY,
    job_id VARCHAR(100) NOT NULL,
    event_type VARCHAR(50) NOT NULL
        CHECK (event_type IN (
            'CREATED',
            'QUEUED',
            'PRINTING',
            'COMPLETED',
            'FAILED',
            'CANCELED',
            'RETRYING',
            'REQUEUED',
            'EXPIRED'
        )),
    payload JSONB DEFAULT '{}',
    error_message TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_label_print_job_events_job
        FOREIGN KEY (job_id)
        REFERENCES label_print_jobs(job_id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_label_print_job_events_job
    ON label_print_job_events(job_id);

CREATE INDEX IF NOT EXISTS idx_label_print_job_events_type
    ON label_print_job_events(event_type);

----------------------------------------------------------------------
-- 3. Log printer connectivity / status changes
----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS label_printer_event_logs (
    id BIGSERIAL PRIMARY KEY,
    printer_id VARCHAR(100) NOT NULL,
    printer_config_id INTEGER REFERENCES printer_configurations(id) ON DELETE SET NULL,
    event_type VARCHAR(50) NOT NULL
        CHECK (event_type IN (
            'PING_SUCCESS',
            'PING_FAILURE',
            'STATUS_UPDATE',
            'ERROR',
            'MAINTENANCE',
            'RECOVERY'
        )),
    status VARCHAR(50),
    details JSONB DEFAULT '{}',
    message TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_label_printer_event_logs_printer
    ON label_printer_event_logs(printer_id);

CREATE INDEX IF NOT EXISTS idx_label_printer_event_logs_type
    ON label_printer_event_logs(event_type);

----------------------------------------------------------------------
-- 4. Store preview artifacts (optional but useful)
----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS label_template_preview_artifacts (
    id BIGSERIAL PRIMARY KEY,
    template_id INTEGER REFERENCES label_templates(id) ON DELETE CASCADE,
    template_version_id INTEGER REFERENCES label_template_versions(id) ON DELETE SET NULL,
    job_id VARCHAR(100),
    payload JSONB NOT NULL,
    zpl_output TEXT,
    pdf_url TEXT,
    preview_image_url TEXT,
    warnings JSONB DEFAULT '[]',
    generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    generated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_label_template_preview_artifacts_template
    ON label_template_preview_artifacts(template_id);

----------------------------------------------------------------------
-- 5. Comments for documentation
----------------------------------------------------------------------
COMMENT ON TABLE label_print_job_events IS 'Lifecycle events for label print jobs (queued, printing, completed, failed, etc.)';
COMMENT ON COLUMN label_print_job_events.payload IS 'Event-specific data such as retries, printer info, or payload snapshot';

COMMENT ON TABLE label_printer_event_logs IS 'Operational log for printer connectivity, errors, and maintenance events';
COMMENT ON COLUMN label_printer_event_logs.details IS 'JSON payload containing event-specific metadata (latency, error codes, etc.)';

COMMENT ON TABLE label_template_preview_artifacts IS 'Stores payloads and outputs generated during template preview operations';
COMMENT ON COLUMN label_template_preview_artifacts.payload IS 'JSON data provided to preview the template';

COMMIT;

----------------------------------------------------------------------
-- Down migration instructions (manual)
-- To rollback:
--   - DROP TABLE IF EXISTS label_template_preview_artifacts;
--   - DROP TABLE IF EXISTS label_printer_event_logs;
--   - DROP TABLE IF EXISTS label_print_job_events;
--   - ALTER TABLE label_print_jobs DROP COLUMN priority, submitted_by, status_details, last_error, metadata;
--   - DROP INDEXES created in this migration if necessary.
----------------------------------------------------------------------

