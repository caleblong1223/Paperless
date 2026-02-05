/**
 * Test script to verify ZPL generation functionality
 */
import { databaseManager } from './backend/config/database.js';
import { LabelPrintingService } from './backend/services/labelPrintingService.js';

async function testZPLGeneration() {
  console.log('🧪 Testing ZPL generation functionality...');
  console.log('🔄 Starting test execution...');

  try {
    // Initialize database connection
    console.log('🔄 Initializing database connection...');
    if (!databaseManager.isInitialized) {
      await databaseManager.initialize();
      console.log('✅ Database initialized');
    } else {
      console.log('✅ Database already initialized');
    }

    console.log('🔄 Creating LabelPrintingService...');
    const labelService = new LabelPrintingService();
    console.log('✅ LabelPrintingService created');

    // Test data
    const testData = {
      panel_barcode: 'CRS25WT14400001',
      panel_serial: 'CRS25WT14400001',
      mo_number: 'MO-2025-001',
      manufacturing_date: '2025-02-04',
      line_number: '1'
    };

    console.log('📤 Test data:', testData);

    // Try to find an existing template
    console.log('🔍 Looking for existing templates...');
    const templatesResult = await databaseManager.query(`
      SELECT id, name, template_type, is_active
      FROM label_templates
      WHERE is_active = true
      ORDER BY created_at DESC
      LIMIT 5
    `);

    console.log(`📄 Found ${templatesResult.rows.length} active templates:`);
    templatesResult.rows.forEach(template => {
      console.log(`  - ID: ${template.id}, Name: ${template.name}, Type: ${template.template_type}`);
    });

    // Test with existing template
    const templateId = templatesResult.rows[0].id;
    console.log(`🔄 Testing with existing template ID: ${templateId}`);

    try {
      const zpl = await labelService.generateLabelZPL(templateId, testData);

      console.log('✅ ZPL generation successful!');
      console.log('📄 Generated ZPL:');
      console.log(zpl);

      // Check if the ZPL contains the expected variables
      console.log('🔍 Checking variable substitution:');
      const hasMoNumber = zpl.includes('MO-2025-001');
      const hasPanelBarcode = zpl.includes('CRS25WT14400001');
      const hasDate = zpl.includes('2025-02-04');
      const hasLineNumber = zpl.includes('1');

      console.log(`  - MO Number: ${hasMoNumber ? '✅' : '❌'}`);
      console.log(`  - Panel Barcode: ${hasPanelBarcode ? '✅' : '❌'}`);
      console.log(`  - Manufacturing Date: ${hasDate ? '✅' : '❌'}`);
      console.log(`  - Line Number: ${hasLineNumber ? '✅' : '❌'}`);

    } catch (error) {
      console.error('❌ ZPL generation failed:', error.message);
      console.error('Stack trace:', error.stack);
    }

  } catch (error) {
    console.error('❌ ZPL generation test failed:', error.message);
    console.error('Stack trace:', error.stack);
  } finally {
    // Close database connection
    if (databaseManager.isConnected) {
      await databaseManager.close();
    }
  }
}

// Run test directly
testZPLGeneration().catch(console.error);