import 'dotenv/config';
import pg from 'pg';

const { Client } = pg;

async function main() {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'solar_panel_tracking_dev',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'admin123',
  });

  await client.connect();
  
  try {
    const result = await client.query(`
      SELECT id, pallet_number, status, status::text as status_text, current_panel_count, max_capacity
      FROM pallets
      WHERE id = 4;
    `);
    
    if (result.rows.length > 0) {
      console.log('Pallet 4 status:', JSON.stringify(result.rows[0], null, 2));
    } else {
      console.log('Pallet 4 not found');
    }
    
    // Also check all pallets with potentially invalid statuses
    const allResult = await client.query(`
      SELECT id, pallet_number, status::text as status_text, current_panel_count
      FROM pallets
      WHERE status::text NOT IN ('OPEN','FULL','CLOSED','SHIPPED');
    `);
    
    if (allResult.rows.length > 0) {
      console.log('\nPallets with invalid status:', JSON.stringify(allResult.rows, null, 2));
    } else {
      console.log('\nNo pallets with invalid status found');
    }
    
  } catch (error) {
    console.error('❌ Failed to check pallet status:', error.message);
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌ Script failed:', err.message);
  process.exit(1);
});

