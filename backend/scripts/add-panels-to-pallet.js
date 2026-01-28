/**
 * Add panels to a pallet
 */

import 'dotenv/config';
import { databaseManager } from '../config/database.js';

async function addPanelsToPallet() {
  const palletNumber = 'PLTMO-2025-9999999';
  const numberOfPanels = 3;
  
  try {
    await databaseManager.initialize();
    const client = await databaseManager.getClient();
    
    try {
      await client.query('BEGIN');
      
      // 1. Get the pallet
      const palletResult = await client.query(`
        SELECT 
          id,
          pallet_number,
          mo_id,
          current_panel_count,
          max_capacity,
          status
        FROM pallets
        WHERE pallet_number = $1
      `, [palletNumber]);
      
      if (palletResult.rows.length === 0) {
        console.log(`❌ Pallet ${palletNumber} not found`);
        return;
      }
      
      const pallet = palletResult.rows[0];
      console.log(`\n📦 Pallet: ${pallet.pallet_number}`);
      console.log(`   MO ID: ${pallet.mo_id}`);
      console.log(`   Current Count: ${pallet.current_panel_count}`);
      console.log(`   Max Capacity: ${pallet.max_capacity}`);
      console.log(`   Status: ${pallet.status}`);
      
      // 2. Get the MO to find panels
      const moResult = await client.query(`
        SELECT order_number, panel_type
        FROM manufacturing_orders
        WHERE id = $1
      `, [pallet.mo_id]);
      
      if (moResult.rows.length === 0) {
        console.log(`❌ Manufacturing order not found`);
        await client.query('ROLLBACK');
        return;
      }
      
      const mo = moResult.rows[0];
      console.log(`\n📋 Manufacturing Order: ${mo.order_number}`);
      console.log(`   Panel Type: ${mo.panel_type}`);
      
      // 3. Find available panels (completed, not on any pallet, from this MO)
      const availablePanels = await client.query(`
        SELECT 
          p.id,
          p.barcode,
          p.status,
          p.wattage_pmax,
          p.vmp,
          p.imp
        FROM panels p
        WHERE p.mo_id = $1
          AND p.status = 'COMPLETED'
          AND NOT EXISTS (
            SELECT 1 FROM pallet_panels pp WHERE pp.panel_id = p.id
          )
        ORDER BY p.created_at ASC
        LIMIT $2
      `, [pallet.mo_id, numberOfPanels]);
      
      if (availablePanels.rows.length < numberOfPanels) {
        console.log(`\n⚠️  Only found ${availablePanels.rows.length} available panel(s), requested ${numberOfPanels}`);
        if (availablePanels.rows.length === 0) {
          console.log(`   No completed panels available for this MO that aren't already on a pallet`);
          await client.query('ROLLBACK');
          return;
        }
      }
      
      console.log(`\n✅ Found ${availablePanels.rows.length} panel(s) to add:\n`);
      
      // 4. Add panels to pallet
      let position = pallet.current_panel_count + 1;
      
      for (const panel of availablePanels.rows) {
        console.log(`   Adding panel ${panel.barcode} at position ${position}`);
        
        // Insert into pallet_panels
        await client.query(`
          INSERT INTO pallet_panels (
            pallet_id,
            panel_id,
            position,
            panel_barcode,
            panel_wattage,
            panel_vmp,
            panel_imp,
            assigned_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
        `, [
          pallet.id,
          panel.id,
          position,
          panel.barcode,
          panel.wattage_pmax,
          panel.vmp,
          panel.imp
        ]);
        
        position++;
      }
      
      // 5. Update pallet count (trigger should do this, but let's be explicit)
      const newCount = pallet.current_panel_count + availablePanels.rows.length;
      await client.query(`
        UPDATE pallets
        SET current_panel_count = $1,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
      `, [newCount, pallet.id]);
      
      // 6. Update pallet status if needed
      if (newCount >= pallet.max_capacity && pallet.status !== 'FULL') {
        await client.query(`
          UPDATE pallets
          SET status = 'FULL',
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `, [pallet.id]);
        console.log(`\n   📦 Pallet status updated to FULL`);
      } else if (newCount > 0 && pallet.status === 'OPEN') {
        await client.query(`
          UPDATE pallets
          SET status = 'ACTIVE',
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `, [pallet.id]);
        console.log(`\n   📦 Pallet status updated to ACTIVE`);
      }
      
      await client.query('COMMIT');
      
      console.log(`\n🎉 Successfully added ${availablePanels.rows.length} panel(s) to pallet ${palletNumber}`);
      console.log(`   New panel count: ${newCount} / ${pallet.max_capacity}`);
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await databaseManager.close();
  }
}

addPanelsToPallet();
