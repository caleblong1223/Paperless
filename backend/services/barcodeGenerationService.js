/**
 * Barcode Generation Service
 * Handles automatic barcode generation for manufacturing orders
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { ValidationError, DatabaseError } from '../middleware/errorHandler.js';

const logger = new ManufacturingLogger('BarcodeGenerationService');

class BarcodeGenerationService {
  /**
   * Generate barcodes for a manufacturing order
   * Format: CRSYYFBPP####
   * - CRS: Company prefix
   * - YY: Year code
   * - F: Frame type (W=Silver, B=Black)
   * - B: Backsheet type (T=Transparent, W=White, B=Black)
   * - PP: Panel type (36, 40, 60, 72, 144)
   * - ####: Sequential number (0001-9999)
   */
  async generateBarcodesForMO(moId, quantity, userId) {
    let client;
    
    try {
      // Get MO details first (outside transaction)
      const moQuery = `
        SELECT 
          id, order_number, panel_type, frame_type, backsheet_type,
          year_code, next_sequence_number, target_quantity, status
        FROM manufacturing_orders
        WHERE id = $1
      `;
      const moResult = await databaseManager.query(moQuery, [moId]);
      
      if (moResult.rows.length === 0) {
        throw new ValidationError('Manufacturing order not found', {
          field: 'moId',
          value: moId
        });
      }
      
      const mo = moResult.rows[0];
      
      // Validate quantity
      if (quantity <= 0 || quantity > 9999) {
        throw new ValidationError('Invalid quantity. Must be between 1 and 9999', {
          field: 'quantity',
          value: quantity
        });
      }
      
      // Check if MO has required barcode parameters
      if (!mo.year_code || !mo.frame_type || !mo.backsheet_type) {
        throw new ValidationError('Manufacturing order missing barcode parameters', {
          missingFields: {
            year_code: !mo.year_code,
            frame_type: !mo.frame_type,
            backsheet_type: !mo.backsheet_type
          }
        });
      }
      
      // Get frame and backsheet codes
      const frameCode = mo.frame_type === 'SILVER' ? 'W' : 'B';
      const backsheetCode = this._getBacksheetCode(mo.backsheet_type);
      const panelCode = this._getPanelCode(mo.panel_type);
      
      // Check how many barcodes already exist for this MO
      const existingQuery = `
        SELECT COUNT(*) as count
        FROM mo_barcodes
        WHERE mo_id = $1 AND deleted_at IS NULL
      `;
      const existingResult = await databaseManager.query(existingQuery, [moId]);
      const existingCount = parseInt(existingResult.rows[0].count);
      
      // Get ALL existing barcodes for this pattern globally (across all MOs)
      // This prevents duplicate barcode generation when multiple MOs have the same configuration
      const barcodePattern = `CRS${mo.year_code}${frameCode}${backsheetCode}${panelCode}%`;
      const allExistingBarcodesQuery = `
        SELECT barcode, sequence_number 
        FROM mo_barcodes 
        WHERE barcode LIKE $1 
        AND deleted_at IS NULL
        ORDER BY sequence_number ASC
      `;
      const allExistingResult = await databaseManager.query(allExistingBarcodesQuery, [barcodePattern]);
      const existingSequences = new Set(allExistingResult.rows.map(row => row.sequence_number));
      
      logger.info('Found existing barcodes globally', {
        moId,
        pattern: barcodePattern,
        existingCount: existingSequences.size,
        moNextSequence: mo.next_sequence_number
      });
      
      // Find available sequence numbers starting from mo.next_sequence_number
      const barcodesToGenerate = [];
      let sequenceNumber = mo.next_sequence_number;
      let generatedCount = 0;
      
      while (generatedCount < quantity && sequenceNumber <= 9999) {
        // Skip if this sequence number already exists
        if (existingSequences.has(sequenceNumber)) {
          logger.debug('Skipping existing sequence number', { sequenceNumber });
          sequenceNumber++;
          continue;
        }
        
        const barcode = `CRS${mo.year_code}${frameCode}${backsheetCode}${panelCode}${String(sequenceNumber).padStart(4, '0')}`;
        barcodesToGenerate.push({
          barcode,
          sequence_number: sequenceNumber
        });
        
        generatedCount++;
        sequenceNumber++;
      }
      
      if (barcodesToGenerate.length === 0) {
        throw new ValidationError('Unable to generate any barcodes - all sequence numbers appear to be in use', {
          requestedQuantity: quantity,
          maxSequence: 9999
        });
      }
      
      if (barcodesToGenerate.length < quantity) {
        logger.warn('Could not generate all requested barcodes', {
          requested: quantity,
          generated: barcodesToGenerate.length,
          reason: 'Sequence numbers exhausted or duplicates found'
        });
      }
      
      // Now start transaction for bulk insert
      client = await databaseManager.getClient();
      await client.query('BEGIN');
      
      // Insert all barcodes in a single batch operation
      const insertResults = [];
      for (const barcodeData of barcodesToGenerate) {
        const insertQuery = `
          INSERT INTO mo_barcodes (
            barcode, mo_id, panel_type, frame_type, backsheet_type,
            year_code, sequence_number, generation_method, created_by
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT (barcode) DO NOTHING
          RETURNING id, barcode, status
        `;
        
        const insertValues = [
          barcodeData.barcode,
          moId,
          mo.panel_type,
          mo.frame_type,
          mo.backsheet_type,
          mo.year_code,
          barcodeData.sequence_number,
          'AUTO',
          userId
        ];
        
        const insertResult = await client.query(insertQuery, insertValues);
        if (insertResult.rows.length > 0) {
          insertResults.push(insertResult.rows[0]);
        }
      }
      
      const actualGeneratedCount = insertResults.length;
      
      if (actualGeneratedCount === 0) {
        throw new ValidationError('Unable to insert any barcodes - all appeared to be duplicates', {
          requestedQuantity: quantity,
          preparedBarcodes: barcodesToGenerate.length
        });
      }
      
      // Update MO next_sequence_number to the next available sequence
      const updateMoQuery = `
        UPDATE manufacturing_orders
        SET next_sequence_number = $1, updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
      `;
      await client.query(updateMoQuery, [sequenceNumber, moId]);
      
      // Log bulk generation in audit
      const auditQuery = `
        INSERT INTO barcode_audit_log (
          barcode, mo_id, action, action_category,
          changes_summary, performed_by, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      `;
      await client.query(auditQuery, [
        `BULK_${actualGeneratedCount}`,
        moId,
        'GENERATED',
        'ADMIN_ACTION',
        `Bulk generated ${actualGeneratedCount} barcodes for MO ${mo.order_number}`,
        userId,
        JSON.stringify({
          requestedQuantity: quantity,
          actualQuantity: actualGeneratedCount,
          start_sequence: mo.next_sequence_number,
          end_sequence: sequenceNumber - 1,
          barcodes: insertResults.slice(0, 10).map(b => b.barcode) // Store first 10 for reference
        })
      ]);
      
      await client.query('COMMIT');
      
      logger.info('Barcodes generated successfully', {
        moId,
        moOrderNumber: mo.order_number,
        requestedQuantity: quantity,
        actualQuantity: actualGeneratedCount,
        startSequence: mo.next_sequence_number,
        endSequence: sequenceNumber - 1,
        userId
      });
      
      return {
        moId,
        moOrderNumber: mo.order_number,
        quantity: actualGeneratedCount,
        barcodes: insertResults,
        startSequence: mo.next_sequence_number,
        endSequence: sequenceNumber - 1,
        totalBarcodes: existingCount + actualGeneratedCount
      };
      
    } catch (error) {
      if (client) {
        await client.query('ROLLBACK');
      }
      
      if (error instanceof ValidationError) {
        throw error;
      }
      
      logger.error('Failed to generate barcodes', {
        moId,
        quantity,
        error: error.message,
        stack: error.stack
      });
      
      throw new DatabaseError('Failed to generate barcodes', 'barcode_generation', {
        moId,
        quantity,
        originalError: error.message
      });
    } finally {
      if (client) {
        client.release();
      }
    }
  }
  
  /**
   * Manually add a single barcode to an MO
   */
  async addManualBarcode(moId, barcodeString, userId, notes = null) {
    try {
      // Validate barcode format
      if (!this._validateBarcodeFormat(barcodeString)) {
        throw new ValidationError('Invalid barcode format. Expected: CRSYYFBPP####', {
          field: 'barcode',
          value: barcodeString
        });
      }
      
      // Parse barcode components
      const components = this._parseBarcodeComponents(barcodeString);
      
      // Get MO details to validate compatibility
      const moQuery = `
        SELECT panel_type, frame_type, backsheet_type, year_code, order_number, status
        FROM manufacturing_orders
        WHERE id = $1
      `;
      const moResult = await databaseManager.query(moQuery, [moId]);
      
      if (moResult.rows.length === 0) {
        throw new ValidationError('Manufacturing order not found', {
          field: 'moId',
          value: moId
        });
      }
      
      const mo = moResult.rows[0];
      
      // Validate barcode matches MO specifications
      const mismatches = [];
      if (components.panel_type !== mo.panel_type) mismatches.push('panel_type');
      if (components.frame_type !== mo.frame_type) mismatches.push('frame_type');
      if (components.backsheet_type !== mo.backsheet_type) mismatches.push('backsheet_type');
      if (components.year_code !== mo.year_code) mismatches.push('year_code');
      
      if (mismatches.length > 0) {
        throw new ValidationError('Barcode specifications do not match MO', {
          mismatches,
          barcodeSpecs: components,
          moSpecs: {
            panel_type: mo.panel_type,
            frame_type: mo.frame_type,
            backsheet_type: mo.backsheet_type,
            year_code: mo.year_code
          }
        });
      }
      
      // Check if barcode already exists
      const existsQuery = `
        SELECT id, mo_id, status, deleted_at
        FROM mo_barcodes
        WHERE barcode = $1
      `;
      const existsResult = await databaseManager.query(existsQuery, [barcodeString]);
      
      if (existsResult.rows.length > 0) {
        const existing = existsResult.rows[0];
        if (existing.deleted_at === null) {
          throw new ValidationError('Barcode already exists', {
            field: 'barcode',
            value: barcodeString,
            existingMoId: existing.mo_id,
            existingStatus: existing.status
          });
        }
        // If it was soft deleted, we could potentially restore it
        // But for now, still treat as error
        throw new ValidationError('Barcode was previously deleted', {
          field: 'barcode',
          value: barcodeString
        });
      }
      
      // Insert the barcode
      const insertQuery = `
        INSERT INTO mo_barcodes (
          barcode, mo_id, panel_type, frame_type, backsheet_type,
          year_code, sequence_number, generation_method, created_by, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'MANUAL', $8, $9)
        RETURNING id, barcode, status, created_at
      `;
      
      const result = await databaseManager.query(insertQuery, [
        barcodeString,
        moId,
        components.panel_type,
        components.frame_type,
        components.backsheet_type,
        components.year_code,
        components.sequence_number,
        userId,
        notes
      ]);
      
      logger.info('Manual barcode added', {
        moId,
        moOrderNumber: mo.order_number,
        barcode: barcodeString,
        userId
      });
      
      return result.rows[0];
      
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }
      
      logger.error('Failed to add manual barcode', {
        moId,
        barcode: barcodeString,
        error: error.message
      });
      
      throw new DatabaseError('Failed to add manual barcode', 'barcode_add', {
        moId,
        barcode: barcodeString,
        originalError: error.message
      });
    }
  }
  
  /**
   * Update a barcode
   */
  async updateBarcode(barcodeId, updates, userId) {
    try {
      const allowedFields = ['notes', 'status', 'barcode'];
      const updateFields = [];
      const values = [];
      let paramIndex = 1;
      
      // If barcode is being updated, validate format and uniqueness
      if (updates.barcode) {
        // Support both 4 and 5 digit sequences for flexibility
        const barcodePattern = /^CRS\d{2}[WB][TWB](36|40|60|72|144)\d{4,5}$/;
        if (!barcodePattern.test(updates.barcode)) {
          throw new ValidationError('Invalid barcode format. Expected format: CRSYYFBPP#### or #####', {
            field: 'barcode',
            value: updates.barcode,
            expectedFormat: 'CRSYYFBPP#### or ##### (e.g., CRS25BW1440016 or CRS25WT3600001)'
          });
        }
        
        // Check if new barcode already exists (excluding current barcode)
        const duplicateCheck = await databaseManager.query(
          'SELECT id FROM mo_barcodes WHERE barcode = $1 AND id != $2 AND deleted_at IS NULL',
          [updates.barcode, barcodeId]
        );
        
        if (duplicateCheck.rows.length > 0) {
          throw new ValidationError('Barcode already exists', {
            field: 'barcode',
            value: updates.barcode,
            existingBarcodeId: duplicateCheck.rows[0].id
          });
        }
      }
      
      for (const [key, value] of Object.entries(updates)) {
        if (allowedFields.includes(key)) {
          updateFields.push(`${key} = $${paramIndex}`);
          values.push(value);
          paramIndex++;
        }
      }
      
      if (updateFields.length === 0) {
        throw new ValidationError('No valid fields to update', {
          allowedFields,
          providedFields: Object.keys(updates)
        });
      }
      
      updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
      values.push(barcodeId);
      
      const query = `
        UPDATE mo_barcodes
        SET ${updateFields.join(', ')}
        WHERE id = $${paramIndex} AND deleted_at IS NULL
        RETURNING id, barcode, status, updated_at
      `;
      
      const result = await databaseManager.query(query, values);
      
      if (result.rows.length === 0) {
        throw new ValidationError('Barcode not found or already deleted', {
          field: 'barcodeId',
          value: barcodeId
        });
      }
      
      // Log the update in audit
      await this._logAuditAction(
        result.rows[0].barcode,
        result.rows[0],
        'UPDATED',
        'ADMIN_ACTION',
        `Barcode updated: ${Object.keys(updates).join(', ')}`,
        userId,
        updates
      );
      
      logger.info('Barcode updated', {
        barcodeId,
        barcode: result.rows[0].barcode,
        updates,
        userId
      });
      
      return result.rows[0];
      
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }
      
      logger.error('Failed to update barcode', {
        barcodeId,
        error: error.message
      });
      
      throw new DatabaseError('Failed to update barcode', 'barcode_update', {
        barcodeId,
        originalError: error.message
      });
    }
  }
  
  /**
   * Soft delete a barcode
   */
  async deleteBarcode(barcodeId, userId, reason = null) {
    try {
      // Check if barcode exists and is not already deleted
      const checkQuery = `
        SELECT id, barcode, mo_id, status, panel_id, deleted_at
        FROM mo_barcodes
        WHERE id = $1
      `;
      const checkResult = await databaseManager.query(checkQuery, [barcodeId]);
      
      if (checkResult.rows.length === 0) {
        throw new ValidationError('Barcode not found', {
          field: 'barcodeId',
          value: barcodeId
        });
      }
      
      const barcode = checkResult.rows[0];
      
      if (barcode.deleted_at !== null) {
        throw new ValidationError('Barcode is already deleted', {
          field: 'barcodeId',
          value: barcodeId,
          deletedAt: barcode.deleted_at
        });
      }
      
      // Prevent deletion if barcode is already scanned/in use
      if (barcode.panel_id !== null) {
        throw new ValidationError('Cannot delete barcode that has been scanned and linked to a panel', {
          field: 'barcodeId',
          value: barcodeId,
          panelId: barcode.panel_id,
          status: barcode.status
        });
      }
      
      // Soft delete
      const deleteQuery = `
        UPDATE mo_barcodes
        SET 
          deleted_at = CURRENT_TIMESTAMP,
          deleted_by = $1,
          notes = COALESCE(notes || E'\\n\\n', '') || 'Deleted: ' || COALESCE($2, 'No reason provided')
        WHERE id = $3
        RETURNING id, barcode, deleted_at
      `;
      
      const result = await databaseManager.query(deleteQuery, [userId, reason, barcodeId]);
      
      // Log deletion in audit
      await this._logAuditAction(
        barcode.barcode,
        barcode,
        'DELETED',
        'ADMIN_ACTION',
        `Barcode soft deleted. Reason: ${reason || 'Not provided'}`,
        userId,
        { reason },
        reason // Pass reason as notes parameter
      );
      
      logger.info('Barcode deleted', {
        barcodeId,
        barcode: barcode.barcode,
        moId: barcode.mo_id,
        reason,
        userId
      });
      
      return result.rows[0];
      
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }
      
      logger.error('Failed to delete barcode', {
        barcodeId,
        error: error.message
      });
      
      throw new DatabaseError('Failed to delete barcode', 'barcode_delete', {
        barcodeId,
        originalError: error.message
      });
    }
  }
  
  /**
   * Get barcodes for an MO
   */
  async getBarcodesForMO(moId, options = {}) {
    try {
      const {
        includeDeleted = false,
        status = null,
        limit = 100,
        offset = 0
      } = options;
      
      let whereConditions = ['mb.mo_id = $1'];
      const values = [moId];
      let paramIndex = 2;
      
      if (!includeDeleted) {
        whereConditions.push('mb.deleted_at IS NULL');
      }
      
      if (status) {
        whereConditions.push(`mb.status = $${paramIndex}`);
        values.push(status);
        paramIndex++;
      }
      
      const query = `
        SELECT 
          mb.id,
          mb.barcode,
          mb.status,
          mb.panel_id,
          mb.panel_type,
          mb.frame_type,
          mb.backsheet_type,
          mb.sequence_number,
          mb.generation_method,
          mb.created_at,
          mb.updated_at,
          mb.deleted_at,
          mb.first_scanned_at,
          mb.notes,
          p.current_station_id,
          p.status as panel_status,
          u.username as created_by_username
        FROM mo_barcodes mb
        LEFT JOIN panels p ON mb.panel_id = p.id
        LEFT JOIN users u ON mb.created_by = u.id
        WHERE ${whereConditions.join(' AND ')}
        ORDER BY mb.sequence_number ASC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `;
      
      values.push(limit, offset);
      
      const result = await databaseManager.query(query, values);
      
      // Get total count
      const countQuery = `
        SELECT COUNT(*) as total
        FROM mo_barcodes mb
        WHERE ${whereConditions.join(' AND ')}
      `;
      
      const countResult = await databaseManager.query(countQuery, values.slice(0, -2));
      
      return {
        barcodes: result.rows,
        total: parseInt(countResult.rows[0].total),
        limit,
        offset
      };
      
    } catch (error) {
      logger.error('Failed to get barcodes for MO', {
        moId,
        error: error.message
      });
      
      throw new DatabaseError('Failed to get barcodes', 'barcode_list', {
        moId,
        originalError: error.message
      });
    }
  }
  
  // Helper methods
  
  _getBacksheetCode(backsheetType) {
    const codes = {
      'TRANSPARENT': 'T',
      'WHITE': 'W',
      'BLACK': 'B'
    };
    return codes[backsheetType];
  }
  
  _getPanelCode(panelType) {
    const codes = {
      'TYPE_36': '36',
      'TYPE_40': '40',
      'TYPE_60': '60',
      'TYPE_72': '72',
      'TYPE_144': '144'
    };
    return codes[panelType];
  }
  
  _validateBarcodeFormat(barcode) {
    // Updated to support 4-6 digit sequence numbers (legacy 4-digit + new 5-6 digit formats)
    return /^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$/.test(barcode);
  }
  
  _parseBarcodeComponents(barcode) {
    const year_code = barcode.substring(3, 5);
    const frame_code = barcode.substring(5, 6);
    const backsheet_code = barcode.substring(6, 7);
    const panel_code = barcode.substring(7, 10);
    // Support variable length sequences (4-6 characters)
    const sequence_str = barcode.substring(10);
    // Remove any leading letters and parse as integer
    const sequence = parseInt(sequence_str.replace(/^[A-Z]+/, ''));
    
    const frame_type = frame_code === 'W' ? 'SILVER' : 'BLACK';
    const backsheet_type = {
      'T': 'TRANSPARENT',
      'W': 'WHITE',
      'B': 'BLACK'
    }[backsheet_code];
    const panel_type = `TYPE_${panel_code}`;
    
    return {
      year_code,
      frame_type,
      backsheet_type,
      panel_type,
      sequence_number: sequence
    };
  }
  
  async _logAuditAction(barcode, barcodeRecord, action, category, summary, userId, metadata = {}, notes = null) {
    try {
      const query = `
        INSERT INTO barcode_audit_log (
          barcode, mo_id, barcode_id, action, action_category,
          changes_summary, performed_by, metadata, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `;
      
      await databaseManager.query(query, [
        barcode,
        barcodeRecord.mo_id,
        barcodeRecord.id,
        action,
        category,
        summary,
        userId,
        JSON.stringify(metadata),
        notes
      ]);
    } catch (error) {
      logger.warn('Failed to log audit action', {
        barcode,
        action,
        error: error.message
      });
      // Don't throw - audit logging failure shouldn't break main operation
    }
  }
}

export const barcodeGenerationService = new BarcodeGenerationService();
export default barcodeGenerationService;


