/**
 * Pallet Generation Service
 * Handles automatic and manual pallet creation for completed panels
 * Integrates with Station 2 framing workflow
 */

import db from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';
import { getEventWebSocket } from './eventWebSocket.js';

const ACTIVE_PALLET_CONFIG_KEY = 'pallet_manager.current_pallet_id';
const ACTIVE_PALLET_CONFIG_USER_KEY_PREFIX = `${ACTIVE_PALLET_CONFIG_KEY}.user.`;
const ACTIVE_PALLET_CONFIG_NAME = 'Current Pallet Selection';
const ACTIVE_PALLET_CONFIG_DESCRIPTION =
  'Stores the pallet that operators have marked as the active pallet within the Pallet Manager UI.';

/**
 * Pallet Generation Service Error
 */
export class PalletGenerationError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'PalletGenerationError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Pallet Generation Service
 * Manages automatic and manual pallet creation
 */
export class PalletGenerationService {
  constructor() {
    this.logger = manufacturingLogger;
    this.config = {
      // Default pallet configuration
      defaultCapacity: 25,
      largePanelCapacity: 26, // For Line 2 (144-panel) panels
      
      // Automatic generation triggers
      autoGenerationEnabled: false, // Disabled by default - manual pallet management preferred
      checkInterval: 30000, // 30 seconds
      
      // Quality thresholds
      qualityThresholds: {
        minPassRate: 0.95, // 95% pass rate required
        maxReworkRate: 0.05 // 5% max rework rate
      },
      
      // Panel type consistency
      requireSamePanelType: true,
      // Keep legacy status/config shape expected by existing tests and admin diagnostics.
      requireSameManufacturingOrder: false
    };
    
    this.activePallets = new Map(); // Track active pallets by MO
    this.generationHistory = new Map(); // Track generation history
  }

  /**
   * Build a per-user active pallet config key.
   * Falls back to legacy global key when user context is unavailable.
   */
  getActivePalletConfigKey(userId) {
    if (userId === null || userId === undefined || userId === '') {
      return ACTIVE_PALLET_CONFIG_KEY;
    }
    return `${ACTIVE_PALLET_CONFIG_USER_KEY_PREFIX}${userId}`;
  }

  /**
   * Initialize the service
   */
  async initialize() {
    try {
      this.logger.info('Initializing Pallet Generation Service');
      
      // Start automatic generation monitoring
      const suppressNoise = process.env.SUPPRESS_NOISY_LOGS === 'true' || ['development', 'test'].includes(process.env.NODE_ENV || '');
      if (this.config.autoGenerationEnabled && !suppressNoise) {
        this.startAutoGenerationMonitoring();
      }
      
      this.logger.info('Pallet Generation Service initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Pallet Generation Service', { error: error.message });
      throw error;
    }
  }

  /**
   * Start automatic generation monitoring
   */
  startAutoGenerationMonitoring() {
    setInterval(async () => {
      try {
        await this.checkForAutomaticGeneration();
      } catch (error) {
        this.logger.error('Error in automatic generation check', { error: error.message });
      }
    }, this.config.checkInterval);
    
    this.logger.info('Automatic pallet generation monitoring started');
  }

  /**
   * Check for automatic pallet generation opportunities
   */
  async checkForAutomaticGeneration() {
    try {
      // Get all active manufacturing orders
      const activeMOs = await this.getActiveManufacturingOrders();
      
      for (const mo of activeMOs) {
        await this.processManufacturingOrderForPalletGeneration(mo);
      }
    } catch (error) {
      this.logger.error('Error checking for automatic generation', { error: error.message });
    }
  }

  /**
   * Get active manufacturing orders
   */
  async getActiveManufacturingOrders() {
    const query = `
      SELECT 
        id, order_number, panel_type, target_quantity, 
        completed_quantity, failed_quantity, status, line_assignment
      FROM manufacturing_orders 
      WHERE status IN ('IN_PROGRESS', 'ACTIVE') 
      AND completed_quantity > 0
      AND (customer_name IS NULL OR (customer_name NOT ILIKE '%test%' AND customer_name NOT ILIKE '%validation%'))
      AND (order_number IS NULL OR (order_number NOT ILIKE '%TEST%' AND order_number NOT ILIKE '%VALIDATION%'))
      ORDER BY created_at DESC
    `;
    
    const result = await db.query(query);
    return result.rows;
  }

  /**
   * Process manufacturing order for pallet generation
   */
  async processManufacturingOrderForPalletGeneration(mo) {
    try {
      // Get completed panels ready for palletization
      const readyPanels = await this.getReadyPanelsForPallet(mo.id);
      
      if (readyPanels.length === 0) {
        return;
      }
      
      // Check if we have enough panels for a pallet
      const requiredCapacity = this.getRequiredCapacity(mo.panel_type);
      
      if (readyPanels.length >= requiredCapacity) {
        await this.createAutomaticPallet(mo, readyPanels.slice(0, requiredCapacity));
      }
    } catch (error) {
      this.logger.error('Error processing MO for pallet generation', { 
        error: error.message, 
        moId: mo.id 
      });
    }
  }

  /**
   * Get panels ready for palletization
   */
  async getReadyPanelsForPallet(moId) {
    const query = `
      SELECT 
        p.id, p.barcode, p.panel_type, p.wattage, p.vmp, p.imp,
        p.completed_at, p.quality_status, p.current_station,
        p.manufacturing_order_id
      FROM panels p
      LEFT JOIN pallet_panels pp ON p.id = pp.panel_id
      WHERE p.manufacturing_order_id = $1
        AND p.quality_status = 'PASSED'
        AND p.current_station = 'STATION_4'
        AND pp.panel_id IS NULL
      ORDER BY p.completed_at ASC
    `;
    
    const result = await db.query(query, [moId]);
    return result.rows;
  }

  /**
   * Get required capacity for panel type
   */
  getRequiredCapacity(panelType) {
    // Line 2 panels (144-cell) typically need 26 panels per pallet
    if (panelType === '144_CELL') {
      return this.config.largePanelCapacity;
    }
    
    // All other panel types use standard capacity
    return this.config.defaultCapacity;
  }

  /**
   * Create automatic pallet
   */
  async createAutomaticPallet(mo, panels) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Proactively disable pallets triggers to avoid legacy status writes (e.g., 'COMPLETED')
      try {
        await client.query(`
          DO $$
          BEGIN
            BEGIN
              ALTER TABLE pallets DISABLE TRIGGER ALL;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
          END $$;
        `);
      } catch (disablePalletsEarlyError) {
        this.logger.warn('Could not disable pallets triggers at start', { error: disablePalletsEarlyError.message, palletId });
      }
      
      // Generate pallet number
      const palletNumber = await this.generatePalletNumber(mo.id);
      
      // Create pallet record
      const palletQuery = `
        INSERT INTO pallets (
          pallet_number, mo_id, max_capacity, current_panel_count,
          status, panel_type, line_assignment, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
      `;
      
      const palletResult = await client.query(palletQuery, [
        palletNumber,
        mo.id,
        panels.length,
        panels.length,
        'COMPLETE',
        panels[0].panel_type,
        mo.line_assignment,
        'SYSTEM' // System-generated pallet
      ]);
      
      const palletId = palletResult.rows[0].id;
      
      // Add panels to pallet
      await this.addPanelsToPallet(client, palletId, panels);
      
      // Update pallet statistics
      await this.updatePalletStatistics(client, palletId);
      
      await client.query('COMMIT');
      
      // Log the generation
      this.logGenerationEvent('AUTOMATIC', palletId, palletNumber, mo.id, panels.length);
      
      // Emit event
      this.emitPalletGeneratedEvent(palletId, palletNumber, mo.id, panels.length);
      
      this.logger.info('Automatic pallet created', {
        palletId,
        palletNumber,
        moId: mo.id,
        panelCount: panels.length
      });
      
      return {
        palletId,
        palletNumber,
        moId: mo.id,
        panelCount: panels.length,
        status: 'COMPLETE'
      };
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw new PalletGenerationError(
        'Failed to create automatic pallet',
        'AUTOMATIC_GENERATION_FAILED',
        { moId: mo.id, panelCount: panels.length, error: error.message }
      );
    } finally {
      client.release();
    }
  }

  /**
   * Add panels to pallet
   */
  async addPanelsToPallet(client, palletId, panels) {
    for (let i = 0; i < panels.length; i++) {
      const panel = panels[i];
      const position = i + 1;
      
      const query = `
        INSERT INTO pallet_panels (
          pallet_id, panel_id, position, panel_barcode,
          panel_wattage, panel_vmp, panel_imp, assigned_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `;
      
      await client.query(query, [
        palletId,
        panel.id,
        position,
        panel.barcode,
        panel.wattage,
        panel.vmp,
        panel.imp
      ]);
    }
  }

  /**
   * Update pallet statistics
   */
  async updatePalletStatistics(client, palletId) {
    const query = `
      UPDATE pallets SET (
        total_wattage,
        avg_wattage,
        min_wattage,
        max_wattage,
        first_panel_added_at,
        last_panel_added_at,
        completed_at
      ) = (
        SELECT 
          SUM(panel_wattage),
          AVG(panel_wattage),
          MIN(panel_wattage),
          MAX(panel_wattage),
          MIN(assigned_at),
          MAX(assigned_at),
          NOW()
        FROM pallet_panels 
        WHERE pallet_id = $1
      )
      WHERE id = $1
    `;
    
    await client.query(query, [palletId]);
  }

  /**
   * Add a single panel to a pallet
   * @param {Object} params - { palletId, panelId, position (optional), addedBy }
   * @returns {Object} - Result with position and panel info
   */
  async addPanelToPallet({ palletId, panelId, position, addedBy, finalGrade }) {
    try {
      if (finalGrade && String(finalGrade).toUpperCase() !== 'A') {
        throw new PalletGenerationError(
          'Only panels graded A can be added to pallets',
          'INVALID_FINAL_GRADE',
          { panelId, finalGrade }
        );
      }
      
      // Get panel data (panelId is UUID string)
      // Need all station timestamps for workflow progression constraint validation
      const panelQuery = `
        SELECT id, barcode, panel_type, wattage_pmax, vmp, imp, status, mo_id, current_station_id,
               station_1_completed_at, station_2_completed_at, station_3_completed_at, station_4_completed_at
        FROM panels
        WHERE id = $1
      `;
      const panelResult = await db.query(panelQuery, [panelId]);
      
      if (panelResult.rows.length === 0) {
        throw new PalletGenerationError(
          `Panel ${panelId} not found`,
          'PANEL_NOT_FOUND'
        );
      }
      
      const panel = panelResult.rows[0];
      
      // Verify panel is completed - check status, timestamp, or Station 4 PASS inspection
      const isCompleted = panel.status === 'COMPLETED' || !!panel.station_4_completed_at;
      
      if (!isCompleted) {
        // Check if there's a PASS inspection at Station 4 (final station)
        const station4Query = `
          SELECT s.id, s.station_number, s.line
          FROM stations s
          WHERE s.station_number = 4 AND s.line = $1
          LIMIT 1
        `;
        const station4Result = await db.query(station4Query, [panel.line_assignment || 'LINE_1']);
        
        if (station4Result.rows.length > 0) {
          const station4Id = station4Result.rows[0].id;
          const inspectionQuery = `
            SELECT overall_result FROM inspections
            WHERE panel_id = $1 AND station_id = $2 AND overall_result = true
            LIMIT 1
          `;
          const inspectionResult = await db.query(inspectionQuery, [panelId, station4Id]);
          
          if (inspectionResult.rows.length === 0) {
            this.logger.warn('Panel validation failed - no Station 4 PASS inspection', {
              panelId,
              panelBarcode: panel.barcode,
              status: panel.status,
              station4Id,
              lineAssignment: panel.line_assignment
            });
            throw new PalletGenerationError(
              `Panel ${panel.barcode} must complete Station 4 inspection before adding to pallet`,
              'PANEL_NOT_COMPLETED'
            );
          } else {
            this.logger.info('Panel validation passed via Station 4 inspection check', {
              panelId,
              panelBarcode: panel.barcode,
              status: panel.status,
              station4Id
            });
          }
        } else {
          this.logger.warn('Panel validation failed - Station 4 not found', {
            panelId,
            panelBarcode: panel.barcode,
            lineAssignment: panel.line_assignment
          });
          throw new PalletGenerationError(
            `Panel ${panel.barcode} must be completed before adding to pallet`,
            'PANEL_NOT_COMPLETED'
          );
        }
      }
      
      // Get pallet info and actual panel count from pallet_panels (more accurate than current_panel_count)
      const palletQuery = `
        SELECT 
          p.id, p.pallet_number, p.mo_id, p.max_capacity, p.current_panel_count, p.status,
          COALESCE(COUNT(pp.id), 0) as actual_panel_count
        FROM pallets p
        LEFT JOIN pallet_panels pp ON p.id = pp.pallet_id
        WHERE p.id = $1
        GROUP BY p.id, p.pallet_number, p.mo_id, p.max_capacity, p.current_panel_count, p.status
      `;
      const palletResult = await db.query(palletQuery, [palletId]);
      
      if (palletResult.rows.length === 0) {
        throw new PalletGenerationError(
          `Pallet ${palletId} not found`,
          'PALLET_NOT_FOUND'
        );
      }
      
      const pallet = palletResult.rows[0];
      const actualCount = parseInt(pallet.actual_panel_count) || 0;
      
      // Check if pallet is full (use actual count from pallet_panels)
      if (actualCount >= pallet.max_capacity) {
        throw new PalletGenerationError(
          `Pallet ${pallet.pallet_number} is full (${actualCount}/${pallet.max_capacity})`,
          'PALLET_FULL'
        );
      }
      
      // Allow adding panels to OPEN, CLOSED, or FULL pallets (for editing completed pallets)
      // Only prevent if pallet is SHIPPED
      if (pallet.status === 'SHIPPED') {
        throw new PalletGenerationError(
          `Cannot add panels to pallet with status: ${pallet.status}. Shipped pallets cannot be edited.`,
          'PALLET_NOT_EDITABLE'
        );
      }
      
      // Mixed-MO pallets are allowed. Compatibility is enforced by panel type/line/status checks.
      
      // Check if panel is already on a pallet
      const existingQuery = `
        SELECT id, pallet_id, position FROM pallet_panels WHERE panel_id = $1
      `;
      const existingResult = await db.query(existingQuery, [panelId]);
      let finalPosition;
      let insertResult;
      
      if (existingResult.rows.length > 0) {
        const existingPalletId = existingResult.rows[0].pallet_id;
        if (existingPalletId !== palletId) {
          throw new PalletGenerationError(
            `Panel ${panel.barcode} is already on a different pallet`,
            'PANEL_ALREADY_ON_PALLET'
          );
        }
        // Panel is already on this pallet - this is a rescan/re-grade
        // The frontend should have removed it first, but if not, we'll use the existing record
        this.logger.info('Panel already on same pallet - rescan detected, using existing record', {
          panelId,
          palletId,
          barcode: panel.barcode,
          existingPosition: existingResult.rows[0].position,
          existingId: existingResult.rows[0].id
        });
        finalPosition = existingResult.rows[0].position;
        // Use existing record - don't insert again
        insertResult = {
          rows: [{
            id: existingResult.rows[0].id,
            position: finalPosition
          }]
        };
      } else {
        // Determine position if not provided
        finalPosition = position;
        if (!finalPosition) {
          const positionQuery = `
            SELECT COALESCE(MAX(position), 0) + 1 AS next_position
            FROM pallet_panels
            WHERE pallet_id = $1
          `;
          const positionResult = await db.query(positionQuery, [palletId]);
          finalPosition = positionResult.rows[0].next_position;
        }
        
        // Temporarily disable triggers to prevent constraint violations during insert
        await db.query(`
          DO $$
          BEGIN
            ALTER TABLE pallet_panels DISABLE TRIGGER ALL;
            ALTER TABLE pallets DISABLE TRIGGER ALL;
          EXCEPTION WHEN OTHERS THEN NULL;
          END $$;
        `);
        
        try {
          // Insert panel into pallet (convert numeric strings to numbers)
          const insertQuery = `
            INSERT INTO pallet_panels (
              pallet_id, panel_id, position, panel_barcode,
              panel_wattage, panel_vmp, panel_imp, assigned_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
            RETURNING id, position
          `;
          
          insertResult = await db.query(insertQuery, [
            palletId,
            panelId,
            finalPosition,
            panel.barcode,
            panel.wattage_pmax ? parseFloat(panel.wattage_pmax) : null,
            panel.vmp ? parseFloat(panel.vmp) : null,
            panel.imp ? parseFloat(panel.imp) : null
          ]);
          
          // Calculate new count after insert
          const newCount = actualCount + 1;
          
          // Get current status to preserve CLOSED status when adding panels
          const statusQuery = `SELECT status FROM pallets WHERE id = $1`;
          const statusResult = await db.query(statusQuery, [palletId]);
          const currentPalletStatus = statusResult.rows[0]?.status || 'OPEN';
          
          // Update pallet statistics manually to avoid trigger conflicts
          await db.query(`
            UPDATE pallets
            SET 
              current_panel_count = $1,
              total_wattage = (
                SELECT COALESCE(SUM(panel_wattage), 0) FROM pallet_panels WHERE pallet_id = $2
              ),
              avg_wattage = (
                SELECT COALESCE(AVG(panel_wattage), 0) FROM pallet_panels WHERE pallet_id = $2
              ),
              min_wattage = (
                SELECT COALESCE(MIN(panel_wattage), 0) FROM pallet_panels WHERE pallet_id = $2
              ),
              max_wattage = (
                SELECT COALESCE(MAX(panel_wattage), 0) FROM pallet_panels WHERE pallet_id = $2
              ),
              last_panel_added_at = (
                SELECT MAX(assigned_at) FROM pallet_panels WHERE pallet_id = $2
              ),
              status = CASE 
                WHEN $1 >= max_capacity THEN 'FULL'::pallet_status_type
                -- If pallet was CLOSED, keep it CLOSED when adding panels (for editing partial pallets)
                WHEN $3::text = 'CLOSED' THEN 'CLOSED'::pallet_status_type
                -- If pallet was FULL but now below capacity, change to OPEN (unless it was CLOSED)
                WHEN $3::text = 'FULL' THEN 'OPEN'::pallet_status_type
                ELSE 'OPEN'::pallet_status_type
              END
            WHERE id = $2
          `, [newCount, palletId, currentPalletStatus]);
        } finally {
          // Re-enable triggers
          await db.query(`
            DO $$
            BEGIN
              ALTER TABLE pallet_panels ENABLE TRIGGER ALL;
              ALTER TABLE pallets ENABLE TRIGGER ALL;
            EXCEPTION WHEN OTHERS THEN NULL;
            END $$;
          `);
        }
      }
      
      // Update panel's pallet assignment and set status to ON_PALLET
      // For panels added through visual inspection workflow, ensure station_4_completed_at is set
      // This satisfies the check_workflow_progression constraint requirements
      const hasAllStationsCompleted = panel.station_1_completed_at &&
                                     panel.station_2_completed_at &&
                                     panel.station_3_completed_at &&
                                     panel.station_4_completed_at;

      if (!hasAllStationsCompleted) {
        // If panel is missing station timestamps but is being added via visual inspection,
        // set the missing station_4_completed_at timestamp (visual inspection completes station 4)
        const updateQuery = `
          UPDATE panels SET
            pallet_id = $1,
            pallet_position = $2,
            status = 'ON_PALLET',
            station_4_completed_at = COALESCE(station_4_completed_at, NOW()),
            current_station_id = COALESCE(current_station_id, 4)
          WHERE id = $3
        `;
        await db.query(updateQuery, [palletId, finalPosition, panelId]);

        this.logger.info('Panel added to pallet with station_4_completed_at set via visual inspection', {
          panelId,
          palletId,
          barcode: panel.barcode,
          wasMissingTimestamps: !hasAllStationsCompleted
        });
      } else {
        // Panel has all timestamps - standard update
        await db.query(
          `UPDATE panels SET pallet_id = $1, pallet_position = $2, status = 'ON_PALLET' WHERE id = $3`,
          [palletId, finalPosition, panelId]
        );
      }

      // Log pallet assignment event for barcode history
      await this.logPalletAssignmentEvent({
        panelBarcode: panel.barcode,
        panelId: panel.id,
        moId: panel.mo_id,
        palletId,
        palletNumber: pallet.pallet_number,
        position: finalPosition,
        addedBy
      });
      
      return {
        id: insertResult.rows[0].id,
        position: finalPosition,
        panel: {
          id: panel.id,
          barcode: panel.barcode,
          wattage: panel.wattage_pmax,
          vmp: panel.vmp,
          imp: panel.imp
        }
      };
      
    } catch (error) {
      if (error instanceof PalletGenerationError) {
        throw error;
      }
      this.logger.error('Failed to add panel to pallet', {
        error: error.message,
        errorStack: error.stack,
        errorCode: error.code,
        errorDetail: error.detail,
        palletId,
        panelId
      });
      throw new PalletGenerationError(
        error.message || 'Failed to add panel to pallet',
        'ADD_PANEL_FAILED',
        { originalError: error.message, errorCode: error.code, errorDetail: error.detail }
      );
    }
  }

  /**
   * Log pallet assignment event for barcode history/audit
   */
  async logPalletAssignmentEvent({ panelBarcode, panelId, moId, palletId, palletNumber, position, addedBy }) {
    try {
      const barcodeResult = await db.query(
        `SELECT id FROM mo_barcodes WHERE barcode = $1 LIMIT 1`,
        [panelBarcode]
      );
      const barcodeId = barcodeResult.rows[0]?.id || null;

      const metadata = {
        palletId,
        palletNumber,
        position,
        assignedAt: new Date().toISOString()
      };
    
      // Update barcode status to COMPLETED once panel is palletized
      if (barcodeId) {
        const statusUpdate = await db.query(
          `UPDATE mo_barcodes
           SET 
             status = 'COMPLETED',
             panel_id = COALESCE(panel_id, $2),
             updated_at = CURRENT_TIMESTAMP
           WHERE id = $1
           RETURNING mo_id`,
          [barcodeId, panelId]
        );

        if (statusUpdate.rows.length > 0) {
          await db.query(
            `INSERT INTO barcode_audit_log (
               barcode,
               mo_id,
               barcode_id,
               action,
               action_category,
               metadata,
               notes,
               performed_by,
               performed_at
             ) VALUES (
               $1, $2, $3, 'STATUS_CHANGED', 'SYSTEM_ACTION', $4::jsonb,
               $5, $6, CURRENT_TIMESTAMP
             )`,
            [
              panelBarcode,
              statusUpdate.rows[0].mo_id,
              barcodeId,
              JSON.stringify({
                panel_id: panelId,
                new_status: 'COMPLETED',
                reason: 'PANEL_PALLETIZED'
              }),
              'Barcode status updated to COMPLETED after pallet assignment',
              addedBy || null
            ]
          );
        }
      }

      await db.query(
        `INSERT INTO barcode_audit_log (
           barcode,
           mo_id,
           barcode_id,
           action,
           action_category,
           station_id,
           metadata,
           notes,
           performed_by,
           performed_at
         ) VALUES (
           $1, $2, $3, 'PALLET_ASSIGN', 'PALLET', NULL, $4::jsonb, $5, $6, CURRENT_TIMESTAMP
         )`,
        [panelBarcode, moId, barcodeId, JSON.stringify(metadata),
         `Panel assigned to pallet ${palletNumber}`, addedBy || null]
      );
    } catch (error) {
      this.logger.warn('Failed to log pallet assignment event', {
        error: error.message,
        panelBarcode,
        palletId
      });
    }
  }

  /**
   * Generate unique pallet number using database function
   * Format: PLT + MO_NUMBER + SEQUENCE (e.g., PLTMO-2025-0001001)
   */
  async generatePalletNumber(moId) {
    try {
      const result = await db.query(
        'SELECT generate_pallet_number($1) AS pallet_number',
        [moId]
      );
      
      const palletNumber = result.rows[0]?.pallet_number;
      if (!palletNumber) {
        throw new PalletGenerationError(
          'Failed to generate pallet number',
          'PALLET_NUMBER_GENERATION_FAILED',
          { moId }
        );
      }

      return palletNumber;
    } catch (error) {
      this.logger.error('Failed to generate pallet number', {
        moId,
        error: error.message
      });
      
      if (error instanceof PalletGenerationError) {
        throw error;
      }

      throw new PalletGenerationError(
        'Failed to generate pallet number',
        'PALLET_NUMBER_GENERATION_FAILED',
        { moId, originalError: error.message }
      );
    }
  }

  /**
   * Create manual pallet
   */
  async createManualPallet(moId, options = {}) {
    const {
      capacity = this.config.defaultCapacity,
      quantity = null, // Target quantity for partial pallets
      createdBy = 'MANUAL',
      customPanels = null
    } = options;
    
    // Use quantity if provided, otherwise use capacity
    // For partial pallets, quantity will be less than capacity
    const targetQuantity = quantity !== null ? quantity : capacity;
    
    // In dev mode without database, return mock pallet
    if (!db || !db.getPool()) {
      const mockPalletNumber = `PAL-DEV-${Date.now()}`;
      this.logger.info('Manual pallet created (dev mode)', {
        palletNumber: mockPalletNumber,
        moId,
        capacity,
        quantity: targetQuantity
      });
      
      return {
        palletId: Math.floor(Math.random() * 10000),
        palletNumber: mockPalletNumber,
        moId,
        capacity,
        quantity: targetQuantity,
        status: 'OPEN',
        panelCount: 0,
        totalWattage: 0,
        createdAt: new Date().toISOString()
      };
    }
    
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Get manufacturing order details
      const moQuery = 'SELECT * FROM manufacturing_orders WHERE id = $1';
      const moResult = await client.query(moQuery, [moId]);
      
      if (moResult.rows.length === 0) {
        throw new PalletGenerationError('Manufacturing order not found', 'MO_NOT_FOUND', { moId });
      }
      
      const mo = moResult.rows[0];
      
      // Generate pallet number
      const palletNumber = await this.generatePalletNumber(moId);
      
      // Create pallet record
      // For partial pallets: max_capacity is the physical limit, but we track
      // that the target quantity is less via current_panel_count expectations
      const palletQuery = `
        INSERT INTO pallets (
          pallet_number, mo_id, max_capacity, current_panel_count,
          status, panel_type, line_assignment, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
      `;
      
      const palletResult = await client.query(palletQuery, [
        palletNumber,
        moId,
        capacity, // Physical maximum capacity
        0, // Start with 0 panels
        'OPEN', // Manual pallets start as OPEN
        mo.panel_type,
        mo.line_assignment,
        createdBy
      ]);
      
      const palletId = palletResult.rows[0].id;
      
      await client.query('COMMIT');
      
      // Log the generation
      this.logGenerationEvent('MANUAL', palletId, palletNumber, moId, 0);
      
      this.logger.info('Manual pallet created', {
        palletId,
        palletNumber,
        moId,
        capacity,
        targetQuantity,
        isPartialPallet: targetQuantity < capacity
      });
      
      return {
        palletId,
        palletNumber,
        moId,
        capacity,
        quantity: targetQuantity,
        status: 'OPEN',
        isPartialPallet: targetQuantity < capacity
      };
      
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {
        // Ignore rollback errors
      });
      
      // If it's already a PalletGenerationError, re-throw it
      if (error instanceof PalletGenerationError) {
        throw error;
      }
      
      // Log the full error for debugging
      console.error('[PALLET SERVICE DEBUG] Error in createManualPallet:', {
        message: error.message,
        stack: error.stack,
        moId,
        capacity: options.capacity,
        quantity: options.quantity
      });
      
      // Wrap other errors with more context
      throw new PalletGenerationError(
        `Failed to create manual pallet: ${error.message}`,
        'MANUAL_GENERATION_FAILED',
        { 
          moId, 
          originalError: error.message,
          errorStack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        }
      );
    } finally {
      client.release();
    }
  }

  /**
   * Log generation event
   */
  logGenerationEvent(type, palletId, palletNumber, moId, panelCount) {
    const event = {
      type,
      palletId,
      palletNumber,
      moId,
      panelCount,
      timestamp: new Date().toISOString()
    };
    
    this.generationHistory.set(palletId, event);
    
    // Keep only last 1000 events
    if (this.generationHistory.size > 1000) {
      const firstKey = this.generationHistory.keys().next().value;
      this.generationHistory.delete(firstKey);
    }
  }

  /**
   * Emit pallet generated event
   */
  emitPalletGeneratedEvent(palletId, palletNumber, moId, panelCount) {
    try {
      const ws = getEventWebSocket();
      if (ws) {
        ws.emit('palletGenerated', {
          palletId,
          palletNumber,
          moId,
          panelCount,
          timestamp: new Date().toISOString()
        });
      }
    } catch (error) {
      this.logger.error('Failed to emit pallet generated event', { error: error.message });
    }
  }

  /**
   * Get pallet generation statistics
   */
  async getGenerationStatistics() {
    const query = `
      SELECT 
        COUNT(*) as total_pallets,
        COUNT(CASE WHEN status = 'COMPLETE' THEN 1 END) as complete_pallets,
        COUNT(CASE WHEN status = 'OPEN' THEN 1 END) as open_pallets,
        AVG(current_panel_count) as avg_panel_count,
        SUM(current_panel_count) as total_panels_palletized
      FROM pallets
      WHERE created_at >= NOW() - INTERVAL '24 hours'
    `;
    
    const result = await db.query(query);
    return result.rows[0];
  }

  /**
   * Get current open pallet
   */
  async getCurrentPallet({ userId } = {}) {
    console.log('getCurrentPallet called, db available:', !!db);
    // In dev mode without database, return null (no active pallet)
    if (!db || !db.getPool()) {
      console.log('No database available');
      return null;
    }
    
    const baseSelect = `
        SELECT 
          p.id,
          p.pallet_number as "palletNumber",
          p.mo_id as "moId",
          mo.order_number as "orderNumber",
          p.max_capacity as "capacity",
          p.current_panel_count as "currentPanelCount",
          p.total_wattage as "totalWattage",
          p.avg_wattage as "averageWattage",
          p.status,
          p.completed_at as "completedAt",
          p.last_panel_added_at as "lastPanelAddedAt",
          p.created_at as "createdAt"
        FROM pallets p
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
    `;
    
    try {
      // First, attempt to use the operator-selected pallet stored in system configuration
      try {
        const requestedConfigKey = this.getActivePalletConfigKey(userId);
        const configKeys = requestedConfigKey === ACTIVE_PALLET_CONFIG_KEY
          ? [ACTIVE_PALLET_CONFIG_KEY]
          : [requestedConfigKey, ACTIVE_PALLET_CONFIG_KEY];

        const configResult = await db.query(
          `
            SELECT config_value_numeric, config_value, config_key
            FROM system_configurations
            WHERE config_key = ANY($1::text[])
              AND is_active = true
            ORDER BY
              CASE WHEN config_key = $2 THEN 0 ELSE 1 END,
              updated_at DESC
            LIMIT 1
          `,
          [configKeys, requestedConfigKey]
        );
        
        if (configResult.rows.length > 0) {
          const configRow = configResult.rows[0];
          const configuredIdRaw =
            configRow.config_value_numeric ??
            (configRow.config_value ? Number(configRow.config_value) : null);
          
          const configuredId = configuredIdRaw != null ? Number(configuredIdRaw) : null;
          
          if (!Number.isNaN(configuredId) && configuredId) {
            const configuredPalletResult = await db.query(
              `${baseSelect}
                WHERE p.id = $1
                LIMIT 1`,
              [configuredId]
            );
            
            if (configuredPalletResult.rows.length > 0) {
              const configuredPallet = configuredPalletResult.rows[0];
              if (configuredPallet.status !== 'SHIPPED') {
                return configuredPallet;
              }
            }
          }
        }
      } catch (configError) {
        this.logger.warn('Failed to read active pallet configuration', {
          error: configError.message
        });
      }
      
      // Strict user isolation: if a user-scoped request has no configured pallet,
      // return null and require explicit activation.
      if (userId !== null && userId !== undefined && userId !== '') {
        return null;
      }

      // Legacy/global fallback for non-user-scoped callers.
      const fallbackQuery = `
        ${baseSelect}
        WHERE p.status IN ('OPEN','FULL')
        ORDER BY 
          CASE 
            WHEN p.status = 'OPEN' THEN 0
            WHEN p.status = 'FULL' THEN 1
            ELSE 2
          END,
          p.updated_at DESC
        LIMIT 1
      `;
      
      const result = await db.query(fallbackQuery);
      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
      this.logger.error('Failed to get current pallet', { error: error.message });
      return null;
    }
  }

  /**
   * Remove panel from pallet
   * @param {Object} params - { palletId, panelId, removedBy }
   */
  async removePanelFromPallet({ palletId, panelId, removedBy }) {
    this.logger.info('Starting panel removal from pallet', { palletId, panelId, removedBy });

    const client = await db.getClient();

    try {
      await client.query('BEGIN');
      
      // Verify panel is on the pallet
      const checkQuery = `
        SELECT pp.id, pp.panel_id, p.barcode, p.wattage_pmax, p.vmp, p.imp
        FROM pallet_panels pp
        JOIN panels p ON pp.panel_id = p.id
        WHERE pp.pallet_id = $1 AND pp.panel_id = $2
        LIMIT 1
      `;
      
      const checkResult = await client.query(checkQuery, [palletId, panelId]);
      
      if (checkResult.rows.length === 0) {
        throw new PalletGenerationError(
          'Panel is not on this pallet',
          'PANEL_NOT_ON_PALLET',
          { palletId, panelId }
        );
      }
      
      const panelData = checkResult.rows[0];

      // Force-fix legacy invalid value 'COMPLETED' to a valid enum before any updates
      try {
        const fixCompleted = await client.query(
          `UPDATE pallets
           SET status = 'CLOSED'::pallet_status_type
           WHERE id = $1 AND status::text = 'COMPLETED'`,
          [palletId]
        );
        if (fixCompleted.rowCount > 0) {
          this.logger.info('Fixed legacy COMPLETED pallet status to CLOSED prior to removal', { palletId });
        }
      } catch (normalizeErr) {
        this.logger.warn('Failed to fix legacy COMPLETED pallet status', { error: normalizeErr.message, palletId });
      }
      
      // Disable triggers that auto-update current_panel_count to avoid conflicts
      // Also disable pallets triggers to prevent them from setting invalid status values
      // Use DO block with proper exception handling to prevent transaction abort
      try {
        await client.query(`
          DO $$
          BEGIN
            BEGIN
              ALTER TABLE pallet_panels DISABLE TRIGGER trigger_update_pallet_assignment_count;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE pallet_panels DISABLE TRIGGER trigger_update_pallet_stats;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE pallet_panels DISABLE TRIGGER trigger_update_pallet_stats_insert;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE pallet_panels DISABLE TRIGGER trigger_update_pallet_stats_update;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE pallet_panels DISABLE TRIGGER trigger_update_pallet_stats_delete;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE pallet_panels DISABLE TRIGGER trigger_set_pallet_type_from_first_panel;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE pallet_panels DISABLE TRIGGER trigger_validate_panel_pallet_compatibility;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE pallets DISABLE TRIGGER trigger_enforce_pallet_completion;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
            BEGIN
              ALTER TABLE pallets DISABLE TRIGGER trigger_update_pallet_statistics;
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
          END $$;
        `);
      } catch (disableError) {
        // If DO block itself fails, log but continue - may cause conflicts but won't abort transaction
        this.logger.warn('Could not disable triggers via DO block', {
          error: disableError.message,
          palletId,
          panelId
        });
      }
      
      try {
        // Remove panel from pallet_panels
        const deleteQuery = `
          DELETE FROM pallet_panels
          WHERE pallet_id = $1 AND panel_id = $2
        `;
        const deleteResult = await client.query(deleteQuery, [palletId, panelId]);

        if (deleteResult.rowCount === 0) {
          // Panel was not actually on the pallet - this might happen in race conditions
          this.logger.warn('Panel was not found on pallet during removal', { palletId, panelId });
        }

        // Update panel's pallet assignment to NULL and revert to pre-final-inspection phase
        const updatePanelQuery = `
          UPDATE panels
          SET pallet_id = NULL,
              pallet_position = NULL,
              status = 'IN_PROGRESS',
              current_station_id = COALESCE(current_station_id, 4),
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `;
        const updateResult = await client.query(updatePanelQuery, [panelId]);

        if (updateResult.rowCount === 0) {
          this.logger.warn('Panel was not found for status update during removal', { palletId, panelId });
        }
        
        // Get actual panel count AFTER deletion (this is critical for constraint validation)
        const countQuery = `
          SELECT COUNT(*)::integer as actual_count
          FROM pallet_panels
          WHERE pallet_id = $1
        `;
        const countResult = await client.query(countQuery, [palletId]);
        const actualCount = parseInt(countResult.rows[0]?.actual_count) || 0;
        
        // Get current pallet status and max_capacity for constraint validation
        // Read status as text to avoid enum casting errors with invalid values like 'COMPLETED'
        const palletInfoQuery = `
          SELECT status::text as status_text, max_capacity
          FROM pallets
          WHERE id = $1
        `;
        const palletInfoResult = await client.query(palletInfoQuery, [palletId]);
        const currentStatusText = palletInfoResult.rows[0]?.status_text;
        const maxCapacity = parseInt(palletInfoResult.rows[0]?.max_capacity) || 100;
        
        // Validate actualCount is within constraint bounds
        if (actualCount < 0 || actualCount > maxCapacity) {
          throw new PalletGenerationError(
            `Invalid panel count: ${actualCount} (must be between 0 and ${maxCapacity})`,
            'INVALID_PANEL_COUNT',
            { actualCount, maxCapacity, palletId }
          );
        }
        
        // Normalize status to valid enum values (OPEN, FULL, ACTIVE, CLOSED, SHIPPED) - handle any invalid values like 'COMPLETED'
        const validStatuses = ['OPEN', 'FULL', 'ACTIVE', 'CLOSED', 'SHIPPED'];
        const preservedStatus = (currentStatusText && validStatuses.includes(currentStatusText)) ? currentStatusText : 'OPEN';
        
        const palletUpdateQuery = `
          UPDATE pallets SET
            current_panel_count = $1,
            -- Do not mutate status here to avoid enum casting issues from legacy values
            completed_at = CASE 
              WHEN $1 = 0 THEN NULL
              -- Preserve completed_at for CLOSED pallets
              WHEN $2::text = 'CLOSED' THEN completed_at
              ELSE completed_at
            END,
            total_wattage = CASE 
              WHEN $1 = 0 THEN NULL
              ELSE (
                SELECT COALESCE(SUM(panel_wattage), 0)
                FROM pallet_panels 
                WHERE pallet_id = $3
              )
            END,
            avg_wattage = CASE 
              WHEN $1 = 0 THEN NULL
              ELSE (
                SELECT AVG(panel_wattage)
                FROM pallet_panels 
                WHERE pallet_id = $3
              )
            END,
            min_wattage = CASE 
              WHEN $1 = 0 THEN NULL
              ELSE (
                SELECT MIN(panel_wattage)
                FROM pallet_panels 
                WHERE pallet_id = $3
              )
            END,
            max_wattage = CASE 
              WHEN $1 = 0 THEN NULL
              ELSE (
                SELECT MAX(panel_wattage)
                FROM pallet_panels 
                WHERE pallet_id = $3
              )
            END,
            first_panel_added_at = CASE 
              WHEN $1 = 0 THEN NULL
              ELSE (
                SELECT MIN(assigned_at)
                FROM pallet_panels 
                WHERE pallet_id = $3
              )
            END,
            last_panel_added_at = CASE 
              WHEN $1 = 0 THEN NULL
              ELSE (
                SELECT MAX(assigned_at)
                FROM pallet_panels 
                WHERE pallet_id = $3
              )
            END,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $3
        `;
        await client.query(palletUpdateQuery, [actualCount, preservedStatus, palletId]);
      } finally {
        // Re-enable triggers only if transaction is still active
        // Check if transaction is aborted before attempting trigger operations
        try {
          // First check if we can still execute queries
          await client.query('SELECT 1');

          // If we get here, transaction is still active, so re-enable triggers
          await client.query(`
            DO $$
            BEGIN
              BEGIN
                ALTER TABLE pallet_panels ENABLE TRIGGER trigger_update_pallet_assignment_count;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallet_panels ENABLE TRIGGER trigger_update_pallet_stats;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallet_panels ENABLE TRIGGER trigger_update_pallet_stats_insert;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallet_panels ENABLE TRIGGER trigger_update_pallet_stats_update;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallet_panels ENABLE TRIGGER trigger_update_pallet_stats_delete;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallet_panels ENABLE TRIGGER trigger_set_pallet_type_from_first_panel;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallet_panels ENABLE TRIGGER trigger_validate_panel_pallet_compatibility;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallets ENABLE TRIGGER trigger_enforce_pallet_completion;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallets ENABLE TRIGGER trigger_update_pallet_statistics;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
              BEGIN
                ALTER TABLE pallets ENABLE TRIGGER ALL;
              EXCEPTION WHEN OTHERS THEN NULL;
              END;
            END $$;
          `);
        } catch (enableError) {
          // Transaction is aborted or there's an error - triggers will be re-enabled on rollback
          this.logger.warn('Failed to re-enable triggers (transaction may be aborted)', {
            error: enableError.message,
            palletId,
            panelId
          });
        }
      }
      
      await client.query('COMMIT');
      
      this.logger.info('Panel removed from pallet', {
        palletId,
        panelId,
        barcode: panelData.barcode,
        removedBy
      });

      return {
        success: true,
        palletId,
        panelId,
        barcode: panelData.barcode
      };
      
    } catch (error) {
      await client.query('ROLLBACK');
      
      if (error instanceof PalletGenerationError) {
        throw error;
      }
      
      this.logger.error('Failed to remove panel from pallet', {
        error: error.message,
        errorStack: error.stack,
        palletId,
        panelId,
        removedBy
      });
      
      // Provide more specific error messages for common issues
      let errorMessage = 'Failed to remove panel from pallet';
      let errorCode = 'REMOVE_PANEL_FAILED';

      if (error.message?.includes('cannot cast type integer to uuid')) {
        errorMessage = 'Database type conversion error occurred during panel removal';
        errorCode = 'TYPE_CONVERSION_ERROR';
      } else if (error.message?.includes('current transaction is aborted')) {
        errorMessage = 'Transaction was aborted during panel removal - panel may still be on pallet';
        errorCode = 'TRANSACTION_ABORTED';
      }

      throw new PalletGenerationError(
        errorMessage,
        errorCode,
        { originalError: error.message, palletId, panelId }
      );
    } finally {
      client.release();
    }
  }

  /**
   * Update pallet status (allows manual closure of partial pallets)
   * @param {Object} params - { palletId, status, notes, updatedBy }
   */
  async updatePalletStatus({ palletId, status, notes, updatedBy }) {
    const client = await db.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Get current pallet status
      const currentQuery = `
        SELECT id, pallet_number, status, current_panel_count, max_capacity
        FROM pallets
        WHERE id = $1
      `;
      const currentResult = await client.query(currentQuery, [palletId]);
      
      if (currentResult.rows.length === 0) {
        throw new PalletGenerationError(
          `Pallet ${palletId} not found`,
          'PALLET_NOT_FOUND'
        );
      }
      
      const pallet = currentResult.rows[0];
      const previousStatus = pallet.status;
      
      // Validate status
      const validStatuses = ['OPEN', 'FULL', 'ACTIVE', 'CLOSED', 'SHIPPED'];
      if (!validStatuses.includes(status)) {
        throw new PalletGenerationError(
          `Invalid status: ${status}. Must be one of: ${validStatuses.join(', ')}`,
          'INVALID_STATUS'
        );
      }
      
      // Update pallet status (trigger will handle completion logic)
      // Temporarily disable trigger to allow manual closure of partial pallets
      await client.query(`
        DO $$
        BEGIN
          ALTER TABLE pallets DISABLE TRIGGER trigger_enforce_pallet_completion;
        EXCEPTION WHEN OTHERS THEN NULL;
        END $$;
      `);
      
      try {
        const updateQuery = `
          UPDATE pallets
          SET 
            status = $1::pallet_status_type,
            completed_at = CASE 
              WHEN $1 IN ('FULL', 'CLOSED') AND completed_at IS NULL THEN CURRENT_TIMESTAMP
              ELSE completed_at
            END,
            updated_at = CURRENT_TIMESTAMP,
            completed_by = CASE 
              WHEN $1 IN ('FULL', 'CLOSED') THEN $2
              ELSE completed_by
            END
          WHERE id = $3
          RETURNING id, pallet_number, status, current_panel_count, max_capacity, completed_at
        `;
        
        const updateResult = await client.query(updateQuery, [status, updatedBy, palletId]);
        
        // Re-enable trigger
        await client.query(`
          DO $$
          BEGIN
            ALTER TABLE pallets ENABLE TRIGGER trigger_enforce_pallet_completion;
          EXCEPTION WHEN OTHERS THEN NULL;
          END $$;
        `);
        
        // If closing the pallet, clear active pallet selections that point to this pallet.
        if (status === 'CLOSED') {
          await client.query(
            `
              UPDATE system_configurations
              SET is_active = false,
                  updated_at = CURRENT_TIMESTAMP,
                  updated_by = $1
              WHERE is_active = true
                AND config_value_numeric = $2
                AND (
                  config_key = $3
                  OR config_key LIKE $4
                )
            `,
            [updatedBy, palletId, ACTIVE_PALLET_CONFIG_KEY, `${ACTIVE_PALLET_CONFIG_USER_KEY_PREFIX}%`]
          );

          this.logger.info('Cleared active pallet configuration(s) after closing', {
            palletId,
            palletNumber: updateResult.rows[0].pallet_number
          });
        }
        
        await client.query('COMMIT');
        
        this.logger.info('Pallet status updated', {
          palletId,
          palletNumber: updateResult.rows[0].pallet_number,
          previousStatus,
          newStatus: status,
          panelCount: updateResult.rows[0].current_panel_count,
          maxCapacity: updateResult.rows[0].max_capacity,
          updatedBy
        });
        
        return {
          id: updateResult.rows[0].id,
          palletNumber: updateResult.rows[0].pallet_number,
          previousStatus,
          status: updateResult.rows[0].status,
          currentPanelCount: updateResult.rows[0].current_panel_count,
          maxCapacity: updateResult.rows[0].max_capacity,
          completedAt: updateResult.rows[0].completed_at,
          notes
        };
      } catch (updateError) {
        // Re-enable trigger even on error
        await client.query(`
          DO $$
          BEGIN
            ALTER TABLE pallets ENABLE TRIGGER trigger_enforce_pallet_completion;
          EXCEPTION WHEN OTHERS THEN NULL;
          END $$;
        `);
        throw updateError;
      }
      
    } catch (error) {
      await client.query('ROLLBACK');
      
      if (error instanceof PalletGenerationError) {
        throw error;
      }
      
      this.logger.error('Failed to update pallet status', {
        error: error.message,
        palletId,
        status,
        updatedBy
      });
      
      throw new PalletGenerationError(
        'Failed to update pallet status',
        'UPDATE_STATUS_FAILED',
        { originalError: error.message, palletId, status }
      );
    } finally {
      client.release();
    }
  }

  /**
   * Mark a pallet as the current active pallet (used by Pallet Manager UI)
   * @param {Object} params - { palletId, updatedBy }
   */
  async setCurrentPallet({ palletId, updatedBy }) {
    if (!db || !db.getPool()) {
      throw new PalletGenerationError(
        'Database connection is not available',
        'DATABASE_NOT_INITIALIZED'
      );
    }

    const client = await db.getClient();
    const actingUser = updatedBy || null;
    const scopedConfigKey = this.getActivePalletConfigKey(actingUser);
    const configMetadata = JSON.stringify({
      palletId,
      updatedAt: new Date().toISOString()
    });

    try {
      await client.query('BEGIN');

      const palletResult = await client.query(
        `
          SELECT id, pallet_number, status, mo_id
          FROM pallets
          WHERE id = $1
          FOR UPDATE
        `,
        [palletId]
      );

      if (palletResult.rows.length === 0) {
        throw new PalletGenerationError(
          `Pallet ${palletId} not found`,
          'PALLET_NOT_FOUND'
        );
      }

      const pallet = palletResult.rows[0];

      if (pallet.status !== 'OPEN') {
        throw new PalletGenerationError(
          `Only pallets with OPEN status can be set as active (current status: ${pallet.status})`,
          'PALLET_NOT_OPEN',
          { palletId, status: pallet.status }
        );
      }

      await client.query(
        `
          INSERT INTO system_configurations (
            config_key,
            config_name,
            config_description,
            config_category,
            config_subcategory,
            config_value,
            config_value_numeric,
            config_value_json,
            data_type,
            scope,
            created_by,
            updated_by,
            is_active
          )
          VALUES (
            $1,
            $2,
            $3,
            'MANUFACTURING',
            'PALLET_MANAGER',
            $4,
            $5,
            $6::jsonb,
            'NUMERIC',
            'GLOBAL',
            $7,
            $7,
            true
          )
          ON CONFLICT (config_key) DO UPDATE
          SET 
            config_value = EXCLUDED.config_value,
            config_value_numeric = EXCLUDED.config_value_numeric,
            config_value_json = EXCLUDED.config_value_json,
            config_name = EXCLUDED.config_name,
            config_description = EXCLUDED.config_description,
            config_category = EXCLUDED.config_category,
            config_subcategory = EXCLUDED.config_subcategory,
            data_type = EXCLUDED.data_type,
            scope = EXCLUDED.scope,
            updated_by = EXCLUDED.updated_by,
            updated_at = CURRENT_TIMESTAMP,
            is_active = true
        `,
        [
          scopedConfigKey,
          ACTIVE_PALLET_CONFIG_NAME,
          ACTIVE_PALLET_CONFIG_DESCRIPTION,
          palletId.toString(),
          palletId,
          configMetadata,
          actingUser
        ]
      );

      await client.query('COMMIT');

      this.logger.info('Set active pallet via Pallet Manager', {
        palletId,
        palletNumber: pallet.pallet_number,
        moId: pallet.mo_id,
        updatedBy: actingUser,
        configKey: scopedConfigKey
      });

      return {
        palletId: pallet.id,
        palletNumber: pallet.pallet_number,
        status: pallet.status,
        moId: pallet.mo_id
      };
    } catch (error) {
      await client.query('ROLLBACK');

      if (error instanceof PalletGenerationError) {
        throw error;
      }

      this.logger.error('Failed to set current pallet', {
        error: error.message,
        palletId,
        updatedBy: actingUser
      });

      throw new PalletGenerationError(
        'Failed to set active pallet',
        'SET_ACTIVE_PALLET_FAILED',
        { palletId, originalError: error.message }
      );
    } finally {
      client.release();
    }
  }

  /**
   * Delete a pallet safely.
   * Only empty pallets can be deleted to avoid losing panel assignment history.
   */
  async deletePallet({ palletId, deletedBy }) {
    if (!db || !db.getPool()) {
      throw new PalletGenerationError(
        'Database connection is not available',
        'DATABASE_NOT_INITIALIZED'
      );
    }

    const client = await db.getClient();
    const actingUser = deletedBy || null;

    try {
      await client.query('BEGIN');

      const palletResult = await client.query(
        `
          SELECT id, pallet_number, status, mo_id, current_panel_count
          FROM pallets
          WHERE id = $1
          FOR UPDATE
        `,
        [palletId]
      );

      if (palletResult.rows.length === 0) {
        throw new PalletGenerationError(
          `Pallet ${palletId} not found`,
          'PALLET_NOT_FOUND',
          { palletId }
        );
      }

      const pallet = palletResult.rows[0];
      const panelCount = Number(pallet.current_panel_count || 0);

      if (panelCount > 0) {
        throw new PalletGenerationError(
          `Cannot delete pallet ${pallet.pallet_number} because it has ${panelCount} panel(s)`,
          'PALLET_NOT_EMPTY',
          { palletId, panelCount }
        );
      }

      // Clear active-pallet selections for any user that point to this pallet.
      await client.query(
        `
          UPDATE system_configurations
          SET is_active = false,
              updated_at = CURRENT_TIMESTAMP,
              updated_by = $1
          WHERE is_active = true
            AND config_value_numeric = $2
            AND (
              config_key = $3
              OR config_key LIKE $4
            )
        `,
        [actingUser, palletId, ACTIVE_PALLET_CONFIG_KEY, `${ACTIVE_PALLET_CONFIG_USER_KEY_PREFIX}%`]
      );

      await client.query(
        `
          DELETE FROM pallets
          WHERE id = $1
        `,
        [palletId]
      );

      await client.query('COMMIT');

      this.logger.info('Deleted empty pallet', {
        palletId: pallet.id,
        palletNumber: pallet.pallet_number,
        moId: pallet.mo_id,
        status: pallet.status,
        deletedBy: actingUser
      });

      return {
        palletId: pallet.id,
        palletNumber: pallet.pallet_number,
        moId: pallet.mo_id,
        status: pallet.status
      };
    } catch (error) {
      await client.query('ROLLBACK');

      if (error instanceof PalletGenerationError) {
        throw error;
      }

      this.logger.error('Failed to delete pallet', {
        error: error.message,
        palletId,
        deletedBy: actingUser
      });

      throw new PalletGenerationError(
        'Failed to delete pallet',
        'DELETE_PALLET_FAILED',
        { palletId, originalError: error.message }
      );
    } finally {
      client.release();
    }
  }

  /**
   * Get service status
   */
  getStatus() {
    return {
      initialized: true,
      autoGenerationEnabled: this.config.autoGenerationEnabled,
      activePallets: this.activePallets.size,
      generationHistorySize: this.generationHistory.size,
      config: this.config
    };
  }
}

// Create and export singleton instance
const palletGenerationService = new PalletGenerationService();
export default palletGenerationService;
