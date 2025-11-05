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
    await client.query('BEGIN');
    
    // 1. Fix any pallets with invalid 'COMPLETED' status
    console.log('🔧 Fixing pallets with invalid status...');
    const fixStatusResult = await client.query(`
      UPDATE pallets
      SET status = CASE
        WHEN current_panel_count >= max_capacity THEN 'FULL'::pallet_status_type
        WHEN current_panel_count > 0 THEN 'CLOSED'::pallet_status_type
        ELSE 'OPEN'::pallet_status_type
      END,
      updated_at = CURRENT_TIMESTAMP
      WHERE status::text = 'COMPLETED' OR status::text NOT IN ('OPEN', 'FULL', 'CLOSED', 'SHIPPED');
    `);
    console.log(`   Fixed ${fixStatusResult.rowCount} pallet(s) with invalid status`);
    
    // 2. Find and remove panels from test pallets (identify by barcodes that look like test data)
    // Check for panels that might be test data - panels without proper MO association or with suspicious barcodes
    console.log('🔍 Finding test panels to remove...');
    const testPanelsResult = await client.query(`
      SELECT pp.id, pp.pallet_id, pp.panel_id, p.barcode, p.mo_id
      FROM pallet_panels pp
      JOIN panels p ON pp.panel_id = p.id
      WHERE p.barcode LIKE 'CRS25WT60000%'
        AND p.mo_id IS NULL
      LIMIT 100;
    `);
    
    const testPanelIds = testPanelsResult.rows.map(row => row.panel_id);
    const testPalletIds = [...new Set(testPanelsResult.rows.map(row => row.pallet_id))];
    
    if (testPanelIds.length > 0) {
      console.log(`   Found ${testPanelIds.length} test panel(s) to remove`);
      
      // Remove from pallet_panels
      await client.query(`
        DELETE FROM pallet_panels
        WHERE panel_id = ANY($1::uuid[])
      `, [testPanelIds]);
      
      // Update panels to remove pallet assignment
      await client.query(`
        UPDATE panels
        SET pallet_id = NULL, pallet_position = NULL, updated_at = CURRENT_TIMESTAMP
        WHERE id = ANY($1::uuid[])
      `, [testPanelIds]);
      
      // Delete test panels entirely (they're not real)
      await client.query(`
        DELETE FROM panels
        WHERE id = ANY($1::uuid[])
      `, [testPanelIds]);
      
      // Update pallet statistics for affected pallets
      for (const palletId of testPalletIds) {
        const countResult = await client.query(`
          SELECT COUNT(*)::integer as count
          FROM pallet_panels
          WHERE pallet_id = $1
        `, [palletId]);
        
        const actualCount = parseInt(countResult.rows[0]?.count) || 0;
        
        await client.query(`
          UPDATE pallets
          SET 
            current_panel_count = $1,
            status = CASE
              WHEN $1 = 0 THEN 'OPEN'::pallet_status_type
              WHEN $1 >= max_capacity THEN 'FULL'::pallet_status_type
              ELSE status
            END,
            total_wattage = CASE WHEN $1 = 0 THEN NULL ELSE (
              SELECT COALESCE(SUM(panel_wattage), 0)
              FROM pallet_panels WHERE pallet_id = $2
            ) END,
            avg_wattage = CASE WHEN $1 = 0 THEN NULL ELSE (
              SELECT AVG(panel_wattage)
              FROM pallet_panels WHERE pallet_id = $2
            ) END,
            min_wattage = CASE WHEN $1 = 0 THEN NULL ELSE (
              SELECT MIN(panel_wattage)
              FROM pallet_panels WHERE pallet_id = $2
            ) END,
            max_wattage = CASE WHEN $1 = 0 THEN NULL ELSE (
              SELECT MAX(panel_wattage)
              FROM pallet_panels WHERE pallet_id = $2
            ) END,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `, [actualCount, palletId]);
      }
      
      console.log(`   ✅ Removed ${testPanelIds.length} test panel(s) and updated ${testPalletIds.length} pallet(s)`);
    } else {
      console.log('   No test panels found to remove');
    }
    
    // 3. Clean up empty pallets that might have been created for testing
    console.log('🧹 Cleaning up empty pallets...');
    const emptyPalletsResult = await client.query(`
      DELETE FROM pallets
      WHERE current_panel_count = 0
        AND status = 'OPEN'
        AND created_at > NOW() - INTERVAL '7 days'
        AND id NOT IN (SELECT DISTINCT pallet_id FROM pallet_panels WHERE pallet_id IS NOT NULL)
      RETURNING id;
    `);
    console.log(`   Removed ${emptyPalletsResult.rowCount} empty test pallet(s)`);
    
    await client.query('COMMIT');
    console.log('✅ Cleanup complete!');
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Cleanup failed:', error.message);
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌ Script failed:', err.message);
  process.exit(1);
});

