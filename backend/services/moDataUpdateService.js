// MO Data Update Service
// Updates Manufacturing Orders and Panels with electrical values from external data
// Task 19.6 - MO Data Update Service with Electrical Values

import { ManufacturingLogger } from '../middleware/logger.js';
import { PanelService } from './panelService.js';
import manufacturingOrderService from './manufacturingOrderService.js';
import { databaseManager } from '../config/index.js';
import { processBarcodeComplete } from '../utils/barcodeProcessor.js';
import { PANEL_SPECIFICATION_CONFIG } from '../utils/panelSpecificationOverride.js';

const logger = new ManufacturingLogger('MODataUpdateService');
const panelService = new PanelService();

/**
 * MO Update Error
 */
export class MOUpdateError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'MOUpdateError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * MO Data Update Service Class
 * Handles creation and updates of panels with electrical values
 */
export class MODataUpdateService {
  constructor(options = {}) {
    this.panelService = panelService;
    this.moService = manufacturingOrderService;
    this.logger = logger;
    this.strictMode = options.strictMode !== false;
  }

  /**
   * Update or create panel with electrical values
   * @param {Object} data - Panel data with electrical values
   * @param {Object} options - Update options
   *   - source: string (e.g. 'SUN_SIMULATOR') to control additional side effects
   * @returns {Promise<Object>} Update result
   */
  async updatePanelData(data, options = {}) {
    const startTime = Date.now();

    try {
      // Validate barcode
      if (!data.barcode) {
        throw new MOUpdateError(
          'Barcode is required',
          'MISSING_BARCODE',
          { data }
        );
      }

      // Parse barcode to get panel info
      const barcodeResult = processBarcodeComplete(data.barcode);
      if (!barcodeResult.success) {
        throw new MOUpdateError(
          `Invalid barcode: ${data.barcode}`,
          'INVALID_BARCODE',
          { barcode: data.barcode, error: barcodeResult.error }
        );
      }

      // Check if panel exists
      let existingPanel = null;
      try {
        existingPanel = await this.panelService.findByBarcode(data.barcode);
      } catch (error) {
        // Panel doesn't exist, that's okay
        if (error.code !== 'PANEL_NOT_FOUND') {
          throw error;
        }
      }

      let result;
      if (existingPanel) {
        // Update existing panel
        result = await this.updateExistingPanel(existingPanel, data, options);
      } else {
        // Create new panel
        result = await this.createNewPanel(data, barcodeResult, options);
      }

      const duration = Date.now() - startTime;

      this.logger.info('Panel data updated successfully', {
        barcode: data.barcode,
        action: existingPanel ? 'update' : 'create',
        panelId: result.id,
        duration: `${duration}ms`
      });

      return {
        success: true,
        action: existingPanel ? 'updated' : 'created',
        panel: result,
        duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;

      this.logger.error('Panel data update failed', {
        barcode: data.barcode,
        error: error.message,
        duration: `${duration}ms`
      });

      if (error instanceof MOUpdateError) {
        throw error;
      }

      throw new MOUpdateError(
        `Panel update failed: ${error.message}`,
        'UPDATE_ERROR',
        {
          error: error.message,
          barcode: data.barcode,
          duration
        }
      );
    }
  }

  /**
   * Create new panel with electrical values
   * @param {Object} data - Panel data
   * @param {Object} barcodeResult - Parsed barcode result
   * @param {Object} options - Creation options
   *   - source: string (e.g. 'SUN_SIMULATOR')
   * @returns {Promise<Object>} Created panel
   */
  async createNewPanel(data, barcodeResult, options = {}) {
    const client = options.dbClient || await databaseManager.pool.connect();
    const shouldReleaseClient = !options.dbClient;

    try {
      await client.query('BEGIN');

      // Determine MO ID
      const moId = options.moId || await this.findOrCreateMO(barcodeResult, data, client);

      // Prepare panel data
      const panelType = data.panel_type || `TYPE_${barcodeResult.components.panelType}`;
      const lineAssignment = barcodeResult.lineAssignment.lineName;

      // Insert panel
      const insertQuery = `
        INSERT INTO panels (
          barcode, panel_type, line_assignment, status, mo_id,
          wattage_pmax, vmp, imp,
          construction_type, frame_color, quality_grade,
          notes, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW()
        ) RETURNING *
      `;

      const status = this.determinePanelStatus(data);

      const insertValues = [
        data.barcode,
        panelType,
        lineAssignment,
        status,
        moId,
        data.wattage_pmax || null,
        data.vmp || null,
        data.imp || null,
        data.construction_type || 'monofacial',
        data.frame_color || 'silver',
        data.quality_grade || this.calculateQualityGrade(data),
        data.notes || null
      ];

      const result = await client.query(insertQuery, insertValues);
      const createdPanel = result.rows[0];

      // Record sun simulator measurement when import source is sun simulator
      await this.recordSunSimulatorMeasurementIfNeeded({
        data,
        panel: createdPanel,
        client,
        source: options.source,
        machineIdentifier: options.machineIdentifier
      });

      // Update MO progress
      await this.updateMOProgress(moId, 'PANEL_CREATED', client);

      await client.query('COMMIT');

      this.logger.info('New panel created', {
        barcode: data.barcode,
        panelId: createdPanel.id,
        moId,
        status
      });

      return createdPanel;

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      if (shouldReleaseClient) {
        client.release();
      }
    }
  }

  /**
   * Update existing panel with electrical values
   * @param {Object} existingPanel - Existing panel record
   * @param {Object} data - New panel data
   * @param {Object} options - Update options
   *   - source: string (e.g. 'SUN_SIMULATOR')
   * @returns {Promise<Object>} Updated panel
   */
  async updateExistingPanel(existingPanel, data, options = {}) {
    const client = options.dbClient || await databaseManager.pool.connect();
    const shouldReleaseClient = !options.dbClient;

    try {
      await client.query('BEGIN');

      // Determine what to update
      const updates = [];
      const values = [];
      let paramIndex = 1;

      // Update electrical values if provided
      if (data.wattage_pmax !== null && data.wattage_pmax !== undefined) {
        updates.push(`wattage_pmax = $${paramIndex++}`);
        values.push(data.wattage_pmax);
      }

      if (data.vmp !== null && data.vmp !== undefined) {
        updates.push(`vmp = $${paramIndex++}`);
        values.push(data.vmp);
      }

      if (data.imp !== null && data.imp !== undefined) {
        updates.push(`imp = $${paramIndex++}`);
        values.push(data.imp);
      }

      // Update status based on electrical values
      const newStatus = this.determinePanelStatus(data);
      if (newStatus && newStatus !== existingPanel.status) {
        updates.push(`status = $${paramIndex++}`);
        values.push(newStatus);
      }

      // Recalculate quality grade
      const qualityGrade = this.calculateQualityGrade(data);
      if (qualityGrade && qualityGrade !== existingPanel.quality_grade) {
        updates.push(`quality_grade = $${paramIndex++}`);
        values.push(qualityGrade);
      }

      // Update notes if provided
      if (data.notes) {
        updates.push(`notes = $${paramIndex++}`);
        values.push(data.notes);
      }

      // Always update updated_at
      updates.push(`updated_at = NOW()`);

      // Add panel ID for WHERE clause
      values.push(existingPanel.id);

      const updateQuery = `
        UPDATE panels
        SET ${updates.join(', ')}
        WHERE id = $${paramIndex}
        RETURNING *
      `;

      const result = await client.query(updateQuery, values);
      const updatedPanel = result.rows[0];

      // Record sun simulator measurement when import source is sun simulator
      await this.recordSunSimulatorMeasurementIfNeeded({
        data,
        panel: updatedPanel,
        client,
        source: options.source,
        machineIdentifier: options.machineIdentifier
      });

      // Update MO progress if status changed
      if (newStatus && newStatus !== existingPanel.status && existingPanel.mo_id) {
        await this.updateMOProgress(existingPanel.mo_id, 'PANEL_UPDATED', client);
      }

      await client.query('COMMIT');

      this.logger.info('Panel updated', {
        barcode: data.barcode,
        panelId: existingPanel.id,
        updatedFields: updates.length - 1 // Exclude updated_at
      });

      return updatedPanel;

    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      if (shouldReleaseClient) {
        client.release();
      }
    }
  }

  /**
   * Record a sun simulator measurement when data originates from the sun simulator import
   * This keeps a full history of test runs in sun_simulator_measurements.
   *
   * @param {Object} params
   * @param {Object} params.data - Mapped import data (barcode, wattage_pmax, vmp, imp, voc, isc, test_date, panel_type)
   * @param {Object} params.panel - Panel record that was created/updated
   * @param {Object} params.client - Database client (within current transaction)
   * @param {string} params.source - Import source (expects 'SUN_SIMULATOR' for sun sim files)
   * @param {string} [params.machineIdentifier] - Machine identifier (e.g., "Sun Simulator 1", "Sun Simulator 2")
   */
  async recordSunSimulatorMeasurementIfNeeded({ data, panel, client, source, machineIdentifier }) {
    try {
      if (source !== 'SUN_SIMULATOR') {
        return;
      }

      const barcode = data.barcode || panel?.barcode;
      const wattage = data.wattage_pmax;

      // Require at minimum a barcode and wattage to record a measurement
      if (!barcode || wattage === null || wattage === undefined) {
        return;
      }

      // Derive panel type: prefer import data, then panel record
      let panelType = data.panel_type || panel?.panel_type || null;

      // Compute within_spec based on configured wattage ranges when possible
      let withinSpec = null;
      if (panelType && PANEL_SPECIFICATION_CONFIG.WATTAGE_RANGES[panelType]) {
        const { min, max } = PANEL_SPECIFICATION_CONFIG.WATTAGE_RANGES[panelType];
        withinSpec = wattage >= min && wattage <= max;
      }

      // Use provided test_date when available, otherwise current timestamp
      const testDate = data.test_date ? new Date(data.test_date) : new Date();

      const vmp = data.vmp ?? null;
      const imp = data.imp ?? null;
      const vocMeasured = data.voc ?? null;
      const iscMeasured = data.isc ?? null;

      const insertQuery = `
        INSERT INTO sun_simulator_measurements (
          barcode,
          panel_type,
          wattage_pmax,
          vmp,
          imp,
          voc_measured,
          isc_measured,
          test_date,
          within_spec,
          notes,
          tester_name
        ) VALUES (
          $1,
          $2::panel_type_enum,
          $3,
          $4,
          $5,
          $6,
          $7,
          $8,
          $9,
          $10,
          $11
        )
      `;

      const insertValues = [
        barcode,
        panelType,
        wattage,
        vmp,
        imp,
        vocMeasured,
        iscMeasured,
        testDate,
        withinSpec,
        'Imported from Sun Simulator file',
        machineIdentifier || null
      ];

      await client.query(insertQuery, insertValues);

      this.logger.info('Sun simulator measurement recorded', {
        barcode,
        panelType,
        wattage,
        withinSpec
      });
    } catch (error) {
      // Never fail panel updates because of sun simulator history insert issues
      this.logger.warn('Failed to record sun simulator measurement (non-fatal)', {
        error: error.message,
        barcode: data?.barcode || panel?.barcode,
        source
      });
    }
  }

  /**
   * Find or create Manufacturing Order for panel
   * @param {Object} barcodeResult - Parsed barcode
   * @param {Object} data - Panel data
   * @param {Object} client - Database client
   * @returns {Promise<number>} MO ID
   */
  async findOrCreateMO(barcodeResult, data, client) {
    try {
      // Try to find active MO for this panel type and line
      const panelType = data.panel_type || `TYPE_${barcodeResult.components.panelType}`;
      const lineAssignment = barcodeResult.lineAssignment.lineName;

      const findQuery = `
        SELECT id FROM manufacturing_orders
        WHERE panel_type = $1
          AND assigned_line = $2
          AND status IN ('ACTIVE', 'IN_PROGRESS')
        ORDER BY created_at DESC
        LIMIT 1
      `;

      const findResult = await client.query(findQuery, [panelType, lineAssignment]);

      if (findResult.rows.length > 0) {
        return findResult.rows[0].id;
      }

      // Create new MO if none found
      const createQuery = `
        INSERT INTO manufacturing_orders (
          order_number, panel_type, target_quantity, assigned_line,
          status, priority, created_by, created_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, NOW()
        ) RETURNING id
      `;

      const orderNumber = `MO-IMP-${Date.now()}-${barcodeResult.components.panelType}`;
      const createValues = [
        orderNumber,
        panelType,
        100, // Default target quantity
        lineAssignment,
        'ACTIVE',
        'medium',
        1 // System user
      ];

      const createResult = await client.query(createQuery, createValues);

      this.logger.info('Created new MO for imported panel', {
        moId: createResult.rows[0].id,
        orderNumber,
        panelType
      });

      return createResult.rows[0].id;

    } catch (error) {
      this.logger.error('Failed to find or create MO', {
        error: error.message
      });
      throw new MOUpdateError(
        'Failed to find or create Manufacturing Order',
        'MO_LOOKUP_ERROR',
        { error: error.message }
      );
    }
  }

  /**
   * Update MO progress tracking
   * @param {number} moId - Manufacturing Order ID
   * @param {string} eventType - Event type
   * @param {Object} client - Database client
   * @returns {Promise<void>}
   */
  async updateMOProgress(moId, eventType, client) {
    try {
      // Get current MO state
      const moQuery = `
        SELECT id, target_quantity, completed_quantity, failed_quantity
        FROM manufacturing_orders
        WHERE id = $1
      `;

      const moResult = await client.query(moQuery, [moId]);

      if (moResult.rows.length === 0) {
        return; // MO not found, skip progress update
      }

      const mo = moResult.rows[0];

      // Update progress based on event type
      let updateQuery;
      let updateValues;

      switch (eventType) {
        case 'PANEL_CREATED':
          updateQuery = `
            UPDATE manufacturing_orders
            SET completed_quantity = completed_quantity + 1,
                updated_at = NOW()
            WHERE id = $1
          `;
          updateValues = [moId];
          break;

        case 'PANEL_UPDATED':
          updateQuery = `
            UPDATE manufacturing_orders
            SET updated_at = NOW()
            WHERE id = $1
          `;
          updateValues = [moId];
          break;

        case 'PANEL_FAILED':
          updateQuery = `
            UPDATE manufacturing_orders
            SET failed_quantity = failed_quantity + 1,
                updated_at = NOW()
            WHERE id = $1
          `;
          updateValues = [moId];
          break;

        default:
          return;
      }

      await client.query(updateQuery, updateValues);

      // Check if MO should be completed
      if (eventType === 'PANEL_CREATED') {
        const newCompleted = mo.completed_quantity + 1;
        if (newCompleted >= mo.target_quantity) {
          await client.query(`
            UPDATE manufacturing_orders
            SET status = 'COMPLETED',
                completed_at = NOW()
            WHERE id = $1
          `, [moId]);

          this.logger.info('MO completed', {
            moId,
            completedQuantity: newCompleted,
            targetQuantity: mo.target_quantity
          });
        }
      }

    } catch (error) {
      this.logger.warn('Failed to update MO progress', {
        moId,
        eventType,
        error: error.message
      });
      // Don't throw - progress update failure shouldn't fail panel creation
    }
  }

  /**
   * Determine panel status based on electrical values
   * @param {Object} data - Panel data
   * @returns {string} Panel status
   */
  determinePanelStatus(data) {
    // If electrical values are provided, panel has been tested
    if (data.wattage_pmax !== null && data.wattage_pmax !== undefined) {
      // Check if values are within acceptable ranges
      const hasValidWattage = data.wattage_pmax > 0 && data.wattage_pmax <= 1000;
      const hasValidVmp = !data.vmp || (data.vmp > 0 && data.vmp <= 100);
      const hasValidImp = !data.imp || (data.imp > 0 && data.imp <= 20);

      if (hasValidWattage && hasValidVmp && hasValidImp) {
        return 'PASSED'; // All electrical values are valid
      } else {
        return 'FAILED'; // Invalid electrical values
      }
    }

    // No electrical values yet
    return 'PENDING';
  }

  /**
   * Calculate quality grade based on electrical values
   * @param {Object} data - Panel data
   * @returns {string} Quality grade (A, B, C)
   */
  calculateQualityGrade(data) {
    if (!data.wattage_pmax) {
      return 'A'; // Default grade
    }

    const wattage = data.wattage_pmax;

    // Panel type-specific grading (simplified)
    // Grade A: >= 95% of nominal
    // Grade B: 90-95% of nominal
    // Grade C: < 90% of nominal

    // Determine nominal wattage based on common panel types
    let nominalWattage = 400; // Default

    if (data.panel_type) {
      const typeMatch = data.panel_type.match(/TYPE_(\d+)/);
      if (typeMatch) {
        const cellCount = parseInt(typeMatch[1]);
        // Rough estimation: ~5-6W per cell
        nominalWattage = cellCount * 5.5;
      }
    }

    const percentage = (wattage / nominalWattage) * 100;

    if (percentage >= 95) {
      return 'A';
    } else if (percentage >= 90) {
      return 'B';
    } else {
      return 'C';
    }
  }

  /**
   * Batch update panels with electrical values
   * @param {Array} panelDataArray - Array of panel data objects
   * @param {Object} options - Update options
   * @returns {Promise<Object>} Batch update result
   */
  async batchUpdatePanels(panelDataArray, options = {}) {
    const startTime = Date.now();
    const results = [];
    const errors = [];

    const client = await databaseManager.pool.connect();

    try {
      await client.query('BEGIN');

      for (const data of panelDataArray) {
        try {
          const result = await this.updatePanelData(data, {
            ...options,
            dbClient: client
          });

          results.push({
            barcode: data.barcode,
            success: true,
            action: result.action,
            panelId: result.panel.id
          });

        } catch (error) {
          this.logger.error('Batch update panel error', {
            barcode: data.barcode,
            error: error.message
          });

          errors.push({
            barcode: data.barcode,
            error: error.message,
            code: error.code
          });

          // In strict mode, fail the whole batch
          if (this.strictMode) {
            throw error;
          }
        }
      }

      await client.query('COMMIT');

      const duration = Date.now() - startTime;

      this.logger.info('Batch update completed', {
        total: panelDataArray.length,
        successful: results.length,
        failed: errors.length,
        duration: `${duration}ms`
      });

      return {
        success: errors.length === 0,
        totalRecords: panelDataArray.length,
        successfulUpdates: results.length,
        failedUpdates: errors.length,
        results,
        errors,
        duration
      };

    } catch (error) {
      await client.query('ROLLBACK');

      this.logger.error('Batch update failed', {
        error: error.message
      });

      throw new MOUpdateError(
        `Batch update failed: ${error.message}`,
        'BATCH_UPDATE_ERROR',
        {
          error: error.message,
          processedRecords: results.length
        }
      );

    } finally {
      client.release();
    }
  }

  /**
   * Get MO statistics for imported panels
   * @param {number} moId - Manufacturing Order ID
   * @returns {Promise<Object>} MO statistics
   */
  async getMOStatistics(moId) {
    try {
      const query = `
        SELECT
          mo.id,
          mo.order_number,
          mo.panel_type,
          mo.target_quantity,
          mo.completed_quantity,
          mo.failed_quantity,
          mo.status,
          COUNT(p.id) as total_panels,
          COUNT(CASE WHEN p.status = 'PASSED' THEN 1 END) as passed_panels,
          COUNT(CASE WHEN p.status = 'FAILED' THEN 1 END) as failed_panels,
          COUNT(CASE WHEN p.wattage_pmax IS NOT NULL THEN 1 END) as tested_panels,
          AVG(p.wattage_pmax) as avg_wattage,
          MIN(p.wattage_pmax) as min_wattage,
          MAX(p.wattage_pmax) as max_wattage
        FROM manufacturing_orders mo
        LEFT JOIN panels p ON p.mo_id = mo.id
        WHERE mo.id = $1
        GROUP BY mo.id
      `;

      const result = await databaseManager.query(query, [moId]);

      if (result.rows.length === 0) {
        throw new MOUpdateError(
          `MO ${moId} not found`,
          'MO_NOT_FOUND',
          { moId }
        );
      }

      return result.rows[0];

    } catch (error) {
      this.logger.error('Failed to get MO statistics', {
        moId,
        error: error.message
      });

      throw new MOUpdateError(
        `Failed to get MO statistics: ${error.message}`,
        'MO_STATS_ERROR',
        { moId, error: error.message }
      );
    }
  }
}

/**
 * Create MO data update service instance
 * @param {Object} options - Configuration options
 * @returns {MODataUpdateService} Service instance
 */
export function createMODataUpdateService(options = {}) {
  return new MODataUpdateService(options);
}

// Export default instance
export default new MODataUpdateService();

