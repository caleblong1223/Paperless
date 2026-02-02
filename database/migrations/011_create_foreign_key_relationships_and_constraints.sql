-- Migration 011: Create Foreign Key Relationships and Constraints
-- Solar Panel Production Tracking System
-- Created: 2025-08-20

-- This migration establishes all foreign key relationships and constraints
-- between the database tables to ensure data integrity and referential integrity.

-- ============================================================================
-- PANELS TABLE RELATIONSHIPS
-- ============================================================================

-- All foreign keys for panels table already created in migration 005:
-- - fk_panels_mo_id (mo_id -> manufacturing_orders)
-- - fk_panels_current_station (current_station_id -> stations)
-- - fk_panels_created_by (created_by -> users)
-- - fk_panels_last_updated_by (last_updated_by -> users)

-- ============================================================================
-- MANUFACTURING ORDERS TABLE RELATIONSHIPS
-- ============================================================================

-- Add foreign key relationships to manufacturing_orders table
ALTER TABLE manufacturing_orders ADD CONSTRAINT fk_manufacturing_orders_created_by 
    FOREIGN KEY (created_by) REFERENCES users(id) 
    ON DELETE SET NULL ON UPDATE CASCADE;

-- Manufacturing orders table only has created_by (no updated_by column)

-- Manufacturing orders table only has created_by (no assigned_to column)

-- ============================================================================
-- PALLETS TABLE RELATIONSHIPS
-- ============================================================================

-- All foreign keys for pallets table already created in migration 006:
-- - fk_pallets_mo_id (mo_id -> manufacturing_orders)
-- - fk_pallets_created_by (created_by -> users)
-- - fk_pallets_completed_by (completed_by -> users)
-- - fk_pallets_shipped_by (shipped_by -> users)

-- ============================================================================
-- PALLET_PANELS TABLE RELATIONSHIPS
-- ============================================================================

-- All foreign keys for pallet_panels table already created in migration 006:
-- - fk_pallet_panels_pallet_id (pallet_id -> pallets)
-- - fk_pallet_panels_panel_id (panel_id -> panels)
-- - fk_pallet_panels_assigned_by (assigned_by -> users)

-- ============================================================================
-- INSPECTIONS TABLE RELATIONSHIPS
-- ============================================================================

-- All foreign keys for inspections table already created in migration 007:
-- - fk_inspections_panel_id (panel_id -> panels)
-- - fk_inspections_station_id (station_id -> stations)
-- - fk_inspections_inspector_id (inspector_id -> users)
-- - fk_inspections_next_station_id (next_station_id -> stations)
-- - fk_inspections_rework_station_id (rework_station_id -> stations)
-- - fk_inspections_original_failure_station_id (original_failure_station_id -> stations)

-- Note: inspections table doesn't have manufacturing_order_id, created_by, or updated_by columns
-- It's linked to manufacturing_orders via: panel_id -> panels.mo_id -> manufacturing_orders.id

-- ============================================================================
-- INSPECTION CRITERIA RESULTS TABLE RELATIONSHIPS
-- ============================================================================

-- Note: inspection_criteria_results table doesn't exist
-- The inspections table uses a JSONB criteria_results column instead
-- All foreign key relationships for inspection_criteria_results are removed

-- ============================================================================
-- STATIONS TABLE RELATIONSHIPS
-- ============================================================================

-- Stations table doesn't have created_by or updated_by columns

-- ============================================================================
-- USERS TABLE RELATIONSHIPS
-- ============================================================================

-- Users table doesn't have created_by or updated_by columns

-- ============================================================================
-- ADDITIONAL DATA INTEGRITY CONSTRAINTS
-- ============================================================================

-- Panel barcode uniqueness already enforced by unique index in migration 005
-- ALTER TABLE panels ADD CONSTRAINT unique_panel_barcode_per_mo 
--     UNIQUE (mo_id, barcode);

-- Pallet number uniqueness already enforced in table definition (migration 006)
-- ALTER TABLE pallets ADD CONSTRAINT unique_pallet_number 
--     UNIQUE (pallet_number);

-- Unique constraints for pallet_panels already created in migration 006:
-- - idx_pallet_panels_unique_panel (panel_id) - panel can only be in one pallet
-- - idx_pallet_panels_unique_position (pallet_id, position) - no duplicate positions

-- Unique constraints for inspection_criteria_results - table doesn't exist
-- The inspections table uses JSONB criteria_results column instead

-- Ensure station criteria configurations are unique per station and criteria
-- Use CREATE UNIQUE INDEX for partial uniqueness (WHERE clause)
CREATE UNIQUE INDEX unique_station_criteria_active 
    ON station_criteria_configurations (station_id, criteria_name, parameter_name) 
    WHERE is_active = true;

-- Ensure system configurations are unique per key and scope
-- Use CREATE UNIQUE INDEX for partial uniqueness (WHERE clause)
CREATE UNIQUE INDEX unique_config_per_scope_active 
    ON system_configurations (config_key, scope, scope_id) 
    WHERE is_active = true;

-- ============================================================================
-- CHECK CONSTRAINTS FOR DATA VALIDATION
-- ============================================================================

-- Panel constraints - columns don't exist in panels table
-- ALTER TABLE panels ADD CONSTRAINT check_panel_dimensions_positive 
--     CHECK (length_mm > 0 AND width_mm > 0 AND thickness_mm > 0);

-- ALTER TABLE panels ADD CONSTRAINT check_panel_weight_positive 
--     CHECK (weight_kg > 0);

-- ALTER TABLE panels ADD CONSTRAINT check_panel_power_positive 
--     CHECK (power_watts > 0);

-- Manufacturing order constraints
-- Manufacturing orders constraints - only target_quantity exists (not quantity)
ALTER TABLE manufacturing_orders ADD CONSTRAINT check_mo_quantity_positive 
    CHECK (target_quantity > 0);

-- Manufacturing orders date constraints - no start_date/end_date columns exist
-- ALTER TABLE manufacturing_orders ADD CONSTRAINT check_mo_dates_valid 
--     CHECK (start_date <= end_date);

-- Pallet constraints
-- Pallet constraints - columns don't exist in pallets table
-- ALTER TABLE pallets ADD CONSTRAINT check_pallet_capacity_positive 
--     CHECK (capacity > 0);

-- ALTER TABLE pallets ADD CONSTRAINT check_pallet_dimensions_positive 
--     CHECK (length_mm > 0 AND width_mm > 0 AND height_mm > 0);

-- Pallet assignment constraints - columns don't exist in pallet_panels table
-- ALTER TABLE pallet_panels ADD CONSTRAINT check_position_positive 
--     CHECK (position_x >= 0 AND position_y >= 0);

-- Inspection constraints
-- Inspection constraints - no inspection_date column exists (uses created_at)
-- ALTER TABLE inspections ADD CONSTRAINT check_inspection_dates_valid 
--     CHECK (inspection_date <= CURRENT_TIMESTAMP);

-- ============================================================================
-- TRIGGERS FOR AUTOMATIC UPDATES
-- ============================================================================

-- Create trigger function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add updated_at triggers to all tables that don't already have them
-- Trigger update_panels_updated_at already created in migration 005
-- CREATE TRIGGER update_panels_updated_at 
--     BEFORE UPDATE ON panels 
--     FOR EACH ROW 
--     EXECUTE FUNCTION update_updated_at_column();

-- Trigger update_manufacturing_orders_updated_at already created in migration 004
-- CREATE TRIGGER update_manufacturing_orders_updated_at 
--     BEFORE UPDATE ON manufacturing_orders 
--     FOR EACH ROW 
--     EXECUTE FUNCTION update_updated_at_column();

-- Trigger update_pallets_updated_at already created in migration 006
-- Note: pallet_panels table doesn't have updated_at column (only assigned_at)

-- Trigger update_inspections_updated_at already created in migration 007
-- CREATE TRIGGER update_inspections_updated_at 
--     BEFORE UPDATE ON inspections 
--     FOR EACH ROW 
--     EXECUTE FUNCTION update_updated_at_column();

-- Trigger for inspection_criteria_results - table doesn't exist
-- The inspections table uses JSONB criteria_results column instead

-- Trigger update_stations_updated_at already created in migration 003
-- CREATE TRIGGER update_stations_updated_at 
--     BEFORE UPDATE ON stations 
--     FOR EACH ROW 
--     EXECUTE FUNCTION update_updated_at_column();

-- Trigger update_users_updated_at already created in migration 002
-- CREATE TRIGGER update_users_updated_at 
--     BEFORE UPDATE ON users 
--     FOR EACH ROW 
--     EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- TRIGGERS FOR DATA CONSISTENCY
-- ============================================================================

-- Trigger to update panel count in manufacturing orders
-- Manufacturing order panel count trigger - panels_created column doesn't exist
-- CREATE OR REPLACE FUNCTION update_manufacturing_order_panel_count()
-- RETURNS TRIGGER AS $$
-- BEGIN
--     IF TG_OP = 'INSERT' THEN
--         UPDATE manufacturing_orders 
--         SET panels_created = panels_created + 1
--         WHERE id = NEW.mo_id;
--         RETURN NEW;
--     ELSIF TG_OP = 'DELETE' THEN
--         UPDATE manufacturing_orders 
--         SET panels_created = panels_created - 1
--         WHERE id = OLD.mo_id;
--         RETURN OLD;
--     END IF;
--     RETURN NULL;
-- END;
-- $$ LANGUAGE plpgsql;

-- Manufacturing order panel count trigger - panels_created column doesn't exist
-- CREATE TRIGGER trigger_update_mo_panel_count
--     AFTER INSERT OR DELETE ON panels
--     FOR EACH ROW
--     EXECUTE FUNCTION update_manufacturing_order_panel_count();

-- Trigger to update pallet assignment count
CREATE OR REPLACE FUNCTION update_pallet_assignment_count()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE pallets 
        SET current_panel_count = current_panel_count + 1
        WHERE id = NEW.pallet_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE pallets 
        SET current_panel_count = current_panel_count - 1
        WHERE id = OLD.pallet_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_pallet_assignment_count
    AFTER INSERT OR DELETE ON pallet_panels
    FOR EACH ROW
    EXECUTE FUNCTION update_pallet_assignment_count();

-- Trigger to update inspection count in panels - inspection_count column doesn't exist
-- CREATE OR REPLACE FUNCTION update_panel_inspection_count()
-- RETURNS TRIGGER AS $$
-- BEGIN
--     IF TG_OP = 'INSERT' THEN
--         UPDATE panels 
--         SET inspection_count = inspection_count + 1
--         WHERE id = NEW.panel_id;
--         RETURN NEW;
--     ELSIF TG_OP = 'DELETE' THEN
--         UPDATE panels 
--         SET inspection_count = inspection_count - 1
--         WHERE id = OLD.panel_id;
--         RETURN OLD;
--     END IF;
--     RETURN NULL;
-- END;
-- $$ LANGUAGE plpgsql;

-- CREATE TRIGGER trigger_update_panel_inspection_count
--     AFTER INSERT OR DELETE ON inspections
--     FOR EACH ROW
--     EXECUTE FUNCTION update_panel_inspection_count();

-- ============================================================================
-- INDEXES FOR FOREIGN KEY PERFORMANCE
-- ============================================================================

-- Create indexes on foreign key columns for better performance
-- Indexes on panels foreign keys already created or not needed:
-- - Indexes on panels.mo_id, created_by, last_updated_by not explicitly needed as they're FK columns

-- Indexes on manufacturing_orders - only created_by exists (no assigned_to)
CREATE INDEX IF NOT EXISTS idx_manufacturing_orders_created_by ON manufacturing_orders(created_by);

-- Indexes on pallets already created in migration 006
-- Note: pallets table has created_by, completed_by, shipped_by (not updated_by)

-- Indexes on pallet_panels already created in migration 006

-- Indexes on inspections - no created_by column exists (uses inspector_id instead)
-- Index idx_inspections_panel_id already created in migration 007
-- CREATE INDEX IF NOT EXISTS idx_inspections_panel_id ON inspections(panel_id);
-- Index idx_inspections_station_id already created in migration 007
-- CREATE INDEX IF NOT EXISTS idx_inspections_station_id ON inspections(station_id);
-- Index idx_inspections_inspector_id already created in migration 007
-- CREATE INDEX IF NOT EXISTS idx_inspections_inspector_id ON inspections(inspector_id);
-- Inspections table doesn't have manufacturing_order_id

-- Indexes for inspection_criteria_results - table doesn't exist
-- The inspections table uses JSONB criteria_results column instead

-- Indexes on stations - no created_by or updated_by columns exist

-- Indexes on users - no created_by or updated_by columns exist

-- ============================================================================
-- COMPOSITE INDEXES FOR COMMON QUERY PATTERNS
-- ============================================================================

-- Manufacturing order queries
-- Manufacturing order indexes - no start_date column exists
-- CREATE INDEX IF NOT EXISTS idx_manufacturing_orders_status_date ON manufacturing_orders(status, start_date);
CREATE INDEX IF NOT EXISTS idx_manufacturing_orders_priority_status ON manufacturing_orders(priority, status);

-- Panel queries
-- Index idx_panels_mo_status already created in migration 005
-- CREATE INDEX IF NOT EXISTS idx_panels_mo_status ON panels(mo_id, status);
CREATE INDEX IF NOT EXISTS idx_panels_barcode_status ON panels(barcode, status);

-- Inspection queries
-- Index idx_inspections_panel_station already created in migration 007
-- CREATE INDEX IF NOT EXISTS idx_inspections_panel_station ON inspections(panel_id, station_id);
-- Inspection indexes - no inspection_date column exists (uses created_at)
-- CREATE INDEX IF NOT EXISTS idx_inspections_station_date ON inspections(station_id, inspection_date);
-- CREATE INDEX IF NOT EXISTS idx_inspections_result_date ON inspections(result, inspection_date);

-- Pallet queries
-- Composite index on pallets.mo_id and status already created in migration 006
CREATE INDEX IF NOT EXISTS idx_pallets_pallet_number_status ON pallets(pallet_number, status);

-- ============================================================================
-- VIEWS FOR COMMON QUERY PATTERNS
-- ============================================================================

-- View for panel summary with manufacturing order info
CREATE VIEW panel_summary AS
SELECT 
    p.id,
    p.barcode,
    p.status,
    -- p.length_mm, -- Column doesn't exist
    -- p.width_mm, -- Column doesn't exist
    -- p.thickness_mm, -- Column doesn't exist
    -- p.weight_kg, -- Column doesn't exist
    -- p.power_watts, -- Column doesn't exist
    p.wattage_pmax,
    p.vmp,
    p.imp,
    -- p.inspection_count, -- Column doesn't exist
    p.created_at,
    mo.order_number,
    mo.status as mo_status,
    mo.priority as mo_priority,
    u.username as created_by_user
FROM panels p
LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
LEFT JOIN users u ON p.created_by = u.id;

-- View for manufacturing order summary with panel counts
CREATE VIEW manufacturing_order_summary AS
SELECT 
    mo.id,
    mo.order_number,
    mo.status,
    mo.priority,
    mo.target_quantity,
    mo.completed_quantity,
    mo.failed_quantity,
    mo.in_progress_quantity,
    mo.created_at,
    -- u.username as assigned_to_user, -- assigned_to column doesn't exist
    COUNT(DISTINCT p.id) as total_panels,
    COUNT(DISTINCT CASE WHEN p.status = 'COMPLETED' THEN p.id END) as completed_panels,
    COUNT(DISTINCT CASE WHEN p.status = 'IN_PROGRESS' THEN p.id END) as in_progress_panels,
    COUNT(DISTINCT CASE WHEN p.status = 'FAILED' THEN p.id END) as failed_panels
FROM manufacturing_orders mo
-- LEFT JOIN users u ON mo.assigned_to = u.id -- assigned_to column doesn't exist
LEFT JOIN panels p ON mo.id = p.mo_id
GROUP BY mo.id, mo.order_number, mo.status, mo.priority, mo.target_quantity, 
         mo.completed_quantity, mo.failed_quantity, mo.in_progress_quantity, mo.created_at;

-- View for inspection summary
CREATE VIEW inspection_summary AS
SELECT 
    i.id,
    i.created_at as inspection_date,
    i.overall_result as result,
    i.notes,
    p.barcode as panel_barcode,
    s.name as station_name,
    u.username as inspector_username,
    mo.order_number
    -- COUNT(icr.id) as criteria_count, -- inspection_criteria_results table doesn't exist
    -- COUNT(CASE WHEN icr.result = 'PASS' THEN 1 END) as passed_criteria, -- Table doesn't exist
    -- COUNT(CASE WHEN icr.result = 'FAIL' THEN 1 END) as failed_criteria -- Table doesn't exist
FROM inspections i
LEFT JOIN panels p ON i.panel_id = p.id
LEFT JOIN stations s ON i.station_id = s.id
LEFT JOIN users u ON i.inspector_id = u.id
LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
-- LEFT JOIN inspection_criteria_results icr ON i.id = icr.inspection_id -- Table doesn't exist
GROUP BY i.id, i.created_at, i.overall_result, i.notes, p.barcode, s.name, u.username, mo.order_number;

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

-- Grant permissions on views

-- Grant permissions (conditional - only if role exists)
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'solar_panel_user') THEN
        GRANT SELECT ON panel_summary TO solar_panel_user;
        GRANT SELECT ON manufacturing_order_summary TO solar_panel_user;
        GRANT SELECT ON inspection_summary TO solar_panel_user;
    END IF;
END
$$;





-- ============================================================================
-- MIGRATION NOTES
-- ============================================================================

-- This migration establishes comprehensive foreign key relationships and constraints:
-- - All tables are properly linked with appropriate cascade/restrict behaviors
-- - Data integrity constraints ensure valid data
-- - Automatic triggers maintain consistency
-- - Performance indexes optimize common queries
-- - Views provide convenient access to related data
-- - Unique constraints prevent duplicate data
-- - Check constraints validate data ranges and relationships

-- ============================================================================
-- ROLLBACK INSTRUCTIONS
-- ============================================================================

/*
-- To rollback this migration (in reverse order):

-- Drop views
DROP VIEW IF EXISTS inspection_summary;
DROP VIEW IF EXISTS manufacturing_order_summary;
DROP VIEW IF EXISTS panel_summary;

-- Drop triggers
-- DROP TRIGGER IF EXISTS trigger_update_panel_inspection_count ON inspections;
DROP TRIGGER IF EXISTS trigger_update_pallet_assignment_count ON pallet_panels;
DROP TRIGGER IF EXISTS trigger_update_mo_panel_count ON panels;
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
DROP TRIGGER IF EXISTS update_stations_updated_at ON stations;
-- DROP TRIGGER IF EXISTS update_inspection_criteria_results_updated_at ON inspection_criteria_results; -- Table doesn't exist
DROP TRIGGER IF EXISTS update_inspections_updated_at ON inspections;
DROP TRIGGER IF EXISTS update_pallet_panels_updated_at ON pallet_panels;
DROP TRIGGER IF EXISTS update_pallets_updated_at ON pallets;
DROP TRIGGER IF EXISTS update_manufacturing_orders_updated_at ON manufacturing_orders;
DROP TRIGGER IF EXISTS update_panels_updated_at ON panels;

-- Drop trigger functions
-- DROP FUNCTION IF EXISTS update_panel_inspection_count();
DROP FUNCTION IF EXISTS update_pallet_assignment_count();
DROP FUNCTION IF EXISTS update_manufacturing_order_panel_count();

-- Drop foreign key constraints
-- ALTER TABLE inspection_criteria_results DROP CONSTRAINT IF EXISTS fk_inspection_criteria_results_inspection; -- Table doesn't exist
-- ALTER TABLE inspection_criteria_results DROP CONSTRAINT IF EXISTS fk_inspection_criteria_results_criteria; -- Table doesn't exist
-- ALTER TABLE inspection_criteria_results DROP CONSTRAINT IF EXISTS fk_inspection_criteria_results_created_by; -- Table doesn't exist
ALTER TABLE inspections DROP CONSTRAINT IF EXISTS fk_inspections_panel;
ALTER TABLE inspections DROP CONSTRAINT IF EXISTS fk_inspections_station;
ALTER TABLE inspections DROP CONSTRAINT IF EXISTS fk_inspections_inspector;
ALTER TABLE inspections DROP CONSTRAINT IF EXISTS fk_inspections_manufacturing_order;
-- ALTER TABLE inspections DROP CONSTRAINT IF EXISTS fk_inspections_created_by; -- Column doesn't exist
ALTER TABLE pallet_panels DROP CONSTRAINT IF EXISTS fk_pallet_panels_pallet;
ALTER TABLE pallet_panels DROP CONSTRAINT IF EXISTS fk_pallet_panels_panel;
ALTER TABLE pallet_panels DROP CONSTRAINT IF EXISTS fk_pallet_panels_assigned_by;
ALTER TABLE pallets DROP CONSTRAINT IF EXISTS fk_pallets_manufacturing_order;
ALTER TABLE pallets DROP CONSTRAINT IF EXISTS fk_pallets_created_by;
ALTER TABLE manufacturing_orders DROP CONSTRAINT IF EXISTS fk_manufacturing_orders_created_by;
ALTER TABLE panels DROP CONSTRAINT IF EXISTS fk_panels_manufacturing_order;
ALTER TABLE panels DROP CONSTRAINT IF EXISTS fk_panels_created_by;
-- ALTER TABLE stations DROP CONSTRAINT IF EXISTS fk_stations_created_by; -- Column doesn't exist
-- ALTER TABLE users DROP CONSTRAINT IF EXISTS fk_users_created_by; -- Column doesn't exist

-- Drop unique constraints
-- ALTER TABLE inspection_criteria_results DROP CONSTRAINT IF EXISTS unique_criteria_per_inspection; -- Table doesn't exist
ALTER TABLE pallet_panels DROP CONSTRAINT IF EXISTS unique_panel_per_pallet_position;
-- ALTER TABLE pallets DROP CONSTRAINT IF EXISTS unique_pallet_number; -- Already unique in table definition
-- ALTER TABLE panels DROP CONSTRAINT IF EXISTS unique_panel_barcode_per_mo; -- Already unique globally

-- Drop check constraints
-- ALTER TABLE inspections DROP CONSTRAINT IF EXISTS check_inspection_dates_valid; -- Column doesn't exist
-- ALTER TABLE pallet_panels DROP CONSTRAINT IF EXISTS check_position_positive; -- Columns don't exist
-- ALTER TABLE pallets DROP CONSTRAINT IF EXISTS check_pallet_dimensions_positive; -- Columns don't exist
-- ALTER TABLE pallets DROP CONSTRAINT IF EXISTS check_pallet_capacity_positive; -- Column doesn't exist
-- ALTER TABLE manufacturing_orders DROP CONSTRAINT IF EXISTS check_mo_dates_valid; -- Columns don't exist
ALTER TABLE manufacturing_orders DROP CONSTRAINT IF EXISTS check_mo_quantity_positive;
-- ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_panel_power_positive; -- Column doesn't exist
-- ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_panel_weight_positive; -- Column doesn't exist
-- ALTER TABLE panels DROP CONSTRAINT IF EXISTS check_panel_dimensions_positive; -- Columns don't exist

-- Drop indexes (optional - they will be recreated if needed)
-- DROP INDEX IF EXISTS idx_inspection_criteria_results_created_by; -- Table doesn't exist
-- DROP INDEX IF EXISTS idx_inspection_criteria_results_criteria_id; -- Table doesn't exist
-- DROP INDEX IF EXISTS idx_inspection_criteria_results_inspection_id; -- Table doesn't exist
-- DROP INDEX IF EXISTS idx_inspections_updated_by; -- Column doesn't exist
-- DROP INDEX IF EXISTS idx_inspections_created_by; -- Column doesn't exist
-- Inspections doesn't have manufacturing_order_id
DROP INDEX IF EXISTS idx_inspections_inspector_id;
DROP INDEX IF EXISTS idx_inspections_station_id;
DROP INDEX IF EXISTS idx_inspections_panel_id;
DROP INDEX IF EXISTS idx_pallet_panels_assigned_by;
DROP INDEX IF EXISTS idx_pallet_panels_panel_id;
DROP INDEX IF EXISTS idx_pallet_panels_pallet_id;
-- DROP INDEX IF EXISTS idx_pallets_updated_by; -- Column doesn't exist
DROP INDEX IF EXISTS idx_pallets_created_by;
-- Pallets.mo_id index created in migration 006
-- DROP INDEX IF EXISTS idx_manufacturing_orders_assigned_to; -- Column doesn't exist
-- DROP INDEX IF EXISTS idx_manufacturing_orders_updated_by; -- Column doesn't exist
DROP INDEX IF EXISTS idx_manufacturing_orders_created_by;
-- DROP INDEX IF EXISTS idx_panels_updated_by; -- Column doesn't exist
DROP INDEX IF EXISTS idx_panels_created_by;
-- Panels.mo_id index created in migration 005
-- DROP INDEX IF EXISTS idx_stations_updated_by; -- Column doesn't exist
-- DROP INDEX IF EXISTS idx_stations_created_by; -- Column doesn't exist
-- DROP INDEX IF EXISTS idx_users_updated_by; -- Column doesn't exist
-- DROP INDEX IF EXISTS idx_users_created_by; -- Column doesn't exist
*/
