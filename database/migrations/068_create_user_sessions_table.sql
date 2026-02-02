-- Migration 018: Create User Sessions Table
-- Solar Panel Production Tracking System
-- Created: 2025-10-06

-- Create user_sessions table for session management
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id VARCHAR(255) NOT NULL UNIQUE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    username VARCHAR(50) NOT NULL,
    role user_role_type NOT NULL,
    ip_address INET,
    user_agent TEXT,
    access_token TEXT,
    refresh_token TEXT,
    is_active BOOLEAN DEFAULT true,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_activity TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_sessions_session_id ON user_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_active ON user_sessions(is_active);
CREATE INDEX IF NOT EXISTS idx_user_sessions_expires_at ON user_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_user_sessions_last_activity ON user_sessions(last_activity);

-- Create composite index for active sessions by user
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active ON user_sessions(user_id, is_active) WHERE is_active = true;

-- Add constraints
ALTER TABLE user_sessions ADD CONSTRAINT check_session_id_length 
    CHECK (char_length(session_id) >= 10);

ALTER TABLE user_sessions ADD CONSTRAINT check_expires_at_future 
    CHECK (expires_at > created_at);

-- Add comments
COMMENT ON TABLE user_sessions IS 'User session management for authentication and security';
COMMENT ON COLUMN user_sessions.session_id IS 'Unique session identifier';
COMMENT ON COLUMN user_sessions.user_id IS 'Reference to the user who owns this session';
COMMENT ON COLUMN user_sessions.username IS 'Username for quick reference (denormalized)';
COMMENT ON COLUMN user_sessions.role IS 'User role for quick reference (denormalized)';
COMMENT ON COLUMN user_sessions.ip_address IS 'IP address of the client';
COMMENT ON COLUMN user_sessions.user_agent IS 'User agent string from the client';
COMMENT ON COLUMN user_sessions.is_active IS 'Whether the session is currently active';
COMMENT ON COLUMN user_sessions.expires_at IS 'When the session expires';
COMMENT ON COLUMN user_sessions.access_token IS 'JWT access token for this session';
COMMENT ON COLUMN user_sessions.refresh_token IS 'JWT refresh token for this session';

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_sessions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_user_sessions_updated_at ON user_sessions;
CREATE TRIGGER trigger_user_sessions_updated_at BEFORE UPDATE ON user_sessions
    FOR EACH ROW
    EXECUTE FUNCTION update_user_sessions_updated_at();

-- Create trigger for audit logging
CREATE OR REPLACE FUNCTION audit_user_sessions()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_logs (
            target_table, 
            target_id, 
            action, 
            old_values, 
            new_values, 
            user_id, 
            ip_address, 
            user_agent,
            event_type,
            event_category,
            event_timestamp
        ) VALUES (
            'user_sessions',
            NEW.id,
            'CREATE',
            NULL,
            row_to_json(NEW),
            NEW.user_id,
            NEW.ip_address,
            NEW.user_agent,
            'USER_LOGIN',
            'AUTHENTICATION',
            CURRENT_TIMESTAMP
        );
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_logs (
            target_table, 
            target_id, 
            action, 
            old_values, 
            new_values, 
            user_id, 
            ip_address, 
            user_agent,
            event_type,
            event_category,
            event_timestamp
        ) VALUES (
            'user_sessions',
            NEW.id,
            'UPDATE',
            row_to_json(OLD),
            row_to_json(NEW),
            NEW.user_id,
            NEW.ip_address,
            NEW.user_agent,
            'USER_LOGIN',
            'AUTHENTICATION',
            CURRENT_TIMESTAMP
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO audit_logs (
            target_table, 
            target_id, 
            action, 
            old_values, 
            new_values, 
            user_id, 
            ip_address, 
            user_agent,
            event_type,
            event_category,
            event_timestamp
        ) VALUES (
            'user_sessions',
            OLD.id,
            'DELETE',
            row_to_json(OLD),
            NULL,
            OLD.user_id,
            OLD.ip_address,
            OLD.user_agent,
            'USER_LOGOUT',
            'AUTHENTICATION',
            CURRENT_TIMESTAMP
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_audit_user_sessions
    AFTER INSERT OR UPDATE OR DELETE ON user_sessions
    FOR EACH ROW
    EXECUTE FUNCTION audit_user_sessions();

-- Grant permissions (conditional - only if role exists)
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'solar_panel_user') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON user_sessions TO solar_panel_user;
    END IF;
END
$$;

-- Migration notes
-- This migration creates the user_sessions table required for:
-- - Session management and tracking
-- - Security monitoring and audit trails
-- - User activity tracking
-- - Session expiration handling
-- - Multi-device session management
