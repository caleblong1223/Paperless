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
    const sql = `
      UPDATE manufacturing_orders mo
      SET 
        completed_quantity = (
          SELECT COUNT(*) FROM panels p WHERE p.mo_id = mo.id AND p.status = 'COMPLETED'
        ),
        failed_quantity = (
          SELECT COUNT(*) FROM panels p WHERE p.mo_id = mo.id AND p.status = 'FAILED'
        ),
        in_progress_quantity = (
          SELECT COUNT(*) FROM panels p WHERE p.mo_id = mo.id AND p.status = 'IN_PROGRESS'
        ),
        status = CASE 
          WHEN (
            SELECT COUNT(*) FROM panels p WHERE p.mo_id = mo.id AND p.status = 'COMPLETED'
          ) = mo.target_quantity THEN 'COMPLETED'::mo_status_type
          ELSE 'ACTIVE'::mo_status_type
        END,
        completed_at = CASE 
          WHEN (
            SELECT COUNT(*) FROM panels p WHERE p.mo_id = mo.id AND p.status = 'COMPLETED'
          ) = mo.target_quantity THEN COALESCE(mo.completed_at, CURRENT_TIMESTAMP)
          ELSE NULL
        END,
        updated_at = CURRENT_TIMESTAMP
      WHERE mo.status = 'COMPLETED'::mo_status_type
        AND mo.completed_quantity <> mo.target_quantity;
    `;

    const res = await client.query(sql);
    console.log(`✅ Normalized manufacturing_orders rows: ${res.rowCount}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌ Failed to normalize MOs:', err.message);
  process.exit(1);
});
