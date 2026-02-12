-- Migration 086: Add locked_until column to users table
-- Description: Add the missing locked_until timestamp column to support account lockout functionality
-- Created: 2025-02-05
-- Author: System Fix

-- Add locked_until column to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP WITH TIME ZONE;

-- Add index for performance on lockout queries
CREATE INDEX IF NOT EXISTS idx_users_locked_until ON users(locked_until) WHERE locked_until IS NOT NULL;

-- Add comment for documentation
COMMENT ON COLUMN users.locked_until IS 'Timestamp until which the user account is locked due to failed login attempts';

-- Update existing users to have null locked_until (unlocked state)
-- This is redundant since the column defaults to NULL, but explicit for clarity
UPDATE users SET locked_until = NULL WHERE locked_until IS NULL;