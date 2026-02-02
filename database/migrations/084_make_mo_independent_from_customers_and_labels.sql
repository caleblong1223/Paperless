-- Migration 084: Make Manufacturing Orders Independent from Customers and Labels
-- Description: Remove foreign key dependencies to allow MOs to exist without customers or labels
-- Solar Panel Production Tracking System
-- Created: 2026-01-30

-- Remove customer_id foreign key constraint from manufacturing_orders
-- This allows MOs to exist without being tied to specific customers
ALTER TABLE manufacturing_orders
    DROP CONSTRAINT IF EXISTS manufacturing_orders_customer_id_fkey;

-- Remove default_template_id foreign key constraint from manufacturing_orders
-- This allows MOs to exist without being tied to specific label templates
ALTER TABLE manufacturing_orders
    DROP CONSTRAINT IF EXISTS manufacturing_orders_default_template_id_fkey;

-- Remove uploaded_label_templates foreign key constraint from manufacturing_orders
-- This allows MOs to exist without being tied to uploaded label templates
ALTER TABLE manufacturing_orders
    DROP CONSTRAINT IF EXISTS manufacturing_orders_label_template_id_fkey;

-- Update comments to reflect the independence
COMMENT ON COLUMN manufacturing_orders.customer_id IS 'Optional reference to customers table - MO can exist without customer';
COMMENT ON COLUMN manufacturing_orders.default_template_id IS 'Optional reference to label_templates table - MO can exist without template';

-- Add explicit NULL constraints to make the independence clear
-- (These columns can already be NULL, but making it explicit)
ALTER TABLE manufacturing_orders
    ALTER COLUMN customer_id DROP NOT NULL,
    ALTER COLUMN default_template_id DROP NOT NULL;

-- Log the migration completion
INSERT INTO audit_logs (
    event_type,
    event_category,
    action,
    description,
    target_table,
    metadata
) VALUES (
    'CONFIGURATION_CHANGE',
    'SYSTEM',
    'UPDATE',
    'Migration 084: Removed customer and label dependencies from manufacturing orders',
    'manufacturing_orders',
    '{"migration_version": "084", "changes": ["removed_customer_fk_constraint", "removed_template_fk_constraint", "removed_uploaded_label_template_fk_constraint", "made_columns_optional"]}'
);