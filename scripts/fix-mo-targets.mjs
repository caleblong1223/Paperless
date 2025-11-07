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
    // Increase target where completed > target to unblock constraints
    const res1 = await client.query(`
      WITH counts AS (
        SELECT mo_id,
               COUNT(*) FILTER (WHERE status = 'COMPLETED') AS completed
        FROM panels
        GROUP BY mo_id
      )
      UPDATE manufacturing_orders mo
      SET target_quantity = c.completed,
          updated_at = CURRENT_TIMESTAMP
      FROM counts c
      WHERE mo.id = c.mo_id
        AND c.completed > mo.target_quantity;
    `);

    // Recompute quantities and status (COMPLETED when completed == target)
    const res2 = await client.query(`
      WITH counts AS (
        SELECT 
          mo_id,
          COUNT(*) FILTER (WHERE status = 'COMPLETED') AS completed,
          COUNT(*) FILTER (WHERE status = 'FAILED') AS failed_raw,
          COUNT(*) FILTER (WHERE status = 'IN_PROGRESS') AS in_prog_raw
        FROM panels
        GROUP BY mo_id
      )
      UPDATE manufacturing_orders mo
      SET 
        completed_quantity = c.completed,
        failed_quantity = LEAST(c.failed_raw, GREATEST(0, mo.target_quantity - c.completed)),
        in_progress_quantity = GREATEST(0, LEAST(c.in_prog_raw, mo.target_quantity - c.completed - LEAST(c.failed_raw, GREATEST(0, mo.target_quantity - c.completed)))),
        status = CASE 
          WHEN c.completed = mo.target_quantity THEN 'COMPLETED'::mo_status_type
          WHEN mo.status = 'COMPLETED'::mo_status_type THEN 'ACTIVE'::mo_status_type
          ELSE mo.status
        END,
        completed_at = CASE WHEN c.completed = mo.target_quantity THEN COALESCE(mo.completed_at, CURRENT_TIMESTAMP) ELSE NULL END,
        updated_at = CURRENT_TIMESTAMP
      FROM counts c
      WHERE mo.id = c.mo_id;
    `);

    console.log(`✅ Increased targets for ${res1.rowCount} MO(s); normalized ${res2.rowCount} MO(s).`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌ Failed to fix MO targets:', err.message);
  process.exit(1);
});
