-- Migration 056: Add invalidation fields to user_sessions table
-- Description: Adds invalidated_at and invalidation_reason columns to support session invalidation tracking
-- Created: 2026-01-28
-- Author: System

-- Add invalidated_at column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'user_sessions' 
        AND column_name = 'invalidated_at'
    ) THEN
        ALTER TABLE user_sessions 
        ADD COLUMN invalidated_at TIMESTAMP WITH TIME ZONE NULL;
        
        COMMENT ON COLUMN user_sessions.invalidated_at IS 'Timestamp when the session was invalidated';
    END IF;
END $$;

-- Add invalidation_reason column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'user_sessions' 
        AND column_name = 'invalidation_reason'
    ) THEN
        ALTER TABLE user_sessions 
        ADD COLUMN invalidation_reason VARCHAR(100) NULL;
        
        COMMENT ON COLUMN user_sessions.invalidation_reason IS 'Reason for session invalidation';
        
        -- Add constraint for valid invalidation reasons
        ALTER TABLE user_sessions 
        ADD CONSTRAINT chk_user_sessions_invalidation_reason_valid 
        CHECK (invalidation_reason IS NULL OR invalidation_reason IN (
            'manual_logout', 
            'password_change', 
            'account_locked', 
            'session_limit_exceeded',
            'expired',
            'token_mismatch',
            'admin_force_logout',
            'security_violation'
        ));
    END IF;
END $$;

-- Migration notes
-- This migration adds support for tracking when and why sessions are invalidated
-- Required for proper session cleanup and audit logging

