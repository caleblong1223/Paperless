import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new pg.Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'solar_panel_tracking',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password',
});

async function fix() {
  try {
    await pool.query('SET session_replication_role = replica');
    
    // Update admin user to have all station assignments as array
    await pool.query(
      "UPDATE users SET station_assignments = '[1,2,3,4,5,6,7,8]'::jsonb WHERE username = 'admin'"
    );
    
    await pool.query('SET session_replication_role = DEFAULT');
    
    console.log('✅ Fixed station_assignments for admin user');
    
    // Verify
    const result = await pool.query(
      'SELECT username, station_assignments FROM users WHERE username = $1',
      ['admin']
    );
    console.log('Station assignments:', result.rows[0].station_assignments);
    
    await pool.end();
  } catch (error) {
    console.error('❌ Error:', error.message);
    await pool.end();
    process.exit(1);
  }
}

fix();
