-- Migration 019: Add token_version column to users table
-- Solar Panel Production Tracking System
-- Purpose: Add token versioning for session invalidation on password change
-- Created: 2025-10-15

-- Add token_version column to users table
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS token_version INTEGER DEFAULT 1 NOT NULL;

-- Add check constraint to ensure token_version is positive
ALTER TABLE users 
ADD CONSTRAINT check_token_version_positive 
CHECK (token_version > 0);

-- Create index for token_version lookups (used during JWT validation)
CREATE INDEX IF NOT EXISTS idx_users_token_version ON users(id, token_version);

-- Add comment for documentation
COMMENT ON COLUMN users.token_version IS 'Token version number, incremented on password change to invalidate existing sessions';

-- Update existing users to have token_version = 1
UPDATE users SET token_version = 1 WHERE token_version IS NULL;

