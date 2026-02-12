import { databaseManager } from './backend/config/database.js';

async function checkPallet() {
  try {
    await databaseManager.initialize();
    const result = await databaseManager.pool.query('SELECT id, pallet_number, mo_id FROM pallets WHERE id = $1', [12]);
    console.log('Pallet 12:', result.rows[0]);
    await databaseManager.close();
  } catch (error) {
    console.error('Error:', error);
    await databaseManager.close();
  }
}

checkPallet();


