-- Migration 085: Remove Uploaded Label Template Foreign Key Constraint
-- Description: Remove the remaining foreign key constraint to uploaded_label_templates
-- Solar Panel Production Tracking System
-- Created: 2026-02-02

-- Remove uploaded_label_templates foreign key constraint from manufacturing_orders
-- This completes the removal of all label-related dependencies
ALTER TABLE manufacturing_orders
    DROP CONSTRAINT IF EXISTS manufacturing_orders_label_template_id_fkey;

-- Update comment to reflect complete independence
COMMENT ON COLUMN manufacturing_orders.default_template_id IS 'Optional reference to templates - MO can exist completely independent of labels';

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
    'Migration 085: Removed uploaded label template foreign key constraint from manufacturing orders',
    'manufacturing_orders',
    '{"migration_version": "085", "changes": ["removed_uploaded_label_template_fk_constraint", "completed_label_independence"]}'
);