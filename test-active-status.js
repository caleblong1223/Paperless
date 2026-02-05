import { databaseManager } from './backend/config/database.js';
import palletGenerationService from './backend/services/palletGenerationService.js';

async function testActiveStatus() {
  try {
    console.log('Testing ACTIVE status functionality...');

    // Initialize database
    await databaseManager.initialize();
    console.log('✅ Database initialized');

    // Test setting a pallet to ACTIVE status
    console.log('Setting pallet ID 12 to ACTIVE status...');
    const result = await palletGenerationService.updatePalletStatus({
      palletId: 12,
      status: 'ACTIVE',
      notes: 'Testing ACTIVE status functionality',
      updatedBy: 1
    });

    console.log('✅ Pallet status updated successfully:', result);

    // Verify the status was set
    const verifyQuery = await databaseManager.pool.query(
      'SELECT id, pallet_number, status FROM pallets WHERE id = $1',
      [12]
    );

    console.log('✅ Verified pallet status:', verifyQuery.rows[0]);

  } catch (error) {
    console.error('❌ Error testing ACTIVE status:', error.message);
    console.error('Stack:', error.stack);
  } finally {
    await databaseManager.close();
  }
}

testActiveStatus();
