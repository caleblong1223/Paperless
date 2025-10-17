// Check MO 19 details
import databaseManager from './backend/config/database.js';

async function checkMO() {
  try {
    await databaseManager.initialize();

    const result = await databaseManager.query(`
      SELECT id, order_number, panel_type, frame_type, backsheet_type, year_code, status
      FROM manufacturing_orders
      WHERE id = 19;
    `);

    if (result.rows.length > 0) {
      console.log('MO 19 Details:');
      console.table(result.rows);
    } else {
      console.log('MO 19 not found');
    }

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await databaseManager.close();
  }
}

checkMO();
