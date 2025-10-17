/**
 * Barcode MO Validation Middleware
 * Validates barcode against MO and prevents scanning from draft MOs
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from './logger.js';
import { ValidationError } from './errorHandler.js';

const logger = new ManufacturingLogger('BarcodeM OValidation');

/**
 * Middleware to validate barcode against MO and check draft status
 * Should be used in station scanning endpoints
 */
export const validateBarcodeWithMO = async (req, res, next) => {
  const { barcode } = req.body;
  
  if (!barcode) {
    return next(); // Let next handler deal with missing barcode
  }
  
  try {
    // Check if barcode exists in mo_barcodes table
    const barcodeQuery = `
      SELECT 
        mb.id as barcode_id,
        mb.barcode,
        mb.mo_id,
        mb.status as barcode_status,
        mb.panel_id,
        mb.deleted_at,
        mo.order_number,
        mo.status as mo_status,
        mo.panel_type,
        mo.frame_type,
        mo.backsheet_type
      FROM mo_barcodes mb
      INNER JOIN manufacturing_orders mo ON mb.mo_id = mo.id
      WHERE mb.barcode = $1 AND mb.deleted_at IS NULL
    `;
    
    const result = await databaseManager.query(barcodeQuery, [barcode]);
    
    if (result.rows.length > 0) {
      const barcodeData = result.rows[0];
      
      // Check if MO is in DRAFT status
      if (barcodeData.mo_status === 'DRAFT') {
        logger.warn('Attempted to scan barcode from draft MO', {
          barcode,
          moId: barcodeData.mo_id,
          moOrderNumber: barcodeData.order_number,
          stationId: req.params.stationId,
          userId: req.user?.id
        });
        
        throw new ValidationError(
          'Cannot scan barcode from draft manufacturing order. Please contact an administrator to activate the order.',
          {
            barcode,
            moId: barcodeData.mo_id,
            moOrderNumber: barcodeData.order_number,
            moStatus: barcodeData.mo_status,
            reason: 'draft_mo_scan_attempt'
          }
        );
      }
      
      // Check if barcode already scanned (has panel_id)
      if (barcodeData.panel_id) {
        logger.info('Barcode already scanned', {
          barcode,
          panelId: barcodeData.panel_id,
          moId: barcodeData.mo_id
        });
        
        // Attach existing panel info to request
        req.existingPanel = {
          panelId: barcodeData.panel_id,
          alreadyScanned: true
        };
      }
      
      // Attach MO info to request for downstream handlers
      req.moInfo = {
        moId: barcodeData.mo_id,
        orderNumber: barcodeData.order_number,
        moStatus: barcodeData.mo_status,
        panelType: barcodeData.panel_type,
        frameType: barcodeData.frame_type,
        backsheetType: barcodeData.backsheet_type,
        barcodeId: barcodeData.barcode_id,
        barcodeStatus: barcodeData.barcode_status
      };
      
      logger.debug('Barcode MO validation passed', {
        barcode,
        moId: barcodeData.mo_id,
        moStatus: barcodeData.mo_status
      });
    } else {
      // Barcode not found in mo_barcodes table
      // This could be a legacy barcode or invalid
      logger.info('Barcode not found in MO barcodes table', {
        barcode,
        stationId: req.params.stationId
      });
      
      // Don't block - let it proceed as before
      // But attach flag to indicate no MO association
      req.moInfo = {
        noMOAssociation: true
      };
    }
    
    next();
    
  } catch (error) {
    if (error instanceof ValidationError) {
      // Pass validation errors to error handler
      next(error);
    } else {
      // Log database errors but don't block scanning
      logger.error('Error checking barcode MO association', {
        barcode,
        error: error.message,
        stack: error.stack
      });
      
      // Attach error info but continue
      req.moInfo = {
        validationError: error.message,
        skipMOValidation: true
      };
      
      next();
    }
  }
};

/**
 * Helper function to update barcode status after successful scan
 */
export const updateBarcodeStatusAfterScan = async (barcode, panelId, stationId) => {
  try {
    const updateQuery = `
      UPDATE mo_barcodes
      SET 
        status = 'SCANNED',
        panel_id = $1,
        first_scanned_at = COALESCE(first_scanned_at, CURRENT_TIMESTAMP),
        updated_at = CURRENT_TIMESTAMP
      WHERE barcode = $2 AND deleted_at IS NULL
      RETURNING id, mo_id
    `;
    
    const result = await databaseManager.query(updateQuery, [panelId, barcode]);
    
    if (result.rows.length > 0) {
      // Log the scan in audit trail
      const auditQuery = `
        INSERT INTO barcode_audit_log (
          barcode, mo_id, barcode_id, action, action_category,
          changes_summary, station_id, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `;
      
      await databaseManager.query(auditQuery, [
        barcode,
        result.rows[0].mo_id,
        result.rows[0].id,
        'SCANNED',
        'STATION_SCAN',
        `Barcode scanned and linked to panel ${panelId} at station ${stationId}`,
        stationId,
        JSON.stringify({
          panel_id: panelId,
          station_id: stationId,
          previous_status: 'GENERATED'
        })
      ]);
      
      logger.info('Barcode status updated after scan', {
        barcode,
        panelId,
        moId: result.rows[0].mo_id,
        stationId
      });
      
      return {
        success: true,
        moId: result.rows[0].mo_id
      };
    }
    
    return { success: false, reason: 'barcode_not_found' };
    
  } catch (error) {
    logger.error('Failed to update barcode status after scan', {
      barcode,
      panelId,
      error: error.message
    });
    
    // Don't throw - this is a secondary operation
    return { success: false, error: error.message };
  }
};

/**
 * Helper function to update barcode status during workflow progression
 */
export const updateBarcodeWorkflowStatus = async (panelId, newStatus) => {
  try {
    const updateQuery = `
      UPDATE mo_barcodes
      SET 
        status = $1,
        updated_at = CURRENT_TIMESTAMP
      WHERE panel_id = $2 AND deleted_at IS NULL
      RETURNING id, barcode, mo_id
    `;
    
    const result = await databaseManager.query(updateQuery, [newStatus, panelId]);
    
    if (result.rows.length > 0) {
      const barcodeData = result.rows[0];
      
      // Log status change in audit trail
      const auditQuery = `
        INSERT INTO barcode_audit_log (
          barcode, mo_id, barcode_id, action, action_category,
          changes_summary, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      `;
      
      await databaseManager.query(auditQuery, [
        barcodeData.barcode,
        barcodeData.mo_id,
        barcodeData.id,
        'STATUS_CHANGED',
        'SYSTEM_ACTION',
        `Barcode status changed to ${newStatus}`,
        JSON.stringify({
          panel_id: panelId,
          new_status: newStatus
        })
      ]);
      
      logger.debug('Barcode workflow status updated', {
        panelId,
        barcode: barcodeData.barcode,
        newStatus
      });
      
      return { success: true };
    }
    
    return { success: false, reason: 'barcode_not_found' };
    
  } catch (error) {
    logger.error('Failed to update barcode workflow status', {
      panelId,
      newStatus,
      error: error.message
    });
    
    return { success: false, error: error.message };
  }
};

export default {
  validateBarcodeWithMO,
  updateBarcodeStatusAfterScan,
  updateBarcodeWorkflowStatus
};

