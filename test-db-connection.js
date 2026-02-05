/**
 * Test database connection
 */
import { Pool } from 'pg';

const pool = new Pool({
  host: 'localhost',
  port: 5431,
  database: 'solar_panel_tracking_dev',
  user: 'postgres',
  password: 'password123',
  ssl: false,
  min: 1,
  max: 5,
  acquireTimeoutMillis: 30000,
  idleTimeoutMillis: 10000,
});

async function testConnection() {
  try {
    console.log('Testing database connection...');

    const client = await pool.connect();
    console.log('✅ Connected successfully');

    const result = await client.query('SELECT COUNT(*) as count FROM printer_configurations');
    console.log(`✅ Query successful: ${result.rows[0].count} printer configurations`);

    client.release();
    console.log('✅ Connection released');

    await pool.end();
    console.log('✅ Pool closed');

  } catch (error) {
    console.error('❌ Connection failed:', error.message);
    process.exit(1);
  }
}

testConnection();