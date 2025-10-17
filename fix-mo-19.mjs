// Fix MO 19 - Add missing barcode parameters
import databaseManager from './backend/config/database.js';

async function fixMO19() {
  try {
    await databaseManager.initialize();

    console.log('Updating MO 19 with required barcode parameters...\n');

    const currentYear = new Date().getFullYear().toString().slice(-2); // '25' for 2025

    const result = await databaseManager.query(`
      UPDATE manufacturing_orders
      SET 
        frame_type = 'SILVER',
        backsheet_type = 'TRANSPARENT',
        year_code = $1
      WHERE id = 19
      RETURNING id, order_number, panel_type, frame_type, backsheet_type, year_code;
    `, [currentYear]);

    if (result.rows.length > 0) {
      console.log('✅ MO 19 updated successfully:');
      console.table(result.rows);
      console.log('\n✅ You can now generate barcodes for this MO!');
    } else {
      console.log('❌ MO 19 not found');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await databaseManager.close();
  }
}

fixMO19();
