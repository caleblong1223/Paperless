-- Migration 020: Fix Audit Trigger Enum Type Casting
-- Solar Panel Production Tracking System
-- Created: 2025-10-09
-- Purpose: Fix enum type casting issue in log_audit_event_trigger() function

-- Drop and recreate the trigger function with proper enum casting
DROP FUNCTION IF EXISTS log_audit_event_trigger() CASCADE;

-- Recreate with proper type casting
CREATE OR REPLACE FUNCTION log_audit_event_trigger()
RETURNS TRIGGER AS $$
DECLARE
    v_user_id UUID;
    v_event_type TEXT; -- Use TEXT temporarily
    v_event_category TEXT; -- Use TEXT temporarily
    v_action TEXT; -- Use TEXT temporarily
    v_description TEXT;
    v_old_values JSONB;
    v_new_values JSONB;
    v_target_id UUID; -- Safe target_id for UUID tables only
BEGIN
    -- Get current user ID (you may need to implement session management)
    v_user_id := COALESCE(current_setting('app.current_user_id', true)::UUID, NULL);
    
    -- Determine event type based on TG_OP and table
    CASE TG_OP
        WHEN 'INSERT' THEN
            v_action := 'CREATE';
            -- Map to appropriate enum values based on table
            CASE TG_TABLE_NAME
                WHEN 'panels' THEN v_event_type := 'PANEL_CREATED';
                WHEN 'manufacturing_orders' THEN v_event_type := 'MO_CREATED';
                WHEN 'pallets' THEN v_event_type := 'PALLET_CREATED';
                WHEN 'users' THEN v_event_type := 'USER_REGISTRATION';
                ELSE v_event_type := 'SYSTEM_STARTUP'; -- Generic fallback
            END CASE;
            v_description := 'New ' || TG_TABLE_NAME || ' record created';
            v_new_values := to_jsonb(NEW);
        WHEN 'UPDATE' THEN
            v_action := 'UPDATE';
            -- Map to appropriate enum values based on table
            CASE TG_TABLE_NAME
                WHEN 'panels' THEN v_event_type := 'PANEL_UPDATED';
                WHEN 'manufacturing_orders' THEN v_event_type := 'MO_UPDATED';
                WHEN 'pallets' THEN v_event_type := 'PALLET_ASSIGNED';
                WHEN 'users' THEN v_event_type := 'USER_LOGIN'; -- Generic user update
                ELSE v_event_type := 'CONFIGURATION_CHANGE'; -- Generic fallback
            END CASE;
            v_description := TG_TABLE_NAME || ' record updated';
            v_old_values := to_jsonb(OLD);
            v_new_values := to_jsonb(NEW);
        WHEN 'DELETE' THEN
            v_action := 'DELETE';
            -- Map to appropriate enum values based on table
            CASE TG_TABLE_NAME
                WHEN 'panels' THEN v_event_type := 'PANEL_DELETED';
                WHEN 'manufacturing_orders' THEN v_event_type := 'MO_CANCELLED';
                WHEN 'users' THEN v_event_type := 'USER_LOGOUT'; -- Generic user deletion
                ELSE v_event_type := 'SYSTEM_SHUTDOWN'; -- Generic fallback
            END CASE;
            v_description := TG_TABLE_NAME || ' record deleted';
            v_old_values := to_jsonb(OLD);
    END CASE;
    
    -- Determine event category based on table
    CASE TG_TABLE_NAME
        WHEN 'panels' THEN v_event_category := 'DATA_MODIFICATION';
        WHEN 'manufacturing_orders' THEN v_event_category := 'BUSINESS_LOGIC';
        WHEN 'pallets' THEN v_event_category := 'DATA_MODIFICATION';
        WHEN 'inspections' THEN v_event_category := 'BUSINESS_LOGIC';
        WHEN 'users' THEN v_event_category := 'AUTHENTICATION';
        WHEN 'stations' THEN v_event_category := 'SYSTEM';
        ELSE v_event_category := 'SYSTEM';
    END CASE;
    
    -- Safely determine target_id (only for UUID tables)
    IF TG_TABLE_NAME NOT IN ('manufacturing_orders', 'stations', 'pallets', 'pallet_panels', 'security_events', 'encryption_metadata', 'mo_alerts', 'rework_queue', 'rework_actions', 'panel_process_cycles') THEN
        BEGIN
            v_target_id := COALESCE(NEW.id, OLD.id)::UUID;
        EXCEPTION WHEN OTHERS THEN
            v_target_id := NULL;
        END;
    ELSE
        v_target_id := NULL;
    END IF;

    -- Insert audit log with explicit type casting
    INSERT INTO audit_logs (
        event_type,
        event_category,
        user_id,
        target_table,
        target_id,
        action,
        description,
        old_values,
        new_values,
        severity_level,
        is_successful,
        metadata
    ) VALUES (
        v_event_type::audit_event_type,          -- ✨ EXPLICIT CAST
        v_event_category::audit_event_category,  -- ✨ EXPLICIT CAST
        v_user_id,
        TG_TABLE_NAME,
        v_target_id,                              -- Pre-computed safe value
        v_action::audit_action,                   -- ✨ EXPLICIT CAST
        v_description,
        v_old_values,
        v_new_values,
        'INFO'::audit_severity_level,
        true,
        -- Store integer IDs in metadata for non-UUID tables
        CASE 
            WHEN TG_TABLE_NAME IN ('manufacturing_orders', 'stations', 'pallets', 'rework_queue', 'rework_actions', 'panel_process_cycles') 
            THEN jsonb_build_object('table_id', COALESCE(NEW.id, OLD.id))
            ELSE NULL
        END
    );
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Recreate the triggers on all tables
DROP TRIGGER IF EXISTS trigger_audit_panels ON panels;
CREATE TRIGGER trigger_audit_panels
    AFTER INSERT OR UPDATE OR DELETE ON panels
    FOR EACH ROW EXECUTE FUNCTION log_audit_event_trigger();

DROP TRIGGER IF EXISTS trigger_audit_manufacturing_orders ON manufacturing_orders;
CREATE TRIGGER trigger_audit_manufacturing_orders
    AFTER INSERT OR UPDATE OR DELETE ON manufacturing_orders
    FOR EACH ROW EXECUTE FUNCTION log_audit_event_trigger();

DROP TRIGGER IF EXISTS trigger_audit_pallets ON pallets;
CREATE TRIGGER trigger_audit_pallets
    AFTER INSERT OR UPDATE OR DELETE ON pallets
    FOR EACH ROW EXECUTE FUNCTION log_audit_event_trigger();

DROP TRIGGER IF EXISTS trigger_audit_inspections ON inspections;
CREATE TRIGGER trigger_audit_inspections
    AFTER INSERT OR UPDATE OR DELETE ON inspections
    FOR EACH ROW EXECUTE FUNCTION log_audit_event_trigger();

DROP TRIGGER IF EXISTS trigger_audit_users ON users;
CREATE TRIGGER trigger_audit_users
    AFTER INSERT OR UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION log_audit_event_trigger();

DROP TRIGGER IF EXISTS trigger_audit_stations ON stations;
CREATE TRIGGER trigger_audit_stations
    AFTER INSERT OR UPDATE OR DELETE ON stations
    FOR EACH ROW EXECUTE FUNCTION log_audit_event_trigger();

-- Migration complete
COMMENT ON FUNCTION log_audit_event_trigger() IS 'Fixed enum type casting in INSERT statement - Migration 020';

