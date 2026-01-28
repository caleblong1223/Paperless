-- Migration 045: Add Template Support to MO and Templates
-- Description: Adds panel_type to label_templates and default_template_id to manufacturing_orders
-- Solar Panel Production Tracking System
-- Created: 2025-01-19

-- Add panel_type to label_templates table
ALTER TABLE label_templates
  ADD COLUMN IF NOT EXISTS panel_type panel_type_enum;

-- Add index for filtering templates by panel type
CREATE INDEX IF NOT EXISTS idx_label_templates_panel_type 
  ON label_templates(panel_type) 
  WHERE panel_type IS NOT NULL;

-- Add default_template_id to manufacturing_orders table
ALTER TABLE manufacturing_orders
  ADD COLUMN IF NOT EXISTS default_template_id INTEGER 
  REFERENCES label_templates(id) ON DELETE SET NULL;

-- Add index for MO template lookup
CREATE INDEX IF NOT EXISTS idx_mo_default_template 
  ON manufacturing_orders(default_template_id)
  WHERE default_template_id IS NOT NULL;

-- Add comments for documentation
COMMENT ON COLUMN label_templates.panel_type IS 'Panel type this template is designed for (NULL = universal template)';
COMMENT ON COLUMN manufacturing_orders.default_template_id IS 'Default label template to use for all panels in this manufacturing order';



