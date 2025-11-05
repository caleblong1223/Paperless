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
      WITH counts AS (
        SELECT 
          mo_id,
          COUNT(*) FILTER (WHERE status = 'COMPLETED') AS completed,
          COUNT(*) FILTER (WHERE status = 'FAILED') AS failed_raw,
          COUNT(*) FILTER (WHERE status = 'IN_PROGRESS') AS in_prog_raw
        FROM panels
        GROUP BY mo_id
      ), caps AS (
        SELECT 
          mo.id AS id,
          mo.target_quantity,
          c.completed,
          c.failed_raw,
          c.in_prog_raw,
          LEAST(c.failed_raw, GREATEST(0, mo.target_quantity - c.completed)) AS failed_capped,
          GREATEST(
            0,
            LEAST(
              c.in_prog_raw,
              mo.target_quantity - c.completed - LEAST(c.failed_raw, GREATEST(0, mo.target_quantity - c.completed))
            )
          ) AS in_prog_capped
        FROM manufacturing_orders mo
        JOIN counts c ON c.mo_id = mo.id
      )
      UPDATE manufacturing_orders mo
      SET 
        completed_quantity = c.completed,
        failed_quantity = c.failed_capped,
        in_progress_quantity = c.in_prog_capped,
        status = CASE 
          WHEN c.completed = mo.target_quantity THEN 'COMPLETED'::mo_status_type
          WHEN mo.status = 'COMPLETED'::mo_status_type THEN 'ACTIVE'::mo_status_type
          ELSE mo.status
        END,
        completed_at = CASE 
          WHEN c.completed = mo.target_quantity THEN COALESCE(mo.completed_at, CURRENT_TIMESTAMP)
          ELSE NULL
        END,
        updated_at = CURRENT_TIMESTAMP
      FROM caps c
      WHERE mo.id = c.id;
    `;

    const res = await client.query(sql);
    console.log(`✅ Reconciled MO quantities with caps: ${res.rowCount}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌ Failed to reconcile MOs:', err.message);
  process.exit(1);
});
