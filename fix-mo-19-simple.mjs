// Fix MO 19 - Add missing barcode parameters (simple approach)
import databaseManager from './backend/config/database.js';

async function fixMO19() {
  try {
    await databaseManager.initialize();

    console.log('Updating MO 19 with required barcode parameters...\n');

    const currentYear = new Date().getFullYear().toString().slice(-2); // '25' for 2025

    // Update each field separately to avoid trigger issues
    await databaseManager.query(`UPDATE manufacturing_orders SET frame_type = 'SILVER' WHERE id = 19`);
    console.log('✅ Set frame_type = SILVER');
    
    await databaseManager.query(`UPDATE manufacturing_orders SET backsheet_type = 'TRANSPARENT' WHERE id = 19`);
    console.log('✅ Set backsheet_type = TRANSPARENT');
    
    await databaseManager.query(`UPDATE manufacturing_orders SET year_code = $1 WHERE id = 19`, [currentYear]);
    console.log(`✅ Set year_code = ${currentYear}`);

    // Verify the update
    const result = await databaseManager.query(`
      SELECT id, order_number, panel_type, frame_type, backsheet_type, year_code, status
      FROM manufacturing_orders
      WHERE id = 19;
    `);

    console.log('\n✅ MO 19 updated successfully:');
    console.table(result.rows);
    console.log('\n✅ You can now generate barcodes for this MO!');
    console.log('\n📋 Next steps:');
    console.log('   1. Go back to the admin panel');
    console.log('   2. Click the barcode icon on MO-20251016-477785');
    console.log('   3. Click "Generate Barcodes" and enter the quantity');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  } finally {
    await databaseManager.close();
  }
}

fixMO19();
