import { databaseManager } from './config/database.js';

async function updatePrintServerConfig() {
  try {
    console.log('🔍 Updating print server configuration...');

    // First check if database is connected
    console.log(`📊 Database connected: ${databaseManager.isConnected}`);

    if (!databaseManager.isConnected) {
      console.log('❌ Database not connected, attempting to connect...');
      await databaseManager.initialize();
      console.log(`✅ Database connection status: ${databaseManager.isConnected}`);
    }

    // Check current print settings
    const result = await databaseManager.query('SELECT config_key, config_value_json FROM system_configurations WHERE config_key LIKE \'%print%\'');
    console.log('\n📋 Current print settings:');
    result.rows.forEach(row => {
      console.log(`${row.config_key}:`);
      console.log(JSON.stringify(row.config_value_json, null, 2));
      console.log('---');
    });

    // Update or insert print server settings
    const printSettings = {
      primaryPrintServer: process.env.PRIMARY_PRINT_SERVER || 'http://localhost:4177',
      fallbackPrintServer: process.env.FALLBACK_PRINT_SERVER || 'http://localhost:4177'
    };

    console.log('\n🔄 Updating print server configuration...');
    const upsertResult = await databaseManager.query(`
      INSERT INTO system_configurations (config_key, config_value_json, scope, is_active, created_by, updated_by)
      VALUES ('print.settings', $1, 'GLOBAL', true, 1, 1)
      ON CONFLICT (config_key, scope)
      DO UPDATE SET
        config_value_json = $1,
        updated_at = CURRENT_TIMESTAMP,
        updated_by = 1
    `, [JSON.stringify(printSettings)]);

    console.log('✅ Updated print server configuration');
    console.log('Primary:', printSettings.primaryPrintServer);
    console.log('Fallback:', printSettings.fallbackPrintServer);

    // Verify the update
    const verifyResult = await databaseManager.query('SELECT config_value_json FROM system_configurations WHERE config_key = \'print.settings\' AND scope = \'GLOBAL\'');
    if (verifyResult.rows.length > 0) {
      console.log('\n🔍 Verification - New settings:');
      console.log(JSON.stringify(JSON.parse(verifyResult.rows[0].config_value_json), null, 2));
    }

    console.log('\n🎉 Configuration update completed successfully!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Error updating configuration:', error);
    process.exit(1);
  }
}

updatePrintServerConfig();