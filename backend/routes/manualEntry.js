/**
 * Manual Entry API Routes
 * API endpoints for manual entry of electrical measurements
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();

// In-memory storage for manual entry data (in production, this would be a database)
const manualEntryData = new Map();

/**
 * @route   POST /api/v1/manual-entry/:stationId/:panelId
 * @desc    Save manual entry data for a panel
 * @access  Private (Inspector role, assigned to station)
 * @param   stationId - Station identifier
 * @param   panelId - Panel identifier
 * @body    { line: string, measurements: object, timestamp: string }
 */
router.post('/:stationId/:panelId', asyncHandler(async (req, res) => {
  const { stationId, panelId } = req.params;
  const { line, measurements, timestamp } = req.body;

  if (!line) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: line',
      code: 'MISSING_LINE'
    });
  }

  if (!measurements) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: measurements',
      code: 'MISSING_MEASUREMENTS'
    });
  }

  // Validate measurements
  const { wattage, vmp, imp } = measurements;
  const validationErrors = [];

  if (wattage !== null && wattage !== undefined) {
    if (typeof wattage !== 'number' || isNaN(wattage)) {
      validationErrors.push('Wattage must be a valid number');
    } else if (wattage < 0 || wattage > 1000) {
      validationErrors.push('Wattage must be between 0 and 1000W');
    }
  }

  if (vmp !== null && vmp !== undefined) {
    if (typeof vmp !== 'number' || isNaN(vmp)) {
      validationErrors.push('Vmp must be a valid number');
    } else if (vmp < 0 || vmp > 100) {
      validationErrors.push('Vmp must be between 0 and 100V');
    }
  }

  if (imp !== null && imp !== undefined) {
    if (typeof imp !== 'number' || isNaN(imp)) {
      validationErrors.push('Imp must be a valid number');
    } else if (imp < 0 || imp > 20) {
      validationErrors.push('Imp must be between 0 and 20A');
    }
  }

  if (validationErrors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: validationErrors
    });
  }

  try {
    const dataKey = `${stationId}_${panelId}_${line}`;
    const entryData = {
      stationId,
      panelId,
      line,
      measurements: {
        wattage: wattage || null,
        vmp: vmp || null,
        imp: imp || null
      },
      timestamp: timestamp || new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    manualEntryData.set(dataKey, entryData);

    return res.status(201).json({
      success: true,
      data: entryData
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to save manual entry data',
      code: 'SAVE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   GET /api/v1/manual-entry/:stationId/:panelId
 * @desc    Get manual entry data for a panel
 * @access  Private (Inspector role, assigned to station)
 * @param   stationId - Station identifier
 * @param   panelId - Panel identifier
 * @query   line - Line identifier (LINE_1 or LINE_2)
 */
/**
 * @route   GET /api/v1/manual-entry/station/:stationId
 * @desc    Get all manual entry data for a station
 * @access  Private (Inspector role, assigned to station)
 * @param   stationId - Station identifier
 * @query   line - Line identifier (LINE_1 or LINE_2)
 */
router.get('/station/:stationId', asyncHandler(async (req, res) => {
  const { stationId } = req.params;
  const line = req.query.line;

  if (!line) {
    return res.status(400).json({
      success: false,
      error: 'Missing required query parameter: line',
      code: 'MISSING_LINE'
    });
  }

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const stationData = Array.from(manualEntryData.values())
      .filter(entry => entry.stationId === stationId && entry.line === line);

    return res.status(200).json({
      success: true,
      data: stationData
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get station manual entry data',
      code: 'GET_STATION_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

router.get('/:stationId/:panelId', asyncHandler(async (req, res) => {
  const { stationId, panelId } = req.params;
  const line = req.query.line;

  if (!line) {
    return res.status(400).json({
      success: false,
      error: 'Missing required query parameter: line',
      code: 'MISSING_LINE'
    });
  }

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const dataKey = `${stationId}_${panelId}_${line}`;
    const entryData = manualEntryData.get(dataKey);

    if (!entryData) {
      return res.status(404).json({
        success: false,
        error: 'Manual entry data not found',
        code: 'NOT_FOUND'
      });
    }

    return res.status(200).json({
      success: true,
      data: entryData
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to get manual entry data',
      code: 'GET_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   PUT /api/v1/manual-entry/:stationId/:panelId
 * @desc    Update manual entry data for a panel
 * @access  Private (Inspector role, assigned to station)
 * @param   stationId - Station identifier
 * @param   panelId - Panel identifier
 * @body    { line: string, measurements: object, timestamp: string }
 */
router.put('/:stationId/:panelId', asyncHandler(async (req, res) => {
  const { stationId, panelId } = req.params;
  const { line, measurements, timestamp } = req.body;

  if (!line) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: line',
      code: 'MISSING_LINE'
    });
  }

  if (!measurements) {
    return res.status(400).json({
      success: false,
      error: 'Missing required field: measurements',
      code: 'MISSING_MEASUREMENTS'
    });
  }

  try {
    const dataKey = `${stationId}_${panelId}_${line}`;
    const existingData = manualEntryData.get(dataKey);

    if (!existingData) {
      return res.status(404).json({
        success: false,
        error: 'Manual entry data not found',
        code: 'NOT_FOUND'
      });
    }

    // Validate measurements (same validation as POST)
    const { wattage, vmp, imp } = measurements;
    const validationErrors = [];

    if (wattage !== null && wattage !== undefined) {
      if (typeof wattage !== 'number' || isNaN(wattage)) {
        validationErrors.push('Wattage must be a valid number');
      } else if (wattage < 0 || wattage > 1000) {
        validationErrors.push('Wattage must be between 0 and 1000W');
      }
    }

    if (vmp !== null && vmp !== undefined) {
      if (typeof vmp !== 'number' || isNaN(vmp)) {
        validationErrors.push('Vmp must be a valid number');
      } else if (vmp < 0 || vmp > 100) {
        validationErrors.push('Vmp must be between 0 and 100V');
      }
    }

    if (imp !== null && imp !== undefined) {
      if (typeof imp !== 'number' || isNaN(imp)) {
        validationErrors.push('Imp must be a valid number');
      } else if (imp < 0 || imp > 20) {
        validationErrors.push('Imp must be between 0 and 20A');
      }
    }

    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: validationErrors
      });
    }

    const updatedData = {
      ...existingData,
      measurements: {
        wattage: wattage || null,
        vmp: vmp || null,
        imp: imp || null
      },
      timestamp: timestamp || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    manualEntryData.set(dataKey, updatedData);

    return res.status(200).json({
      success: true,
      data: updatedData
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to update manual entry data',
      code: 'UPDATE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

/**
 * @route   DELETE /api/v1/manual-entry/:stationId/:panelId
 * @desc    Delete manual entry data for a panel
 * @access  Private (Inspector role, assigned to station)
 * @param   stationId - Station identifier
 * @param   panelId - Panel identifier
 * @query   line - Line identifier (LINE_1 or LINE_2)
 */
router.delete('/:stationId/:panelId', asyncHandler(async (req, res) => {
  const { stationId, panelId } = req.params;
  const line = req.query.line;

  if (!line) {
    return res.status(400).json({
      success: false,
      error: 'Missing required query parameter: line',
      code: 'MISSING_LINE'
    });
  }

  if (!['LINE_1', 'LINE_2'].includes(line)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid line identifier',
      code: 'INVALID_LINE',
      validValues: ['LINE_1', 'LINE_2']
    });
  }

  try {
    const dataKey = `${stationId}_${panelId}_${line}`;
    const existingData = manualEntryData.get(dataKey);

    if (!existingData) {
      return res.status(404).json({
        success: false,
        error: 'Manual entry data not found',
        code: 'NOT_FOUND'
      });
    }

    manualEntryData.delete(dataKey);

    return res.status(200).json({
      success: true,
      message: 'Manual entry data deleted successfully'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: 'Failed to delete manual entry data',
      code: 'DELETE_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}));

export default router;
