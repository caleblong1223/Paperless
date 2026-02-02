-- Migration 045: Add Customer Audit and Soft Delete Functionality
-- Description: Adds soft delete capability and audit logging for customer changes
-- Solar Panel Production Tracking System
-- Created: 2025-01-14

-- Add soft delete columns to customers table
ALTER TABLE customers
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES users(id) ON DELETE SET NULL;

-- Create index for soft delete queries
CREATE INDEX IF NOT EXISTS idx_customers_deleted_at ON customers(deleted_at) WHERE deleted_at IS NOT NULL;

-- Create customer audit table for tracking all changes
CREATE TABLE IF NOT EXISTS customer_audit (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    action VARCHAR(50) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    old_data JSONB,
    new_data JSONB,
    changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    change_reason TEXT
);

-- Create indexes for customer audit table
CREATE INDEX IF NOT EXISTS idx_customer_audit_customer_id ON customer_audit(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_audit_action ON customer_audit(action);
CREATE INDEX IF NOT EXISTS idx_customer_audit_changed_at ON customer_audit(changed_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_audit_changed_by ON customer_audit(changed_by);

-- Create function to automatically log customer changes
CREATE OR REPLACE FUNCTION audit_customer_changes()
RETURNS TRIGGER AS $$
DECLARE
    old_data JSONB := NULL;
    new_data JSONB := NULL;
    action_type VARCHAR(50);
    user_id UUID;
BEGIN
    -- Get current user from session/application context
    -- This would typically be set by the application
    user_id := NULLIF(current_setting('app.current_user_id', TRUE), '')::UUID;

    IF TG_OP = 'INSERT' THEN
        action_type := 'INSERT';
        new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
        action_type := 'UPDATE';
        old_data := to_jsonb(OLD);
        new_data := to_jsonb(NEW);
    ELSIF TG_OP = 'DELETE' THEN
        action_type := 'DELETE';
        old_data := to_jsonb(OLD);
    END IF;

    -- Insert audit record
    INSERT INTO customer_audit (customer_id, action, old_data, new_data, changed_by)
    VALUES (
        COALESCE(NEW.id, OLD.id),
        action_type,
        old_data,
        new_data,
        user_id
    );

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Create audit triggers for customers table
DROP TRIGGER IF EXISTS trigger_customer_audit_insert ON customers;
DROP TRIGGER IF EXISTS trigger_customer_audit_update ON customers;
DROP TRIGGER IF EXISTS trigger_customer_audit_delete ON customers;

CREATE TRIGGER trigger_customer_audit_insert
    AFTER INSERT ON customers
    FOR EACH ROW
    EXECUTE FUNCTION audit_customer_changes();

CREATE TRIGGER trigger_customer_audit_update
    AFTER UPDATE ON customers
    FOR EACH ROW
    WHEN (OLD.* IS DISTINCT FROM NEW.*)
    EXECUTE FUNCTION audit_customer_changes();

CREATE TRIGGER trigger_customer_audit_delete
    AFTER DELETE ON customers
    FOR EACH ROW
    EXECUTE FUNCTION audit_customer_changes();

-- Add comments
COMMENT ON COLUMN customers.deleted_at IS 'Soft delete timestamp - NULL means active, non-NULL means deleted';
COMMENT ON COLUMN customers.deleted_by IS 'User who performed the soft delete';
COMMENT ON TABLE customer_audit IS 'Audit table tracking all customer changes for compliance and historical purposes';
COMMENT ON COLUMN customer_audit.customer_id IS 'Reference to the customer being audited';
COMMENT ON COLUMN customer_audit.action IS 'Type of change: INSERT, UPDATE, or DELETE';
COMMENT ON COLUMN customer_audit.old_data IS 'Previous state of the customer record (JSON)';
COMMENT ON COLUMN customer_audit.new_data IS 'New state of the customer record (JSON)';
COMMENT ON COLUMN customer_audit.changed_by IS 'User who made the change';
COMMENT ON COLUMN customer_audit.change_reason IS 'Optional reason for the change';


