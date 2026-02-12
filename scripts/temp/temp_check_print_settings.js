const { databaseManager } = require('./backend/config/database.js');

async function checkPrintSettings() {
  try {
    await databaseManager.initialize();
    const result = await databaseManager.query('SELECT config_key, config_value_json FROM system_configurations WHERE config_key LIKE \'%print%\'');
    console.log('Print settings:');
    result.rows.forEach(row => {
      console.log(`${row.config_key}:`);
      console.log(JSON.stringify(row.config_value_json, null, 2));
      console.log('---');
    });
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

checkPrintSettings();