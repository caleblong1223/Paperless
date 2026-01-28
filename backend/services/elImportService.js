// EL Import Service
// Handles import of EL test data and images from machine PCs
// Task: EL Data Import and Storage

import { ManufacturingLogger } from '../middleware/logger.js';
import { databaseManager } from '../config/index.js';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const logger = new ManufacturingLogger('ELImportService');

/**
 * EL Import Error
 */
export class ELImportError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'ELImportError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * EL Import Service Class
 * Handles import of EL test images and metadata
 */
export class ELImportService {
  constructor(options = {}) {
    this.logger = logger;
    this.elStorageBasePath = options.elStorageBasePath || path.join(process.cwd(), 'data', 'el');
    this.strictMode = options.strictMode !== false;
  }

  /**
   * Import EL test data from file (image + optional CSV metadata)
   * @param {Object} elData - EL test data
   * @param {Object} options - Import options
   * @returns {Promise<Object>} Import result
   */
  async importELTest(elData, options = {}) {
    const startTime = Date.now();

    try {
      // Validate required fields
      if (!elData.barcode) {
        throw new ELImportError(
          'Barcode is required',
          'MISSING_BARCODE',
          { elData }
        );
      }

      // Support both single image (backward compatibility) and front/back images
      if (!elData.imagePath && !elData.imageFile && !elData.frontImageFile && !elData.backImageFile) {
        throw new ELImportError(
          'EL image path or file is required (imageFile, frontImageFile, or backImageFile)',
          'MISSING_IMAGE',
          { elData }
        );
      }

      // Get panel ID and line assignment from barcode
      const panelResult = await databaseManager.query(
        'SELECT id, line_assignment FROM panels WHERE barcode = $1',
        [elData.barcode.toUpperCase()]
      );

      if (panelResult.rows.length === 0) {
        throw new ELImportError(
          `Panel not found for barcode: ${elData.barcode}`,
          'PANEL_NOT_FOUND',
          { barcode: elData.barcode }
        );
      }

      const panelId = panelResult.rows[0].id;
      const panelLine = panelResult.rows[0].line_assignment; // LINE_1 or LINE_2
      const barcode = elData.barcode.toUpperCase();
      
      // Determine EL result based on inspection and machine type
      let elResult = null; // NULL = N/A (no inspection yet or Line 2 EL 2)
      
      // Get test equipment identifier (e.g., "Line 1 EL 1", "Line 2 EL 1", "Line 2 EL 2")
      const testEquipment = elData.testEquipment || null;
      const isLine2EL2 = testEquipment && testEquipment.includes('Line 2 EL 2');
      
      // Line 2 EL 2: Not driven by inspection, always NULL
      if (isLine2EL2) {
        elResult = null;
        this.logger.debug('Line 2 EL 2 test - result not driven by inspection', { barcode, testEquipment });
      } else if (panelLine) {
        // Line 1 EL or Line 2 EL 1: Check Station 1 inspection
        // Find Station 1 for the panel's line
        const stationResult = await databaseManager.query(
          `SELECT id FROM stations 
           WHERE station_number = 1 
           AND line = $1 
           AND station_type = 'ASSEMBLY_EL'
           LIMIT 1`,
          [panelLine]
        );
        
        if (stationResult.rows.length > 0) {
          const station1Id = stationResult.rows[0].id;
          
          // Look up the most recent Station 1 inspection for this panel
          const inspectionResult = await databaseManager.query(
            `SELECT overall_result 
             FROM inspections 
             WHERE panel_id = $1 
             AND station_id = $2 
             ORDER BY inspection_completed_at DESC 
             LIMIT 1`,
            [panelId, station1Id]
          );
          
          if (inspectionResult.rows.length > 0) {
            // Inspection found: Set result based on overall_result (TRUE = PASS, FALSE = FAIL)
            elResult = inspectionResult.rows[0].overall_result ? 'PASS' : 'FAIL';
            this.logger.debug('EL result determined from Station 1 inspection', {
              barcode,
              panelLine,
              station1Id,
              overallResult: inspectionResult.rows[0].overall_result,
              elResult
            });
          } else {
            // No inspection yet: Set to NULL (UI will show N/A)
            elResult = null;
            this.logger.debug('No Station 1 inspection found - result set to NULL (N/A)', {
              barcode,
              panelLine,
              station1Id
            });
          }
        } else {
          // Station 1 not found for this line (shouldn't happen, but handle gracefully)
          this.logger.warn('Station 1 not found for line', { panelLine, barcode });
          elResult = null;
        }
      } else {
        // Panel has no line assignment - can't determine result
        this.logger.warn('Panel has no line_assignment - result set to NULL', { barcode });
        elResult = null;
      }

      // Handle image files (support front/back or single image for backward compatibility)
      let finalImagePath = elData.imagePath; // Backward compatibility
      let frontImagePath = elData.frontImagePath || null;
      let backImagePath = elData.backImagePath || null;
      let imageSize = elData.imageSize;
      let imageMimeType = elData.imageMimeType;
      const testDate = elData.testDate || new Date();

      // Handle single image (backward compatibility) - store as front
      if (elData.imageFile) {
        const storageResult = await this.storeELImage(
          elData.imageFile,
          barcode,
          testDate,
          'front'
        );
        finalImagePath = storageResult.relativePath;
        frontImagePath = storageResult.relativePath;
        imageSize = storageResult.size;
        imageMimeType = storageResult.mimeType;
      }

      // Handle front image
      if (elData.frontImageFile) {
        const storageResult = await this.storeELImage(
          elData.frontImageFile,
          barcode,
          testDate,
          'front'
        );
        frontImagePath = storageResult.relativePath;
        if (!finalImagePath) {
          finalImagePath = storageResult.relativePath; // Fallback for backward compatibility
        }
        if (!imageSize) {
          imageSize = storageResult.size;
        }
        if (!imageMimeType) {
          imageMimeType = storageResult.mimeType;
        }
      }

      // Handle back image
      if (elData.backImageFile) {
        const storageResult = await this.storeELImage(
          elData.backImageFile,
          barcode,
          testDate,
          'back'
        );
        backImagePath = storageResult.relativePath;
      }

      // Insert EL test record
      const insertQuery = `
        INSERT INTO el_tests (
          panel_id, barcode, test_date, result, defects, notes,
          image_path, front_image_path, back_image_path, image_size_bytes, image_mime_type,
          test_equipment, operator_name, created_by
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
        ) RETURNING *
      `;

      // Use determined result, or fall back to provided result, or NULL
      // NULL means "N/A" (no inspection yet or Line 2 EL 2)
      const finalResult = elResult !== null ? elResult : (elData.result || null);
      
      const insertValues = [
        panelId,
        barcode,
        testDate,
        finalResult, // NULL, 'PASS', 'FAIL', or 'PENDING' (if manually provided)
        elData.defects ? JSON.stringify(elData.defects) : null,
        null, // Notes are not used for EL scans - always set to NULL
        finalImagePath, // Backward compatibility
        frontImagePath,
        backImagePath,
        imageSize || null,
        imageMimeType || 'image/jpeg',
        elData.testEquipment || null,
        elData.operatorName || null,
        options.userId || null
      ];

      const result = await databaseManager.query(insertQuery, insertValues);
      const elTest = result.rows[0];

      const duration = Date.now() - startTime;

      this.logger.info('EL test imported successfully', {
        barcode,
        panelId,
        elTestId: elTest.id,
        result: elTest.result,
        imagePath: finalImagePath,
        duration: `${duration}ms`
      });

      return {
        success: true,
        elTest,
        duration
      };

    } catch (error) {
      const duration = Date.now() - startTime;

      this.logger.error('EL test import failed', {
        barcode: elData.barcode,
        error: error.message,
        duration: `${duration}ms`
      });

      if (error instanceof ELImportError) {
        throw error;
      }

      throw new ELImportError(
        `EL test import failed: ${error.message}`,
        'IMPORT_ERROR',
        {
          error: error.message,
          barcode: elData.barcode,
          duration
        }
      );
    }
  }

  /**
   * Store EL image file in organized directory structure
   * @param {string} sourceFilePath - Path to source image file
   * @param {string} barcode - Panel barcode
   * @param {Date} testDate - Test date
   * @param {string} [side] - 'front' or 'back' (optional, defaults to 'front')
   * @returns {Promise<Object>} Storage result with relative path
   */
  async storeELImage(sourceFilePath, barcode, testDate = new Date(), side = 'front') {
    try {
      // Create directory structure: data/el/panels/<BARCODE>/
      const barcodeDir = path.join(this.elStorageBasePath, 'panels', barcode);
      await fs.mkdir(barcodeDir, { recursive: true });

      // Generate filename: YYYY-MM-DD_HHMMSS_front.jpg or YYYY-MM-DD_HHMMSS_back.jpg
      const timestamp = testDate.toISOString()
        .replace(/T/, '_')
        .replace(/:/g, '')
        .replace(/\..+/, '')
        .substring(0, 16); // YYYY-MM-DD_HHMM
      const ext = path.extname(sourceFilePath) || '.jpg';
      const filename = `${timestamp}_${side}${ext}`;
      const destPath = path.join(barcodeDir, filename);

      // Copy file
      await fs.copyFile(sourceFilePath, destPath);

      // Get file stats
      const stats = await fs.stat(destPath);

      // Determine MIME type from extension
      const mimeTypes = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.gif': 'image/gif'
      };
      const mimeType = mimeTypes[ext.toLowerCase()] || 'image/jpeg';

      // Return relative path (from storage base)
      const relativePath = path.join('panels', barcode, filename)
        .replace(/\\/g, '/'); // Normalize to forward slashes

      this.logger.debug('EL image stored', {
        barcode,
        sourcePath: sourceFilePath,
        destPath: relativePath,
        size: stats.size
      });

      return {
        relativePath,
        absolutePath: destPath,
        size: stats.size,
        mimeType
      };

    } catch (error) {
      this.logger.error('Failed to store EL image', {
        barcode,
        sourcePath: sourceFilePath,
        error: error.message
      });

      throw new ELImportError(
        `Failed to store EL image: ${error.message}`,
        'IMAGE_STORAGE_ERROR',
        { barcode, sourcePath: sourceFilePath, error: error.message }
      );
    }
  }

  /**
   * Get EL test history for a panel
   * @param {string} barcode - Panel barcode
   * @returns {Promise<Array>} Array of EL test records
   */
  async getELHistory(barcode) {
    try {
      const query = `
        SELECT 
          id, panel_id, barcode, test_date, result, defects, notes,
          image_path, front_image_path, back_image_path, image_size_bytes, image_mime_type,
          test_equipment, operator_name, created_at
        FROM el_tests
        WHERE barcode = $1
        ORDER BY test_date DESC
      `;

      const result = await databaseManager.query(query, [barcode.toUpperCase()]);

      return result.rows.map(row => {
        // Use front_image_path if available, fall back to image_path for backward compatibility
        const frontImagePath = row.front_image_path || row.image_path;
        const backImagePath = row.back_image_path;
        
        return {
          id: row.id,
          panelId: row.panel_id,
          barcode: row.barcode,
          testDate: row.test_date ? new Date(row.test_date).toISOString() : null,
          result: row.result,
          defects: row.defects ? (typeof row.defects === 'string' ? JSON.parse(row.defects) : row.defects) : null,
          notes: row.notes,
          imagePath: row.image_path, // Backward compatibility
          frontImagePath: frontImagePath,
          backImagePath: backImagePath,
          imageUrl: frontImagePath ? `/api/v1/el/images?path=${encodeURIComponent(frontImagePath)}` : null,
          frontImageUrl: frontImagePath ? `/api/v1/el/images?path=${encodeURIComponent(frontImagePath)}` : null,
          backImageUrl: backImagePath ? `/api/v1/el/images?path=${encodeURIComponent(backImagePath)}` : null,
          imageSize: row.image_size_bytes,
          imageMimeType: row.image_mime_type,
          testEquipment: row.test_equipment,
          operatorName: row.operator_name,
          createdAt: row.created_at ? new Date(row.created_at).toISOString() : null
        };
      });

    } catch (error) {
      this.logger.error('Failed to get EL history', {
        barcode,
        error: error.message
      });

      throw new ELImportError(
        `Failed to get EL history: ${error.message}`,
        'HISTORY_FETCH_ERROR',
        { barcode, error: error.message }
      );
    }
  }
}

/**
 * Create EL import service instance
 * @param {Object} options - Configuration options
 * @returns {ELImportService} Service instance
 */
export function createELImportService(options = {}) {
  return new ELImportService(options);
}

// Export default instance
export default new ELImportService();

