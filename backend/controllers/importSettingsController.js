// Import Settings Controller
// HTTP handlers for managing automatic import (Sun Simulator & EL) settings

import { ManufacturingLogger } from '../middleware/logger.js';
import importSettingsService from '../services/importSettingsService.js';

const logger = new ManufacturingLogger('ImportSettingsController');

class ImportSettingsController {
  constructor() {
    this.logger = logger;
  }

  /**
   * GET /api/v1/import/settings
   * Get import watcher settings
   */
  async getImportSettings(req, res) {
    try {
      this.logger.info('Getting import settings', { userId: req.user?.id });

      const settings = await importSettingsService.getSettings();

      res.json({
        success: true,
        data: settings
      });
    } catch (error) {
      this.logger.error('Failed to get import settings', {
        error: error.message,
        userId: req.user?.id
      });

      res.status(500).json({
        success: false,
        error: {
          code: 'GET_IMPORT_SETTINGS_FAILED',
          message: 'Failed to retrieve import settings',
          details: error.message
        }
      });
    }
  }

  /**
   * PUT /api/v1/import/settings
   * Update import watcher settings
   */
  async updateImportSettings(req, res) {
    try {
      const { sunSimulators, elMachines, pollingIntervalMs } = req.body || {};

      // Basic validation
      if (sunSimulators !== undefined) {
        if (!Array.isArray(sunSimulators)) {
          return res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_SETTINGS',
              message: 'sunSimulators must be an array'
            }
          });
        }
        // Validate each sun simulator config
        for (let i = 0; i < sunSimulators.length; i++) {
          const config = sunSimulators[i];
          if (config && typeof config.enabled !== 'undefined' && typeof config.enabled !== 'boolean') {
            return res.status(400).json({
              success: false,
              error: {
                code: 'INVALID_SETTINGS',
                message: `sunSimulators[${i}].enabled must be a boolean`
              }
            });
          }
        }
      }

      if (elMachines !== undefined) {
        if (!Array.isArray(elMachines)) {
          return res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_SETTINGS',
              message: 'elMachines must be an array'
            }
          });
        }
        // Validate each EL machine config
        for (let i = 0; i < elMachines.length; i++) {
          const config = elMachines[i];
          if (config && typeof config.enabled !== 'undefined' && typeof config.enabled !== 'boolean') {
            return res.status(400).json({
              success: false,
              error: {
                code: 'INVALID_SETTINGS',
                message: `elMachines[${i}].enabled must be a boolean`
              }
            });
          }
        }
      }

      if (typeof pollingIntervalMs !== 'undefined' && (pollingIntervalMs <= 0 || pollingIntervalMs > 600000)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_SETTINGS',
            message: 'pollingIntervalMs must be between 1 and 600000 milliseconds'
          }
        });
      }

      const updated = await importSettingsService.updateSettings(
        { sunSimulators, elMachines, pollingIntervalMs },
        { userId: req.user?.id }
      );

      res.json({
        success: true,
        message: 'Import settings updated successfully',
        data: updated
      });
    } catch (error) {
      this.logger.error('Failed to update import settings', {
        error: error.message,
        userId: req.user?.id
      });

      res.status(500).json({
        success: false,
        error: {
          code: 'UPDATE_IMPORT_SETTINGS_FAILED',
          message: 'Failed to update import settings',
          details: error.message
        }
      });
    }
  }
}

export default new ImportSettingsController();


