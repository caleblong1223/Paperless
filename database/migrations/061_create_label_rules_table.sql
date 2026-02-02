-- Migration 040: Create Label Rules System for MO-based Label Assignment
-- Description: Creates table for automatic label assignment rules based on MO, customer, SKU
-- Solar Panel Production Tracking System
-- Created: 2025-01-14

-- Create label_rules table for automatic label assignment
CREATE TABLE IF NOT EXISTS label_rules (
    id SERIAL PRIMARY KEY,
    enabled BOOLEAN DEFAULT true NOT NULL,

    -- Label configuration
    label_type VARCHAR(50) NOT NULL CHECK (label_type IN ('PANEL_BARCODE_LABEL', 'PACKOUT_LONG_STICKER', 'PALLET_LABEL', 'CUSTOM')),

    -- Rule matching
    match_type VARCHAR(50) NOT NULL CHECK (match_type IN ('exact_mo', 'customer', 'sku', 'default')),
    match_value TEXT, -- MO number, customer name, SKU, or NULL for default

    -- Template and printer configuration
    template_id INTEGER NOT NULL REFERENCES label_templates(id) ON DELETE RESTRICT,
    template_version INTEGER, -- NULL means use current version
    printer_id VARCHAR(100), -- NULL means use station default
    copies INTEGER DEFAULT 1 CHECK (copies > 0 AND copies <= 10),

    -- Rule priority (higher = more specific, evaluated first)
    priority INTEGER DEFAULT 0,

    -- Metadata
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    -- Ensure unique rules per label type and match combination
    UNIQUE (label_type, match_type, match_value)
);

-- Create indexes for label_rules
CREATE INDEX IF NOT EXISTS idx_label_rules_enabled ON label_rules(enabled);
CREATE INDEX IF NOT EXISTS idx_label_rules_label_type ON label_rules(label_type);
CREATE INDEX IF NOT EXISTS idx_label_rules_match_type ON label_rules(match_type);
CREATE INDEX IF NOT EXISTS idx_label_rules_priority ON label_rules(priority DESC);
CREATE INDEX IF NOT EXISTS idx_label_rules_lookup ON label_rules(enabled, label_type, match_type, priority DESC)
    WHERE enabled = true;

-- Update label_print_jobs table for new features
ALTER TABLE label_print_jobs
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(200),
    ADD COLUMN IF NOT EXISTS printed_by VARCHAR(50),
    ADD COLUMN IF NOT EXISTS printed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS rule_id INTEGER REFERENCES label_rules(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rule_match_type VARCHAR(50),
    ADD COLUMN IF NOT EXISTS rule_match_value TEXT;

-- Create indexes for enhanced label_print_jobs
CREATE INDEX IF NOT EXISTS idx_label_print_jobs_idempotency ON label_print_jobs(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_label_print_jobs_rule_id ON label_print_jobs(rule_id) WHERE rule_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_label_print_jobs_printed_at ON label_print_jobs(printed_at);

-- Create trigger to update updated_at on label_rules
CREATE OR REPLACE FUNCTION update_label_rules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_label_rules_updated_at ON label_rules;

CREATE TRIGGER trigger_update_label_rules_updated_at
    BEFORE UPDATE ON label_rules
    FOR EACH ROW
    EXECUTE FUNCTION update_label_rules_updated_at();

-- Insert some default label rules (only for existing templates)
-- Use a subquery to only insert if the referenced templates exist
INSERT INTO label_rules (label_type, match_type, template_id, copies, priority, match_value)
SELECT * FROM (VALUES
    ('PANEL_BARCODE_LABEL', 'default', 1, 1, 0, NULL::TEXT),
    ('PACKOUT_LONG_STICKER', 'default', 2, 1, 0, NULL::TEXT)
) AS v(label_type, match_type, template_id, copies, priority, match_value)
WHERE EXISTS (SELECT 1 FROM label_templates WHERE id = v.template_id)
ON CONFLICT (label_type, match_type, match_value) DO NOTHING;
