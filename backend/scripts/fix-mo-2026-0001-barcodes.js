#!/usr/bin/env node
/**
 * Fix barcodes for MO-2026-0001
 * Updates 4-digit sequence numbers to 5-digit format
 * 
 * Usage: node backend/scripts/fix-mo-2026-0001-barcodes.js
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('FixMOBarcodes');

async function fixBarcodes() {
  let client;
  
  try {
    // Initialize database connection
    await databaseManager.initialize();
    logger.info('Database connection initialized');
    
    // Get the MO ID for MO-2026-0001
    const moQuery = `
      SELECT id, order_number
      FROM manufacturing_orders
      WHERE order_number = 'MO-2026-0001'
      LIMIT 1
    `;
    
    const moResult = await databaseManager.query(moQuery);
    
    if (moResult.rows.length === 0) {
      logger.error('Manufacturing order MO-2026-0001 not found');
      process.exit(1);
    }
    
    const moId = moResult.rows[0].id;
    const orderNumber = moResult.rows[0].order_number;
    
    logger.info('Found manufacturing order', { moId, orderNumber });
    
    // Get all barcodes for this MO that have 4-digit sequences
    // Check for barcodes ending with exactly 4 digits (with or without M modifier)
    const barcodesQuery = `
      SELECT id, barcode, sequence_number
      FROM mo_barcodes
      WHERE mo_id = $1
        AND deleted_at IS NULL
        AND (
          -- Barcodes without M modifier ending in 4 digits
          (barcode ~ '^CRS\\d{2}[WB][TWB](36|40|60|72|144)\\d{4}$')
          OR
          -- Barcodes with M modifier ending in 4 digits
          (barcode ~ '^CRS\\d{2}[WB][TWB](36|40|60|72|144)M\\d{4}$')
        )
      ORDER BY sequence_number ASC
    `;
    
    const barcodesResult = await databaseManager.query(barcodesQuery, [moId]);
    
    if (barcodesResult.rows.length === 0) {
      logger.info('No barcodes with 4-digit sequences found for this MO');
      process.exit(0);
    }
    
    logger.info(`Found ${barcodesResult.rows.length} barcodes to fix`);
    
    // Start transaction
    client = await databaseManager.getClient();
    await client.query('BEGIN');
    
    let fixedCount = 0;
    let errorCount = 0;
    
    for (const row of barcodesResult.rows) {
      try {
        // Extract the barcode components
        // Format: CRSYYFBPP#### or CRSYYFBPP####M####
        const barcode = row.barcode;
        
        // Check if it has an M modifier (for 220M6 panels)
        const hasModifier = /CRS\d{2}[WB][TWB](36|40|60|72|144)M\d{4}$/.test(barcode);
        
        if (hasModifier) {
          // Format: CRS26WT72M0001 -> CRS26WT72M00001
          // Extract everything before the last 4 digits, then pad the sequence
          const match = barcode.match(/^(CRS\d{2}[WB][TWB](36|40|60|72|144)M)(\d{4})$/);
          if (match) {
            const prefix = match[1];
            const sequence = parseInt(match[3]);
            const newBarcode = `${prefix}${String(sequence).padStart(5, '0')}`;
            
            // Check if the new barcode already exists
            const checkQuery = `
              SELECT id FROM mo_barcodes WHERE barcode = $1 AND id != $2 AND deleted_at IS NULL
            `;
            const checkResult = await client.query(checkQuery, [newBarcode, row.id]);
            
            if (checkResult.rows.length > 0) {
              logger.warn('New barcode already exists, skipping', {
                old: barcode,
                new: newBarcode,
                id: row.id,
                existingId: checkResult.rows[0].id
              });
              errorCount++;
              continue;
            }
            
            // Update the barcode
            const updateQuery = `
              UPDATE mo_barcodes
              SET barcode = $1, updated_at = CURRENT_TIMESTAMP
              WHERE id = $2
            `;
            await client.query(updateQuery, [newBarcode, row.id]);
            
            logger.info('Fixed barcode with modifier', {
              old: barcode,
              new: newBarcode,
              id: row.id
            });
            fixedCount++;
          } else {
            logger.warn('Could not parse barcode with modifier', { barcode, id: row.id });
            errorCount++;
          }
        } else {
          // Format: CRS26WT400001 -> CRS26WT4000001
          // Extract everything before the last 4 digits, then pad the sequence
          const match = barcode.match(/^(CRS\d{2}[WB][TWB](36|40|60|72|144))(\d{4})$/);
          if (match) {
            const prefix = match[1];
            const sequence = parseInt(match[3]);
            const newBarcode = `${prefix}${String(sequence).padStart(5, '0')}`;
            
            // Check if the new barcode already exists
            const checkQuery = `
              SELECT id FROM mo_barcodes WHERE barcode = $1 AND id != $2 AND deleted_at IS NULL
            `;
            const checkResult = await client.query(checkQuery, [newBarcode, row.id]);
            
            if (checkResult.rows.length > 0) {
              logger.warn('New barcode already exists, skipping', {
                old: barcode,
                new: newBarcode,
                id: row.id,
                existingId: checkResult.rows[0].id
              });
              errorCount++;
              continue;
            }
            
            // Update the barcode
            const updateQuery = `
              UPDATE mo_barcodes
              SET barcode = $1, updated_at = CURRENT_TIMESTAMP
              WHERE id = $2
            `;
            await client.query(updateQuery, [newBarcode, row.id]);
            
            logger.info('Fixed barcode', {
              old: barcode,
              new: newBarcode,
              id: row.id
            });
            fixedCount++;
          } else {
            logger.warn('Could not parse barcode', { barcode, id: row.id });
            errorCount++;
          }
        }
      } catch (error) {
        logger.error('Error fixing barcode', {
          barcode: row.barcode,
          id: row.id,
          error: error.message
        });
        errorCount++;
      }
    }
    
    // Commit transaction
    await client.query('COMMIT');
    
    logger.info('Barcode fix completed', {
      total: barcodesResult.rows.length,
      fixed: fixedCount,
      errors: errorCount
    });
    
    console.log(`\n✅ Fixed ${fixedCount} barcodes`);
    if (errorCount > 0) {
      console.log(`⚠️  ${errorCount} barcodes could not be fixed`);
    }
    
  } catch (error) {
    if (client) {
      await client.query('ROLLBACK');
    }
    logger.error('Failed to fix barcodes', { error: error.message, stack: error.stack });
    console.error('❌ Error:', error.message);
    process.exit(1);
  } finally {
    if (client) {
      client.release();
    }
    await databaseManager.close();
  }
}

// Run the script
fixBarcodes()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });

