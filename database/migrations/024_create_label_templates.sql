-- Migration 024: Create Label Templates System
-- Description: Creates tables for managing label templates, versions, and template categories

-- Create label template categories table
CREATE TABLE IF NOT EXISTS label_template_categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create label templates table
CREATE TABLE IF NOT EXISTS label_templates (
    id SERIAL PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    category_id INTEGER REFERENCES label_template_categories(id) ON DELETE SET NULL,
    template_type VARCHAR(50) NOT NULL CHECK (template_type IN ('ZPL', 'PDF', 'HTML', 'CUSTOM')),
    label_type VARCHAR(50) NOT NULL CHECK (label_type IN ('PANEL_LABEL', 'PALLET_SHEET', 'COMPLIANCE_STICKER', 'CUSTOM')),
    width_mm DECIMAL(8,2) NOT NULL,
    height_mm DECIMAL(8,2) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    is_default BOOLEAN DEFAULT false,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(name, category_id)
);

-- Create label template versions table for version control
CREATE TABLE IF NOT EXISTS label_template_versions (
    id SERIAL PRIMARY KEY,
    template_id INTEGER NOT NULL REFERENCES label_templates(id) ON DELETE CASCADE,
    version_number VARCHAR(20) NOT NULL,
    zpl_content TEXT,
    pdf_content BYTEA,
    html_content TEXT,
    custom_content TEXT,
    variables JSONB DEFAULT '{}',
    preview_image BYTEA,
    is_current BOOLEAN DEFAULT false,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(template_id, version_number)
);

-- Create label template variables table for dynamic content
CREATE TABLE IF NOT EXISTS label_template_variables (
    id SERIAL PRIMARY KEY,
    template_id INTEGER NOT NULL REFERENCES label_templates(id) ON DELETE CASCADE,
    variable_name VARCHAR(100) NOT NULL,
    variable_type VARCHAR(50) NOT NULL CHECK (variable_type IN ('TEXT', 'NUMBER', 'DATE', 'BOOLEAN', 'BARCODE', 'QR_CODE', 'IMAGE')),
    default_value TEXT,
    is_required BOOLEAN DEFAULT false,
    validation_rules JSONB DEFAULT '{}',
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(template_id, variable_name)
);

-- Create label print jobs table for tracking print history
CREATE TABLE IF NOT EXISTS label_print_jobs (
    id SERIAL PRIMARY KEY,
    job_id VARCHAR(100) NOT NULL UNIQUE,
    template_id INTEGER REFERENCES label_templates(id) ON DELETE SET NULL,
    template_version_id INTEGER REFERENCES label_template_versions(id) ON DELETE SET NULL,
    printer_id VARCHAR(100),
    job_type VARCHAR(50) NOT NULL CHECK (job_type IN ('PANEL_LABEL', 'PALLET_SHEET', 'COMPLIANCE_STICKER', 'CUSTOM')),
    status VARCHAR(50) NOT NULL CHECK (status IN ('PENDING', 'QUEUED', 'PRINTING', 'COMPLETED', 'FAILED', 'CANCELED', 'RETRYING')),
    quantity INTEGER DEFAULT 1,
    variables_data JSONB DEFAULT '{}',
    zpl_command TEXT,
    error_message TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_label_templates_category ON label_templates(category_id);
CREATE INDEX IF NOT EXISTS idx_label_templates_type ON label_templates(template_type);
CREATE INDEX IF NOT EXISTS idx_label_templates_label_type ON label_templates(label_type);
CREATE INDEX IF NOT EXISTS idx_label_templates_active ON label_templates(is_active);
CREATE INDEX IF NOT EXISTS idx_label_template_versions_template ON label_template_versions(template_id);
CREATE INDEX IF NOT EXISTS idx_label_template_versions_current ON label_template_versions(is_current);
CREATE INDEX IF NOT EXISTS idx_label_template_variables_template ON label_template_variables(template_id);
CREATE INDEX IF NOT EXISTS idx_label_print_jobs_template ON label_print_jobs(template_id);
CREATE INDEX IF NOT EXISTS idx_label_print_jobs_status ON label_print_jobs(status);
CREATE INDEX IF NOT EXISTS idx_label_print_jobs_created_at ON label_print_jobs(created_at);

-- Insert default template categories
INSERT INTO label_template_categories (name, description) VALUES
('Panel Labels', 'Templates for individual solar panel barcode labels'),
('Pallet Sheets', 'Templates for pallet identification and shipping documents'),
('Compliance Stickers', 'Templates for regulatory and compliance labels'),
('Custom Labels', 'User-defined custom label templates')
ON CONFLICT (name) DO NOTHING;

-- Insert default panel label template
INSERT INTO label_templates (name, description, category_id, template_type, label_type, width_mm, height_mm, is_default, created_by) VALUES
('Standard Panel Label', '2x1 inch panel barcode label with QR code', 
 (SELECT id FROM label_template_categories WHERE name = 'Panel Labels'),
 'ZPL', 'PANEL_LABEL', 50.8, 25.4, true, 
 (SELECT id FROM users WHERE role = 'SYSTEM_ADMIN' LIMIT 1))
ON CONFLICT (name, category_id) DO NOTHING;

-- Insert default pallet sheet template
INSERT INTO label_templates (name, description, category_id, template_type, label_type, width_mm, height_mm, is_default, created_by) VALUES
('Pallet Sheet QR', '4x3 inch pallet sheet with QR code and shipping info',
 (SELECT id FROM label_template_categories WHERE name = 'Pallet Sheets'),
 'PDF', 'PALLET_SHEET', 101.6, 76.2, true,
 (SELECT id FROM users WHERE role = 'SYSTEM_ADMIN' LIMIT 1))
ON CONFLICT (name, category_id) DO NOTHING;

-- Insert default ZPL template for panel labels
INSERT INTO label_template_versions (template_id, version_number, zpl_content, is_current, created_by) VALUES
((SELECT id FROM label_templates WHERE name = 'Standard Panel Label'),
 '1.0',
 '^XA
^FO50,50^A0N,30,30^FD{panel_barcode}^FS
^FO50,100^A0N,20,20^FD{panel_type}^FS
^FO50,130^A0N,20,20^FD{manufacturing_date}^FS
^FO300,50^BQN,2,5^FD{panel_qr_data}^FS
^FO50,200^A0N,15,15^FD{mo_number}^FS
^FO50,220^A0N,15,15^FD{line_number}^FS
^XZ',
 true,
 (SELECT id FROM users WHERE role = 'SYSTEM_ADMIN' LIMIT 1));

-- Insert template variables for panel label
INSERT INTO label_template_variables (template_id, variable_name, variable_type, default_value, is_required, display_order) VALUES
((SELECT id FROM label_templates WHERE name = 'Standard Panel Label'), 'panel_barcode', 'TEXT', '', true, 1),
((SELECT id FROM label_templates WHERE name = 'Standard Panel Label'), 'panel_type', 'TEXT', '', true, 2),
((SELECT id FROM label_templates WHERE name = 'Standard Panel Label'), 'manufacturing_date', 'DATE', '', true, 3),
((SELECT id FROM label_templates WHERE name = 'Standard Panel Label'), 'panel_qr_data', 'QR_CODE', '', true, 4),
((SELECT id FROM label_templates WHERE name = 'Standard Panel Label'), 'mo_number', 'TEXT', '', true, 5),
((SELECT id FROM label_templates WHERE name = 'Standard Panel Label'), 'line_number', 'TEXT', '', true, 6);

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_label_template_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_label_templates_updated_at ON label_templates;
CREATE TRIGGER trigger_update_label_templates_updated_at BEFORE UPDATE ON label_templates
    FOR EACH ROW
    EXECUTE FUNCTION update_label_template_updated_at();

DROP TRIGGER IF EXISTS trigger_update_label_template_categories_updated_at ON label_template_categories;
CREATE TRIGGER trigger_update_label_template_categories_updated_at BEFORE UPDATE ON label_template_categories
    FOR EACH ROW
    EXECUTE FUNCTION update_label_template_updated_at();

-- Add comments for documentation
COMMENT ON TABLE label_template_categories IS 'Categories for organizing label templates';
COMMENT ON TABLE label_templates IS 'Main label templates with metadata and configuration';
COMMENT ON TABLE label_template_versions IS 'Version control for label templates with actual content';
COMMENT ON TABLE label_template_variables IS 'Dynamic variables used in label templates';
COMMENT ON TABLE label_print_jobs IS 'History and tracking of print jobs';

COMMENT ON COLUMN label_templates.template_type IS 'Type of template: ZPL, PDF, HTML, or CUSTOM';
COMMENT ON COLUMN label_templates.label_type IS 'Type of label: PANEL_LABEL, PALLET_SHEET, COMPLIANCE_STICKER, or CUSTOM';
COMMENT ON COLUMN label_templates.width_mm IS 'Label width in millimeters';
COMMENT ON COLUMN label_templates.height_mm IS 'Label height in millimeters';
COMMENT ON COLUMN label_template_versions.variables IS 'JSON object containing variable definitions and defaults';
COMMENT ON COLUMN label_print_jobs.variables_data IS 'JSON object containing actual values for template variables';
