import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: join(__dirname, '.env') });

const { Pool } = pg;

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'solar_panel_tracking',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
});

async function fillPalletForDebug() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Get current pallet (pallet ID 5 based on logs)
    const palletQuery = `
      SELECT id, pallet_number, max_capacity, current_panel_count, mo_id, panel_type, line_assignment
      FROM pallets
      WHERE id = 5 AND status = 'OPEN'
      LIMIT 1
    `;
    
    const palletResult = await client.query(palletQuery);
    
    if (palletResult.rows.length === 0) {
      throw new Error('Pallet 5 not found or not OPEN');
    }
    
    const pallet = palletResult.rows[0];
    console.log(`Found pallet: ${pallet.pallet_number}`);
    console.log(`Current count: ${pallet.current_panel_count}/${pallet.max_capacity}`);
    
    // Calculate how many panels we need to add
    const currentCount = parseInt(pallet.current_panel_count) || 0;
    const targetCount = 24; // Fill to 24/25
    const panelsNeeded = targetCount - currentCount;
    
    if (panelsNeeded <= 0) {
      console.log(`Pallet already has ${currentCount} panels. Need to remove some first.`);
      // Get existing panels on pallet
      const existingQuery = `
        SELECT pp.panel_id, p.barcode
        FROM pallet_panels pp
        JOIN panels p ON pp.panel_id = p.id
        WHERE pp.pallet_id = $1
        ORDER BY pp.position DESC
        LIMIT ${Math.abs(panelsNeeded)}
      `;
      const existingResult = await client.query(existingQuery, [pallet.id]);
      
      if (existingResult.rows.length > 0) {
        console.log(`Removing ${existingResult.rows.length} panels to get to 24...`);
        for (const row of existingResult.rows) {
          await client.query(
            'DELETE FROM pallet_panels WHERE pallet_id = $1 AND panel_id = $2',
            [pallet.id, row.panel_id]
          );
          await client.query(
            'UPDATE panels SET pallet_id = NULL, pallet_position = NULL WHERE id = $1',
            [row.panel_id]
          );
        }
      }
    }
    
    // Get station ID for station 4 on the pallet's line
    const stationQuery = `
      SELECT id FROM stations 
      WHERE station_number = 4 AND line = $1
      LIMIT 1
    `;
    const stationResult = await client.query(stationQuery, [pallet.line_assignment || 'LINE_1']);
    const station4Id = stationResult.rows[0]?.id;
    
    if (!station4Id) {
      throw new Error(`Station 4 not found for line ${pallet.line_assignment || 'LINE_1'}`);
    }
    
    // Find or create completed panels that match the pallet's requirements
    const findPanelsQuery = `
      SELECT id, barcode, wattage_pmax, vmp, imp
      FROM panels
      WHERE status = 'COMPLETED'
        AND (mo_id = $1 OR $1 IS NULL)
        AND (panel_type = $2 OR $2 IS NULL)
        AND (line_assignment = $3 OR $3 IS NULL)
        AND (pallet_id IS NULL OR pallet_id != $4)
        AND station_4_completed_at IS NOT NULL
      ORDER BY created_at DESC
      LIMIT ${panelsNeeded > 0 ? panelsNeeded : 100}
    `;
    
    const panelsResult = await client.query(findPanelsQuery, [
      pallet.mo_id,
      pallet.panel_type,
      pallet.line_assignment,
      pallet.id
    ]);
    
    let panelsToAdd = panelsResult.rows;
    
    // If we don't have enough panels, create some
    if (panelsToAdd.length < Math.abs(panelsNeeded)) {
      const createCount = Math.abs(panelsNeeded) - panelsToAdd.length;
      console.log(`Creating ${createCount} new completed panels...`);
      
      // Get MO info for barcode generation
      const moQuery = `SELECT order_number FROM manufacturing_orders WHERE id = $1`;
      const moResult = await client.query(moQuery, [pallet.mo_id]);
      const moNumber = moResult.rows[0]?.order_number || 'MO001';
      
      for (let i = 0; i < createCount; i++) {
        // Generate a barcode in format: CRSYYFBPP#####
        // CRS25WT6000001 = CRS + 25(year) + W(frame) + T(backsheet) + 60(panel type) + 00001(sequence)
        const year = '25';
        const frame = 'W'; // W=silver, B=black
        const backsheet = 'T'; // T=transparent, W=white, B=black
        const panelType = '60'; // 36, 40, 60, 72, or 144
        const sequence = String(Date.now() % 100000 + i).padStart(5, '0');
        const barcode = `CRS${year}${frame}${backsheet}${panelType}${sequence}`;
        
        // Parse barcode to extract frame_type and backsheet_type
        const frameChar = barcode[5]; // Position 6 (0-indexed: 5)
        const backsheetChar = barcode[6]; // Position 7 (0-indexed: 6)
        
        let frameType = 'SILVER'; // W = SILVER, B = BLACK
        if (frameChar === 'B') frameType = 'BLACK';
        
        let backsheetType = 'TRANSPARENT'; // T = TRANSPARENT, W = WHITE, B = BLACK
        if (backsheetChar === 'W') backsheetType = 'WHITE';
        else if (backsheetChar === 'B') backsheetType = 'BLACK';
        
        // Create panel with electrical data (required for completed panels)
        const wattage = 600.0 + (Math.random() * 10); // Random wattage between 600-610
        const vmp = 40.0 + (Math.random() * 2); // Random VMP between 40-42
        const imp = 14.5 + (Math.random() * 0.5); // Random IMP between 14.5-15
        
        // Set station completion timestamps to satisfy workflow progression
        const now = new Date();
        const station1Time = new Date(now.getTime() - 4 * 60000); // 4 minutes ago
        const station2Time = new Date(now.getTime() - 3 * 60000); // 3 minutes ago
        const station3Time = new Date(now.getTime() - 2 * 60000); // 2 minutes ago
        const station4Time = new Date(now.getTime() - 1 * 60000); // 1 minute ago
        
        const createPanelQuery = `
          INSERT INTO panels (
            mo_id, barcode, panel_type, frame_type, backsheet_type, line_assignment, status,
            current_station_id,
            wattage_pmax, vmp, imp, 
            station_1_completed_at, station_2_completed_at, station_3_completed_at, station_4_completed_at,
            created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED', $7, $8, $9, $10, $11, $12, $13, $14, NOW())
          RETURNING id, barcode, wattage_pmax, vmp, imp
        `;
        
        const newPanel = await client.query(createPanelQuery, [
          pallet.mo_id,
          barcode,
          pallet.panel_type || 'TYPE_60',
          frameType,
          backsheetType,
          pallet.line_assignment || 'LINE_1',
          station4Id,
          wattage,
          vmp,
          imp,
          station1Time,
          station2Time,
          station3Time,
          station4Time
        ]);
        
        panelsToAdd.push(newPanel.rows[0]);
      }
    }
    
    // Get current position count
    const positionQuery = `
      SELECT COALESCE(MAX(position), 0) as max_position
      FROM pallet_panels
      WHERE pallet_id = $1
    `;
    const positionResult = await client.query(positionQuery, [pallet.id]);
    let nextPosition = parseInt(positionResult.rows[0].max_position) + 1;
    
    // Temporarily disable ALL triggers that might interfere
    await client.query(`
      DO $$
      BEGIN
        ALTER TABLE pallet_panels DISABLE TRIGGER ALL;
        ALTER TABLE pallets DISABLE TRIGGER ALL;
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;
    `);
    
    // Add panels to pallet (up to 24 total)
    const panelsToAddCount = Math.min(panelsToAdd.length, Math.abs(panelsNeeded));
    console.log(`Adding ${panelsToAddCount} panels to pallet...`);
    
    for (let i = 0; i < panelsToAddCount && nextPosition <= 24; i++) {
      const panel = panelsToAdd[i];
      
      // Insert into pallet_panels
      await client.query(`
        INSERT INTO pallet_panels (
          pallet_id, panel_id, position, panel_barcode,
          panel_wattage, panel_vmp, panel_imp, assigned_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `, [
        pallet.id,
        panel.id,
        nextPosition,
        panel.barcode,
        panel.wattage_pmax || 600.0,
        panel.vmp || null,
        panel.imp || null
      ]);
      
      // Update panel's pallet assignment
      await client.query(`
        UPDATE panels
        SET pallet_id = $1, pallet_position = $2
        WHERE id = $3
      `, [pallet.id, nextPosition, panel.id]);
      
      nextPosition++;
    }
    
    // Update pallet statistics manually
    await client.query(`
      UPDATE pallets
      SET 
        current_panel_count = (
          SELECT COUNT(*) FROM pallet_panels WHERE pallet_id = $1
        ),
        total_wattage = (
          SELECT COALESCE(SUM(panel_wattage), 0) FROM pallet_panels WHERE pallet_id = $1
        ),
        avg_wattage = (
          SELECT COALESCE(AVG(panel_wattage), 0) FROM pallet_panels WHERE pallet_id = $1
        ),
        min_wattage = (
          SELECT COALESCE(MIN(panel_wattage), 0) FROM pallet_panels WHERE pallet_id = $1
        ),
        max_wattage = (
          SELECT COALESCE(MAX(panel_wattage), 0) FROM pallet_panels WHERE pallet_id = $1
        ),
        last_panel_added_at = (
          SELECT MAX(assigned_at) FROM pallet_panels WHERE pallet_id = $1
        ),
        status = CASE 
          WHEN (SELECT COUNT(*) FROM pallet_panels WHERE pallet_id = $1) >= max_capacity THEN 'FULL'::pallet_status_type
          ELSE 'OPEN'::pallet_status_type
        END
      WHERE id = $1
    `, [pallet.id]);
    
    // Re-enable ALL triggers
    await client.query(`
      DO $$
      BEGIN
        ALTER TABLE pallet_panels ENABLE TRIGGER ALL;
        ALTER TABLE pallets ENABLE TRIGGER ALL;
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;
    `);
    
    // Get final count
    const finalCountQuery = `
      SELECT current_panel_count, max_capacity
      FROM pallets
      WHERE id = $1
    `;
    const finalCountResult = await client.query(finalCountQuery, [pallet.id]);
    const finalCount = finalCountResult.rows[0];
    
    console.log(`\n✅ Pallet filled to: ${finalCount.current_panel_count}/${finalCount.max_capacity}`);
    
    // Create a panel for the 25th slot
    // Format: CRSYYFBPP#####
    const year = '25';
    const frame = 'W'; // W=silver, B=black
    const backsheet = 'T'; // T=transparent, W=white, B=black
    const panelType = '60'; // 36, 40, 60, 72, or 144
    const sequence = String(Date.now() % 100000 + 25).padStart(5, '0');
    const barcode25 = `CRS${year}${frame}${backsheet}${panelType}${sequence}`;
    // Parse barcode to extract frame_type and backsheet_type
    const frameChar25 = barcode25[5]; // Position 6 (0-indexed: 5)
    const backsheetChar25 = barcode25[6]; // Position 7 (0-indexed: 6)
    
    let frameType25 = 'SILVER'; // W = SILVER, B = BLACK
    if (frameChar25 === 'B') frameType25 = 'BLACK';
    
    let backsheetType25 = 'TRANSPARENT'; // T = TRANSPARENT, W = WHITE, B = BLACK
    if (backsheetChar25 === 'W') backsheetType25 = 'WHITE';
    else if (backsheetChar25 === 'B') backsheetType25 = 'BLACK';
    
    // Add electrical data for the 25th panel
    const wattage25 = 600.0;
    const vmp25 = 40.5;
    const imp25 = 14.8;
    
    // Set station completion timestamps to satisfy workflow progression
    const now25 = new Date();
    const station1Time25 = new Date(now25.getTime() - 4 * 60000); // 4 minutes ago
    const station2Time25 = new Date(now25.getTime() - 3 * 60000); // 3 minutes ago
    const station3Time25 = new Date(now25.getTime() - 2 * 60000); // 2 minutes ago
    const station4Time25 = new Date(now25.getTime() - 1 * 60000); // 1 minute ago
    
    const create25thQuery = `
      INSERT INTO panels (
        mo_id, barcode, panel_type, frame_type, backsheet_type, line_assignment, status,
        current_station_id,
        wattage_pmax, vmp, imp, 
        station_1_completed_at, station_2_completed_at, station_3_completed_at, station_4_completed_at,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED', $7, $8, $9, $10, $11, $12, $13, $14, NOW())
      RETURNING id, barcode
    `;
    
    const panel25Result = await client.query(create25thQuery, [
      pallet.mo_id,
      barcode25,
      pallet.panel_type || 'TYPE_60',
      frameType25,
      backsheetType25,
      pallet.line_assignment || 'LINE_1',
      station4Id,
      wattage25,
      vmp25,
      imp25,
      station1Time25,
      station2Time25,
      station3Time25,
      station4Time25
    ]);
    
    const panel25 = panel25Result.rows[0];
    
    await client.query('COMMIT');
    
    console.log(`\n🎯 Use this barcode to add the 25th panel:`);
    console.log(`   ${panel25.barcode}`);
    console.log(`\nThis panel is ready to be added and will complete the pallet.`);
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

fillPalletForDebug().catch(console.error);

