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
    // Fix pallet 4's status from 'COMPLETED' to a valid enum value
    const result = await client.query(`
      UPDATE pallets
      SET status = CASE
        WHEN current_panel_count >= max_capacity THEN 'FULL'::pallet_status_type
        WHEN current_panel_count > 0 THEN 'CLOSED'::pallet_status_type
        ELSE 'OPEN'::pallet_status_type
      END
      WHERE id = 4 AND status::text = 'COMPLETED';
    `);
    
    console.log(`✅ Fixed ${result.rowCount} pallet(s) with invalid status`);
    
    // Also fix any other pallets with invalid status
    const result2 = await client.query(`
      UPDATE pallets
      SET status = CASE
        WHEN current_panel_count >= max_capacity THEN 'FULL'::pallet_status_type
        WHEN current_panel_count > 0 THEN 'CLOSED'::pallet_status_type
        ELSE 'OPEN'::pallet_status_type
      END
      WHERE status::text NOT IN ('OPEN','FULL','CLOSED','SHIPPED');
    `);
    
    if (result2.rowCount > 0) {
      console.log(`✅ Fixed ${result2.rowCount} additional pallet(s) with invalid status`);
    }
    
  } catch (error) {
    console.error('❌ Failed to fix pallet status:', error.message);
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌ Script failed:', err.message);
  process.exit(1);
});

