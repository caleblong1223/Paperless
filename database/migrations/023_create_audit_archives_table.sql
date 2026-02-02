-- Migration 023: Create audit archive tracking table
-- Stores metadata about encrypted audit/security event archives

CREATE TABLE audit_archives (
    id SERIAL PRIMARY KEY,
    archive_id UUID NOT NULL DEFAULT gen_random_uuid(),
    archive_type VARCHAR(50) NOT NULL,
    file_path TEXT NOT NULL,
    checksum VARCHAR(64) NOT NULL,
    record_count INTEGER NOT NULL,
    range_start TIMESTAMP WITHOUT TIME ZONE,
    range_end TIMESTAMP WITHOUT TIME ZONE,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW(),
    status VARCHAR(20) NOT NULL DEFAULT 'ARCHIVED' CHECK (status IN (
        'ARCHIVED',
        'PURGED',
        'FAILED'
    )),
    metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_audit_archives_type ON audit_archives(archive_type);
CREATE INDEX IF NOT EXISTS idx_audit_archives_created_at ON audit_archives(created_at DESC);

COMMENT ON TABLE audit_archives IS 'Encrypted archives containing audit and security event exports';
COMMENT ON COLUMN audit_archives.archive_type IS 'Source table of archived records (audit_logs, security_events, etc.)';
COMMENT ON COLUMN audit_archives.file_path IS 'Filesystem path to encrypted archive bundle';
COMMENT ON COLUMN audit_archives.checksum IS 'SHA-256 checksum of plaintext payload for integrity';

CREATE OR REPLACE FUNCTION update_audit_archives_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.created_at = COALESCE(NEW.created_at, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_audit_archives_timestamp ON audit_archives;
CREATE TRIGGER trigger_update_audit_archives_timestamp BEFORE INSERT ON audit_archives
    FOR EACH ROW
    EXECUTE FUNCTION update_audit_archives_timestamp();

