// Import Settings Service
// Manages configuration for automatic Sun Simulator and EL folder imports

import { ManufacturingLogger } from '../middleware/logger.js';
import { databaseManager } from '../config/index.js';

const logger = new ManufacturingLogger('ImportSettingsService');

// Default settings if none are stored in the database
// Supports multiple Sun Simulators and EL machines
const DEFAULT_SETTINGS = {
  sunSimulators: [
    {
      enabled: false,
      watchPath: '',
      filePattern: '*.csv',
      mappingTemplate: 'SUN_SIMULATOR',
      archiveSubfolder: 'archive',
      machineIdentifier: 'Sun Simulator 1' // Line 1
    },
    {
      enabled: false,
      watchPath: '',
      filePattern: '*.csv',
      mappingTemplate: 'SUN_SIMULATOR',
      archiveSubfolder: 'archive',
      machineIdentifier: 'Sun Simulator 2' // Line 2
    }
  ],
  elMachines: [
    {
      enabled: false,
      frontWatchPath: '',
      backWatchPath: '',
      imagePattern: '*.jpg;*.jpeg;*.png',
      archiveSubfolder: 'archive',
      machineIdentifier: 'Line 1 EL'
    },
    {
      enabled: false,
      frontWatchPath: '',
      backWatchPath: '',
      imagePattern: '*.jpg;*.jpeg;*.png',
      archiveSubfolder: 'archive',
      machineIdentifier: 'Line 2 EL 1'
    },
    {
      enabled: false,
      frontWatchPath: '',
      backWatchPath: '',
      imagePattern: '*.jpg;*.jpeg;*.png',
      archiveSubfolder: 'archive',
      machineIdentifier: 'Line 2 EL 2'
    }
  ],
  pollingIntervalMs: 10000 // 10 seconds
};

export class ImportSettingsService {
  constructor() {
    this.logger = logger;
    this.cache = null;
    this.cacheTimestamp = 0;
    this.cacheTtlMs = 10000; // 10 seconds
    this.configKey = 'import.settings';
  }

  /**
   * Get import settings from database or defaults
   * @param {Object} [options]
   * @param {boolean} [options.forceRefresh] - Skip cache and reload from DB
   * @returns {Promise<Object>} Settings object
   */
  async getSettings(options = {}) {
    const now = Date.now();

    if (!options.forceRefresh && this.cache && (now - this.cacheTimestamp) < this.cacheTtlMs) {
      return this.cache;
    }

    if (!databaseManager || !databaseManager.isConnected) {
      this.logger.warn('Database not connected, using default import settings');
      this.cache = { ...DEFAULT_SETTINGS };
      this.cacheTimestamp = now;
      return this.cache;
    }

    try {
      const result = await databaseManager.query(
        `
          SELECT config_value_json
          FROM system_configurations
          WHERE config_key = $1
            AND scope = 'GLOBAL'
            AND is_active = true
            AND data_type = 'JSON'
          ORDER BY version DESC
          LIMIT 1
        `,
        [this.configKey]
      );

      if (result.rows.length === 0 || !result.rows[0].config_value_json) {
        this.logger.info('No import settings found, using defaults');
        this.cache = { ...DEFAULT_SETTINGS };
      } else {
        const stored = result.rows[0].config_value_json;
        // Migrate old single-config format to new array format if needed
        const migrated = this.migrateSettings(stored);
        // Ensure arrays exist and have at least one entry
        if (!migrated.sunSimulators || migrated.sunSimulators.length === 0) {
          migrated.sunSimulators = [...DEFAULT_SETTINGS.sunSimulators];
        }
        if (!migrated.elMachines || migrated.elMachines.length === 0) {
          migrated.elMachines = [...DEFAULT_SETTINGS.elMachines];
        }
        this.cache = migrated;
      }

      this.cacheTimestamp = now;
      return this.cache;
    } catch (error) {
      this.logger.error('Failed to load import settings, using defaults', {
        error: error.message
      });
      this.cache = { ...DEFAULT_SETTINGS };
      this.cacheTimestamp = now;
      return this.cache;
    }
  }

  /**
   * Update import settings in database
   * @param {Object} settings - Partial settings to merge with existing
   * @param {Object} [options]
   * @param {string} [options.userId] - User performing the update
   * @returns {Promise<Object>} Updated settings
   */
  async updateSettings(settings, options = {}) {
    if (!databaseManager || !databaseManager.isConnected) {
      throw new Error('Database not available. Settings cannot be saved.');
    }

    // Merge with existing settings and defaults
    const current = await this.getSettings({ forceRefresh: true });
    
    // Ensure arrays exist and merge properly
    const merged = {
      ...DEFAULT_SETTINGS,
      ...current,
      ...settings,
      sunSimulators: settings.sunSimulators || current.sunSimulators || DEFAULT_SETTINGS.sunSimulators,
      elMachines: settings.elMachines || current.elMachines || DEFAULT_SETTINGS.elMachines
    };

    // Ensure arrays are not empty (at least one machine required)
    if (!merged.sunSimulators || merged.sunSimulators.length === 0) {
      merged.sunSimulators = [...DEFAULT_SETTINGS.sunSimulators];
    }
    if (!merged.elMachines || merged.elMachines.length === 0) {
      merged.elMachines = [...DEFAULT_SETTINGS.elMachines];
    }

    try {
      // Check if import.settings already exists
      const existingResult = await databaseManager.query(
        `
          SELECT id, version
          FROM system_configurations
          WHERE config_key = $1
            AND scope = 'GLOBAL'
            AND is_active = true
          ORDER BY version DESC
          LIMIT 1
        `,
        [this.configKey]
      );

      const nextVersion = existingResult.rows.length > 0
        ? Number(existingResult.rows[0].version || 1) + 1
        : 1;

      if (existingResult.rows.length > 0) {
        // Insert new version row
        await databaseManager.query(
          `
            INSERT INTO system_configurations (
              config_key,
              description,
              config_value_json,
              data_type,
              scope,
              version,
              is_active,
              updated_by
            ) VALUES (
              $1,
              $2,
              $3::jsonb,
              'JSON',
              'GLOBAL',
              $4,
              true,
              $5
            )
          `,
          [
            this.configKey,
            'Import settings for automatic Sun Simulator and EL file watchers',
            JSON.stringify(merged),
            nextVersion,
            options.userId || null
          ]
        );

        // Mark previous version as inactive
        await databaseManager.query(
          `
            UPDATE system_configurations
            SET is_active = false
            WHERE config_key = $1
              AND scope = 'GLOBAL'
              AND id = $2
          `,
          [this.configKey, existingResult.rows[0].id]
        );
      } else {
        // Create first settings row
        await databaseManager.query(
          `
            INSERT INTO system_configurations (
              config_key,
              description,
              config_value_json,
              data_type,
              scope,
              version,
              is_active,
              created_by
            ) VALUES (
              $1,
              $2,
              $3::jsonb,
              'JSON',
              'GLOBAL',
              1,
              true,
              $4
            )
          `,
          [
            this.configKey,
            'Import settings for automatic Sun Simulator and EL file watchers',
            JSON.stringify(merged),
            options.userId || null
          ]
        );
      }

      this.logger.info('Import settings updated', {
        userId: options.userId || null,
        settings: merged
      });

      // Update cache
      this.cache = merged;
      this.cacheTimestamp = Date.now();

      return merged;
    } catch (error) {
      this.logger.error('Failed to update import settings', {
        error: error.message,
        userId: options.userId || null
      });
      throw error;
    }
  }

  /**
   * Get default settings
   * @returns {Object}
   */
  getDefaultSettings() {
    return { ...DEFAULT_SETTINGS };
  }

  /**
   * Migrate old single-config format to new array format
   * @param {Object} oldSettings
   * @returns {Object} Migrated settings
   */
  migrateSettings(oldSettings) {
    // If already in new format, return as-is
    if (oldSettings.sunSimulators && oldSettings.elMachines) {
      return {
        ...DEFAULT_SETTINGS,
        ...oldSettings
      };
    }

    // Migrate from old format
    const migrated = { ...DEFAULT_SETTINGS };

    // Migrate sunSimulator to sunSimulators array
    if (oldSettings.sunSimulator) {
      migrated.sunSimulators[0] = {
        ...DEFAULT_SETTINGS.sunSimulators[0],
        ...oldSettings.sunSimulator
      };
    }

    // Migrate el to elMachines array
    if (oldSettings.el) {
      const oldEl = oldSettings.el;
      migrated.elMachines[0] = {
        ...DEFAULT_SETTINGS.elMachines[0],
        enabled: oldEl.enabled,
        frontWatchPath: oldEl.watchPath || '',
        backWatchPath: oldEl.backWatchPath || '',
        imagePattern: oldEl.imagePattern || DEFAULT_SETTINGS.elMachines[0].imagePattern,
        archiveSubfolder: oldEl.archiveSubfolder || DEFAULT_SETTINGS.elMachines[0].archiveSubfolder,
        machineIdentifier: oldEl.machineIdentifier || DEFAULT_SETTINGS.elMachines[0].machineIdentifier
      };
    }

    // Preserve polling interval
    if (oldSettings.pollingIntervalMs) {
      migrated.pollingIntervalMs = oldSettings.pollingIntervalMs;
    }

    return migrated;
  }

  /**
   * Validate settings structure
   * @param {Object} settings
   * @returns {{valid: boolean, errors: string[]}}
   */
  validateSettings(settings) {
    const errors = [];

    if (!settings) {
      errors.push('Settings object is required');
      return { valid: false, errors };
    }

    // Validate sunSimulators array
    if (settings.sunSimulators) {
      if (!Array.isArray(settings.sunSimulators)) {
        errors.push('sunSimulators must be an array');
      } else {
        settings.sunSimulators.forEach((config, index) => {
          if (config.enabled && !config.watchPath) {
            errors.push(`Sun Simulator ${index + 1} watch path is required when enabled`);
          }
          if (config.enabled && !config.machineIdentifier) {
            errors.push(`Sun Simulator ${index + 1} machine identifier is required when enabled`);
          }
        });
      }
    }

    // Validate elMachines array
    if (settings.elMachines) {
      if (!Array.isArray(settings.elMachines)) {
        errors.push('elMachines must be an array');
      } else {
        settings.elMachines.forEach((config, index) => {
          if (config.enabled) {
            if (!config.frontWatchPath && !config.backWatchPath) {
              errors.push(`EL Machine ${index + 1} must have at least one watch path (front or back) when enabled`);
            }
            if (!config.machineIdentifier) {
              errors.push(`EL Machine ${index + 1} machine identifier is required when enabled`);
            }
          }
        });
      }
    }

    // Validate polling interval
    if (settings.pollingIntervalMs !== undefined) {
      if (typeof settings.pollingIntervalMs !== 'number' || settings.pollingIntervalMs < 1000) {
        errors.push('Polling interval must be at least 1000ms');
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}

export function createImportSettingsService() {
  return new ImportSettingsService();
}

// Default instance
export default new ImportSettingsService();


