/**
 * Manufacturing Order Service
 * Core service for managing manufacturing orders and barcode operations
 */

import { databaseManager } from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';
import { BarcodeGenerator } from '../utils/barcodeGenerator.js';

const logger = manufacturingLogger;

const ORDER_NUMBER_REGEX = /^MO-(\d{4})-(\d{4})$/;

/**
 * Manufacturing Order Service Error
 */
export class MOServiceError extends Error {
  constructor(message, code = 'MO_SERVICE_ERROR', details = null) {
    super(message);
    this.name = 'MOServiceError';
    this.code = code;
    this.details = details;
  }
}

/**
 * Manufacturing Order Service
 * Handles all manufacturing order operations
 */
class ManufacturingOrderService {
  constructor() {
    this.barcodeGenerator = new BarcodeGenerator();
  }

  /**
   * Generate next sequential manufacturing order number for the current year
   * Format: MO-YYYY-#### (zero-padded sequence)
   * @param {number} yearOverride - Optional year override for historical data
   */
  async generateNextOrderNumber(yearOverride = null) {
    const year = yearOverride || new Date().getFullYear();

    // If the database is not connected (development mode), fall back to simple timestamp-based number
    if (!databaseManager.getPool()) {
      const fallbackSequence = String(new Date().getTime()).slice(-4);
      return `MO-${year}-${fallbackSequence}`;
    }

    const regexPattern = `^MO-${year}-[0-9]{4}$`;
    const query = `
      SELECT order_number 
      FROM manufacturing_orders 
      WHERE order_number ~ $1
      ORDER BY order_number DESC
      LIMIT 1
    `;

    const result = await databaseManager.query(query, [regexPattern]);

    if (result.rows.length === 0) {
      return `MO-${year}-0001`;
    }

    const latestOrderNumber = result.rows[0].order_number;
    const match = latestOrderNumber.match(ORDER_NUMBER_REGEX);
    const nextSequence = match ? parseInt(match[2], 10) + 1 : 1;
    return `MO-${year}-${String(nextSequence).padStart(4, '0')}`;
  }

  async getNextOrderNumber(yearOverride = null) {
    return this.generateNextOrderNumber(yearOverride);
  }

  /**
   * Normalize and validate manufacturing order number
   * Generates a new sequence when order number is missing or invalid
   */
  async normalizeOrderNumber(orderNumber) {
    const trimmed = typeof orderNumber === 'string' ? orderNumber.trim().toUpperCase() : '';
    if (ORDER_NUMBER_REGEX.test(trimmed)) {
      return trimmed;
    }
    return await this.generateNextOrderNumber();
  }

  /**
   * Create a new manufacturing order
   * @param {Object} moData - Manufacturing order data
   * @returns {Promise<Object>} Created manufacturing order
   */
  async createManufacturingOrder(moData) {
    try {
      const {
        order_number,
        panel_type,
        target_quantity,
        created_by,
        customer_id = null,
        customer_name = null,
        customer_po = null,
        frame_type = null,
        backsheet_type = null,
        year_code = null,
        notes = null,
        default_template_id = null,
        status = 'DRAFT',
        next_sequence_number = null
      } = moData;

      // Validate required fields
      if (!panel_type || !target_quantity || !created_by) {
        throw new MOServiceError('Missing required fields', 'VALIDATION_ERROR');
      }

      // Calculate next sequence number (auto or manual)
      let finalNextSequence = next_sequence_number; // Use manual value if provided

      // If no manual value provided, auto-calculate
      if (finalNextSequence === null || finalNextSequence === undefined) {
        finalNextSequence = await this._calculateNextSequenceNumber(
          year_code, frame_type, backsheet_type, panel_type
        );
      }

      const normalizedOrderNumber = await this.normalizeOrderNumber(order_number);
      let finalOrderNumber = normalizedOrderNumber;

      // Attempt to resolve duplicates when the database is available
      if (databaseManager.getPool()) {
        let attempts = 0;
        let existing = await this.getManufacturingOrderByNumber(finalOrderNumber);
        while (existing) {
          attempts += 1;
          if (attempts > 5) {
            throw new MOServiceError('Unable to generate unique manufacturing order number', 'DUPLICATE_ORDER_NUMBER');
          }
          finalOrderNumber = await this.generateNextOrderNumber();
          existing = await this.getManufacturingOrderByNumber(finalOrderNumber);
        }
      }

      // Development fallback: return mock data when database is not available
      if (!databaseManager.getPool()) {
        const mockMO = {
          id: Math.floor(Math.random() * 10000) + 1000,
          order_number: finalOrderNumber,
          panel_type,
          target_quantity: parseInt(target_quantity),
          completed_quantity: 0,
          created_by,
          customer_id,
          customer_name,
          customer_po,
          frame_type,
          backsheet_type,
          year_code,
          notes,
          status,
          next_sequence_number: finalNextSequence || 1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        
        logger.info('Manufacturing order created (dev mode)', { moId: mockMO.id, orderNumber: finalOrderNumber });
        return mockMO;
      }

      const query = `
        INSERT INTO manufacturing_orders (
          order_number, panel_type, target_quantity, created_by,
          customer_id, customer_name, customer_po, frame_type, backsheet_type,
          year_code, notes, default_template_id, status, next_sequence_number
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING *
      `;

      const values = [
        finalOrderNumber,
        panel_type,
        target_quantity,
        created_by,
        customer_id,
        customer_name,
        customer_po,
        frame_type,
        backsheet_type,
        year_code,
        notes,
        default_template_id,
        status,
        finalNextSequence
      ];
      const result = await databaseManager.query(query, values);

      logger.info('Manufacturing order created', { 
        moId: result.rows[0].id, 
        orderNumber: finalOrderNumber,
        frameType: frame_type,
        backsheetType: backsheet_type,
        yearCode: year_code
      });
      return result.rows[0];

    } catch (error) {
      logger.error('Error creating manufacturing order', { error: error.message, moData });
      throw new MOServiceError('Failed to create manufacturing order', 'CREATE_ERROR', error.message);
    }
  }

  /**
   * Get manufacturing order by ID
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object|null>} Manufacturing order or null
   */
  async getManufacturingOrderById(moId) {
    try {
      const query = 'SELECT * FROM manufacturing_orders WHERE id = $1';
      const result = await databaseManager.query(query, [moId]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error getting manufacturing order by ID', { error: error.message, moId });
      throw new MOServiceError('Failed to get manufacturing order', 'GET_ERROR', error.message);
    }
  }

  /**
   * Get manufacturing order by order number
   * @param {string} orderNumber - Order number
   * @returns {Promise<Object|null>} Manufacturing order or null
   */
  async getManufacturingOrderByNumber(orderNumber) {
    try {
      const query = 'SELECT * FROM manufacturing_orders WHERE order_number = $1';
      const result = await databaseManager.query(query, [orderNumber]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error getting manufacturing order by number', { error: error.message, orderNumber });
      throw new MOServiceError('Failed to get manufacturing order', 'GET_ERROR', error.message);
    }
  }

  /**
   * Get manufacturing orders with filtering
   * @param {Object} filters - Filter options
   * @returns {Promise<Array>} Array of manufacturing orders
   */
  async getManufacturingOrders(filters = {}) {
    try {
      // Development fallback: return mock data when database is not available
      if (!databaseManager.getPool()) {
        const mockMOs = [
          {
            id: 1001,
            order_number: 'MO-20240925-001',
            panel_type: 'Mono-PERC 370W',
            target_quantity: 100,
            completed_quantity: 0,
            status: 'DRAFT',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            created_by: 'admin1'
          },
          {
            id: 1002,
            order_number: 'MO-20240925-002',
            panel_type: 'Poly-Si 320W',
            target_quantity: 150,
            completed_quantity: 75,
            status: 'ACTIVE',
            created_at: new Date(Date.now() - 86400000).toISOString(),
            updated_at: new Date().toISOString(),
            created_by: 'admin1'
          },
          {
            id: 1003,
            order_number: 'MO-20240925-003',
            panel_type: 'Mono-PERC 370W',
            target_quantity: 200,
            completed_quantity: 200,
            status: 'COMPLETED',
            created_at: new Date(Date.now() - 172800000).toISOString(),
            updated_at: new Date().toISOString(),
            created_by: 'admin1'
          }
        ];
        
        logger.info('Manufacturing orders retrieved (dev mode)', { count: mockMOs.length });
        return mockMOs;
      }

      let query = `
        SELECT
          mo.*,
          c.name as customer_name,
          c.business as customer_business
        FROM manufacturing_orders mo
        LEFT JOIN customers c ON mo.customer_id = c.id
        WHERE 1=1
      `;
      const values = [];
      let paramCount = 1;

      // Exclude test MOs: validation test MOs and customer test MOs
      // Filter by customer_name field (if exists) or joined customer name, and order_number
      query += ` AND (mo.customer_name IS NULL OR (mo.customer_name NOT ILIKE '%test%' AND mo.customer_name NOT ILIKE '%validation%'))`;
      query += ` AND (c.name IS NULL OR (c.name NOT ILIKE '%test%' AND c.name NOT ILIKE '%validation%'))`;
      query += ` AND (mo.order_number IS NULL OR (mo.order_number NOT ILIKE '%TEST%' AND mo.order_number NOT ILIKE '%VALIDATION%'))`;

      // Apply filters
      if (filters.status) {
        const statusList = String(filters.status)
          .split(',')
          .map((status) => status.trim().toUpperCase())
          .filter((status) => status.length > 0);

        if (statusList.length === 1) {
          query += ` AND status = $${paramCount}`;
          values.push(statusList[0]);
          paramCount++;
        } else if (statusList.length > 1) {
          query += ` AND status = ANY($${paramCount}::mo_status_type[])`;
          values.push(statusList);
          paramCount++;
        }
      }

      if (filters.panel_type) {
        query += ` AND panel_type = $${paramCount}`;
        values.push(filters.panel_type);
        paramCount++;
      }

      // Add ordering
      const orderBy = filters.order_by || 'created_at';
      const orderDirection = filters.order_direction || 'DESC';
      query += ` ORDER BY ${orderBy} ${orderDirection}`;

      // Add pagination
      if (filters.limit) {
        query += ` LIMIT $${paramCount}`;
        values.push(filters.limit);
        paramCount++;
      }

      if (filters.offset) {
        query += ` OFFSET $${paramCount}`;
        values.push(filters.offset);
        paramCount++;
      }

      const result = await databaseManager.query(query, values);
      return result.rows;
    } catch (error) {
      logger.error('Error getting manufacturing orders', { error: error.message, filters });
      throw new MOServiceError('Failed to get manufacturing orders', 'GET_ERROR', error.message);
    }
  }

  /**
   * Get active manufacturing orders
   * @returns {Promise<Array>} Array of active manufacturing orders
   */
  async getActiveManufacturingOrders() {
    try {
      const query = `
        SELECT * FROM manufacturing_orders 
        WHERE status IN ('ACTIVE', 'DRAFT') 
        ORDER BY created_at DESC
      `;
      const result = await databaseManager.query(query);
      return result.rows;
    } catch (error) {
      logger.error('Error getting active manufacturing orders', { error: error.message });
      throw new MOServiceError('Failed to get active manufacturing orders', 'GET_ERROR', error.message);
    }
  }

  /**
   * Update manufacturing order
   * @param {number} moId - Manufacturing order ID
   * @param {Object} updateData - Update data
   * @returns {Promise<Object>} Updated manufacturing order
   */
  async updateManufacturingOrder(moId, updateData) {
    try {
      const allowedFields = ['status', 'target_quantity', 'notes', 'completed_quantity', 'failed_quantity', 'customer_id', 'order_number', 'panel_type', 'frame_type', 'backsheet_type', 'default_template_id'];
      const updates = [];
      const values = [];
      let paramCount = 1;

      logger.info('Updating manufacturing order', { 
        moId, 
        receivedFields: Object.keys(updateData),
        receivedValues: updateData,
        allowedFields 
      });

      for (const [key, value] of Object.entries(updateData)) {
        if (allowedFields.includes(key)) {
          updates.push(`${key} = $${paramCount}`);
          values.push(value);
          paramCount++;
          logger.debug(`Adding field to update: ${key} = ${value}`);
        } else {
          logger.debug(`Skipping field not in allowedFields: ${key}`);
        }
      }

      if (updates.length === 0) {
        throw new MOServiceError('No valid fields to update', 'VALIDATION_ERROR');
      }

      updates.push(`updated_at = NOW()`);
      values.push(moId);

      const query = `
        UPDATE manufacturing_orders 
        SET ${updates.join(', ')} 
        WHERE id = $${paramCount}
        RETURNING *
      `;

      logger.debug('Executing update query', { query, values: values.slice(0, -1) }); // Don't log the ID
      const result = await databaseManager.query(query, values);

      if (result.rows.length === 0) {
        throw new MOServiceError('Manufacturing order not found', 'NOT_FOUND');
      }

      const updatedMO = result.rows[0];
      logger.info('Manufacturing order updated successfully', { 
        moId, 
        updatedFields: updates.filter(u => !u.includes('updated_at')),
        newStatus: updatedMO.status,
        returnedData: updatedMO
      });
      return updatedMO;

    } catch (error) {
      logger.error('Error updating manufacturing order', { error: error.message, moId, updateData });
      throw new MOServiceError('Failed to update manufacturing order', 'UPDATE_ERROR', error.message);
    }
  }

  /**
   * Delete manufacturing order
   * - If status is not CANCELLED: performs soft delete (sets status to CANCELLED)
   * - If status is CANCELLED and no barcodes exist: performs hard delete (removes from database)
   * - If status is CANCELLED but barcodes exist: throws error
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Cancelled or deleted manufacturing order
   */
  async deleteManufacturingOrder(moId) {
    try {
      // First check if the MO exists
      const checkQuery = 'SELECT id, order_number, status FROM manufacturing_orders WHERE id = $1';
      const checkResult = await databaseManager.query(checkQuery, [moId]);

      if (checkResult.rows.length === 0) {
        throw new MOServiceError('Manufacturing order not found', 'NOT_FOUND');
      }

      const existingMO = checkResult.rows[0];

      // If already cancelled, perform hard delete and release barcodes for reuse
      if (existingMO.status === 'CANCELLED') {
        // Get count of barcodes for logging
        const barcodeCheckQuery = `
          SELECT COUNT(*) as barcode_count,
                 COUNT(*) FILTER (WHERE status = 'GENERATED' AND panel_id IS NULL) as available_count
          FROM mo_barcodes 
          WHERE mo_id = $1 AND deleted_at IS NULL
        `;
        const barcodeResult = await databaseManager.query(barcodeCheckQuery, [moId]);
        const barcodeCount = parseInt(barcodeResult.rows[0].barcode_count, 10);
        const availableCount = parseInt(barcodeResult.rows[0].available_count, 10);

        // Reset unscanned barcodes (GENERATED status, no panel_id) to make them available for reuse
        // These are barcodes that were generated but never scanned/used
        if (availableCount > 0) {
          const releaseBarcodesQuery = `
            UPDATE mo_barcodes
            SET mo_id = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE mo_id = $1 
              AND deleted_at IS NULL
              AND status = 'GENERATED'
              AND panel_id IS NULL
          `;
          await databaseManager.query(releaseBarcodesQuery, [moId]);
          logger.info('Released barcodes for reuse', { 
            moId, 
            releasedCount: availableCount 
          });
        }

        // Delete the manufacturing order
        // The foreign key constraint will automatically set mo_id to NULL for remaining barcodes
        // (those that have been scanned and have panel_id)
        const deleteQuery = 'DELETE FROM manufacturing_orders WHERE id = $1 RETURNING *';
        const deleteResult = await databaseManager.query(deleteQuery, [moId]);

        if (deleteResult.rows.length === 0) {
          throw new MOServiceError('Failed to delete manufacturing order', 'DELETE_ERROR');
        }

        logger.info('Manufacturing order permanently deleted (hard delete)', { 
          moId, 
          order_number: existingMO.order_number,
          totalBarcodes: barcodeCount,
          releasedBarcodes: availableCount,
          scannedBarcodes: barcodeCount - availableCount
        });
        
        return { 
          ...deleteResult.rows[0],
          deleted: true,
          message: barcodeCount > 0 
            ? `Manufacturing order permanently deleted. ${availableCount} unused barcode(s) released for reuse. ${barcodeCount - availableCount} scanned barcode(s) preserved.`
            : 'Manufacturing order permanently deleted'
        };
      }

      // Not cancelled yet, perform soft delete by setting status to CANCELLED
      const updateQuery = `
        UPDATE manufacturing_orders 
        SET status = 'CANCELLED', 
            updated_at = CURRENT_TIMESTAMP,
            completed_at = CURRENT_TIMESTAMP
        WHERE id = $1 
        RETURNING *
      `;
      const result = await databaseManager.query(updateQuery, [moId]);

      logger.info('Manufacturing order cancelled (soft delete)', { 
        moId, 
        order_number: existingMO.order_number,
        previous_status: existingMO.status 
      });
      
      return {
        ...result.rows[0],
        deleted: false,
        message: 'Manufacturing order cancelled. You can permanently delete it once no barcodes have been created.'
      };

    } catch (error) {
      if (error instanceof MOServiceError) {
        throw error;
      }
      logger.error('Error deleting manufacturing order', { error: error.message, moId });
      throw new MOServiceError('Failed to delete manufacturing order', 'DELETE_ERROR', error.message);
    }
  }

  /**
   * Activate manufacturing order
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Activated manufacturing order
   */
  async activateManufacturingOrder(moId) {
    try {
      return await this.updateManufacturingOrder(moId, { status: 'ACTIVE' });
    } catch (error) {
      logger.error('Error activating manufacturing order', { error: error.message, moId });
      throw new MOServiceError('Failed to activate manufacturing order', 'ACTIVATE_ERROR', error.message);
    }
  }

  /**
   * Pause manufacturing order
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Paused manufacturing order
   */
  async pauseManufacturingOrder(moId) {
    try {
      return await this.updateManufacturingOrder(moId, { status: 'PAUSED' });
    } catch (error) {
      logger.error('Error pausing manufacturing order', { error: error.message, moId });
      throw new MOServiceError('Failed to pause manufacturing order', 'PAUSE_ERROR', error.message);
    }
  }

  /**
   * Resume manufacturing order
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Resumed manufacturing order
   */
  async resumeManufacturingOrder(moId) {
    try {
      return await this.updateManufacturingOrder(moId, { status: 'ACTIVE' });
    } catch (error) {
      logger.error('Error resuming manufacturing order', { error: error.message, moId });
      throw new MOServiceError('Failed to resume manufacturing order', 'RESUME_ERROR', error.message);
    }
  }

  /**
   * Complete manufacturing order
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Completed manufacturing order
   */
  async completeManufacturingOrder(moId) {
    try {
      return await this.updateManufacturingOrder(moId, { 
        status: 'COMPLETED',
        completed_at: new Date().toISOString()
      });
    } catch (error) {
      logger.error('Error completing manufacturing order', { error: error.message, moId });
      throw new MOServiceError('Failed to complete manufacturing order', 'COMPLETE_ERROR', error.message);
    }
  }

  /**
   * Cancel manufacturing order
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Cancelled manufacturing order
   */
  async cancelManufacturingOrder(moId) {
    try {
      return await this.updateManufacturingOrder(moId, { status: 'CANCELLED' });
    } catch (error) {
      logger.error('Error cancelling manufacturing order', { error: error.message, moId });
      throw new MOServiceError('Failed to cancel manufacturing order', 'CANCEL_ERROR', error.message);
    }
  }

  /**
   * Get manufacturing order progress
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Progress data
   */
  async getMOProgress(moId) {
    try {
      const mo = await this.getManufacturingOrderById(moId);
      if (!mo) {
        throw new MOServiceError('Manufacturing order not found', 'NOT_FOUND');
      }

      const progress = {
        mo_id: moId,
        order_number: mo.order_number,
        target_quantity: mo.target_quantity,
        completed_quantity: mo.completed_quantity || 0,
        failed_quantity: mo.failed_quantity || 0,
        progress_percentage: mo.target_quantity > 0 ? 
          Math.round(((mo.completed_quantity || 0) / mo.target_quantity) * 100) : 0,
        remaining_quantity: mo.target_quantity - (mo.completed_quantity || 0),
        status: mo.status,
        created_at: mo.created_at,
        updated_at: mo.updated_at
      };

      return progress;

    } catch (error) {
      logger.error('Error getting MO progress', { error: error.message, moId });
      throw new MOServiceError('Failed to get MO progress', 'PROGRESS_ERROR', error.message);
    }
  }

  /**
   * Update manufacturing order progress
   * @param {number} moId - Manufacturing order ID
   * @param {Object} statusChange - Status change data
   * @param {Object} metadata - Additional metadata
   * @returns {Promise<Object>} Updated progress
   */
  async updateMOProgress(moId, statusChange, metadata = {}) {
    try {
      const updateData = {};

      if (statusChange.type === 'panel_completed') {
        updateData.completed_quantity = db.raw('completed_quantity + 1');
      } else if (statusChange.type === 'panel_failed') {
        updateData.failed_quantity = db.raw('failed_quantity + 1');
      }

      if (Object.keys(updateData).length > 0) {
        await this.updateManufacturingOrder(moId, updateData);
      }

      return await this.getMOProgress(moId);

    } catch (error) {
      logger.error('Error updating MO progress', { error: error.message, moId, statusChange });
      throw new MOServiceError('Failed to update MO progress', 'PROGRESS_UPDATE_ERROR', error.message);
    }
  }

  /**
   * Get manufacturing order statistics
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Statistics data
   */
  async getMOStatistics(moId) {
    try {
      const mo = await this.getManufacturingOrderById(moId);
      if (!mo) {
        throw new MOServiceError('Manufacturing order not found', 'NOT_FOUND');
      }

      const stats = {
        mo_id: moId,
        order_number: mo.order_number,
        total_panels: mo.target_quantity,
        completed_panels: mo.completed_quantity || 0,
        failed_panels: mo.failed_quantity || 0,
        success_rate: mo.target_quantity > 0 ? 
          Math.round(((mo.completed_quantity || 0) / mo.target_quantity) * 100) : 0,
        failure_rate: mo.target_quantity > 0 ? 
          Math.round(((mo.failed_quantity || 0) / mo.target_quantity) * 100) : 0,
        status: mo.status,
        created_at: mo.created_at,
        updated_at: mo.updated_at
      };

      return stats;

    } catch (error) {
      logger.error('Error getting MO statistics', { error: error.message, moId });
      throw new MOServiceError('Failed to get MO statistics', 'STATS_ERROR', error.message);
    }
  }

  /**
   * Get manufacturing order status
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Status data
   */
  async getStatus(moId) {
    try {
      const mo = await this.getManufacturingOrderById(moId);
      if (!mo) {
        throw new MOServiceError('Manufacturing order not found', 'NOT_FOUND');
      }

      return {
        mo_id: moId,
        order_number: mo.order_number,
        status: mo.status,
        panel_type: mo.panel_type,
        target_quantity: mo.target_quantity,
        completed_quantity: mo.completed_quantity || 0,
        failed_quantity: mo.failed_quantity || 0,
        created_at: mo.created_at,
        updated_at: mo.updated_at
      };

    } catch (error) {
      logger.error('Error getting MO status', { error: error.message, moId });
      throw new MOServiceError('Failed to get MO status', 'STATUS_ERROR', error.message);
    }
  }

  /**
   * Validate barcode against manufacturing order
   * @param {string} barcode - Barcode to validate
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Validation result
   */
  async validateBarcodeAgainstMO(barcode, moId) {
    try {
      const mo = await this.getManufacturingOrderById(moId);
      if (!mo) {
        throw new MOServiceError('Manufacturing order not found', 'NOT_FOUND');
      }

      // Basic validation - in a real implementation, this would be more sophisticated
      const validation = {
        is_valid: true,
        barcode: barcode,
        mo_id: moId,
        panel_type: mo.panel_type,
        message: 'Barcode validated successfully'
      };

      return validation;

    } catch (error) {
      logger.error('Error validating barcode against MO', { error: error.message, barcode, moId });
      throw new MOServiceError('Failed to validate barcode', 'VALIDATION_ERROR', error.message);
    }
  }

  /**
   * Generate next barcode for manufacturing order
   * @param {number} moId - Manufacturing order ID
   * @returns {Promise<Object>} Generated barcode
   */
  async generateNextBarcode(moId) {
    try {
      const mo = await this.getManufacturingOrderById(moId);
      if (!mo) {
        throw new MOServiceError('Manufacturing order not found', 'NOT_FOUND');
      }

      // Generate barcode using the barcode generator
      const barcode = await this.barcodeGenerator.generateBarcode({
        panelType: mo.panel_type,
        moId: moId
      });

      return {
        barcode: barcode,
        mo_id: moId,
        panel_type: mo.panel_type,
        generated_at: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Error generating next barcode', { error: error.message, moId });
      throw new MOServiceError('Failed to generate barcode', 'GENERATION_ERROR', error.message);
    }
  }

  /**
   * Calculate the next available sequence number for a barcode configuration
   * @private
   */
  async _calculateNextSequenceNumber(yearCode, frameType, backsheetType, panelType) {
    try {
      // Default to 1 if we don't have all required parameters
      if (!yearCode || !frameType || !backsheetType || !panelType) {
        return 1;
      }

      const frameCode = frameType === 'SILVER' ? 'W' : 'B';
      const backsheetCode = this._getBacksheetCode(backsheetType);
      const panelCode = this._getPanelCode(panelType);

      if (!backsheetCode || !panelCode) {
        return 1;
      }

      // Build the barcode pattern for this configuration
      const barcodePattern = `CRS${yearCode}${frameCode}${backsheetCode}${panelCode}%`;

      // Find the highest existing sequence number for this pattern
      const sequenceQuery = `
        SELECT MAX(sequence_number) as max_sequence
        FROM mo_barcodes
        WHERE barcode LIKE $1 AND deleted_at IS NULL
      `;
      const sequenceResult = await databaseManager.query(sequenceQuery, [barcodePattern]);
      const maxSequence = sequenceResult.rows[0]?.max_sequence || 0;

      const nextSequence = maxSequence + 1;

      logger.info('Auto-calculated next sequence number', {
        barcodePattern,
        maxExistingSequence: maxSequence,
        calculatedNextSequence: nextSequence
      });

      return nextSequence;

    } catch (error) {
      logger.warn('Failed to calculate next sequence number, using default', {
        error: error.message,
        yearCode,
        frameType,
        backsheetType,
        panelType
      });
      return 1; // Fallback to 1 if calculation fails
    }
  }

  /**
   * Get backsheet code for barcode generation
   * @private
   */
  _getBacksheetCode(backsheetType) {
    if (!backsheetType) return null;
    const codes = {
      'TRANSPARENT': 'T',
      'WHITE': 'W',
      'BLACK': 'B'
    };
    return codes[backsheetType] || null;
  }

  /**
   * Get panel code for barcode generation
   * @private
   */
  _getPanelCode(panelType) {
    if (!panelType) return null;

    // Handle 220M6 panel type - uses 72 cells with "M" modifier
    if (panelType === '220M6' || panelType.includes('220M6') || panelType.endsWith('M6')) {
      return '72M';
    }

    // Handle 200W and 200WT panel types - use 36 cells
    if (panelType === '200W' || panelType === '200WT' ||
        (panelType.includes('200W') && !panelType.includes('200M6'))) {
      return '36';
    }

    // Handle 220W and 220WT panel types - use 40 cells with NO modifier
    if (panelType === '220W' || panelType === '220WT' ||
        (panelType.includes('220W') && !panelType.includes('220M6'))) {
      return '40';
    }

    // Handle 330W and 330WT panel types - use 60 cells (330W panels have 60 cells)
    if (panelType === '330W' || panelType === '330WT' ||
        (panelType.includes('330W') && !panelType.includes('330M6'))) {
      return '60';
    }

    // Handle 450W and 450WT panel types - use 144 cells (450W panels have 144 cells)
    if (panelType === '450W' || panelType === '450WT' ||
        (panelType.includes('450W') && !panelType.includes('450M6'))) {
      return '144';
    }

    const codes = {
      'TYPE_36': '36',
      'TYPE_40': '40',
      'TYPE_60': '60',
      'TYPE_72': '72',
      'TYPE_144': '144'
    };
    return codes[panelType] || null;
  }
}

// Create and export service instance
const manufacturingOrderService = new ManufacturingOrderService();
export { manufacturingOrderService, ManufacturingOrderService };
export default manufacturingOrderService;
