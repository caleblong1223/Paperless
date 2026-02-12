import { databaseManager } from './backend/config/database.js';

async function testActiveStatus() {
  try {
    await databaseManager.initialize();

    console.log('Testing direct database update to ACTIVE status...');
    console.log('Current status before update:');
    const before = await databaseManager.pool.query('SELECT id, pallet_number, status FROM pallets WHERE id = $1', [12]);
    console.log('Before:', before.rows[0]);

    await databaseManager.pool.query('UPDATE pallets SET status = $1 WHERE id = $2', ['ACTIVE', 12]);
    console.log('✅ Direct update successful');

    // Verify
    const result = await databaseManager.pool.query('SELECT id, pallet_number, status FROM pallets WHERE id = $1', [12]);
    console.log('✅ Verified status:', result.rows[0]);

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await databaseManager.close();
  }
}

testActiveStatus();
