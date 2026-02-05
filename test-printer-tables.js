/**
 * Quick test to check if printer tables exist
 */
import { databaseManager } from './backend/config/database.js';

async function testPrinterTables() {
  try {
    console.log('Testing printer table existence...');

    // Check if tables exist
    const tables = [
      'printer_types',
      'printer_configurations',
      'printer_status',
      'printer_capabilities',
      'printer_maintenance',
      'printer_alerts',
      'printer_usage_stats'
    ];

    for (const table of tables) {
      try {
        const result = await databaseManager.query(`
          SELECT COUNT(*) as count
          FROM information_schema.tables
          WHERE table_schema = 'public'
          AND table_name = $1
        `, [table]);

        const exists = result.rows[0].count > 0;
        console.log(`${table}: ${exists ? 'EXISTS' : 'MISSING'}`);

        if (exists) {
          // Check row count
          const countResult = await databaseManager.query(`SELECT COUNT(*) as count FROM ${table}`);
          console.log(`  - Row count: ${countResult.rows[0].count}`);
        }
      } catch (error) {
        console.log(`${table}: ERROR - ${error.message}`);
      }
    }

    console.log('\nTest completed.');
    process.exit(0);

  } catch (error) {
    console.error('Test failed:', error);
    process.exit(1);
  }
}

testPrinterTables();