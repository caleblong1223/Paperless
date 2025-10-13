/**
 * Pallet Generation Service
 * Handles automatic and manual pallet creation for completed panels
 * Integrates with Station 2 framing workflow
 */

import db from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';
import { getEventWebSocket } from './eventWebSocket.js';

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
      autoGenerationEnabled: true,
      checkInterval: 30000, // 30 seconds
      
      // Quality thresholds
      qualityThresholds: {
        minPassRate: 0.95, // 95% pass rate required
        maxReworkRate: 0.05 // 5% max rework rate
      },
      
      // Panel type consistency
      requireSamePanelType: true,
      requireSameManufacturingOrder: true
    };
    
    this.activePallets = new Map(); // Track active pallets by MO
    this.generationHistory = new Map(); // Track generation history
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
   * Generate unique pallet number
   */
  async generatePalletNumber(moId) {
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    
    // Format: PLT + timestamp(8) + moId(padded) + random(3)
    // Example: PLT20251010005123
    let palletNumber = `PLT${timestamp}${moId.toString().padStart(3, '0')}${randomSuffix}`;
    
    // Ensure uniqueness
    let counter = 1;
    while (await this.isPalletNumberExists(palletNumber)) {
      palletNumber = `PLT${timestamp}${moId.toString().padStart(3, '0')}${randomSuffix}${counter}`;
      counter++;
    }
    
    return palletNumber;
  }

  /**
   * Check if pallet number exists
   */
  async isPalletNumberExists(palletNumber) {
    const query = 'SELECT id FROM pallets WHERE pallet_number = $1';
    const result = await db.query(query, [palletNumber]);
    return result.rows.length > 0;
  }

  /**
   * Create manual pallet
   */
  async createManualPallet(moId, options = {}) {
    const {
      capacity = this.config.defaultCapacity,
      createdBy = 'MANUAL',
      customPanels = null
    } = options;
    
    // In dev mode without database, return mock pallet
    if (!db || !db.getPool()) {
      const mockPalletNumber = `PAL-DEV-${Date.now()}`;
      this.logger.info('Manual pallet created (dev mode)', {
        palletNumber: mockPalletNumber,
        moId,
        capacity
      });
      
      return {
        palletId: Math.floor(Math.random() * 10000),
        palletNumber: mockPalletNumber,
        moId,
        capacity,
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
        capacity,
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
        capacity
      });
      
      return {
        palletId,
        palletNumber,
        moId,
        capacity,
        status: 'OPEN'
      };
      
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('[PALLET SERVICE DEBUG] Error in createManualPallet:', error.message, error.stack);
      throw new PalletGenerationError(
        'Failed to create manual pallet',
        'MANUAL_GENERATION_FAILED',
        { moId, error: error.message }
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
  async getCurrentPallet() {
    // In dev mode without database, return null (no active pallet)
    if (!db || !db.getPool()) {
      return null;
    }
    
    try {
      const query = `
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
          p.created_at as "createdAt"
        FROM pallets p
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        WHERE p.status = 'OPEN'
        ORDER BY p.created_at DESC
        LIMIT 1
      `;
      
      const result = await db.query(query);
      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
      this.logger.error('Failed to get current pallet', { error: error.message });
      return null;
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
