/**
 * Debug Script: Manufacturing Order and Pallet Panel Count Mismatch
 * Investigates why MO shows panels on pallet but pallet shows empty
 */

import 'dotenv/config';
import { databaseManager } from '../config/database.js';

async function debugMOPalletIssue() {
  const moNumber = 'PLTMO-2025-9999999';
  
  try {
    await databaseManager.initialize();
    const client = await databaseManager.getClient();
    
    try {
      console.log(`\n🔍 Investigating MO: ${moNumber}\n`);
      console.log('='.repeat(80));
      
      // 1. Get the manufacturing order
      const moResult = await client.query(`
        SELECT 
          id,
          order_number,
          panel_type,
          target_quantity,
          completed_quantity,
          failed_quantity,
          in_progress_quantity,
          status
        FROM manufacturing_orders
        WHERE order_number = $1
      `, [moNumber]);
      
      if (moResult.rows.length === 0) {
        console.log(`❌ Manufacturing order ${moNumber} not found`);
        return;
      }
      
      const mo = moResult.rows[0];
      console.log('\n📋 Manufacturing Order:');
      console.log(`   ID: ${mo.id}`);
      console.log(`   Order Number: ${mo.order_number}`);
      console.log(`   Panel Type: ${mo.panel_type}`);
      console.log(`   Target Quantity: ${mo.target_quantity}`);
      console.log(`   Completed: ${mo.completed_quantity}`);
      console.log(`   Failed: ${mo.failed_quantity}`);
      console.log(`   In Progress: ${mo.in_progress_quantity}`);
      console.log(`   Status: ${mo.status}`);
      
      // 2. Get all panels for this MO
      const panelsResult = await client.query(`
        SELECT 
          id,
          barcode,
          panel_type,
          mo_id,
          status,
          created_at
        FROM panels
        WHERE mo_id = $1
        ORDER BY created_at DESC
      `, [mo.id]);
      
      console.log(`\n📦 Panels for this MO: ${panelsResult.rows.length}`);
      panelsResult.rows.forEach((panel, idx) => {
        console.log(`   ${idx + 1}. ${panel.barcode} - Status: ${panel.status}`);
      });
      
      // 3. Get all pallets for this MO
      const palletsResult = await client.query(`
        SELECT 
          p.id,
          p.pallet_number,
          p.status,
          p.current_panel_count,
          p.max_capacity,
          p.mo_id,
          p.created_at
        FROM pallets p
        WHERE p.mo_id = $1
        ORDER BY p.created_at DESC
      `, [mo.id]);
      
      console.log(`\n🏭 Pallets for this MO: ${palletsResult.rows.length}`);
      
      for (const pallet of palletsResult.rows) {
        console.log(`\n   Pallet: ${pallet.pallet_number}`);
        console.log(`   Status: ${pallet.status}`);
        console.log(`   Current Panel Count: ${pallet.current_panel_count}`);
        console.log(`   Max Capacity: ${pallet.max_capacity}`);
        console.log(`   MO ID: ${pallet.mo_id}`);
        
        // 4. Get panels actually assigned to this pallet
        const palletPanelsResult = await client.query(`
          SELECT 
            pp.id,
            pp.panel_id,
            pp.pallet_id,
            pp.assigned_at,
            p.barcode,
            p.status as panel_status
          FROM pallet_panels pp
          JOIN panels p ON pp.panel_id = p.id
          WHERE pp.pallet_id = $1
          ORDER BY pp.assigned_at DESC
        `, [pallet.id]);
        
        console.log(`   Panels in pallet_panels table: ${palletPanelsResult.rows.length}`);
        palletPanelsResult.rows.forEach((pp, idx) => {
          console.log(`     ${idx + 1}. ${pp.barcode} - Assigned: ${pp.assigned_at}`);
        });
        
        // 5. Check if there's a mismatch
        if (pallet.current_panel_count !== palletPanelsResult.rows.length) {
          console.log(`\n   ⚠️  MISMATCH DETECTED!`);
          console.log(`   Pallet says: ${pallet.current_panel_count} panels`);
          console.log(`   pallet_panels table has: ${palletPanelsResult.rows.length} panels`);
        }
        
        // 6. Check panels that belong to this MO but might be on other pallets
        const moPanelsOnOtherPallets = await client.query(`
          SELECT 
            p.barcode,
            pp.pallet_id,
            pal.pallet_number
          FROM panels p
          JOIN pallet_panels pp ON p.id = pp.panel_id
          JOIN pallets pal ON pp.pallet_id = pal.id
          WHERE p.mo_id = $1
            AND pp.pallet_id != $2
        `, [mo.id, pallet.id]);
        
        if (moPanelsOnOtherPallets.rows.length > 0) {
          console.log(`\n   ⚠️  Panels from this MO on OTHER pallets: ${moPanelsOnOtherPallets.rows.length}`);
          moPanelsOnOtherPallets.rows.forEach((row, idx) => {
            console.log(`     ${idx + 1}. ${row.barcode} on pallet ${row.pallet_number}`);
          });
        }
      }
      
      // 7. Check for orphaned pallet_panels entries
      const orphanedResult = await client.query(`
        SELECT 
          pp.id,
          pp.panel_id,
          pp.pallet_id,
          p.barcode
        FROM pallet_panels pp
        JOIN panels p ON pp.panel_id = p.id
        JOIN pallets pal ON pp.pallet_id = pal.id
        WHERE pal.mo_id = $1
          AND p.mo_id != $1
      `, [mo.id]);
      
      if (orphanedResult.rows.length > 0) {
        console.log(`\n   ⚠️  Orphaned pallet_panels entries (panels from different MO): ${orphanedResult.rows.length}`);
        orphanedResult.rows.forEach((row, idx) => {
          console.log(`     ${idx + 1}. Panel ${row.barcode} on pallet ${row.pallet_id}`);
        });
      }
      
      // 8. Summary
      console.log('\n' + '='.repeat(80));
      console.log('📊 Summary:');
      console.log(`   Total panels for MO: ${panelsResult.rows.length}`);
      console.log(`   Total pallets for MO: ${palletsResult.rows.length}`);
      
      let totalPanelsOnPallets = 0;
      for (const pallet of palletsResult.rows) {
        const count = await client.query(`
          SELECT COUNT(*) as count
          FROM pallet_panels
          WHERE pallet_id = $1
        `, [pallet.id]);
        totalPanelsOnPallets += parseInt(count.rows[0].count);
        console.log(`   Pallet ${pallet.pallet_number}: ${pallet.current_panel_count} (reported) vs ${count.rows[0].count} (actual)`);
      }
      
      console.log(`   Total panels on pallets: ${totalPanelsOnPallets}`);
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await databaseManager.close();
  }
}

debugMOPalletIssue();



