/**
 * Check panels for MO and add test panels if needed
 */

import 'dotenv/config';
import { databaseManager } from '../config/database.js';

async function checkAndAddPanels() {
  const palletNumber = 'PLTMO-2025-9999999';
  const numberOfPanels = 3;
  
  try {
    await databaseManager.initialize();
    const client = await databaseManager.getClient();
    
    try {
      await client.query('BEGIN');
      
      // 1. Get the pallet and MO
      const palletResult = await client.query(`
        SELECT 
          p.id as pallet_id,
          p.pallet_number,
          p.mo_id,
          p.current_panel_count,
          p.max_capacity,
          p.status,
          mo.order_number,
          mo.panel_type
        FROM pallets p
        JOIN manufacturing_orders mo ON p.mo_id = mo.id
        WHERE p.pallet_number = $1
      `, [palletNumber]);
      
      if (palletResult.rows.length === 0) {
        console.log(`❌ Pallet ${palletNumber} not found`);
        return;
      }
      
      const { pallet_id, mo_id, order_number, panel_type, current_panel_count, max_capacity, status } = palletResult.rows[0];
      
      console.log(`\n📦 Pallet: ${palletNumber}`);
      console.log(`📋 MO: ${order_number} (${panel_type})`);
      console.log(`   Current: ${current_panel_count} / ${max_capacity}`);
      
      // 2. Check all panels for this MO
      const allPanels = await client.query(`
        SELECT 
          p.id,
          p.barcode,
          p.status,
          CASE WHEN pp.pallet_id IS NULL THEN 'Not on pallet' ELSE 'On pallet ' || pp.pallet_id::text END as pallet_status
        FROM panels p
        LEFT JOIN pallet_panels pp ON p.id = pp.panel_id
        WHERE p.mo_id = $1
        ORDER BY p.created_at DESC
      `, [mo_id]);
      
      console.log(`\n📊 Total panels for this MO: ${allPanels.rows.length}`);
      allPanels.rows.forEach((p, idx) => {
        console.log(`   ${idx + 1}. ${p.barcode} - ${p.status} - ${p.pallet_status}`);
      });
      
      // 3. Complete existing IN_PROGRESS panels first, then find or create panels
      const inProgressPanels = allPanels.rows.filter(p => 
        p.pallet_status === 'Not on pallet' && p.status === 'IN_PROGRESS'
      );
      
      // Complete existing IN_PROGRESS panels
      if (inProgressPanels.length > 0) {
        console.log(`\n🔄 Completing ${inProgressPanels.length} IN_PROGRESS panel(s)...`);
        
        const userResult = await client.query(`
          SELECT id FROM users WHERE is_active = true ORDER BY id LIMIT 1
        `);
        const inspectorId = userResult.rows[0]?.id;
        
        if (inspectorId) {
          const stationsResult = await client.query(`
            SELECT id, station_number FROM stations WHERE station_number IN (1, 2, 3, 4) ORDER BY station_number
          `);
          const stationIds = {};
          stationsResult.rows.forEach(s => { stationIds[s.station_number] = s.id; });
          
          const criteriaByStation = {
            1: { string_spacing: true, insulation: true, nubs_trimmed: true, solder_joints: true, mirror_examination: true, polarity: true },
            2: { bubbles: true, delamination: true, edge_seal: true },
            3: { frame_alignment: true, corner_seals: true },
            4: { wattage: true, vmp: true, imp: true }
          };
          
          for (const panel of inProgressPanels) {
            // Get existing timestamps to maintain progression
            const panelData = await client.query(`
              SELECT 
                station_1_completed_at,
                station_2_completed_at,
                station_3_completed_at,
                station_4_completed_at,
                created_at
              FROM panels
              WHERE id = $1
            `, [panel.id]);
            
            const existing = panelData.rows[0];
            const baseTime = existing.created_at ? new Date(existing.created_at) : new Date();
            
            // Set timestamps in proper progression order (each after the previous)
            const t1 = existing.station_1_completed_at || new Date(baseTime.getTime() + 60000);  // +1 min
            const t2 = existing.station_2_completed_at || new Date(baseTime.getTime() + 120000); // +2 min
            const t3 = existing.station_3_completed_at || new Date(baseTime.getTime() + 180000); // +3 min
            const t4 = existing.station_4_completed_at || new Date(baseTime.getTime() + 240000); // +4 min
            
            // Set timestamps and electrical data first (but keep status as IN_PROGRESS for now)
            await client.query(`
              UPDATE panels SET 
                station_1_completed_at = COALESCE(station_1_completed_at, $2::timestamp),
                station_2_completed_at = COALESCE(station_2_completed_at, $3::timestamp),
                station_3_completed_at = COALESCE(station_3_completed_at, $4::timestamp),
                station_4_completed_at = COALESCE(station_4_completed_at, $5::timestamp),
                wattage_pmax = COALESCE(wattage_pmax, 500.0),
                vmp = COALESCE(vmp, 40.0),
                imp = COALESCE(imp, 12.5),
                current_station_id = $6
              WHERE id = $1
            `, [
              panel.id,
              t1 instanceof Date ? t1.toISOString() : t1,
              t2 instanceof Date ? t2.toISOString() : t2,
              t3 instanceof Date ? t3.toISOString() : t3,
              t4 instanceof Date ? t4.toISOString() : t4,
              stationIds[4]
            ]);
            
            // Now create all 4 inspections (the trigger will see timestamps are set and allow completion)
            for (let stationNum = 1; stationNum <= 4; stationNum++) {
              if (stationIds[stationNum]) {
                await client.query(`
                  INSERT INTO inspections (
                    panel_id, station_id, inspector_id, overall_result, 
                    criteria_results, notes, inspection_completed_at
                  ) VALUES ($1, $2, $3, true, $4::jsonb, 'Auto-completed for pallet assignment', CURRENT_TIMESTAMP)
                  ON CONFLICT (panel_id, station_id) DO NOTHING
                `, [panel.id, stationIds[stationNum], inspectorId, JSON.stringify(criteriaByStation[stationNum])]);
              }
            }
            
            // Final update to set status and completed_at (keep current_station_id set to station 4)
            await client.query(`
              UPDATE panels SET 
                status = 'COMPLETED',
                completed_at = $2::timestamp,
                current_station_id = $3,
                updated_at = CURRENT_TIMESTAMP
              WHERE id = $1
            `, [panel.id, t4 instanceof Date ? t4.toISOString() : t4, stationIds[4]]);
          }
        }
      }
      
      // Now find completed panels
      const availablePanels = allPanels.rows.filter(p => 
        p.pallet_status === 'Not on pallet' && p.status === 'COMPLETED'
      );
      
      // Re-query to get updated statuses
      const updatedPanels = await client.query(`
        SELECT 
          p.id,
          p.barcode,
          p.status,
          CASE WHEN pp.pallet_id IS NULL THEN 'Not on pallet' ELSE 'On pallet ' || pp.pallet_id::text END as pallet_status
        FROM panels p
        LEFT JOIN pallet_panels pp ON p.id = pp.panel_id
        WHERE p.mo_id = $1 AND p.status = 'COMPLETED' AND pp.pallet_id IS NULL
        ORDER BY p.created_at ASC
        LIMIT $2
      `, [mo_id, numberOfPanels]);
      
      let panelsToAdd = updatedPanels.rows;
      
      if (panelsToAdd.length < numberOfPanels) {
        // Need to create more test panels
        const needed = numberOfPanels - panelsToAdd.length;
        console.log(`\n⚠️  Only ${panelsToAdd.length} completed panel(s) available, need to create ${needed} more`);
        
        // Get MO barcode parameters
        const moDetails = await client.query(`
          SELECT year_code, frame_type, backsheet_type, next_sequence_number
          FROM manufacturing_orders
          WHERE id = $1
        `, [mo_id]);
        
        if (moDetails.rows.length === 0 || !moDetails.rows[0].year_code) {
          console.log(`\n❌ MO missing barcode parameters. Cannot generate valid barcodes.`);
          await client.query('ROLLBACK');
          return;
        }
        
        const moParams = moDetails.rows[0];
        const frameCode = moParams.frame_type === 'SILVER' ? 'W' : 'B';
        const backsheetCode = moParams.backsheet_type === 'TRANSPARENT' ? 'T' : 
                             moParams.backsheet_type === 'WHITE' ? 'W' : 'B';
        
        // Convert panel type to barcode format (TYPE_144 -> 144, 200WT -> 200WT, etc.)
        let panelCode = panel_type.replace('TYPE_', '');
        
        // Get next sequence number
        let sequence = moParams.next_sequence_number || 1;
        
        // Create new test panels with proper barcode format
        for (let i = 0; i < needed; i++) {
          const sequenceStr = String(sequence).padStart(5, '0');
          const barcode = `CRS${moParams.year_code}${frameCode}${backsheetCode}${panelCode}${sequenceStr}`;
          
          // Create panel as IN_PROGRESS first (workflow constraint)
          const insertResult = await client.query(`
            INSERT INTO panels (
              barcode,
              mo_id,
              panel_type,
              frame_type,
              backsheet_type,
              status,
              current_station_id,
              wattage_pmax,
              vmp,
              imp,
              created_at,
              updated_at
            ) VALUES ($1, $2, $3, $4, $5, 'IN_PROGRESS', 4, $6, $7, $8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            RETURNING id, barcode
          `, [
            barcode,
            mo_id,
            panel_type,
            moParams.frame_type,
            moParams.backsheet_type,
            500.0, // wattage
            40.0,  // vmp
            12.5   // imp
          ]);
          
          const newPanel = insertResult.rows[0];
          
          // Get a user ID for inspector
          const userResult = await client.query(`
            SELECT id FROM users WHERE is_active = true ORDER BY id LIMIT 1
          `);
          const inspectorId = userResult.rows[0]?.id || null;
          
          if (inspectorId) {
            // Get all station IDs first
            const stationsResult = await client.query(`
              SELECT id, station_number FROM stations WHERE station_number IN (1, 2, 3, 4) ORDER BY station_number
            `);
            
            const stations = stationsResult.rows;
            const stationIds = {};
            stations.forEach(s => { stationIds[s.station_number] = s.id; });
            
            // Create inspection records for all 4 stations first (without triggering completion)
            const criteriaByStation = {
              1: { string_spacing: true, insulation: true, nubs_trimmed: true, solder_joints: true, mirror_examination: true, polarity: true },
              2: { bubbles: true, delamination: true, edge_seal: true },
              3: { frame_alignment: true, corner_seals: true },
              4: { wattage: true, vmp: true, imp: true }
            };
            
            // Insert inspections for stations 1-3 first (these won't trigger completion)
            for (let stationNum = 1; stationNum <= 3; stationNum++) {
              if (stationIds[stationNum]) {
                await client.query(`
                  INSERT INTO inspections (
                    panel_id, station_id, inspector_id, overall_result, 
                    criteria_results, notes, inspection_completed_at
                  ) VALUES ($1, $2, $3, true, $4::jsonb, 'Test panel - auto-completed', CURRENT_TIMESTAMP)
                  ON CONFLICT (panel_id, station_id) DO NOTHING
                `, [newPanel.id, stationIds[stationNum], inspectorId, JSON.stringify(criteriaByStation[stationNum])]);
              }
            }
            
            // Now insert station 4 inspection (this will trigger completion since all 4 exist)
            if (stationIds[4]) {
              await client.query(`
                INSERT INTO inspections (
                  panel_id, station_id, inspector_id, overall_result, 
                  criteria_results, notes, inspection_completed_at
                ) VALUES ($1, $2, $3, true, $4::jsonb, 'Test panel - auto-completed', CURRENT_TIMESTAMP)
                ON CONFLICT (panel_id, station_id) DO NOTHING
              `, [newPanel.id, stationIds[4], inspectorId, JSON.stringify(criteriaByStation[4])]);
            }
            
            // Use the same approach as force-complete: set all timestamps in sequence
            const now = new Date();
            const t1 = new Date(now.getTime() - 180000); // -3 min
            const t2 = new Date(now.getTime() - 120000); // -2 min
            const t3 = new Date(now.getTime() - 60000);  // -1 min
            const t4 = now;                               // now
            
            await client.query(`
              UPDATE panels
              SET 
                station_1_completed_at = $1,
                station_2_completed_at = $2,
                station_3_completed_at = $3,
                station_4_completed_at = $4,
                completed_at = $4,
                status = 'COMPLETED',
                current_station_id = $5,
                updated_at = CURRENT_TIMESTAMP
              WHERE id = $6
                AND EXISTS (
                  SELECT 1 FROM inspections 
                  WHERE panel_id = $6 AND station_id IN (
                    SELECT id FROM stations WHERE station_number IN (1, 2, 3, 4)
                  )
                  GROUP BY panel_id
                  HAVING COUNT(DISTINCT station_id) = 4
                )
            `, [t1, t2, t3, t4, stationIds[4], newPanel.id]);
          }
          
          panelsToAdd.push({ id: newPanel.id, barcode: newPanel.barcode, status: 'COMPLETED' });
          console.log(`   Created and completed test panel: ${newPanel.barcode}`);
          sequence++;
        }
        
        // Update MO sequence number
        await client.query(`
          UPDATE manufacturing_orders
          SET next_sequence_number = $1
          WHERE id = $2
        `, [sequence, mo_id]);
      }
      
      // 4. Add panels to pallet
      console.log(`\n📦 Adding ${panelsToAdd.length} panel(s) to pallet:\n`);
      
      let position = current_panel_count + 1;
      
      for (const panel of panelsToAdd) {
        // Get panel details
        const panelDetails = await client.query(`
          SELECT wattage_pmax, vmp, imp
          FROM panels
          WHERE id = $1
        `, [panel.id]);
        
        const details = panelDetails.rows[0];
        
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
          pallet_id,
          panel.id,
          position,
          panel.barcode,
          details.wattage_pmax,
          details.vmp,
          details.imp
        ]);
        
        console.log(`   ✅ Added ${panel.barcode} at position ${position}`);
        position++;
      }
      
      // 5. Update pallet
      const newCount = current_panel_count + panelsToAdd.length;
      let newStatus = status;
      
      if (newCount >= max_capacity) {
        newStatus = 'FULL';
      } else if (newCount > 0 && status === 'OPEN') {
        newStatus = 'ACTIVE';
      } else if (newCount > 0 && status === 'CLOSED') {
        newStatus = 'ACTIVE';
      }
      
      await client.query(`
        UPDATE pallets
        SET current_panel_count = $1,
            status = $2,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = $3
      `, [newCount, newStatus, pallet_id]);
      
      await client.query('COMMIT');
      
      console.log(`\n🎉 Successfully added ${panelsToAdd.length} panel(s)!`);
      console.log(`   New count: ${newCount} / ${max_capacity}`);
      console.log(`   New status: ${newStatus}`);
      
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

checkAndAddPanels();

