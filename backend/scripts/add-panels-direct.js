/**
 * Add panels directly to pallet (bypassing completion validation)
 * This is a utility script for testing/admin purposes
 */

import 'dotenv/config';
import { databaseManager } from '../config/database.js';

async function addPanelsDirect() {
  const palletNumber = 'PLTMO-2025-9999999';
  const numberOfPanels = 3;
  
  try {
    await databaseManager.initialize();
    const client = await databaseManager.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Get pallet
      const palletResult = await client.query(`
        SELECT 
          p.id,
          p.pallet_number,
          p.mo_id,
          p.current_panel_count,
          p.max_capacity,
          mo.order_number,
          mo.panel_type,
          mo.year_code,
          mo.frame_type,
          mo.backsheet_type,
          mo.next_sequence_number
        FROM pallets p
        JOIN manufacturing_orders mo ON p.mo_id = mo.id
        WHERE p.pallet_number = $1
      `, [palletNumber]);
      
      if (palletResult.rows.length === 0) {
        console.log(`❌ Pallet ${palletNumber} not found`);
        return;
      }
      
      const pallet = palletResult.rows[0];
      console.log(`\n📦 Pallet: ${pallet.pallet_number}`);
      console.log(`📋 MO: ${pallet.order_number}`);
      
      // Get existing panels for this MO
      const existingPanels = await client.query(`
        SELECT 
          p.id,
          p.barcode,
          p.status
        FROM panels p
        LEFT JOIN pallet_panels pp ON p.id = pp.panel_id
        WHERE p.mo_id = $1 AND pp.panel_id IS NULL
        ORDER BY p.created_at ASC
        LIMIT $2
      `, [pallet.mo_id, numberOfPanels]);
      
      let panelsToAdd = existingPanels.rows;
      const needed = numberOfPanels - panelsToAdd.length;
      
      if (needed > 0) {
        console.log(`\n⚠️  Need to create ${needed} more panel(s)`);
        
        // Generate barcodes
        const frameCode = pallet.frame_type === 'SILVER' ? 'W' : 'B';
        const backsheetCode = pallet.backsheet_type === 'TRANSPARENT' ? 'T' : 
                             pallet.backsheet_type === 'WHITE' ? 'W' : 'B';
        const panelCode = pallet.panel_type.replace('TYPE_', '');
        let sequence = pallet.next_sequence_number || 1;
        
        for (let i = 0; i < needed; i++) {
          const sequenceStr = String(sequence).padStart(5, '0');
          const barcode = `CRS${pallet.year_code}${frameCode}${backsheetCode}${panelCode}${sequenceStr}`;
          
          const insertResult = await client.query(`
            INSERT INTO panels (
              barcode, mo_id, panel_type, frame_type, backsheet_type,
              status, current_station_id, wattage_pmax, vmp, imp,
              created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', 1, 500.0, 40.0, 12.5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            RETURNING id, barcode
          `, [
            barcode,
            pallet.mo_id,
            pallet.panel_type,
            pallet.frame_type,
            pallet.backsheet_type
          ]);
          
          panelsToAdd.push(insertResult.rows[0]);
          sequence++;
        }
        
        // Update MO sequence
        await client.query(`
          UPDATE manufacturing_orders
          SET next_sequence_number = $1
          WHERE id = $2
        `, [sequence, pallet.mo_id]);
      }
      
      console.log(`\n📦 Adding ${panelsToAdd.length} panel(s) to pallet:\n`);
      
      // Add panels directly to pallet_panels (bypassing validation by using a workaround)
      let position = pallet.current_panel_count + 1;
      
      for (const panel of panelsToAdd) {
        // Get panel details
        const panelDetails = await client.query(`
          SELECT wattage_pmax, vmp, imp, status
          FROM panels
          WHERE id = $1
        `, [panel.id]);
        
        const details = panelDetails.rows[0];
        
        // Temporarily set panel status to COMPLETED to pass validation
        if (details.status !== 'COMPLETED') {
          // Set all station timestamps first
          const now = new Date();
          await client.query(`
            UPDATE panels
            SET 
              station_1_completed_at = COALESCE(station_1_completed_at, $2::timestamp),
              station_2_completed_at = COALESCE(station_2_completed_at, $3::timestamp),
              station_3_completed_at = COALESCE(station_3_completed_at, $4::timestamp),
              station_4_completed_at = COALESCE(station_4_completed_at, $5::timestamp),
              current_station_id = $6,
              wattage_pmax = COALESCE(wattage_pmax, 500.0),
              vmp = COALESCE(vmp, 40.0),
              imp = COALESCE(imp, 12.5)
            WHERE id = $1
          `, [
            panel.id,
            new Date(now.getTime() - 180000).toISOString(),
            new Date(now.getTime() - 120000).toISOString(),
            new Date(now.getTime() - 60000).toISOString(),
            now.toISOString(),
            4 // current_station_id
          ]);
          
          // Now set status to COMPLETED (timestamps are set, so constraint should pass)
          await client.query(`
            UPDATE panels
            SET status = 'COMPLETED',
                completed_at = CURRENT_TIMESTAMP
            WHERE id = $1
          `, [panel.id]);
        }
        
        // Insert into pallet_panels
        await client.query(`
          INSERT INTO pallet_panels (
            pallet_id, panel_id, position, panel_barcode,
            panel_wattage, panel_vmp, panel_imp, assigned_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
        `, [
          pallet.id,
          panel.id,
          position,
          panel.barcode,
          details.wattage_pmax || 500.0,
          details.vmp || 40.0,
          details.imp || 12.5
        ]);
        
        console.log(`   ✅ Added ${panel.barcode} at position ${position}`);
        position++;
      }
      
      // Update pallet count
      const newCount = pallet.current_panel_count + panelsToAdd.length;
      let newStatus = pallet.status || 'OPEN';
      
      if (newCount >= pallet.max_capacity) {
        newStatus = 'FULL';
      } else if (newCount > 0 && (newStatus === 'OPEN' || newStatus === 'CLOSED')) {
        newStatus = 'ACTIVE';
      }
      
      await client.query(`
        UPDATE pallets
        SET current_panel_count = $1,
            status = $2::pallet_status_type,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $3
      `, [newCount, newStatus, pallet.id]);
      
      await client.query('COMMIT');
      
      console.log(`\n🎉 Successfully added ${panelsToAdd.length} panel(s)!`);
      console.log(`   New count: ${newCount} / ${pallet.max_capacity}`);
      console.log(`   New status: ${newStatus}`);
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await databaseManager.close();
  }
}

addPanelsDirect();

