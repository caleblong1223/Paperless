-- Migration 022: Create encryption key management tables
-- Adds secure storage for wrapped encryption keys per device/station

CREATE TABLE encryption_keys (
    id SERIAL PRIMARY KEY,
    device_id VARCHAR(100) NOT NULL,
    key_id UUID NOT NULL DEFAULT gen_random_uuid(),
    wrapped_key BYTEA NOT NULL,
    wrapping_method VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN (
        'ACTIVE',
        'ROTATED',
        'REVOKED',
        'EXPIRED'
    )),
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITHOUT TIME ZONE,
    rotated_at TIMESTAMP WITHOUT TIME ZONE,
    metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_encryption_keys_device_id ON encryption_keys(device_id);
CREATE INDEX IF NOT EXISTS idx_encryption_keys_status ON encryption_keys(status);
CREATE INDEX IF NOT EXISTS idx_encryption_keys_expires_at ON encryption_keys(expires_at);

CREATE OR REPLACE FUNCTION update_encryption_keys_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_encryption_keys_timestamp ON encryption_keys;
CREATE TRIGGER trigger_update_encryption_keys_timestamp BEFORE UPDATE ON encryption_keys
    FOR EACH ROW
    EXECUTE FUNCTION update_encryption_keys_timestamp();

