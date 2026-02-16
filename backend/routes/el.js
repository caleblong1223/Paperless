// EL (Electroluminescence) Routes
// API endpoints for EL test data and images

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { successResponse, errorResponse } from '../utils/responseUtils.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import elImportService from '../services/elImportService.js';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const logger = new ManufacturingLogger('ELRoutes');
const router = express.Router();

/**
 * @route   GET /api/v1/el/images
 * @desc    Serve EL test images
 * @access  Public (images are safe to serve, path is validated)
 * @query   path - Relative path to image (e.g., panels/CRS25WT14400001/2026-01-21_123000.jpg)
 *
 * NOTE: Using query parameter instead of path parameter for Express 5 compatibility
 * Example: GET /api/v1/el/images?path=panels/CRS25WT14400001/image.jpg
 * 
 * NOTE: This route is intentionally public (no auth required) because:
 * 1. Images are safe to serve (no sensitive data)
 * 2. Path validation prevents directory traversal attacks
 * 3. <img> tags cannot send Authorization headers
 */
router.get('/images', asyncHandler(async (req, res) => {
  const imagePath = req.query.path;
  
  if (!imagePath) {
    return res.status(400).json(errorResponse(
      'Image path is required',
      'MISSING_IMAGE_PATH'
    ));
  }

  try {
    // Security: Ensure path doesn't contain directory traversal
    if (imagePath.includes('..') || path.isAbsolute(imagePath)) {
      return res.status(400).json(errorResponse(
        'Invalid image path',
        'INVALID_IMAGE_PATH'
      ));
    }

    // Construct full path to image
    // Use __dirname to get the backend directory, then go up to project root
    const projectRoot = path.resolve(__dirname, '..', '..');
    const elStorageBasePath = path.join(projectRoot, 'data', 'el');
    const fullPath = path.join(elStorageBasePath, imagePath);
    
    logger.debug('Serving EL image', {
      imagePath,
      projectRoot,
      elStorageBasePath,
      fullPath
    });

    // Check if file exists
    try {
      await fs.access(fullPath);
    } catch {
      return res.status(404).json(errorResponse(
        'EL image not found',
        'IMAGE_NOT_FOUND'
      ));
    }

    // Get file stats for content type
    const stats = await fs.stat(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    
    const mimeTypes = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif'
    };
    
    const contentType = mimeTypes[ext] || 'image/jpeg';

    // Set headers and send file
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', stats.size);
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for 1 year
    // CORS headers for image loading
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    // Stream the file
    const fileStream = await fs.readFile(fullPath);
    res.send(fileStream);

  } catch (error) {
    logger.error('Failed to serve EL image', {
      imagePath,
      error: error.message
    });

    res.status(500).json(errorResponse(
      'Failed to serve EL image',
      'IMAGE_SERVE_ERROR',
      { message: error.message }
    ));
  }
}));

/**
 * @route   POST /api/v1/el/import
 * @desc    Import EL test data (manual import endpoint)
 * @access  Private (Inspector/Supervisor role)
 * @body    { barcode, imageFile, testDate, result, defects, notes, ... }
 */
router.post('/import', asyncHandler(async (req, res) => {
  const elData = req.body;
  
  if (!elData.barcode) {
    return res.status(400).json(errorResponse(
      'Barcode is required',
      'MISSING_BARCODE'
    ));
  }

  try {
    const result = await elImportService.importELTest(elData, {
      userId: req.user?.id
    });

    res.status(201).json(successResponse(result, 'EL test imported successfully'));

  } catch (error) {
    if (error.code === 'PANEL_NOT_FOUND') {
      res.status(404).json(errorResponse(
        error.message,
        error.code
      ));
    } else {
      logger.error('EL import failed', {
        barcode: elData.barcode,
        error: error.message
      });

      res.status(500).json(errorResponse(
        'Failed to import EL test',
        'EL_IMPORT_ERROR',
        { message: error.message }
      ));
    }
  }
}));

export default router;

