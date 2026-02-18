/**
 * Excel Pallet Sheet Service
 * Generates professional Excel pallet sheets with sun simulator data
 */

import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import palletDataService from './palletDataService.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { PANEL_SPECIFICATION_CONFIG } from '../utils/panelSpecificationOverride.js';
// Removed SPECIFICATION_HELPERS import - no longer needed for Station 4 data

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..', '..');

const logger = new ManufacturingLogger('ExcelPalletSheetService');

/**
 * Excel Pallet Sheet Error
 */
export class ExcelPalletSheetError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'ExcelPalletSheetError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Excel Pallet Sheet Service
 * Manages Excel generation for pallet sheets with sun simulator data
 */
export class ExcelPalletSheetService {
  constructor() {
    this.logger = logger;
    this.config = {
      // Excel generation settings
      excel: {
        templatePaths: [
          path.join(projectRoot, 'data', 'CURRENT.xlsx'),
          path.join(projectRoot, 'CURRENT.xlsx')
        ],
        output: {
          directory: path.join(projectRoot, 'backend/exports/excel-pallet-sheets'),
          filenameTemplate: 'pallet-sheet-{palletNumber}-{timestamp}.xlsx',
          retentionDays: 30
        }
      },

      // Company information
      company: {
        name: 'Crossroads Solar',
        address: '1901 N Bendix Dr, South Bend, IN 46628',
        phone: '(574) 399-5155',
        email: 'info@crossroads-solar.com',
        website: 'www.crossroads-solar.com'
      },
    };

    this.generatedSheets = new Map(); // Track generated sheets
    this.templatePath = null;
  }

  /**
   * Initialize the service
   */
  async initialize() {
    try {
      this.logger.info('Initializing Excel Pallet Sheet Service');

      // Ensure output directory exists
      await this.ensureOutputDirectory();

      // Clean up old files
      await this.cleanupOldFiles();

      this.logger.info('Excel Pallet Sheet Service initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Excel Pallet Sheet Service', { error: error.message });
      throw error;
    }
  }

  /**
   * Ensure output directory exists
   */
  async ensureOutputDirectory() {
    try {
      await fs.mkdir(this.config.excel.output.directory, { recursive: true });
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
    }
  }

  /**
   * Generate Excel pallet sheet
   * @param {number} palletId - Pallet ID
   * @param {Object} options - Generation options
   * @returns {Promise<Object>} Generation result with file path
   */
  async generatePalletSheet(palletId, options = {}) {
    try {
      console.log('🔄 Starting Excel pallet sheet generation for pallet:', palletId);
      this.logger.info('Generating Excel pallet sheet', { palletId });

      console.log('📊 Getting pallet data...');
      // Get comprehensive pallet data
      const palletData = await palletDataService.compilePalletData(palletId);
      console.log('✅ Pallet data retrieved:', !!palletData);

      console.log('☀️ Getting panel data with electrical info...');
      // Get sun simulator data for panels
      const panelsWithSunData = await this.getPanelsWithSunSimulatorData(palletData.panelData);
      console.log('✅ Panel data processed, count:', panelsWithSunData?.length);

      console.log('📊 Creating Excel document...');
      // Create Excel document
      const excelPath = await this.createExcelDocument(palletData, panelsWithSunData, options);
      console.log('✅ Excel document created at:', excelPath);

      // Track generation
      this.trackGeneratedSheet(palletId, excelPath, palletData);

      this.logger.info('Excel pallet sheet generated successfully', {
        palletId,
        excelPath,
        palletNumber: palletData.palletInfo.pallet_number
      });

      return {
        success: true,
        palletId,
        palletNumber: palletData.palletInfo.pallet_number || palletData.palletInfo.palletNumber,
        excelPath,
        fileSize: (await fs.stat(excelPath)).size,
        generatedAt: new Date().toISOString(),
        downloadUrl: `/api/v1/pallets/${palletId}/sheet/excel/download`
      };

    } catch (error) {
      this.logger.error('Failed to generate Excel pallet sheet', {
        error: error.message,
        palletId
      });
      throw new ExcelPalletSheetError(
        'Failed to generate Excel pallet sheet',
        'GENERATION_FAILED',
        { palletId, error: error.message }
      );
    }
  }

  /**
   * Get panels with sun simulator data within spec ranges
   * OPTIMIZED: Uses batch queries instead of individual queries per panel
   * @param {Array} panelData - Panel data from pallet
   * @returns {Promise<Array>} Panels with sun simulator data
   */
  async getPanelsWithSunSimulatorData(panelData) {
    try {
      if (!panelData || panelData.length === 0) {
        return [];
      }

      console.log(`📊 Batch processing ${panelData.length} panels for sun simulator data...`);
      
      // Collect all barcodes and panel types for batch processing
      const barcodes = panelData.map(p => p.panel_barcode?.toUpperCase()).filter(Boolean);
      if (barcodes.length === 0) {
        return panelData;
      }

      // Get all panel electrical data in a single batch query
      const { databaseManager } = await import('../config/database.js');
      const client = await databaseManager.getClient();
      
      let panelElectricalDataMap = new Map();
      let sunSimulatorDataMap = new Map();
      
      try {
        // Batch query for panel electrical data
        const panelQuery = `
          SELECT
            barcode,
            wattage_pmax,
            vmp,
            imp,
            voc_measured,
            isc_measured,
            voc_theoretical,
            isc_theoretical,
            created_at,
            updated_at
          FROM panels
          WHERE barcode = ANY($1::text[])
          ORDER BY updated_at DESC
        `;
        
        console.log(`📊 Executing batch panel query for ${barcodes.length} barcodes...`);
        const panelResult = await client.query(panelQuery, [barcodes]);
        panelResult.rows.forEach(row => {
          panelElectricalDataMap.set(row.barcode.toUpperCase(), row);
        });
        console.log(`✅ Panel query returned ${panelResult.rows.length} records`);

        // Batch query for sun simulator measurements (get most recent per barcode)
        // Using window function instead of DISTINCT ON for better compatibility
        const sunQuery = `
          SELECT 
            barcode,
            wattage_pmax,
            isc_measured,
            voc_measured,
            isc_theoretical,
            voc_theoretical,
            imp,
            vmp,
            test_date,
            within_spec
          FROM (
            SELECT 
              barcode,
              wattage_pmax,
              isc_measured,
              voc_measured,
              isc_theoretical,
              voc_theoretical,
              imp,
              vmp,
              test_date,
              within_spec,
              ROW_NUMBER() OVER (PARTITION BY barcode ORDER BY test_date DESC) as rn
            FROM sun_simulator_measurements
            WHERE barcode = ANY($1::text[])
          ) ranked
          WHERE rn = 1
        `;
        
        console.log(`📊 Executing batch sun simulator query for ${barcodes.length} barcodes...`);
        try {
          const sunResult = await client.query(sunQuery, [barcodes]);
          sunResult.rows.forEach(row => {
            sunSimulatorDataMap.set(row.barcode.toUpperCase(), row);
          });
          console.log(`✅ Sun simulator query returned ${sunResult.rows.length} records`);
        } catch (sunQueryError) {
          // If sun_simulator_measurements table doesn't exist or query fails, continue without it
          console.warn('⚠️ Sun simulator query failed (continuing without sun data):', sunQueryError.message);
          this.logger.warn('Sun simulator batch query failed', { 
            error: sunQueryError.message,
            barcodeCount: barcodes.length 
          });
        }
        
        console.log(`✅ Batch queries completed: ${panelElectricalDataMap.size} panel records, ${sunSimulatorDataMap.size} sun simulator records`);
      } catch (error) {
        console.error('❌ Batch query error:', error.message);
        console.error('Error stack:', error.stack);
        this.logger.error('Batch query failed in getPanelsWithSunSimulatorData', {
          error: error.message,
          stack: error.stack,
          barcodeCount: barcodes.length
        });
        throw error;
      } finally {
        client.release();
      }

      // Process panels with batch data
      const panelsWithData = [];

      for (const panel of panelData) {
        const barcode = panel.panel_barcode?.toUpperCase();
        if (!barcode) {
          panelsWithData.push(panel);
          continue;
        }

        // Determine wattage spec range based on panel type
        let wattageSpec = { min: 0, max: 1000 }; // Default wide range
        
        if (panel.panel_type || panel.manufacturing_order_id) {
          const panelTypeStr = panel.panel_type || '';
          const wattageRange = PANEL_SPECIFICATION_CONFIG.WATTAGE_RANGES[panelTypeStr];
          if (wattageRange) {
            wattageSpec = { min: wattageRange.min, max: wattageRange.max };
          }
        }

        // Get sun simulator data from batch map (prefer sun simulator over panel data)
        let sunSimulatorData = null;
        const sunData = sunSimulatorDataMap.get(barcode);
        const panelElecData = panelElectricalDataMap.get(barcode);
        
        if (sunData) {
          const wattage = parseFloat(sunData.wattage_pmax);
          const withinSpec = wattage >= wattageSpec.min && wattage <= wattageSpec.max;
          
          sunSimulatorData = {
            Pm: wattage,
            Isc: parseFloat(sunData.isc_measured || sunData.isc_theoretical || 0),
            Voc: parseFloat(sunData.voc_measured || sunData.voc_theoretical || 0),
            Ipm: parseFloat(sunData.imp || 0),
            Vpm: parseFloat(sunData.vmp || 0),
            testDate: sunData.test_date,
            withinSpec: withinSpec || sunData.within_spec,
            source: 'sun_simulator_batch'
          };
        } else if (panelElecData) {
          // Fallback to panel electrical data from batch map
          const wattage = parseFloat(panelElecData.wattage_pmax || 0);
          const withinSpec = wattage >= wattageSpec.min && wattage <= wattageSpec.max;
          
          sunSimulatorData = {
            Pm: wattage,
            Isc: parseFloat(panelElecData.isc_measured || panelElecData.isc_theoretical || 0),
            Voc: parseFloat(panelElecData.voc_measured || panelElecData.voc_theoretical || 0),
            Ipm: parseFloat(panelElecData.imp || 0),
            Vpm: parseFloat(panelElecData.vmp || 0),
            testDate: panelElecData.updated_at || panelElecData.created_at,
            withinSpec: withinSpec,
            source: 'panel_electrical_data_batch'
          };
        }

        // Use sun simulator data if available, otherwise fall back to panel electrical data from panelData
        const electricalData = sunSimulatorData && sunSimulatorData.Pm !== null ? {
          wattage_pmax: sunSimulatorData.Pm,
          isc_measured: sunSimulatorData.Isc,
          voc_measured: sunSimulatorData.Voc,
          isc_theoretical: sunSimulatorData.Isc,
          voc_theoretical: sunSimulatorData.Voc,
          imp: sunSimulatorData.Ipm,
          vmp: sunSimulatorData.Vpm,
          updated_at: sunSimulatorData.testDate || panel.assigned_at,
          created_at: sunSimulatorData.testDate || panel.assigned_at,
          source: sunSimulatorData.source || 'panel_electrical_data'
        } : {
          wattage_pmax: panel.panel_wattage,
          isc_measured: panel.panel_isc_measured,
          voc_measured: panel.panel_voc_measured,
          isc_theoretical: panel.panel_isc_theoretical,
          voc_theoretical: panel.panel_voc_theoretical,
          imp: panel.panel_imp,
          vmp: panel.panel_vmp,
          updated_at: panel.assigned_at,
          created_at: panel.assigned_at,
          source: 'panel_electrical_data'
        };

        panelsWithData.push({
          ...panel,
          electricalData,
          // Update panel_wattage and electrical values to use sun simulator data if available
          panel_wattage: electricalData.wattage_pmax,
          panel_isc_measured: electricalData.isc_measured,
          panel_voc_measured: electricalData.voc_measured,
          panel_isc_theoretical: electricalData.isc_theoretical,
          panel_voc_theoretical: electricalData.voc_theoretical,
          panel_imp: electricalData.imp,
          panel_vmp: electricalData.vmp,
          // Keep sunData for backward compatibility
          sunData: {
            Pm: electricalData.wattage_pmax,
            Isc: electricalData.isc_measured || electricalData.isc_theoretical,
            Voc: electricalData.voc_measured || electricalData.voc_theoretical,
            Ipm: electricalData.imp,
            Vpm: electricalData.vmp,
            testDate: electricalData.updated_at,
            withinSpec: sunSimulatorData?.withinSpec ?? true,
            source: electricalData.source
          }
        });
      }

      return panelsWithData;

    } catch (error) {
      this.logger.error('Failed to get sun simulator data', { error: error.message });
      throw error;
    }
  }

  /**
   * Get sun simulator data for a specific panel within wattage spec range
   * @param {string} barcode - Panel barcode
   * @param {Object} wattageSpec - Wattage specification range
   * @returns {Promise<Object|null>} Sun simulator data or null
   */
  async getSunSimulatorDataForPanel(barcode, wattageSpec) {
    try {
      const { databaseManager } = await import('../config/database.js');
      const client = await databaseManager.getClient();

      try {
        // First, check for dedicated sun simulator measurements
        // Get all measurements ordered by most recent first so we can check for in-spec first
        const sunQuery = `
          SELECT * FROM sun_simulator_measurements
          WHERE barcode = $1
          ORDER BY test_date DESC
        `;

        const sunResult = await client.query(sunQuery, [barcode]);

        if (sunResult.rows.length > 0) {
          // First, try to find the most recent measurement that is within spec
          for (const row of sunResult.rows) {
            const wattage = parseFloat(row.wattage_pmax);
            
            // Prefer measurements within the acceptable wattage range
            if (wattage >= wattageSpec.min && wattage <= wattageSpec.max) {
              this.logger.debug('Using in-spec sun simulator measurement', { barcode, wattage, range: `${wattageSpec.min}-${wattageSpec.max}W` });
              return {
                Pm: wattage,
                Isc: parseFloat(row.isc_measured || row.isc_theoretical),
                Voc: parseFloat(row.voc_measured || row.voc_theoretical),
                Ipm: parseFloat(row.imp),
                Vpm: parseFloat(row.vmp),
                testDate: row.test_date,
                withinSpec: true,
                source: 'sun_simulator_measurement'
              };
            }
          }
          
          // If no measurements are within spec, use the most recent measurement anyway
          // (panels may fail but we still need the data for tracking)
          const mostRecent = sunResult.rows[0]; // Already ordered by test_date DESC
          const wattage = parseFloat(mostRecent.wattage_pmax);
          this.logger.warn('No in-spec measurements found, using most recent (out of spec)', { 
            barcode, 
            wattage,
            requiredRange: `${wattageSpec.min}-${wattageSpec.max}W`,
            testDate: mostRecent.test_date
          });
          return {
            Pm: wattage,
            Isc: parseFloat(mostRecent.isc_measured || mostRecent.isc_theoretical),
            Voc: parseFloat(mostRecent.voc_measured || mostRecent.voc_theoretical),
            Ipm: parseFloat(mostRecent.imp),
            Vpm: parseFloat(mostRecent.vmp),
            testDate: mostRecent.test_date,
            withinSpec: false,
            source: 'sun_simulator_measurement_most_recent'
          };
        }

        // If no sun simulator measurements, fall back to panel electrical data
        const panel = await this.getPanelElectricalData(barcode);

        if (panel) {
          const wattage = panel.wattage_pmax;
          // Prefer data within spec, but use out-of-spec data if that's all we have
          // (panels may fail but we still need the data for tracking)
          const isWithinSpec = wattage >= wattageSpec.min && wattage <= wattageSpec.max;
          
          if (isWithinSpec) {
            this.logger.debug('Using panel electrical data (within spec)', { barcode, wattage });
          } else {
            this.logger.warn('Using panel electrical data (out of spec)', { 
              barcode, 
              wattage,
              requiredRange: `${wattageSpec.min}-${wattageSpec.max}W`
            });
          }
          
          return {
            Pm: parseFloat(wattage),
            Isc: parseFloat(panel.isc_measured || panel.isc_theoretical),
            Voc: parseFloat(panel.voc_measured || panel.voc_theoretical),
            Ipm: parseFloat(panel.imp),
            Vpm: parseFloat(panel.vmp),
            testDate: panel.updated_at || panel.created_at,
            withinSpec: isWithinSpec,
            source: isWithinSpec ? 'panel_electrical_data' : 'panel_electrical_data_out_of_spec'
          };
        }

        // If panel data is outside spec or doesn't exist, try to find alternative sun simulator data
        const alternativeData = await this.findAlternativeSunData(barcode, wattageSpec);

        if (alternativeData) {
          this.logger.debug('Using alternative sun simulator data', { barcode, source: alternativeData.source });
          return alternativeData;
        }

        this.logger.debug('No sun simulator or electrical data found', { barcode, wattageSpec });
        return {
          Pm: null,
          Isc: null,
          Voc: null,
          Ipm: null,
          Vpm: null,
          testDate: null,
          withinSpec: false,
          note: `No data within spec range (${wattageSpec.min}-${wattageSpec.max}W)`,
          source: 'no_data'
        };

      } finally {
        client.release();
      }

    } catch (error) {
      this.logger.error('Failed to get sun simulator data for panel', {
        error: error.message,
        barcode
      });
      return null;
    }
  }

  /**
   * Get panel electrical data from database
   * @param {string} barcode - Panel barcode
   * @returns {Promise<Object|null>} Panel electrical data
   */
  async getPanelElectricalData(barcode) {
    try {
      const { databaseManager } = await import('../config/database.js');
      const client = await databaseManager.getClient();

      const query = `
        SELECT
          wattage_pmax,
          vmp,
          imp,
          voc_measured,
          isc_measured,
          voc_theoretical,
          isc_theoretical,
          created_at,
          updated_at
        FROM panels
        WHERE barcode = $1
        ORDER BY updated_at DESC
        LIMIT 1
      `;

      const result = await client.query(query, [barcode.toUpperCase()]);

      return result.rows.length > 0 ? result.rows[0] : null;

    } catch (error) {
      this.logger.error('Failed to get panel electrical data', {
        error: error.message,
        barcode
      });
      return null;
    }
  }

  /**
   * Find alternative sun simulator data within spec range
   * Queries the sun_simulator_measurements table for the best available data
   * @param {string} barcode - Panel barcode
   * @param {Object} wattageSpec - Wattage specification range
   * @returns {Promise<Object|null>} Alternative sun data
   */
  async findAlternativeSunData(barcode, wattageSpec) {
    try {
      const { databaseManager } = await import('../config/database.js');
      const client = await databaseManager.getClient();

      try {
        this.logger.debug('Looking for alternative sun simulator data', { barcode, wattageSpec });

        // First, try to find measurements for this exact barcode that are within spec
        // Order by test_date DESC to get the most recent
        let query = `
          SELECT * FROM sun_simulator_measurements
          WHERE barcode = $1
          AND wattage_pmax >= $2
          AND wattage_pmax <= $3
          AND within_spec = true
          ORDER BY test_date DESC
          LIMIT 1
        `;

        let result = await client.query(query, [barcode, wattageSpec.min, wattageSpec.max]);

        if (result.rows.length > 0) {
          const row = result.rows[0];
          this.logger.debug('Found in-spec measurement for barcode', { barcode, wattage: row.wattage_pmax });
          return {
            Pm: parseFloat(row.wattage_pmax),
            Isc: parseFloat(row.isc_measured || row.isc_theoretical),
            Voc: parseFloat(row.voc_measured || row.voc_theoretical),
            Ipm: parseFloat(row.imp),
            Vpm: parseFloat(row.vmp),
            testDate: row.test_date,
            withinSpec: true,
            source: 'sun_simulator_exact_barcode'
          };
        }

        // If no in-spec measurements for this exact barcode, use the most recent measurement
        // (panels may fail but we still need the data for tracking)
        query = `
          SELECT * FROM sun_simulator_measurements
          WHERE barcode = $1
          ORDER BY test_date DESC
          LIMIT 1
        `;

        result = await client.query(query, [barcode]);

        if (result.rows.length > 0) {
          const row = result.rows[0];
          const wattage = parseFloat(row.wattage_pmax);
          this.logger.debug('Found most recent measurement for barcode (out of spec)', { barcode, wattage, withinSpec: false });
          return {
            Pm: wattage,
            Isc: parseFloat(row.isc_measured || row.isc_theoretical),
            Voc: parseFloat(row.voc_measured || row.voc_theoretical),
            Ipm: parseFloat(row.imp),
            Vpm: parseFloat(row.vmp),
            testDate: row.test_date,
            withinSpec: false,
            source: 'sun_simulator_most_recent'
          };
        }

        // If no measurements for this barcode, look for measurements from panels of the same type
        // that are within spec (this would be for panels that haven't been tested individually)
        // First get the panel type from the barcode or from the panels table
        const panelQuery = `
          SELECT panel_type FROM panels WHERE barcode = $1
        `;
        const panelResult = await client.query(panelQuery, [barcode]);

        if (panelResult.rows.length > 0) {
          const panelType = panelResult.rows[0].panel_type;

          // First try to find in-spec measurements for this panel type
          query = `
            SELECT * FROM sun_simulator_measurements
            WHERE panel_type = $1
            AND wattage_pmax >= $2
            AND wattage_pmax <= $3
            AND within_spec = true
            ORDER BY test_date DESC
            LIMIT 1
          `;

          result = await client.query(query, [panelType, wattageSpec.min, wattageSpec.max]);

          if (result.rows.length > 0) {
            const row = result.rows[0];
            this.logger.debug('Found in-spec measurement for panel type', { panelType, barcode, wattage: row.wattage_pmax });
            return {
              Pm: parseFloat(row.wattage_pmax),
              Isc: parseFloat(row.isc_measured || row.isc_theoretical),
              Voc: parseFloat(row.voc_measured || row.voc_theoretical),
              Ipm: parseFloat(row.imp),
              Vpm: parseFloat(row.vmp),
              testDate: row.test_date,
              withinSpec: true,
              source: 'sun_simulator_panel_type'
            };
          }

          // If no in-spec measurements for this panel type, use the most recent (even if out of spec)
          // (panels may fail but we still need the data for tracking)
          query = `
            SELECT * FROM sun_simulator_measurements
            WHERE panel_type = $1
            ORDER BY test_date DESC
            LIMIT 1
          `;

          result = await client.query(query, [panelType]);

          if (result.rows.length > 0) {
            const row = result.rows[0];
            const wattage = parseFloat(row.wattage_pmax);
            this.logger.debug('Found most recent measurement for panel type (out of spec)', { panelType, barcode, wattage, withinSpec: false });
            return {
              Pm: wattage,
              Isc: parseFloat(row.isc_measured || row.isc_theoretical),
              Voc: parseFloat(row.voc_measured || row.voc_theoretical),
              Ipm: parseFloat(row.imp),
              Vpm: parseFloat(row.vmp),
              testDate: row.test_date,
              withinSpec: false,
              source: 'sun_simulator_panel_type_most_recent'
            };
          }
        }

        this.logger.debug('No alternative sun simulator data found', { barcode, wattageSpec });
        return null;

      } finally {
        client.release();
      }

    } catch (error) {
      this.logger.error('Failed to find alternative sun data', {
        error: error.message,
        barcode
      });
      return null;
    }
  }

  /**
   * Create Excel document
   */
  async createExcelDocument(palletData, panelsWithSunData, options = {}) {
    try {
      console.log('🏗️ Creating Excel document...');
      // Generate filename
      const timestamp = new Date().toISOString().slice(0, 10);
      const filename = this.config.excel.output.filenameTemplate
        .replace('{palletNumber}', palletData.palletInfo.palletNumber)
        .replace('{timestamp}', timestamp);
      const excelPath = path.join(this.config.excel.output.directory, filename);
      console.log('📁 Excel path:', excelPath);

      // Load required template workbook
      let workbook;
      const templatePath = await this.resolveTemplatePath();
      console.log('📋 Loading Excel template from:', templatePath || '(none found)');
      try {
        workbook = new ExcelJS.Workbook();
        if (!templatePath) {
          throw new Error('No template workbook found');
        }
        await workbook.xlsx.readFile(templatePath);
        console.log('✅ Excel template loaded successfully');
        this.logger.info('Loaded Excel template', { templatePath });
      } catch (templateError) {
        console.log('❌ Template loading failed:', templateError.message);
        this.logger.error('Template loading failed for pallet sheet export', {
          error: templateError.message,
          searchedPaths: this.config.excel.templatePaths
        });
        throw new ExcelPalletSheetError(
          'Pallet sheet template workbook could not be loaded',
          'TEMPLATE_LOAD_FAILED',
          {
            error: templateError.message,
            searchedPaths: this.config.excel.templatePaths
          }
        );
      }

      // Populate the workbook with pallet data
      await this.populatePalletSheet(workbook, palletData, panelsWithSunData, options);

      // Save the workbook
      await workbook.xlsx.writeFile(excelPath);

      return excelPath;

    } catch (error) {
      throw new ExcelPalletSheetError(
        'Excel file creation failed',
        'EXCEL_CREATION_FAILED',
        { error: error.message }
      );
    }
  }

  /**
   * Create default template if template file doesn't exist
   */
  async createDefaultTemplate(workbook) {
    const worksheet = workbook.addWorksheet('Pallet Sheet');

    // Set up basic structure
    worksheet.getColumn('A').width = 30; // Customer (multi-line address)
    worksheet.getColumn('B').width = 20; // Panel Type / Count / Number / Barcodes
    worksheet.getColumn('C').width = 10; // Pm(W)
    worksheet.getColumn('D').width = 15; // Weight / Isc(A)
    worksheet.getColumn('E').width = 10; // Voc(V)
    worksheet.getColumn('F').width = 10; // Ipm(A)
    worksheet.getColumn('G').width = 15; // Vpm(V) / Packout Date

    // Headers
    worksheet.getCell('A1').value = 'PALLET SHIPPING SHEET';
    worksheet.getCell('A1').font = { size: 16, bold: true };

    // Cell labels (these will be overwritten with actual data, but show the layout)
    worksheet.getCell('A3').value = 'Customer:';
    worksheet.getCell('B1').value = 'Panel Type:'; // Will be replaced with actual panel model like "550WT"
    worksheet.getCell('B2').value = 'Panel Count:'; // Will be replaced with quantity
    worksheet.getCell('B3').value = 'Pallet Number:';
    worksheet.getCell('D2').value = 'Weight (lbs):';
    worksheet.getCell('G3').value = 'Packout Date:';

    // Panel data headers (starting from row 5)
    worksheet.getCell('B5').value = 'Barcode';
    worksheet.getCell('C5').value = 'Pm(W)';
    worksheet.getCell('D5').value = 'Isc(A)';
    worksheet.getCell('E5').value = 'Voc(V)';
    worksheet.getCell('F5').value = 'Ipm(A)';
    worksheet.getCell('G5').value = 'Vpm(V)';

    // Style headers
    const headerRow = worksheet.getRow(5);
    headerRow.font = { bold: true };
    headerRow.alignment = { horizontal: 'center' };
  }

  /**
   * Populate pallet sheet with data
   */
  async populatePalletSheet(workbook, palletData, panelsWithSunData, options = {}) {
    try {
      console.log('📝 Populating pallet sheet...');
      let worksheet = workbook.getWorksheet('PALLET SHEET');
      if (!worksheet) {
        worksheet = workbook.getWorksheet(1);
      }
      if (!worksheet) {
        worksheet = workbook.addWorksheet('PALLET SHEET');
      }
      console.log('📄 Worksheet:', worksheet.name);

      // Require template to include an embedded logo image, but do not add a second image.
      const hasEmbeddedLogo = this.hasEmbeddedTemplateLogo(workbook);
      if (!hasEmbeddedLogo) {
        throw new Error('Template workbook does not include an embedded logo image');
      }

      // Populate header information
      console.log('📋 Setting header information...');

      // Cell A3: Customer information (multi-line, default to Josh Atwood's contact info if no customer)
      const defaultCustomerInfo = 'Josh Atwood\nFuture Solutions Inc\n2616 Glenview Dr,\nElkhart, IN 46514';
      const customerDisplay = palletData.palletInfo.customerName || defaultCustomerInfo;
      console.log('Customer info:', customerDisplay);

      // Set multi-line customer information
      const customerCell = worksheet.getCell('A3');
      customerCell.value = customerDisplay;
      customerCell.alignment = { vertical: 'top', wrapText: true };

      // Cell B1: Panel Model (from manufacturing order panel_type, format like "550WT", "200WT", etc.)
      const panelModel = this.getPanelModelFromMO(palletData.palletInfo.moId, palletData);
      console.log('Panel model:', panelModel);
      this.setCellValue(worksheet, 'B1', panelModel);

    // Cell B2: Panel Count (quantity of panels on the pallet)
    const panelCount = panelsWithSunData.length;
    this.setCellValue(worksheet, 'B2', panelCount.toString());

    // Cell B3: Pallet Number
    this.setCellValue(worksheet, 'B3', palletData.palletInfo.palletNumber || 'N/A');

    // Cell D2: Weight (panel count × 20 lbs)
    const weight = panelCount * 20;
    this.setCellValue(worksheet, 'D2', weight.toString());

    // Packout date (when pallet was closed/finished, not when downloaded)
    const packoutDate = palletData.palletInfo.completedAt || new Date();
    this.setCellValue(worksheet, 'G3', packoutDate.toLocaleDateString());

      // Clear existing formulas in the data area before populating
      console.log('🧹 Clearing existing formulas...');
      for (let row = 5; row <= 30; row++) {
        // Clear formulas in columns C-G (electrical data columns)
        for (let col = 3; col <= 7; col++) { // C=3, D=4, E=5, F=6, G=7
          const cell = worksheet.getCell(row, col);
          cell.value = null; // Clear any existing value or formula
        }
      }

      // Populate panel data starting from row 5 (B5-B30 for barcodes)
      console.log('📊 Populating panel data...');
      let rowIndex = 5;
      for (const panel of panelsWithSunData) {
        console.log(`Processing panel ${rowIndex - 4}:`, panel.panel_barcode);

        // Cells B5-B30: Panel barcodes
        this.setCellValue(worksheet, `B${rowIndex}`, panel.panel_barcode || 'N/A');

        // Electrical data in respective rows/columns
        // Use panel electrical data from Station 4 testing
        const pm = parseFloat(panel.panel_wattage);
        const isc = parseFloat(panel.panel_isc_measured || panel.panel_isc_theoretical);
        const voc = parseFloat(panel.panel_voc_measured || panel.panel_voc_theoretical);
        const ipm = parseFloat(panel.panel_imp);
        const vpm = parseFloat(panel.panel_vmp);

        console.log(`Electrical data: PM=${pm}, ISC=${isc}, VOC=${voc}, IPM=${ipm}, VPM=${vpm}`);

        // Pm(W) - should be in the same row as the barcode
        this.setCellValue(worksheet, `C${rowIndex}`, !isNaN(pm) ? pm.toFixed(1) : 'N/A');
        // Isc(A)
        this.setCellValue(worksheet, `D${rowIndex}`, !isNaN(isc) ? isc.toFixed(2) : 'N/A');
        // Voc(V)
        this.setCellValue(worksheet, `E${rowIndex}`, !isNaN(voc) ? voc.toFixed(2) : 'N/A');
        // Ipm(A)
        this.setCellValue(worksheet, `F${rowIndex}`, !isNaN(ipm) ? ipm.toFixed(2) : 'N/A');
        // Vpm(V)
        this.setCellValue(worksheet, `G${rowIndex}`, !isNaN(vpm) ? vpm.toFixed(2) : 'N/A');

        rowIndex++;

        // Stop at row 30 as specified
        if (rowIndex > 30) break;
      }

      console.log('📏 Setting column widths...');
      // Auto-fit columns
      worksheet.columns.forEach(column => {
        if (!column.width) {
          column.width = 12;
        }
      });

      console.log('✅ Pallet sheet population completed');

    } catch (error) {
      console.error('❌ Error in populatePalletSheet:', error.message);
      this.logger.error('Failed to populate pallet sheet', {
        error: error.message,
        stack: error.stack,
        palletData: palletData?.palletInfo?.palletNumber,
        panelCount: panelsWithSunData?.length
      });
      throw error;
    }
  }

  /**
   * Verify template workbook includes at least one embedded image.
   * @param {Workbook} workbook - ExcelJS workbook
   * @returns {boolean} true when embedded image is present
   */
  hasEmbeddedTemplateLogo(workbook) {
    try {
      const mediaItems = workbook?.model?.media || [];
      const imageMedia = mediaItems.find(
        (item) => item?.type === 'image' && item?.buffer && item?.extension
      );

      if (!imageMedia) {
        this.logger.warn('No embedded image found in template workbook media');
        return false;
      }
      return true;
    } catch (error) {
      this.logger.warn('Failed to validate embedded template logo', { error: error.message });
      return false;
    }
  }

  /**
   * Resolve an available workbook template path once.
   * @returns {Promise<string|null>} Template path or null if no file exists
   */
  async resolveTemplatePath() {
    if (this.templatePath) {
      return this.templatePath;
    }

    for (const candidatePath of this.config.excel.templatePaths) {
      try {
        await fs.access(candidatePath);
        this.templatePath = candidatePath;
        return this.templatePath;
      } catch {
        // Try next candidate.
      }
    }

    return null;
  }

  /**
   * Get panel model from manufacturing order
   * @param {number} moId - Manufacturing order ID
   * @param {Object} palletData - Pallet data containing MO info
   * @returns {string} Panel model in format like "200WT", "45WT", etc.
   */
  getPanelModelFromMO(moId, palletData) {
    try {
      // Primary: Get panel type from MO (palletInfo.panelType comes from the manufacturing order)
      // This ensures the pallet sheet matches the MO's panel type, even if it's legacy
      if (palletData?.palletInfo?.panelType) {
        return this.formatPanelModel(palletData.palletInfo.panelType);
      }

      // Fallback: try to get panel type from actual panels on the pallet
      if (palletData?.panelData?.length > 0) {
        // Get unique panel types from panels on the pallet
        const panelTypes = [...new Set(
          palletData.panelData
            .map(panel => panel.panel_type || panel.panelType)
            .filter(Boolean)
        )];
        
        if (panelTypes.length > 0) {
          // Use the first panel type found
          const panelType = panelTypes[0];
          const formatted = this.formatPanelModel(panelType);
          if (formatted !== 'N/A') {
            return formatted;
          }
        }
      }

      // Default fallback
      return 'N/A';

    } catch (error) {
      this.logger.error('Failed to get panel model', {
        error: error.message,
        moId
      });
      return 'N/A';
    }
  }

  /**
   * Format panel model string
   * @param {string} panelType - Panel type from database
   * @returns {string} Formatted panel model
   */
  formatPanelModel(panelType) {
    // Handle different panel type formats
    if (!panelType) return 'N/A';

    // If it's already in the correct format (new panel types: 200WT, 220WT, 220M6, 330WT, 450WT, 450BT), return as-is
    const newPanelTypes = ['200WT', '220WT', '220M6', '330WT', '450WT', '450BT'];
    if (newPanelTypes.includes(panelType)) {
      return panelType;
    }

    // If it ends with WT or BT (new format), return as-is
    if (panelType.endsWith('WT') || panelType.endsWith('BT') || panelType.endsWith('M6')) {
      return panelType;
    }

    // Legacy TYPE_XX format - don't convert to XXWT, just return the type as-is
    // or strip the TYPE_ prefix if needed
    if (panelType.startsWith('TYPE_')) {
      // For legacy types, just return without TYPE_ prefix (e.g., TYPE_144 -> 144)
      // But don't add WT since these are legacy types
      return panelType.replace('TYPE_', '');
    }

    // Return as-is if we can't parse it
    return panelType;
  }


  /**
   * Set cell value safely
   */
  setCellValue(worksheet, cellAddress, value) {
    try {
      const cell = worksheet.getCell(cellAddress);
      cell.value = value;
    } catch (error) {
      this.logger.warn('Failed to set cell value', {
        cellAddress,
        value,
        error: error.message
      });
    }
  }

  /**
   * Track generated sheet
   */
  trackGeneratedSheet(palletId, excelPath, palletData) {
    const trackingInfo = {
      palletId,
      palletNumber: palletData.palletInfo.pallet_number,
      excelPath,
      generatedAt: new Date().toISOString(),
      panelCount: palletData.panelData?.length || 0
    };

    this.generatedSheets.set(palletId.toString(), trackingInfo);

    this.logger.debug('Tracked generated sheet', trackingInfo);
  }

  /**
   * Clean up old files
   */
  async cleanupOldFiles() {
    try {
      const retentionMs = this.config.excel.output.retentionDays * 24 * 60 * 60 * 1000;
      const cutoffDate = new Date(Date.now() - retentionMs);

      const files = await fs.readdir(this.config.excel.output.directory);

      for (const file of files) {
        // Skip non-Excel files and directories
        if (!file.endsWith('.xlsx')) continue;

        const filePath = path.join(this.config.excel.output.directory, file);
        
        try {
          const stats = await fs.stat(filePath);
          
          // Skip directories - only clean up files
          if (stats.isDirectory()) {
            this.logger.debug('Skipping directory in cleanup', { file });
            continue;
          }
          
          // Only delete Excel files older than retention period
          if (stats.isFile() && stats.mtime < cutoffDate) {
            await fs.unlink(filePath);
            this.logger.info('Cleaned up old Excel file', { file, age: stats.mtime });
          }
        } catch (statError) {
          // If we can't stat the file (permissions, doesn't exist, etc.), skip it
          this.logger.warn('Skipping file in cleanup (cannot access)', { 
            file, 
            error: statError.message 
          });
          continue;
        }
      }
    } catch (error) {
      this.logger.warn('Failed to cleanup old files', { error: error.message });
    }
  }

  /**
   * Get tracking info for generated sheets
   */
  getGeneratedSheets() {
    return Array.from(this.generatedSheets.values());
  }

  /**
   * Clear tracking info
   */
  clearTracking() {
    this.generatedSheets.clear();
    this.logger.info('Cleared sheet tracking data');
  }
}

export const excelPalletSheetService = new ExcelPalletSheetService();
