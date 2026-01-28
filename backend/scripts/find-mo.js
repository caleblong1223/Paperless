/**
 * Find Manufacturing Order by partial number
 */

import 'dotenv/config';
import { databaseManager } from '../config/database.js';

async function findMO() {
  const searchTerm = process.argv[2] || '9999999';
  
  try {
    await databaseManager.initialize();
    const client = await databaseManager.getClient();
    
    try {
      console.log(`\n🔍 Searching for MOs containing: ${searchTerm}\n`);
      
      const result = await client.query(`
        SELECT 
          id,
          order_number,
          panel_type,
          target_quantity,
          completed_quantity,
          failed_quantity,
          in_progress_quantity,
          status,
          created_at
        FROM manufacturing_orders
        WHERE order_number LIKE $1
        ORDER BY created_at DESC
        LIMIT 20
      `, [`%${searchTerm}%`]);
      
      if (result.rows.length === 0) {
        console.log('❌ No manufacturing orders found');
        
        // Show recent MOs
        const recentResult = await client.query(`
          SELECT order_number, status, created_at
          FROM manufacturing_orders
          ORDER BY created_at DESC
          LIMIT 10
        `);
        
        if (recentResult.rows.length > 0) {
          console.log('\n📋 Recent manufacturing orders:');
          recentResult.rows.forEach((mo, idx) => {
            console.log(`   ${idx + 1}. ${mo.order_number} - ${mo.status} (${mo.created_at})`);
          });
        }
        return;
      }
      
      console.log(`Found ${result.rows.length} manufacturing order(s):\n`);
      
      for (const mo of result.rows) {
        console.log(`📋 ${mo.order_number}`);
        console.log(`   ID: ${mo.id}`);
        console.log(`   Panel Type: ${mo.panel_type}`);
        console.log(`   Status: ${mo.status}`);
        console.log(`   Target: ${mo.target_quantity}`);
        console.log(`   Completed: ${mo.completed_quantity}`);
        console.log(`   Failed: ${mo.failed_quantity}`);
        console.log(`   In Progress: ${mo.in_progress_quantity}`);
        
        // Get pallets
        const palletsResult = await client.query(`
          SELECT 
            id,
            pallet_number,
            status,
            current_panel_count,
            max_capacity
          FROM pallets
          WHERE mo_id = $1
          ORDER BY created_at DESC
        `, [mo.id]);
        
        console.log(`\n   🏭 Pallets: ${palletsResult.rows.length}`);
        for (const pallet of palletsResult.rows) {
          const panelCount = await client.query(`
            SELECT COUNT(*) as count
            FROM pallet_panels
            WHERE pallet_id = $1
          `, [pallet.id]);
          
          const actualCount = parseInt(panelCount.rows[0].count);
          const reportedCount = pallet.current_panel_count;
          
          console.log(`      ${pallet.pallet_number}: ${reportedCount} reported, ${actualCount} actual`);
          
          if (reportedCount !== actualCount) {
            console.log(`         ⚠️  MISMATCH!`);
          }
        }
        
        console.log('');
      }
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await databaseManager.close();
  }
}

findMO();



