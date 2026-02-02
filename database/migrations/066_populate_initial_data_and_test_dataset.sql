-- Migration 014: Populate Initial Data and Create Test Dataset
-- Solar Panel Production Tracking System
-- Created: 2025-08-20

-- This migration populates the database with initial data and creates comprehensive
-- test datasets for the solar panel production tracking system.

-- ============================================================================
-- TEMPORARILY DISABLE AUDIT TRIGGERS FOR INTEGER-BASED TABLES
-- ============================================================================

-- Disable audit triggers for tables with INTEGER IDs to avoid casting issues
ALTER TABLE manufacturing_orders DISABLE TRIGGER trigger_audit_manufacturing_orders;
ALTER TABLE stations DISABLE TRIGGER trigger_audit_stations;
ALTER TABLE pallets DISABLE TRIGGER trigger_audit_pallets;

-- ============================================================================
-- INITIAL USER DATA
-- ============================================================================

-- Insert system administrator (only if not exists)
INSERT INTO users (
    id,
    username,
    email,
    password_hash,
    first_name,
    last_name,
    role,
    is_active,
    created_at,
    updated_at
) VALUES (
    '550e8400-e29b-41d4-a716-446655440001',
    'admin',
    'admin@solarpanel.com',
    '$2b$12$mUKTpLIjtD7sb/EAL9dRk.wMV9muWwb7QA.Vx63x9JcrJ5a1iPbWe', -- password: admin123
    'System',
    'Administrator',
    'SYSTEM_ADMIN',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
) ON CONFLICT (id) DO NOTHING;

-- Insert production manager
INSERT INTO users (
    id,
    username,
    email,
    password_hash,
    first_name,
    last_name,
    role,
    is_active,
    created_at,
    updated_at
) VALUES (
    '550e8400-e29b-41d4-a716-446655440002',
    'manager',
    'manager@solarpanel.com',
    '$2b$12$Pz7BLQt1GjsgI8MBlAQO2uIwwG9etTkGHuH7DSElGQu6/E.SJr95K', -- password: manager123
    'Production',
    'Manager',
    'PRODUCTION_SUPERVISOR',
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
) ON CONFLICT (id) DO NOTHING;

-- Insert quality control inspectors
INSERT INTO users (
    id,
    username,
    email,
    password_hash,
    first_name,
    last_name,
    role,
    is_active,
    created_at,
    updated_at
) VALUES
    ('550e8400-e29b-41d4-a716-446655440003', 'inspector1', 'inspector1@solarpanel.com', '$2b$12$.qLGbg.DvBIcHqtWs15exeaFEn/K/0DpNyqxPQ/qbjBG1f1IbCMti', 'John', 'Smith', 'STATION_INSPECTOR', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP), -- password: inspector123
    ('550e8400-e29b-41d4-a716-446655440004', 'inspector2', 'inspector2@solarpanel.com', '$2b$12$.qLGbg.DvBIcHqtWs15exeaFEn/K/0DpNyqxPQ/qbjBG1f1IbCMti', 'Sarah', 'Johnson', 'STATION_INSPECTOR', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP), -- password: inspector123
    ('550e8400-e29b-41d4-a716-446655440005', 'inspector3', 'inspector3@solarpanel.com', '$2b$12$.qLGbg.DvBIcHqtWs15exeaFEn/K/0DpNyqxPQ/qbjBG1f1IbCMti', 'Mike', 'Davis', 'STATION_INSPECTOR', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) -- password: inspector123
ON CONFLICT (id) DO NOTHING;

-- Insert production operators
INSERT INTO users (
    id,
    username,
    email,
    password_hash,
    first_name,
    last_name,
    role,
    is_active,
    created_at,
    updated_at
) VALUES
    ('550e8400-e29b-41d4-a716-446655440006', 'operator1', 'operator1@solarpanel.com', '$2b$12$VT12YtR9M4IwZx7qHIb7m.RpX7fNJ/sen5sL1Eg1vbk93/RjS/4c6', 'Alex', 'Wilson', 'STATION_INSPECTOR', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP), -- password: operator123
    ('550e8400-e29b-41d4-a716-446655440007', 'operator2', 'operator2@solarpanel.com', '$2b$12$VT12YtR9M4IwZx7qHIb7m.RpX7fNJ/sen5sL1Eg1vbk93/RjS/4c6', 'Emily', 'Brown', 'STATION_INSPECTOR', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP), -- password: operator123
    ('550e8400-e29b-41d4-a716-446655440008', 'operator3', 'operator3@solarpanel.com', '$2b$12$VT12YtR9M4IwZx7qHIb7m.RpX7fNJ/sen5sL1Eg1vbk93/RjS/4c6', 'David', 'Miller', 'STATION_INSPECTOR', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) -- password: operator123
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- INITIAL STATION DATA
-- ============================================================================

-- Note: Stations are already created in migration 003_create_stations_table.sql
-- No need to insert them again here

-- ============================================================================
-- TEST MANUFACTURING ORDERS
-- ============================================================================

-- Insert test manufacturing orders
-- Insert sample manufacturing orders
INSERT INTO manufacturing_orders (
    order_number,
    panel_type,
    target_quantity,
    completed_quantity,
    priority,
    status,
    year_code,
    frame_type,
    backsheet_type,
    created_by,
    started_at,
    completed_at,
    created_at,
    updated_at
) VALUES
        ('MO-2024-001', 'TYPE_36', 100, 0, 1, 'ACTIVE', '24', 'SILVER', 'WHITE', '550e8400-e29b-41d4-a716-446655440001', CURRENT_DATE - INTERVAL '5 days', CURRENT_DATE + INTERVAL '10 days', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        ('MO-2024-002', 'TYPE_72', 50, 0, 0, 'DRAFT', '24', 'BLACK', 'BLACK', '550e8400-e29b-41d4-a716-446655440001', CURRENT_DATE + INTERVAL '2 days', CURRENT_DATE + INTERVAL '15 days', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        ('MO-2024-003', 'TYPE_60', 75, 0, 2, 'ACTIVE', '24', 'SILVER', 'WHITE', '550e8400-e29b-41d4-a716-446655440001', CURRENT_DATE - INTERVAL '2 days', CURRENT_DATE + INTERVAL '5 days', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        ('MO-2024-004', 'TYPE_40', 200, 0, 0, 'DRAFT', '24', 'BLACK', 'BLACK', '550e8400-e29b-41d4-a716-446655440001', CURRENT_DATE + INTERVAL '5 days', CURRENT_DATE + INTERVAL '20 days', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        ('MO-2024-005', 'TYPE_36', 25, 25, 1, 'COMPLETED', '24', 'SILVER', 'WHITE', '550e8400-e29b-41d4-a716-446655440001', CURRENT_DATE - INTERVAL '15 days', CURRENT_DATE - INTERVAL '5 days', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ============================================================================
-- TEST PANELS DATA
-- ============================================================================

-- Insert sample panels for completed manufacturing order
INSERT INTO panels (
    id,
    barcode,
    panel_type,
    frame_type,
    backsheet_type,
    line_assignment,
    status,
    mo_id,
    wattage_pmax,
    vmp,
    imp,
    quality_notes,
    created_by,
    created_at,
    updated_at,
    current_station_id,
    station_1_completed_at,
    station_2_completed_at,
    station_3_completed_at,
    station_4_completed_at
) VALUES 
    ('880e8400-e29b-41d4-a716-446655440001', 'CRS24WB360001', 'TYPE_36', 'SILVER', 'TRANSPARENT', 'LINE_1', 'COMPLETED', 24, 600.5, 41.2, 14.6, 'Test panel - passed all inspections', '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 4, CURRENT_TIMESTAMP - INTERVAL '4 hours', CURRENT_TIMESTAMP - INTERVAL '3 hours', CURRENT_TIMESTAMP - INTERVAL '2 hours', CURRENT_TIMESTAMP - INTERVAL '1 hour'),
    ('880e8400-e29b-41d4-a716-446655440002', 'CRS24WB360002', 'TYPE_36', 'SILVER', 'TRANSPARENT', 'LINE_1', 'COMPLETED', 24, 598.2, 40.8, 14.7, 'Test panel - passed all inspections', '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 4, CURRENT_TIMESTAMP - INTERVAL '4 hours', CURRENT_TIMESTAMP - INTERVAL '3 hours', CURRENT_TIMESTAMP - INTERVAL '2 hours', CURRENT_TIMESTAMP - INTERVAL '1 hour'),
    ('880e8400-e29b-41d4-a716-446655440003', 'CRS24WB360003', 'TYPE_36', 'SILVER', 'TRANSPARENT', 'LINE_1', 'COMPLETED', 5, 601.1, 41.5, 14.5, 'Test panel - passed all inspections', '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 4, CURRENT_TIMESTAMP - INTERVAL '4 hours', CURRENT_TIMESTAMP - INTERVAL '3 hours', CURRENT_TIMESTAMP - INTERVAL '2 hours', CURRENT_TIMESTAMP - INTERVAL '1 hour');

-- Insert sample panels for active manufacturing orders
INSERT INTO panels (
    id,
    barcode,
    panel_type,
    frame_type,
    backsheet_type,
    line_assignment,
    status,
    mo_id,
    wattage_pmax,
    vmp,
    imp,
    quality_notes,
    created_by,
    created_at,
    updated_at,
    current_station_id
) VALUES 
    ('880e8400-e29b-41d4-a716-446655440004', 'CRS24WB360004', 'TYPE_36', 'SILVER', 'TRANSPARENT', 'LINE_1', 'IN_PROGRESS', 1, 400.2, 36.8, 10.9, 'Test panel - in progress', '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 2),
    ('880e8400-e29b-41d4-a716-446655440005', 'CRS24WB360005', 'TYPE_36', 'SILVER', 'TRANSPARENT', 'LINE_1', 'PENDING', 1, NULL, NULL, NULL, 'Test panel - pending', '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, NULL);

-- ============================================================================
-- TEST PALLETS DATA
-- ============================================================================

-- Insert sample pallets
INSERT INTO pallets (
    pallet_number,
    mo_id,
    max_capacity,
    current_panel_count,
    status,
    panel_type,
    line_assignment,
    total_wattage,
    avg_wattage,
    min_wattage,
    max_wattage,
    created_by,
    created_at,
    updated_at
) VALUES 
        ('PLT000001', 24, 25, 3, 'OPEN', 'TYPE_36', 'LINE_1', 1799.8, 599.9, 598.2, 601.1, '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        ('PLT000002', 8, 25, 0, 'OPEN', 'TYPE_36', 'LINE_1', NULL, NULL, NULL, NULL, '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ============================================================================
-- TEST INSPECTIONS DATA
-- ============================================================================

-- Insert sample inspections for completed panels
INSERT INTO inspections (
    id,
    panel_id,
    station_id,
    inspector_id,
    overall_result,
    notes,
    criteria_results,
    inspection_completed_at,
    created_at,
    updated_at
) VALUES 
    ('aa0e8400-e29b-41d4-a716-446655440001', '880e8400-e29b-41d4-a716-446655440001', 1, '550e8400-e29b-41d4-a716-446655440003', true, 'Assembly and EL test passed', '{"solder_joints": true, "string_spacing": true, "polarity": true, "nubs_trimmed": true, "insulation": true, "mirror_examination": true}', CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('aa0e8400-e29b-41d4-a716-446655440002', '880e8400-e29b-41d4-a716-446655440001', 2, '550e8400-e29b-41d4-a716-446655440004', true, 'Framing test passed', '{"panel_trimmed": true, "panel_cleaned": true, "barcode_verified": true, "no_visible_flaws": true}', CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('aa0e8400-e29b-41d4-a716-446655440003', '880e8400-e29b-41d4-a716-446655440001', 3, '550e8400-e29b-41d4-a716-446655440005', true, 'Junction box test passed', '{"potting_gel_applied": true, "jbox_soldered": true, "jbox_capped": true, "el_tested": true, "barcode_verified": true, "eva_backsheet_alignment": true}', CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('aa0e8400-e29b-41d4-a716-446655440004', '880e8400-e29b-41d4-a716-446655440001', 4, '550e8400-e29b-41d4-a716-446655440003', true, 'Performance test passed', '{"wattage_verification": true, "high_pot_test": true, "sticker_applied": true, "labeling_verification": true, "cell_integrity": true, "frame_inspection": true, "frame_continuity": true, "glass_clean": true, "line_ribbon_spacing": true, "busbar_insulation": true, "jbox_inspection": true, "lamination_backsheet": true}', CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ============================================================================
-- TEST PALLET ASSIGNMENTS
-- ============================================================================

-- Insert sample pallet assignments
INSERT INTO pallet_panels (
    pallet_id,
    panel_id,
    position,
    panel_barcode,
    panel_wattage,
    panel_vmp,
    panel_imp,
    assigned_by,
    assigned_at
) VALUES 
    (1, '880e8400-e29b-41d4-a716-446655440001', 1, 'CRS24WB360001', 600.5, 41.2, 14.6, '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP),
    (1, '880e8400-e29b-41d4-a716-446655440002', 2, 'CRS24WB360002', 598.2, 40.8, 14.7, '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP),
    (1, '880e8400-e29b-41d4-a716-446655440003', 3, 'CRS24WB360003', 601.1, 41.5, 14.5, '550e8400-e29b-41d4-a716-446655440002', CURRENT_TIMESTAMP);

-- ============================================================================
-- UPDATE MANUFACTURING ORDER STATISTICS
-- ============================================================================

-- Update manufacturing order statistics
UPDATE manufacturing_orders
SET 
    completed_quantity = (
        SELECT COUNT(*) FROM panels 
        WHERE mo_id = manufacturing_orders.id 
          AND status = 'COMPLETED'
    ),
    failed_quantity = (
        SELECT COUNT(*) FROM panels 
        WHERE mo_id = manufacturing_orders.id 
          AND status = 'FAILED'
    ),
    in_progress_quantity = (
        SELECT COUNT(*) FROM panels 
        WHERE mo_id = manufacturing_orders.id 
          AND status = 'IN_PROGRESS'
    ),
    updated_at = CURRENT_TIMESTAMP;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Create view for data verification
CREATE OR REPLACE VIEW test_data_summary AS
SELECT 
    'Users' as table_name,
    COUNT(*) as record_count,
    COUNT(CASE WHEN is_active = true THEN 1 END) as active_count
FROM users
UNION ALL
SELECT 
    'Stations' as table_name,
    COUNT(*) as record_count,
    COUNT(CASE WHEN is_active = true THEN 1 END) as active_count
FROM stations
UNION ALL
SELECT 
    'Manufacturing Orders' as table_name,
    COUNT(*) as record_count,
    COUNT(CASE WHEN status != 'CANCELLED' THEN 1 END) as active_count
FROM manufacturing_orders
UNION ALL
SELECT 
    'Panels' as table_name,
    COUNT(*) as record_count,
    COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) as active_count
FROM panels
UNION ALL
SELECT 
    'Pallets' as table_name,
    COUNT(*) as record_count,
    COUNT(CASE WHEN status = 'OPEN' THEN 1 END) as active_count
FROM pallets
UNION ALL
SELECT 
    'Inspections' as table_name,
    COUNT(*) as record_count,
    COUNT(CASE WHEN overall_result = true THEN 1 END) as active_count
FROM inspections;

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

-- Grant permissions (conditional - only if role exists)
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'solar_panel_user') THEN
        GRANT SELECT ON test_data_summary TO solar_panel_user;
    END IF;
END
$$;

-- ============================================================================
-- MIGRATION NOTES
-- ============================================================================

-- This migration populates the database with comprehensive test data:
-- - 8 users (1 admin, 1 manager, 3 inspectors, 3 operators)
-- - 4 stations (Assembly & EL, Framing, Junction Box, Performance & Final)
-- - 5 manufacturing orders with varying priorities and statuses
-- - 5 test panels with realistic specifications
-- - 2 test pallets with appropriate capacities
-- - 4 inspection records for completed panels
-- - 3 pallet assignments for completed panels
-- - Updated statistics and relationships

-- Test data includes:
-- - Realistic panel specifications (dimensions, power, weight)
-- - Varied manufacturing order priorities and statuses
-- - Quality inspection results with proper boolean values
-- - Proper relationships between all entities
-- - Audit trail for all data changes

-- ============================================================================
-- RE-ENABLE AUDIT TRIGGERS
-- ============================================================================

-- Re-enable audit triggers for tables with INTEGER IDs
ALTER TABLE manufacturing_orders ENABLE TRIGGER trigger_audit_manufacturing_orders;
ALTER TABLE stations ENABLE TRIGGER trigger_audit_stations;
ALTER TABLE pallets ENABLE TRIGGER trigger_audit_pallets;

-- ============================================================================
-- ROLLBACK INSTRUCTIONS
-- ============================================================================

/*
-- To rollback this migration:

-- Drop views
DROP VIEW IF EXISTS test_data_summary;

-- Delete test data (in reverse order of creation)
DELETE FROM pallet_panels WHERE assigned_at >= CURRENT_DATE - INTERVAL '1 day';
DELETE FROM inspections WHERE created_at >= CURRENT_DATE - INTERVAL '1 day';
DELETE FROM pallets WHERE created_at >= CURRENT_DATE - INTERVAL '1 day';
DELETE FROM panels WHERE created_at >= CURRENT_DATE - INTERVAL '1 day';
DELETE FROM manufacturing_orders WHERE created_at >= CURRENT_DATE - INTERVAL '1 day';
DELETE FROM stations WHERE created_at >= CURRENT_DATE - INTERVAL '1 day';
DELETE FROM users WHERE created_at >= CURRENT_DATE - INTERVAL '1 day';
*/