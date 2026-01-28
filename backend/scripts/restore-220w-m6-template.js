/**
 * Script to restore the 220W M6 template
 * Run with: node backend/scripts/restore-220w-m6-template.js
 */

import databaseManager from '../config/database.js';
import { TemplateManagementService } from '../services/templateManagementService.js';

const TEMPLATE_DATA = {
  name: '220W M6',
  description: 'Label template for 220W M6 panels',
  template_type: 'ZPL',
  label_type: 'PANEL_LABEL',
  panel_type: '220M6', // Internal format
  width_mm: 50.8, // 2 inches
  height_mm: 25.4, // 1 inch
  is_active: true,
  is_default: false,
  initial_version: {
    version_number: '1.0',
    zpl_content: `^XA
^FO50,50^A0N,30,30^FD{panel_barcode}^FS
^FO50,100^A0N,20,20^FD220W M6^FS
^FO50,130^A0N,20,20^FD{manufacturing_date}^FS
^FO300,50^BQN,2,5^FD{panel_qr_data}^FS
^FO50,200^A0N,15,15^FD{mo_number}^FS
^FO50,220^A0N,15,15^FD{line_number}^FS
^XZ`,
    variables: [
      {
        variable_name: 'panel_barcode',
        variable_type: 'TEXT',
        default_value: '',
        is_required: true,
        display_order: 1
      },
      {
        variable_name: 'panel_type',
        variable_type: 'TEXT',
        default_value: '220W M6',
        is_required: true,
        display_order: 2
      },
      {
        variable_name: 'manufacturing_date',
        variable_type: 'DATE',
        default_value: '',
        is_required: true,
        display_order: 3
      },
      {
        variable_name: 'panel_qr_data',
        variable_type: 'QR_CODE',
        default_value: '',
        is_required: true,
        display_order: 4
      },
      {
        variable_name: 'mo_number',
        variable_type: 'TEXT',
        default_value: '',
        is_required: true,
        display_order: 5
      },
      {
        variable_name: 'line_number',
        variable_type: 'TEXT',
        default_value: '',
        is_required: false,
        display_order: 6
      }
    ]
  }
};

async function restoreTemplate() {
  const templateManagementService = new TemplateManagementService();
  
  try {
    console.log('🔄 Initializing database connection...');
    await databaseManager.initialize();
    console.log('✅ Database connected');
    
    console.log('🔄 Starting template restoration...');

    // Get Panel Labels category ID
    const categoryResult = await databaseManager.query(`
      SELECT id FROM label_template_categories WHERE name = 'Panel Labels' LIMIT 1
    `);

    if (categoryResult.rows.length === 0) {
      throw new Error('Panel Labels category not found. Please run migrations first.');
    }

    const categoryId = categoryResult.rows[0].id;
    console.log(`✅ Found category ID: ${categoryId}`);

    // Check if template already exists
    const existingCheck = await databaseManager.query(`
      SELECT id, name FROM label_templates 
      WHERE name = $1 AND panel_type = $2
    `, [TEMPLATE_DATA.name, TEMPLATE_DATA.panel_type]);

    if (existingCheck.rows.length > 0) {
      console.log(`⚠️  Template "${TEMPLATE_DATA.name}" already exists with ID: ${existingCheck.rows[0].id}`);
      console.log('   Skipping creation.');
      return;
    }

    // Get system admin user ID (or use null)
    const userResult = await databaseManager.query(`
      SELECT id FROM users WHERE role = 'SYSTEM_ADMIN' LIMIT 1
    `);
    const userId = userResult.rows.length > 0 ? userResult.rows[0].id : null;

    console.log('📝 Creating template...');
    
    const templatePayload = {
      name: TEMPLATE_DATA.name,
      description: TEMPLATE_DATA.description,
      category_id: categoryId,
      template_type: TEMPLATE_DATA.template_type,
      label_type: TEMPLATE_DATA.label_type,
      panel_type: TEMPLATE_DATA.panel_type,
      width_mm: TEMPLATE_DATA.width_mm,
      height_mm: TEMPLATE_DATA.height_mm,
      is_default: TEMPLATE_DATA.is_default,
      zpl_content: TEMPLATE_DATA.initial_version.zpl_content,
      variables: TEMPLATE_DATA.initial_version.variables.map(v => ({
        variable_name: v.variable_name,
        variable_type: v.variable_type,
        default_value: v.default_value,
        is_required: v.is_required,
        validation_rules: {},
        display_order: v.display_order
      }))
    };

    const result = await templateManagementService.createTemplate(templatePayload, userId);

    if (result.success) {
      console.log('✅ Template restored successfully!');
      console.log(`   Template ID: ${result.data.id}`);
      console.log(`   Template Name: ${result.data.name}`);
      console.log(`   Panel Type: ${result.data.panel_type}`);
    } else {
      console.error('❌ Failed to restore template:', result.error);
      process.exit(1);
    }

  } catch (error) {
    console.error('❌ Error restoring template:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    // Database connection is managed by the service
    console.log('✅ Script completed');
  }
}

// Run the script
restoreTemplate();

