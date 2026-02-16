// Simplified Panel Service for direct database insertion
// IMPORTANT: Do not create a separate Postgres pool here.
// This service is used in production request paths (stations routes) and the app
// runs under PM2. A separate pool per service can multiply connections and
// exhaust Postgres `max_connections` when scaling instances.
import { ManufacturingLogger } from '../middleware/logger.js';
import { databaseManager } from '../config/database.js';

const logger = new ManufacturingLogger('SimplePanelService');

/**
 * Parse barcode and map to database enum values
 * Supports 4-6 digit sequence numbers (alphanumeric)
 */
function parseBarcodeForDatabase(barcode) {
  // Match pattern: CRS{YY}{F}{B}{PP}{####} where #### is 4-6 alphanumeric characters
  // Updated to support variable-length sequences (4-6 characters) and optional "M" modifier
  // to match middleware validation logic
  const match = barcode.match(/^CRS(\d{2})([WB])([TWB])(36|40|60|72|144)(M)?([A-Z0-9]{4,6})$/);

  if (!match) {
    throw new Error(`Invalid barcode format: ${barcode}`);
  }

  const [, year, frameCode, backsheetCode, panelType, modifier, sequence] = match;
  
  // Map codes to database enum values
  const frameTypeMap = { 'W': 'SILVER', 'B': 'BLACK' };
  const backsheetTypeMap = { 'T': 'TRANSPARENT', 'W': 'WHITE', 'B': 'BLACK' };
  const panelTypeMap = { 
    '36': 'TYPE_36', 
    '40': 'TYPE_40', 
    '60': 'TYPE_60', 
    '72': 'TYPE_72', 
    '144': 'TYPE_144' 
  };
  const lineMap = { 
    'TYPE_36': 'LINE_1', 
    'TYPE_40': 'LINE_1', 
    'TYPE_60': 'LINE_1', 
    'TYPE_72': 'LINE_1', 
    'TYPE_144': 'LINE_2' 
  };

  const panel_type = panelTypeMap[panelType];
  const line_assignment = lineMap[panel_type];

  return {
    barcode,
    year: `20${year}`,
    frame_type: frameTypeMap[frameCode],
    backsheet_type: backsheetTypeMap[backsheetCode],
    panel_type,
    line_assignment,
    // Extract numeric value from sequence (e.g., "0001" → 1, "000002" → 2)
    // Handle both numeric-only sequences and alphanumeric sequences
    sequence_number: parseInt(sequence) || 0,
    raw: { year, frameCode, backsheetCode, panelType, modifier: modifier || '', sequence }
  };
}

/**
 * Create a panel from barcode with direct database insertion
 */
export async function createPanelFromBarcode(barcode, options = {}) {
  const { overrides = {}, metadata = {} } = options;
  
  try {
    // Parse barcode
    const parsed = parseBarcodeForDatabase(barcode);
    
    logger.info('Creating panel from barcode', { 
      barcode, 
      parsed: { ...parsed, raw: undefined } 
    });

    // Get database client from the shared pool
    const client = await databaseManager.getClient();
    
    try {
      // Query for MO association from mo_barcodes table
      let moId = overrides.mo_id || null;
      
      if (!moId) {
        const moQuery = `
          SELECT mo_id FROM mo_barcodes 
          WHERE barcode = $1 AND deleted_at IS NULL
          LIMIT 1
        `;
        const moResult = await client.query(moQuery, [barcode]);
        if (moResult.rows.length > 0) {
          moId = moResult.rows[0].mo_id;
          logger.info('Found MO for barcode', { barcode, moId });
        }
      }
      
      // Determine wattage based on panel type.
      // `72M` barcodes (220M6 family) should default to 220W.
      const wattageMap = {
        'TYPE_36': 150,
        'TYPE_40': 180,
        'TYPE_60': 300,
        'TYPE_72': 360,
        'TYPE_144': 550
      };
      const is72M = parsed.panel_type === 'TYPE_72' && parsed.raw?.modifier === 'M';
      const defaultWattage = is72M ? 220 : (wattageMap[parsed.panel_type] || 300);
      const wattage = overrides.wattage_pmax || defaultWattage;
      
      // Insert panel
      const insertQuery = `
        INSERT INTO panels (
          barcode, panel_type, line_assignment, status, mo_id,
          frame_type, backsheet_type,
          wattage_pmax, voc_theoretical, isc_theoretical,
          created_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
        ) RETURNING id, barcode, panel_type, frame_type, backsheet_type, 
                   line_assignment, status, wattage_pmax, created_at
      `;

      const values = [
        parsed.barcode,
        parsed.panel_type,
        parsed.line_assignment,
        'PENDING',
        moId,
        parsed.frame_type,
        parsed.backsheet_type,
        wattage,
        overrides.voc_theoretical || 45.0, // Default Voc
        overrides.isc_theoretical || 9.0, // Default Isc
        new Date().toISOString()
      ];

      // Debug logging
      logger.info('Attempting to insert panel with values:', {
        barcode: parsed.barcode,
        panel_type: parsed.panel_type,
        line_assignment: parsed.line_assignment,
        frame_type: parsed.frame_type,
        backsheet_type: parsed.backsheet_type,
        wattage,
        moId
      });

      const result = await client.query(insertQuery, values);
      const panel = result.rows[0];

      logger.info('Panel created successfully', { 
        panelId: panel.id, 
        barcode: panel.barcode 
      });

      return {
        success: true,
        panel,
        parsed
      };

    } finally {
      client.release();
    }

  } catch (error) {
    logger.error('Panel creation failed', { 
      barcode, 
      error: error.message,
      code: error.code 
    });

    // Check for duplicate barcode
    if (error.code === '23505') {
      throw new Error(`Panel with barcode ${barcode} already exists`);
    }

    throw error;
  }
}

export default {
  createPanelFromBarcode,
  parseBarcodeForDatabase
};
