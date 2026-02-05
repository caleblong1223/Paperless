/**
 * Test script to check printer tables within backend context
 */
import { databaseManager } from './config/database.js';

async function testPrinterTables() {
  try {
    console.log('🔍 Testing printer table existence...');

    // First check if database is connected
    console.log(`📊 Database connected: ${databaseManager.isConnected}`);

    if (!databaseManager.isConnected) {
      console.log('❌ Database not connected, attempting to connect...');
      await databaseManager.initialize();
      console.log(`✅ Database connection status: ${databaseManager.isConnected}`);
    }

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

    console.log('\n📋 Checking tables:');
    for (const table of tables) {
      try {
        const result = await databaseManager.query(`
          SELECT COUNT(*) as count
          FROM information_schema.tables
          WHERE table_schema = 'public'
          AND table_name = $1
        `, [table]);

        const exists = result.rows[0].count > 0;
        console.log(`  ${table}: ${exists ? '✅ EXISTS' : '❌ MISSING'}`);

        if (exists) {
          // Check row count
          const countResult = await databaseManager.query(`SELECT COUNT(*) as count FROM ${table}`);
          console.log(`    - Row count: ${countResult.rows[0].count}`);
        }
      } catch (error) {
        console.log(`  ${table}: ❌ ERROR - ${error.message}`);
      }
    }

    // Try the actual query from the service
    console.log('\n🔧 Testing actual service query...');
    try {
      const result = await databaseManager.query(`
        SELECT
          pc.id, pc.name, pc.description, pc.ip_address, pc.port, pc.connection_string,
          pc.connection_timeout, pc.retry_attempts, pc.retry_delay, pc.is_active, pc.is_default,
          pc.location, pc.department, pc.created_at, pc.updated_at,
          pt.name as printer_type_name, pt.connection_type, pt.supported_formats,
          ps.status, ps.last_heartbeat, ps.error_message, ps.jobs_in_queue, ps.total_jobs_printed,
          ps.last_job_completed, ps.uptime_seconds,
          u.username as created_by_username
        FROM printer_configurations pc
        LEFT JOIN printer_types pt ON pc.printer_type_id = pt.id
        LEFT JOIN printer_status ps ON pc.id = ps.printer_config_id
        LEFT JOIN users u ON pc.created_by = u.id
        WHERE 1=1
        ORDER BY pc.name
      `);

      console.log(`✅ Service query successful, returned ${result.rows.length} rows`);
    } catch (serviceError) {
      console.log(`❌ Service query failed: ${serviceError.message}`);
      console.log(`   Code: ${serviceError.code}`);
      console.log(`   Stack: ${serviceError.stack?.substring(0, 200)}...`);
    }

    console.log('\n🏁 Test completed.');
    process.exit(0);

  } catch (error) {
    console.error('💥 Test failed:', error);
    process.exit(1);
  }
}

testPrinterTables();