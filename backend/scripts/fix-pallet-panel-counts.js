/**
 * Fix Pallet Panel Count Mismatches
 * Finds and fixes pallets where current_panel_count doesn't match actual pallet_panels count
 */

import 'dotenv/config';
import { databaseManager } from '../config/database.js';

async function fixPalletPanelCounts() {
  try {
    await databaseManager.initialize();
    const client = await databaseManager.getClient();
    
    try {
      console.log('\n🔍 Finding pallets with panel count mismatches...\n');
      
      // Find all pallets with mismatches
      const mismatches = await client.query(`
        SELECT 
          p.id,
          p.pallet_number,
          p.mo_id,
          p.current_panel_count as reported_count,
          COUNT(pp.id) as actual_count,
          mo.order_number
        FROM pallets p
        LEFT JOIN pallet_panels pp ON p.id = pp.pallet_id
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        GROUP BY p.id, p.pallet_number, p.mo_id, p.current_panel_count, mo.order_number
        HAVING p.current_panel_count != COUNT(pp.id)
        ORDER BY p.created_at DESC
      `);
      
      if (mismatches.rows.length === 0) {
        console.log('✅ No mismatches found! All pallet counts are correct.');
        return;
      }
      
      console.log(`Found ${mismatches.rows.length} pallet(s) with mismatches:\n`);
      
      for (const pallet of mismatches.rows) {
        console.log(`📦 Pallet: ${pallet.pallet_number}`);
        console.log(`   MO: ${pallet.order_number || 'N/A'}`);
        console.log(`   Reported: ${pallet.reported_count}`);
        console.log(`   Actual: ${pallet.actual_count}`);
        console.log(`   Difference: ${pallet.actual_count - pallet.reported_count}`);
        
        // Fix the count
        await client.query(`
          UPDATE pallets
          SET current_panel_count = $1,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `, [pallet.actual_count, pallet.id]);
        
        console.log(`   ✅ Fixed!\n`);
      }
      
      console.log(`\n🎉 Fixed ${mismatches.rows.length} pallet(s)!`);
      
      // Also check for the specific MO if it exists
      const moSearch = await client.query(`
        SELECT order_number, id
        FROM manufacturing_orders
        WHERE order_number LIKE '%9999999%'
           OR order_number LIKE '%PLTMO%'
        LIMIT 5
      `);
      
      if (moSearch.rows.length > 0) {
        console.log('\n📋 Found MOs matching search:');
        for (const mo of moSearch.rows) {
          console.log(`   ${mo.order_number} (ID: ${mo.id})`);
          
          const pallets = await client.query(`
            SELECT 
              p.pallet_number,
              p.current_panel_count,
              COUNT(pp.id) as actual_count
            FROM pallets p
            LEFT JOIN pallet_panels pp ON p.id = pp.pallet_id
            WHERE p.mo_id = $1
            GROUP BY p.id, p.pallet_number, p.current_panel_count
          `, [mo.id]);
          
          for (const pallet of pallets.rows) {
            console.log(`      Pallet ${pallet.pallet_number}: ${pallet.current_panel_count} reported, ${pallet.actual_count} actual`);
          }
        }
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

fixPalletPanelCounts();



