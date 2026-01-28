// Import Watch Service
// Watches configured folders for Sun Simulator and EL files and triggers imports

import { ManufacturingLogger } from '../middleware/logger.js';
import chokidar from 'chokidar';
import path from 'path';
import { promises as fs } from 'fs';
import importSettingsService from './importSettingsService.js';
import dataImportService from './dataImportService.js';
import elImportService from './elImportService.js';

const logger = new ManufacturingLogger('ImportWatchService');

class ImportWatchService {
  constructor() {
    this.logger = logger;
    this.sunWatchers = []; // Array of watchers for multiple Sun Simulators
    this.elWatchers = []; // Array of watchers for multiple EL machines
    this.initialized = false;
  }

  /**
   * Check if watcher is initialized
   * @returns {boolean}
   */
  isInitialized() {
    return this.initialized;
  }

  /**
   * Get current watcher status
   * @returns {Object}
   */
  getStatus() {
    return {
      initialized: this.initialized,
      sunSimulators: this.sunWatchers.map((w, idx) => ({
        index: idx,
        watching: w !== null,
        path: w ? 'configured' : 'not configured'
      })),
      elMachines: this.elWatchers.map((w, idx) => ({
        index: idx,
        watching: w !== null,
        path: w ? 'configured' : 'not configured'
      }))
    };
  }

  async initialize() {
    if (this.initialized) {
      return;
    }

    try {
      const settings = await importSettingsService.getSettings();

      // Initialize all Sun Simulator watchers
      if (settings.sunSimulators && Array.isArray(settings.sunSimulators)) {
        for (let i = 0; i < settings.sunSimulators.length; i++) {
          const config = settings.sunSimulators[i];
          if (config?.enabled && config.watchPath) {
            await this.startSunSimulatorWatcher(config, i);
          } else {
            this.logger.info(`Sun Simulator ${i + 1} watcher disabled or not configured`);
          }
        }
      }

      // Initialize all EL machine watchers (front and back folders)
      if (settings.elMachines && Array.isArray(settings.elMachines)) {
        for (let i = 0; i < settings.elMachines.length; i++) {
          const config = settings.elMachines[i];
          if (config?.enabled && (config.frontWatchPath || config.backWatchPath)) {
            await this.startELWatcher(config, i);
          } else {
            this.logger.info(`EL Machine ${i + 1} watcher disabled or not configured`);
          }
        }
      }

      this.initialized = true;
    } catch (error) {
      this.logger.error('Failed to initialize import watch service', {
        error: error.message
      });
    }
  }

  async startSunSimulatorWatcher(config, index) {
    const watchPath = config.watchPath;
    const archiveSubfolder = config.archiveSubfolder || 'archive';
    const mappingTemplate = config.mappingTemplate || 'SUN_SIMULATOR';
    const machineIdentifier = config.machineIdentifier || `Sun Simulator ${index + 1}`;

    this.logger.info('Starting Sun Simulator watcher', {
      index,
      machineIdentifier,
      watchPath,
      archiveSubfolder,
      mappingTemplate
    });

    // Ensure watch path exists
    try {
      await fs.mkdir(watchPath, { recursive: true });
    } catch (error) {
      this.logger.warn('Could not create Sun Simulator watch directory, will attempt to watch anyway', {
        watchPath,
        error: error.message
      });
    }

    const watcher = chokidar.watch(watchPath, {
      ignored: /(^|[\/\\])\../, // ignore dotfiles
      persistent: true,
      ignoreInitial: false,
      depth: 0
    });

    watcher.on('add', async (filePath) => {
      try {
        // Ignore files in archive folder
        if (filePath.includes(`/${archiveSubfolder}/`) || filePath.includes(`\\${archiveSubfolder}\\`)) {
          return;
        }

        logger.info('Detected new Sun Simulator file', { 
          filePath,
          machineIdentifier,
          index
        });

        // Process import with SUN_SIMULATOR mapping template
        const result = await dataImportService.processImportWithTransaction(filePath, {
          mappingTemplate,
          source: 'SUN_SIMULATOR',
          machineIdentifier: machineIdentifier
        });

        logger.info('Sun Simulator file processed successfully', {
          filePath,
          machineIdentifier,
          summary: result.summary
        });

        // Move file to archive folder to avoid reprocessing
        const dir = path.dirname(filePath);
        const archiveDir = path.join(dir, archiveSubfolder);
        await fs.mkdir(archiveDir, { recursive: true });

        const baseName = path.basename(filePath);
        const destPath = path.join(archiveDir, baseName);

        await fs.rename(filePath, destPath);

        logger.info('Sun Simulator file archived', {
          source: filePath,
          destination: destPath,
          machineIdentifier
        });
      } catch (error) {
        logger.error('Failed to process Sun Simulator file', {
          filePath,
          machineIdentifier,
          error: error.message
        });
      }
    });

    watcher.on('error', (error) => {
      logger.error('Sun Simulator watcher error', { 
        error: error.message,
        machineIdentifier,
        index
      });
    });

    // Store watcher in array
    this.sunWatchers[index] = watcher;
  }

  async startELWatcher(config, index) {
    const frontWatchPath = config.frontWatchPath;
    const backWatchPath = config.backWatchPath;
    const archiveSubfolder = config.archiveSubfolder || 'archive';
    const machineIdentifier = config.machineIdentifier || `EL Machine ${index + 1}`;

    this.logger.info('Starting EL watcher', {
      index,
      machineIdentifier,
      frontWatchPath,
      backWatchPath,
      archiveSubfolder
    });

    const watchers = [];

    // Start front folder watcher if configured
    if (frontWatchPath) {
      try {
        await fs.mkdir(frontWatchPath, { recursive: true });
      } catch (error) {
        this.logger.warn('Could not create EL front watch directory, will attempt to watch anyway', {
          frontWatchPath,
          error: error.message
        });
      }

      const frontWatcher = chokidar.watch(frontWatchPath, {
        ignored: /(^|[\/\\])\../,
        persistent: true,
        ignoreInitial: false,
        depth: 0
      });

      frontWatcher.on('add', async (filePath) => {
        await this.processELImage(filePath, 'front', config, index, archiveSubfolder);
      });

      frontWatcher.on('error', (error) => {
        logger.error('EL front watcher error', { 
          error: error.message,
          machineIdentifier,
          index
        });
      });

      watchers.push({ watcher: frontWatcher, side: 'front' });
    }

    // Start back folder watcher if configured
    if (backWatchPath) {
      try {
        await fs.mkdir(backWatchPath, { recursive: true });
      } catch (error) {
        this.logger.warn('Could not create EL back watch directory, will attempt to watch anyway', {
          backWatchPath,
          error: error.message
        });
      }

      const backWatcher = chokidar.watch(backWatchPath, {
        ignored: /(^|[\/\\])\../,
        persistent: true,
        ignoreInitial: false,
        depth: 0
      });

      backWatcher.on('add', async (filePath) => {
        await this.processELImage(filePath, 'back', config, index, archiveSubfolder);
      });

      backWatcher.on('error', (error) => {
        logger.error('EL back watcher error', { 
          error: error.message,
          machineIdentifier,
          index
        });
      });

      watchers.push({ watcher: backWatcher, side: 'back' });
    }

    // Store watchers in array
    this.elWatchers[index] = watchers;
  }

  async processELImage(filePath, side, config, index, archiveSubfolder) {
    try {
      // Ignore files in archive folder
      if (filePath.includes(`/${archiveSubfolder}/`) || filePath.includes(`\\${archiveSubfolder}\\`)) {
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      if (!['.jpg', '.jpeg', '.png'].includes(ext)) {
        // Only process image files
        return;
      }

      const machineIdentifier = config.machineIdentifier || `EL Machine ${index + 1}`;

      logger.info('Detected new EL image file', { 
        filePath,
        side,
        machineIdentifier,
        index
      });

      // Derive barcode from filename (before first underscore or full name)
      const baseName = path.basename(filePath, ext);
      const [barcodePart] = baseName.split('_');
      const barcode = barcodePart?.toUpperCase();

      if (!barcode) {
        logger.warn('Could not derive barcode from EL filename, skipping', {
          filePath,
          baseName,
          side
        });
        return;
      }

      // Import EL test - pass frontImageFile or backImageFile based on side
      const elData = {
        barcode,
        testDate: new Date(),
        result: 'PENDING',
        testEquipment: machineIdentifier
      };

      // Set the appropriate image parameter based on side
      if (side === 'front') {
        elData.frontImageFile = filePath;
      } else if (side === 'back') {
        elData.backImageFile = filePath;
      }

      await elImportService.importELTest(elData, {});

      // Move file to archive folder
      const dir = path.dirname(filePath);
      const archiveDir = path.join(dir, archiveSubfolder);
      await fs.mkdir(archiveDir, { recursive: true });

      const destPath = path.join(archiveDir, path.basename(filePath));
      await fs.rename(filePath, destPath);

      logger.info('EL image file archived', {
        source: filePath,
        destination: destPath,
        side,
        machineIdentifier
      });
    } catch (error) {
      logger.error('Failed to process EL image file', {
        filePath,
        side,
        error: error.message
      });
    }
  }
}

export function createImportWatchService() {
  return new ImportWatchService();
}

export default new ImportWatchService();


