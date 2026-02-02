-- Migration 013: Create Database Triggers and Stored Procedures
-- Solar Panel Production Tracking System
-- Created: 2025-08-20

-- This migration adds comprehensive database triggers and stored procedures
-- to automate business logic and maintain data integrity in the solar panel tracking system.

-- ============================================================================
-- UTILITY FUNCTIONS
-- ============================================================================

-- Function to generate unique barcodes
CREATE OR REPLACE FUNCTION generate_unique_barcode(p_prefix VARCHAR(10) DEFAULT 'PANEL')
RETURNS VARCHAR(50) AS $$
DECLARE
    v_barcode VARCHAR(50);
    v_counter INTEGER := 1;
    v_max_attempts INTEGER := 100;
BEGIN
    LOOP
        -- Generate barcode with prefix, timestamp, and random component
        v_barcode := p_prefix || '_' || 
                     TO_CHAR(CURRENT_TIMESTAMP, 'YYYYMMDD_HH24MISS') || '_' ||
                     LPAD(FLOOR(RANDOM() * 9999)::TEXT, 4, '0');
        
        -- Check if barcode already exists in panels table
        IF NOT EXISTS (SELECT 1 FROM panels WHERE barcode = v_barcode) THEN
            RETURN v_barcode;
        END IF;
        
        v_counter := v_counter + 1;
        IF v_counter > v_max_attempts THEN
            RAISE EXCEPTION 'Unable to generate unique barcode after % attempts', v_max_attempts;
        END IF;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to generate pallet barcode
CREATE OR REPLACE FUNCTION generate_pallet_barcode(p_manufacturing_order_id INTEGER)
RETURNS VARCHAR(50) AS $$
DECLARE
    v_barcode VARCHAR(50);
    v_mo_number VARCHAR(50);
    v_pallet_count INTEGER;
BEGIN
    -- Get manufacturing order number
    SELECT order_number INTO v_mo_number 
    FROM manufacturing_orders 
    WHERE id = p_manufacturing_order_id;
    
    -- Count existing pallets for this manufacturing order
    SELECT COALESCE(COUNT(*), 0) + 1 INTO v_pallet_count
    FROM pallets 
    WHERE mo_id = p_manufacturing_order_id;
    
    -- Generate pallet barcode
    v_barcode := 'PALLET_' || v_mo_number || '_' || LPAD(v_pallet_count::TEXT, 3, '0');
    
    RETURN v_barcode;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to calculate panel efficiency
CREATE OR REPLACE FUNCTION calculate_panel_efficiency(p_wattage_pmax NUMERIC, p_vmp NUMERIC, p_imp NUMERIC)
RETURNS NUMERIC AS $$
DECLARE
    v_efficiency NUMERIC;
BEGIN
    -- Calculate efficiency based on electrical characteristics
    -- Efficiency = (Pmax / (Vmp * Imp)) * 100
    IF p_vmp > 0 AND p_imp > 0 THEN
        v_efficiency := (p_wattage_pmax / (p_vmp * p_imp)) * 100;
    ELSE
        v_efficiency := 0;
    END IF;
    
    RETURN ROUND(v_efficiency, 2);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to validate inspection criteria
CREATE OR REPLACE FUNCTION validate_inspection_criteria(
    p_station_id UUID,
    p_criteria_name VARCHAR(255),
    p_parameter_name VARCHAR(255),
    p_parameter_value TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
    v_criteria RECORD;
    v_is_valid BOOLEAN := true;
    v_numeric_value NUMERIC;
BEGIN
    -- Get criteria configuration
    SELECT * INTO v_criteria
    FROM station_criteria_configurations
    WHERE station_id = p_station_id
      AND criteria_name = p_criteria_name
      AND parameter_name = p_parameter_name
      AND is_active = true
    ORDER BY version DESC
    LIMIT 1;
    
    IF NOT FOUND THEN
        RETURN true; -- No criteria defined, assume valid
    END IF;
    
    -- Check if required
    IF v_criteria.is_required AND (p_parameter_value IS NULL OR p_parameter_value = '') THEN
        RETURN false;
    END IF;
    
    -- Validate numeric ranges if applicable
    IF v_criteria.parameter_type = 'NUMERIC' AND p_parameter_value IS NOT NULL THEN
        BEGIN
            v_numeric_value := p_parameter_value::NUMERIC;
            
            IF v_criteria.min_value IS NOT NULL AND v_numeric_value < v_criteria.min_value THEN
                v_is_valid := false;
            END IF;
            
            IF v_criteria.max_value IS NOT NULL AND v_numeric_value > v_criteria.max_value THEN
                v_is_valid := false;
            END IF;
        EXCEPTION
            WHEN OTHERS THEN
                v_is_valid := false;
        END;
    END IF;
    
    RETURN v_is_valid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- BUSINESS LOGIC FUNCTIONS
-- ============================================================================

-- Function to create a new panel
CREATE OR REPLACE FUNCTION create_panel(
    p_manufacturing_order_id INTEGER,
    p_panel_type panel_type_enum,
    p_frame_type frame_type,
    p_backsheet_type backsheet_type,
    p_created_by UUID,
    p_notes TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_panel_id UUID;
    v_barcode VARCHAR(50);
BEGIN
    -- Generate unique barcode
    v_barcode := generate_unique_barcode('PANEL');
    
    -- Insert panel
    INSERT INTO panels (
        mo_id,
        barcode,
        panel_type,
        frame_type,
        backsheet_type,
        status,
        created_by,
        quality_notes
    ) VALUES (
        p_manufacturing_order_id,
        v_barcode,
        p_panel_type,
        p_frame_type,
        p_backsheet_type,
        'PENDING',
        p_created_by,
        p_notes
    ) RETURNING id INTO v_panel_id;
    
    -- Update manufacturing order panel count
    UPDATE manufacturing_orders 
    SET in_progress_quantity = in_progress_quantity + 1,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_manufacturing_order_id;
    
    RETURN v_panel_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to assign panel to pallet
CREATE OR REPLACE FUNCTION assign_panel_to_pallet(
    p_panel_id UUID,
    p_pallet_id UUID,
    p_position_x INTEGER,
    p_position_y INTEGER,
    p_assigned_by UUID
)
RETURNS BOOLEAN AS $$
DECLARE
    v_pallet_capacity INTEGER;
    v_current_assigned INTEGER;
    v_panel_status VARCHAR(50);
BEGIN
    -- Check if panel exists and is available
    SELECT status INTO v_panel_status
    FROM panels
    WHERE id = p_panel_id;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Panel not found';
    END IF;
    
    IF v_panel_status != 'COMPLETED' THEN
        RAISE EXCEPTION 'Panel must be completed before assignment to pallet';
    END IF;
    
    -- Check pallet capacity
    SELECT max_capacity, current_panel_count 
    INTO v_pallet_capacity, v_current_assigned
    FROM pallets
    WHERE id = p_pallet_id;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pallet not found';
    END IF;
    
    IF v_current_assigned >= v_pallet_capacity THEN
        RAISE EXCEPTION 'Pallet is at full capacity';
    END IF;
    
    -- Check if position is available
    IF EXISTS (
        SELECT 1 FROM pallet_panels 
        WHERE pallet_id = p_pallet_id 
          AND position = p_position_x
    ) THEN
        RAISE EXCEPTION 'Position already occupied';
    END IF;
    
    -- Assign panel to pallet
    INSERT INTO pallet_panels (
        pallet_id,
        panel_id,
        position,
        panel_barcode,
        panel_wattage,
        assigned_by
    ) VALUES (
        p_pallet_id,
        p_panel_id,
        p_position_x,
        (SELECT barcode FROM panels WHERE id = p_panel_id),
        (SELECT wattage_pmax FROM panels WHERE id = p_panel_id),
        p_assigned_by
    );
    
    -- Update pallet assigned count
    UPDATE pallets 
    SET current_panel_count = current_panel_count + 1,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_pallet_id;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to record inspection result
CREATE OR REPLACE FUNCTION record_inspection_result(
    p_panel_id UUID,
    p_station_id UUID,
    p_inspector_id UUID,
    p_result VARCHAR(50),
    p_notes TEXT DEFAULT NULL,
    p_criteria_results JSONB DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_inspection_id UUID;
    v_manufacturing_order_id UUID;
    v_criteria_result RECORD;
    v_criteria_key TEXT;
    v_criteria_value TEXT;
BEGIN
    -- Get manufacturing order ID
    SELECT mo_id INTO v_manufacturing_order_id
    FROM panels
    WHERE id = p_panel_id;
    
    -- Create inspection record
    INSERT INTO inspections (
        panel_id,
        station_id,
        inspector_id,
        overall_result,
        notes,
        criteria_results
    ) VALUES (
        p_panel_id,
        p_station_id,
        p_inspector_id,
        CASE WHEN p_result = 'PASS' THEN TRUE ELSE FALSE END,
        p_notes,
        p_criteria_results
    ) RETURNING id INTO v_inspection_id;
    
    -- Record criteria results if provided
    IF p_criteria_results IS NOT NULL THEN
        FOR v_criteria_key, v_criteria_value IN SELECT * FROM jsonb_each_text(p_criteria_results)
        LOOP
            INSERT INTO inspection_criteria_results (
                inspection_id,
                criteria_name,
                parameter_name,
                parameter_value,
                is_valid
            ) VALUES (
                v_inspection_id,
                v_criteria_key,
                'value',
                v_criteria_value,
                validate_inspection_criteria(p_station_id, v_criteria_key, 'value', v_criteria_value)
            );
        END LOOP;
    END IF;
    
    -- Update panel timestamp
    UPDATE panels 
    SET updated_at = CURRENT_TIMESTAMP
    WHERE id = p_panel_id;
    
    -- Update panel status based on inspection result
    IF p_result = 'FAIL' THEN
        UPDATE panels 
        SET status = 'FAILED',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = p_panel_id;
    ELSIF p_result = 'PASS' AND EXISTS (
        SELECT 1 FROM inspections 
        WHERE panel_id = p_panel_id 
          AND result = 'PASS'
        HAVING COUNT(*) >= (
            SELECT COUNT(*) FROM stations WHERE is_active = true
        )
    ) THEN
        UPDATE panels 
        SET status = 'COMPLETED',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = p_panel_id;
    END IF;
    
    RETURN v_inspection_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to complete manufacturing order
CREATE OR REPLACE FUNCTION complete_manufacturing_order(p_manufacturing_order_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_order RECORD;
    v_completed_panels INTEGER;
    v_total_panels INTEGER;
BEGIN
    -- Get manufacturing order details
    SELECT * INTO v_order
    FROM manufacturing_orders
    WHERE id = p_manufacturing_order_id;
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Manufacturing order not found';
    END IF;
    
    -- Count completed panels
    SELECT COUNT(*) INTO v_completed_panels
    FROM panels
    WHERE mo_id = p_manufacturing_order_id
      AND status = 'COMPLETED';
    
    -- Count total panels
    SELECT COUNT(*) INTO v_total_panels
    FROM panels
    WHERE mo_id = p_manufacturing_order_id;
    
    -- Check if all panels are completed
    IF v_completed_panels < v_total_panels THEN
        RAISE EXCEPTION 'Cannot complete order: % panels still in progress', (v_total_panels - v_completed_panels);
    END IF;
    
    -- Update manufacturing order status
    UPDATE manufacturing_orders
    SET status = 'COMPLETED',
        completed_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_manufacturing_order_id;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- AUDIT TRIGGERS
-- ============================================================================

-- Function to log audit events (trigger version)
CREATE OR REPLACE FUNCTION log_audit_event_trigger()
RETURNS TRIGGER AS $$
DECLARE
    v_user_id UUID;
    v_event_type audit_event_type;
    v_event_category audit_event_category;
    v_action audit_action;
    v_description TEXT;
    v_old_values JSONB;
    v_new_values JSONB;
BEGIN
    -- Get current user ID (you may need to implement session management)
    v_user_id := COALESCE(current_setting('app.current_user_id', true)::UUID, NULL);
    
    -- Determine event type based on TG_OP and table
    CASE TG_OP
        WHEN 'INSERT' THEN
            v_action := 'CREATE';
            -- Map to appropriate enum values based on table
            CASE TG_TABLE_NAME
                WHEN 'panels' THEN v_event_type := 'PANEL_CREATED'::audit_event_type;
                WHEN 'manufacturing_orders' THEN v_event_type := 'MO_CREATED'::audit_event_type;
                WHEN 'pallets' THEN v_event_type := 'PALLET_CREATED'::audit_event_type;
                WHEN 'users' THEN v_event_type := 'USER_REGISTRATION'::audit_event_type;
                ELSE v_event_type := 'SYSTEM_STARTUP'::audit_event_type; -- Generic fallback
            END CASE;
            v_description := 'New ' || TG_TABLE_NAME || ' record created';
            v_new_values := to_jsonb(NEW);
        WHEN 'UPDATE' THEN
            v_action := 'UPDATE';
            -- Map to appropriate enum values based on table
            CASE TG_TABLE_NAME
                WHEN 'panels' THEN v_event_type := 'PANEL_UPDATED'::audit_event_type;
                WHEN 'manufacturing_orders' THEN v_event_type := 'MO_UPDATED'::audit_event_type;
                WHEN 'pallets' THEN v_event_type := 'PALLET_ASSIGNED'::audit_event_type;
                WHEN 'users' THEN v_event_type := 'USER_LOGIN'::audit_event_type; -- Generic user update
                ELSE v_event_type := 'CONFIGURATION_CHANGE'::audit_event_type; -- Generic fallback
            END CASE;
            v_description := TG_TABLE_NAME || ' record updated';
            v_old_values := to_jsonb(OLD);
            v_new_values := to_jsonb(NEW);
        WHEN 'DELETE' THEN
            v_action := 'DELETE';
            -- Map to appropriate enum values based on table
            CASE TG_TABLE_NAME
                WHEN 'panels' THEN v_event_type := 'PANEL_DELETED'::audit_event_type;
                WHEN 'manufacturing_orders' THEN v_event_type := 'MO_CANCELLED'::audit_event_type;
                WHEN 'users' THEN v_event_type := 'USER_LOGOUT'::audit_event_type; -- Generic user deletion
                ELSE v_event_type := 'SYSTEM_SHUTDOWN'::audit_event_type; -- Generic fallback
            END CASE;
            v_description := TG_TABLE_NAME || ' record deleted';
            v_old_values := to_jsonb(OLD);
    END CASE;
    
    -- Determine event category based on table
    CASE TG_TABLE_NAME
        WHEN 'panels' THEN v_event_category := 'DATA_MODIFICATION'::audit_event_category;
        WHEN 'manufacturing_orders' THEN v_event_category := 'BUSINESS_LOGIC'::audit_event_category;
        WHEN 'pallets' THEN v_event_category := 'DATA_MODIFICATION'::audit_event_category;
        WHEN 'inspections' THEN v_event_category := 'BUSINESS_LOGIC'::audit_event_category;
        WHEN 'users' THEN v_event_category := 'AUTHENTICATION'::audit_event_category;
        WHEN 'stations' THEN v_event_category := 'SYSTEM'::audit_event_category;
        ELSE v_event_category := 'SYSTEM'::audit_event_category;
    END CASE;
    
    -- Insert audit log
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
        is_successful
    ) VALUES (
        v_event_type,
        v_event_category,
        v_user_id,
        TG_TABLE_NAME,
        CASE 
            WHEN TG_TABLE_NAME IN ('manufacturing_orders', 'stations', 'pallets', 'pallet_panels', 'security_events', 'encryption_metadata', 'mo_alerts') THEN NULL::UUID
            WHEN COALESCE(NEW.id, OLD.id) IS NULL THEN NULL::UUID
            ELSE COALESCE(NEW.id, OLD.id)::UUID
        END,
        v_action,
        v_description,
        v_old_values,
        v_new_values,
        'INFO'::audit_severity_level,
        true
    );
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- DATA VALIDATION TRIGGERS
-- ============================================================================

-- Function to validate panel data
CREATE OR REPLACE FUNCTION validate_panel_data()
RETURNS TRIGGER AS $$
BEGIN
    -- Validate electrical measurements if provided
    IF NEW.wattage_pmax IS NOT NULL AND NEW.wattage_pmax <= 0 THEN
        RAISE EXCEPTION 'Panel power output must be positive';
    END IF;
    
    IF NEW.vmp IS NOT NULL AND NEW.vmp <= 0 THEN
        RAISE EXCEPTION 'Panel Vmp must be positive';
    END IF;
    
    IF NEW.imp IS NOT NULL AND NEW.imp <= 0 THEN
        RAISE EXCEPTION 'Panel Imp must be positive';
    END IF;
    
    -- Validate barcode format
    IF NEW.barcode !~ '^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid barcode format';
    END IF;
    
    -- Validate rework count
    IF NEW.rework_count < 0 THEN
        RAISE EXCEPTION 'Rework count cannot be negative';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to validate manufacturing order data
CREATE OR REPLACE FUNCTION validate_manufacturing_order_data()
RETURNS TRIGGER AS $$
BEGIN
    -- Validate quantity
    IF NEW.target_quantity <= 0 THEN
        RAISE EXCEPTION 'Manufacturing order target quantity must be positive';
    END IF;
    
    -- Validate dates
    IF NEW.started_at IS NOT NULL AND NEW.completed_at IS NOT NULL AND NEW.started_at >= NEW.completed_at THEN
        RAISE EXCEPTION 'Start date must be before completion date';
    END IF;
    
    -- Validate priority
    IF NEW.priority < 0 THEN
        RAISE EXCEPTION 'Priority must be non-negative';
    END IF;
    
    -- Validate status transitions
    IF TG_OP = 'UPDATE' THEN
        IF OLD.status = 'COMPLETED' AND NEW.status != 'COMPLETED' THEN
            RAISE EXCEPTION 'Cannot change status of completed order';
        END IF;
        
        IF OLD.status = 'CANCELLED' AND NEW.status != 'CANCELLED' THEN
            RAISE EXCEPTION 'Cannot change status of cancelled order';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to validate inspection data
CREATE OR REPLACE FUNCTION validate_inspection_data()
RETURNS TRIGGER AS $$
BEGIN
    -- Validate overall result
    IF NEW.overall_result IS NULL THEN
        RAISE EXCEPTION 'Inspection result must be specified';
    END IF;
    
    -- Validate inspection completion date
    IF NEW.inspection_completed_at > CURRENT_TIMESTAMP THEN
        RAISE EXCEPTION 'Inspection completion date cannot be in the future';
    END IF;
    
    -- Check if panel exists and is active
    IF NOT EXISTS (
        SELECT 1 FROM panels 
        WHERE id = NEW.panel_id 
          AND status IN ('IN_PROGRESS', 'COMPLETED')
    ) THEN
        RAISE EXCEPTION 'Panel not found or not available for inspection';
    END IF;
    
    -- Check if station exists and is active
    IF NOT EXISTS (
        SELECT 1 FROM stations 
        WHERE id = NEW.station_id 
          AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Station not found or not active';
    END IF;
    
    -- Check if inspector exists and is active
    IF NOT EXISTS (
        SELECT 1 FROM users 
        WHERE id = NEW.inspector_id 
          AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Inspector not found or not active';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- AUTOMATIC UPDATE TRIGGERS
-- ============================================================================

-- Function to update timestamps
CREATE OR REPLACE FUNCTION update_timestamps()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update manufacturing order statistics
CREATE OR REPLACE FUNCTION update_manufacturing_order_stats()
RETURNS TRIGGER AS $$
BEGIN
    -- Update panel counts when panel status changes
    IF TG_OP = 'UPDATE' AND OLD.status != NEW.status THEN
        UPDATE manufacturing_orders
        SET 
            completed_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'COMPLETED'
            ),
            failed_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'FAILED'
            ),
            in_progress_quantity = (
                SELECT COUNT(*) FROM panels 
                WHERE mo_id = NEW.mo_id 
                  AND status = 'IN_PROGRESS'
            ),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.mo_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update pallet statistics
CREATE OR REPLACE FUNCTION update_pallet_stats()
RETURNS TRIGGER AS $$
BEGIN
    -- Update pallet assigned count when assignments change
    IF TG_OP = 'INSERT' THEN
        UPDATE pallets
        SET current_panel_count = current_panel_count + 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.pallet_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE pallets
        SET current_panel_count = current_panel_count - 1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = OLD.pallet_id;
    END IF;
    
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- TRIGGER DEFINITIONS
-- ============================================================================

-- Audit triggers for all main tables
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

-- Data validation triggers
DROP TRIGGER IF EXISTS trigger_validate_panel_data ON panels;
CREATE TRIGGER trigger_validate_panel_data
    BEFORE INSERT OR UPDATE ON panels
    FOR EACH ROW EXECUTE FUNCTION validate_panel_data();

DROP TRIGGER IF EXISTS trigger_validate_manufacturing_order_data ON manufacturing_orders;
CREATE TRIGGER trigger_validate_manufacturing_order_data
    BEFORE INSERT OR UPDATE ON manufacturing_orders
    FOR EACH ROW EXECUTE FUNCTION validate_manufacturing_order_data();

DROP TRIGGER IF EXISTS trigger_validate_inspection_data ON inspections;
CREATE TRIGGER trigger_validate_inspection_data
    BEFORE INSERT OR UPDATE ON inspections
    FOR EACH ROW EXECUTE FUNCTION validate_inspection_data();

-- Automatic update triggers
DROP TRIGGER IF EXISTS trigger_update_panels_timestamps ON panels;
CREATE TRIGGER trigger_update_panels_timestamps
    BEFORE UPDATE ON panels
    FOR EACH ROW EXECUTE FUNCTION update_timestamps();

DROP TRIGGER IF EXISTS trigger_update_manufacturing_orders_timestamps ON manufacturing_orders;
CREATE TRIGGER trigger_update_manufacturing_orders_timestamps
    BEFORE UPDATE ON manufacturing_orders
    FOR EACH ROW EXECUTE FUNCTION update_timestamps();

DROP TRIGGER IF EXISTS trigger_update_pallets_timestamps ON pallets;
CREATE TRIGGER trigger_update_pallets_timestamps
    BEFORE UPDATE ON pallets
    FOR EACH ROW EXECUTE FUNCTION update_timestamps();

DROP TRIGGER IF EXISTS trigger_update_inspections_timestamps ON inspections;
CREATE TRIGGER trigger_update_inspections_timestamps
    BEFORE UPDATE ON inspections
    FOR EACH ROW EXECUTE FUNCTION update_timestamps();

DROP TRIGGER IF EXISTS trigger_update_users_timestamps ON users;
CREATE TRIGGER trigger_update_users_timestamps
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_timestamps();

DROP TRIGGER IF EXISTS trigger_update_stations_timestamps ON stations;
CREATE TRIGGER trigger_update_stations_timestamps
    BEFORE UPDATE ON stations
    FOR EACH ROW EXECUTE FUNCTION update_timestamps();

-- Statistics update triggers
DROP TRIGGER IF EXISTS trigger_update_manufacturing_order_stats ON panels;
CREATE TRIGGER trigger_update_manufacturing_order_stats
    AFTER INSERT OR UPDATE OR DELETE ON panels
    FOR EACH ROW EXECUTE FUNCTION update_manufacturing_order_stats();

DROP TRIGGER IF EXISTS trigger_update_pallet_stats ON pallet_panels;
CREATE TRIGGER trigger_update_pallet_stats
    AFTER INSERT OR DELETE ON pallet_panels
    FOR EACH ROW EXECUTE FUNCTION update_pallet_stats();

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

-- Grant permissions on functions

-- Grant permissions (conditional - only if role exists)
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'solar_panel_user') THEN
        GRANT EXECUTE ON FUNCTION generate_unique_barcode(VARCHAR) TO solar_panel_user;
        GRANT EXECUTE ON FUNCTION generate_pallet_barcode(INTEGER) TO solar_panel_user;
        GRANT EXECUTE ON FUNCTION calculate_panel_efficiency(NUMERIC, NUMERIC, NUMERIC) TO solar_panel_user;
        GRANT EXECUTE ON FUNCTION validate_inspection_criteria(UUID, VARCHAR, VARCHAR, TEXT) TO solar_panel_user;
        GRANT EXECUTE ON FUNCTION create_panel(INTEGER, panel_type_enum, frame_type, backsheet_type, UUID, TEXT) TO solar_panel_user;
        GRANT EXECUTE ON FUNCTION assign_panel_to_pallet(UUID, UUID, INTEGER, INTEGER, UUID) TO solar_panel_user;
        GRANT EXECUTE ON FUNCTION record_inspection_result(UUID, UUID, UUID, VARCHAR, TEXT, JSONB) TO solar_panel_user;
        GRANT EXECUTE ON FUNCTION complete_manufacturing_order(UUID) TO solar_panel_user;
    END IF;
END
$$;










-- ============================================================================
-- MIGRATION NOTES
-- ============================================================================

-- This migration adds comprehensive database triggers and stored procedures:
-- - Utility functions for barcode generation and calculations
-- - Business logic functions for panel creation, assignment, and inspection
-- - Audit triggers to log all data changes
-- - Data validation triggers to ensure data integrity
-- - Automatic update triggers for timestamps and statistics
-- - Comprehensive error handling and business rule enforcement

-- ============================================================================
-- ROLLBACK INSTRUCTIONS
-- ============================================================================

/*
-- To rollback this migration:

-- Drop triggers
DROP TRIGGER IF EXISTS trigger_update_pallet_stats ON pallet_panels;
DROP TRIGGER IF EXISTS trigger_update_manufacturing_order_stats ON panels;
DROP TRIGGER IF EXISTS trigger_update_stations_timestamps ON stations;
DROP TRIGGER IF EXISTS trigger_update_users_timestamps ON users;
DROP TRIGGER IF EXISTS trigger_update_inspections_timestamps ON inspections;
DROP TRIGGER IF EXISTS trigger_update_pallets_timestamps ON pallets;
DROP TRIGGER IF EXISTS trigger_update_manufacturing_orders_timestamps ON manufacturing_orders;
DROP TRIGGER IF EXISTS trigger_update_panels_timestamps ON panels;
DROP TRIGGER IF EXISTS trigger_validate_inspection_data ON inspections;
DROP TRIGGER IF EXISTS trigger_validate_manufacturing_order_data ON manufacturing_orders;
DROP TRIGGER IF EXISTS trigger_validate_panel_data ON panels;
DROP TRIGGER IF EXISTS trigger_audit_stations ON stations;
DROP TRIGGER IF EXISTS trigger_audit_users ON users;
DROP TRIGGER IF EXISTS trigger_audit_inspections ON inspections;
DROP TRIGGER IF EXISTS trigger_audit_pallets ON pallets;
DROP TRIGGER IF EXISTS trigger_audit_manufacturing_orders ON manufacturing_orders;
DROP TRIGGER IF EXISTS trigger_audit_panels ON panels;

-- Drop functions
DROP FUNCTION IF EXISTS update_pallet_stats();
DROP FUNCTION IF EXISTS update_manufacturing_order_stats();
DROP FUNCTION IF EXISTS update_timestamps();
DROP FUNCTION IF EXISTS validate_inspection_data();
DROP FUNCTION IF EXISTS validate_manufacturing_order_data();
DROP FUNCTION IF EXISTS validate_panel_data();
DROP FUNCTION IF EXISTS log_audit_event_trigger();
DROP FUNCTION IF EXISTS complete_manufacturing_order(UUID);
DROP FUNCTION IF EXISTS record_inspection_result(UUID, UUID, UUID, VARCHAR, TEXT, JSONB);
DROP FUNCTION IF EXISTS assign_panel_to_pallet(UUID, UUID, INTEGER, INTEGER, UUID);
DROP FUNCTION IF EXISTS create_panel(INTEGER, panel_type_enum, frame_type, backsheet_type, UUID, TEXT);
DROP FUNCTION IF EXISTS validate_inspection_criteria(UUID, VARCHAR, VARCHAR, TEXT);
DROP FUNCTION IF EXISTS calculate_panel_efficiency(NUMERIC, NUMERIC, NUMERIC);
DROP FUNCTION IF EXISTS generate_pallet_barcode(INTEGER);
DROP FUNCTION IF EXISTS generate_unique_barcode(VARCHAR);
*/
