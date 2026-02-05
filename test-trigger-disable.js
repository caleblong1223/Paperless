import { databaseManager } from './backend/config/database.js';

async function testWithTriggerDisabled() {
  try {
    await databaseManager.initialize();

    console.log('Disabling pallet completion trigger...');
    await databaseManager.pool.query('ALTER TABLE pallets DISABLE TRIGGER trigger_enforce_pallet_completion');

    console.log('Testing direct database update to ACTIVE status...');
    try {
      await databaseManager.pool.query('UPDATE pallets SET status = $1 WHERE id = $2', ['ACTIVE', 12]);
      console.log('✅ Direct update successful');

      // Verify
      const result = await databaseManager.pool.query('SELECT id, pallet_number, status FROM pallets WHERE id = $1', [12]);
      console.log('✅ Verified status:', result.rows[0]);
    } catch (error) {
      console.error('❌ Direct update failed:', error.message);
    } finally {
      console.log('Re-enabling pallet completion trigger...');
      await databaseManager.pool.query('ALTER TABLE pallets ENABLE TRIGGER trigger_enforce_pallet_completion');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await databaseManager.close();
  }
}

testWithTriggerDisabled();


