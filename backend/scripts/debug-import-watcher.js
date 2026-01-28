#!/usr/bin/env node
/**
 * Debug Script: Import Watcher and Settings
 * Tests the folder watcher service and import settings functionality
 */

import { databaseManager } from '../config/database.js';
import importSettingsService from '../services/importSettingsService.js';
import importWatchService from '../services/importWatchService.js';
import dataImportService from '../services/dataImportService.js';
import elImportService from '../services/elImportService.js';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Color output helpers
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(title, 'cyan');
  console.log('='.repeat(60));
}

async function testDatabaseConnection() {
  logSection('1. Testing Database Connection');
  
  try {
    await databaseManager.initialize();
    log('✅ Database connection successful', 'green');
    
    // Test query
    const result = await databaseManager.query('SELECT NOW() as current_time');
    log(`   Current database time: ${result.rows[0].current_time}`, 'blue');
    return true;
  } catch (error) {
    log(`❌ Database connection failed: ${error.message}`, 'red');
    return false;
  }
}

async function testImportSettings() {
  logSection('2. Testing Import Settings Service');
  
  try {
    // Get current settings
    log('📋 Getting current import settings...', 'blue');
    const currentSettings = await importSettingsService.getSettings();
    log('   Current settings:', 'blue');
    console.log(JSON.stringify(currentSettings, null, 2));
    
    // Test default settings
    const defaultSettings = importSettingsService.getDefaultSettings();
    log('\n📋 Default settings:', 'blue');
    console.log(JSON.stringify(defaultSettings, null, 2));
    
    // Test updating settings (dry run - don't actually save)
    log('\n🧪 Testing settings validation...', 'blue');
    const testSettings = {
      sunSimulators: [
        {
          enabled: true,
          watchPath: '/tmp/test-sunsim-1',
          filePattern: '*.csv',
          mappingTemplate: 'SUN_SIMULATOR',
          archiveSubfolder: 'archive',
          machineIdentifier: 'Sun Simulator 1'
        },
        {
          enabled: false,
          watchPath: '/tmp/test-sunsim-2',
          filePattern: '*.csv',
          mappingTemplate: 'SUN_SIMULATOR',
          archiveSubfolder: 'archive',
          machineIdentifier: 'Sun Simulator 2'
        }
      ],
      elMachines: [
        {
          enabled: true,
          frontWatchPath: '/tmp/test-el-front',
          backWatchPath: '/tmp/test-el-back',
          imagePattern: '*.{jpg,jpeg,png}',
          archiveSubfolder: 'archive',
          machineIdentifier: 'Line 1 EL'
        }
      ],
      pollingIntervalMs: 5000
    };
    
    const validation = importSettingsService.validateSettings(testSettings);
    if (validation.valid) {
      log('✅ Settings validation passed', 'green');
    } else {
      log(`❌ Settings validation failed: ${validation.errors.join(', ')}`, 'red');
    }
    
    return true;
  } catch (error) {
    log(`❌ Import settings test failed: ${error.message}`, 'red');
    console.error(error);
    return false;
  }
}

async function testWatchService() {
  logSection('3. Testing Import Watch Service');
  
  try {
    // Check if watcher is initialized
    log('📋 Checking watcher service status...', 'blue');
    const isInitialized = importWatchService.isInitialized();
    log(`   Watcher initialized: ${isInitialized}`, isInitialized ? 'green' : 'yellow');
    
    // Get watcher status
    const status = importWatchService.getStatus();
    log('\n📊 Watcher Status:', 'blue');
    console.log(JSON.stringify(status, null, 2));
    
    // Test creating test directories
    log('\n🧪 Creating test directories...', 'blue');
    const testDirs = {
      sunSim: path.join(process.cwd(), 'test-watch', 'sunsim'),
      el: path.join(process.cwd(), 'test-watch', 'el')
    };
    
    for (const [name, dirPath] of Object.entries(testDirs)) {
      try {
        await fs.mkdir(dirPath, { recursive: true });
        log(`   ✅ Created ${name} directory: ${dirPath}`, 'green');
      } catch (error) {
        log(`   ⚠️  Could not create ${name} directory: ${error.message}`, 'yellow');
      }
    }
    
    return true;
  } catch (error) {
    log(`❌ Watch service test failed: ${error.message}`, 'red');
    console.error(error);
    return false;
  }
}

async function testSunSimImport() {
  logSection('4. Testing Sun Simulator Import Logic');
  
  try {
    // Create a test CSV file
    const testDir = path.join(process.cwd(), 'test-watch', 'sunsim');
    await fs.mkdir(testDir, { recursive: true });
    
    const testCsv = `Panel_ID,Panel_Type,Pmax_W,Vmp_V,Imp_A,Voc_V,Isc_A,Test_DateTime
TEST-200WT-001,200WT,200.5,30.0,10.0,40.0,12.0,2026-01-21 12:00:00
TEST-220WT-002,220WT,220.3,32.0,11.0,42.0,13.0,2026-01-21 12:05:00`;
    
    const testFilePath = path.join(testDir, 'test-sunsim-import.csv');
    await fs.writeFile(testFilePath, testCsv);
    log(`✅ Created test CSV: ${testFilePath}`, 'green');
    
    // Test import processing (dry run - check if service can handle it)
    log('\n🧪 Testing import service with test file...', 'blue');
    try {
      // Just check if the file can be parsed - don't actually import
      log('   Note: This is a dry run - not actually importing to database', 'yellow');
      log(`   File exists: ${await fs.access(testFilePath).then(() => true).catch(() => false)}`, 'blue');
      
      // Clean up test file
      await fs.unlink(testFilePath);
      log('   ✅ Test file cleaned up', 'green');
    } catch (error) {
      log(`   ⚠️  Import test error: ${error.message}`, 'yellow');
    }
    
    return true;
  } catch (error) {
    log(`❌ Sun Simulator import test failed: ${error.message}`, 'red');
    console.error(error);
    return false;
  }
}

async function testELImport() {
  logSection('5. Testing EL Import Logic');
  
  try {
    // Create a test image directory structure
    const testDir = path.join(process.cwd(), 'test-watch', 'el');
    await fs.mkdir(testDir, { recursive: true });
    
    // Test barcode extraction from filename
    log('🧪 Testing barcode extraction from filenames...', 'blue');
    const testFilenames = [
      'CRS25WT14400001_20260121_123000.jpg',
      'CRS25BW14400002_20260121_123100.png',
      'TEST-200WT-001_20260121_123200.jpeg'
    ];
    
    for (const filename of testFilenames) {
      // Extract barcode (everything before first underscore)
      const barcode = filename.split('_')[0].toUpperCase();
      log(`   Filename: ${filename} → Barcode: ${barcode}`, 'blue');
    }
    
    // Test EL service methods
    log('\n🧪 Testing EL import service methods...', 'blue');
    try {
      // Just check if service is available
      const serviceExists = elImportService && typeof elImportService.importELTest === 'function';
      log(`   EL import service available: ${serviceExists}`, serviceExists ? 'green' : 'red');
      
      if (serviceExists) {
        log('   ✅ EL import service is properly initialized', 'green');
      }
    } catch (error) {
      log(`   ⚠️  EL service check error: ${error.message}`, 'yellow');
    }
    
    return true;
  } catch (error) {
    log(`❌ EL import test failed: ${error.message}`, 'red');
    console.error(error);
    return false;
  }
}

async function checkDatabaseTables() {
  logSection('6. Checking Database Tables');
  
  try {
    // Check if sun_simulator_measurements table exists
    log('📋 Checking for sun_simulator_measurements table...', 'blue');
    try {
      const sunSimCheck = await databaseManager.query(`
        SELECT COUNT(*) as count FROM sun_simulator_measurements LIMIT 1
      `);
      log(`   ✅ sun_simulator_measurements table exists (${sunSimCheck.rows[0].count} records)`, 'green');
    } catch (error) {
      log(`   ❌ sun_simulator_measurements table not found: ${error.message}`, 'red');
      log('   💡 Run migration 046_create_el_tests_table.sql if needed', 'yellow');
    }
    
    // Check if el_tests table exists
    log('\n📋 Checking for el_tests table...', 'blue');
    try {
      const elCheck = await databaseManager.query(`
        SELECT COUNT(*) as count FROM el_tests LIMIT 1
      `);
      log(`   ✅ el_tests table exists (${elCheck.rows[0].count} records)`, 'green');
    } catch (error) {
      log(`   ❌ el_tests table not found: ${error.message}`, 'red');
      log('   💡 Run migration 046_create_el_tests_table.sql', 'yellow');
    }
    
    // Check system_configurations for import settings
    log('\n📋 Checking for import settings in system_configurations...', 'blue');
    try {
      const settingsCheck = await databaseManager.query(`
        SELECT config_key, data_type, is_active 
        FROM system_configurations 
        WHERE config_key = 'import.settings'
        ORDER BY version DESC
        LIMIT 1
      `);
      
      if (settingsCheck.rows.length > 0) {
        log('   ✅ Import settings found in database', 'green');
        log(`   Active: ${settingsCheck.rows[0].is_active}`, 'blue');
      } else {
        log('   ℹ️  No import settings found (will use defaults)', 'yellow');
      }
    } catch (error) {
      log(`   ⚠️  Could not check settings: ${error.message}`, 'yellow');
    }
    
    return true;
  } catch (error) {
    log(`❌ Database table check failed: ${error.message}`, 'red');
    return false;
  }
}

async function testFileWatcherSetup() {
  logSection('7. Testing File Watcher Setup');
  
  try {
    // Get current settings
    const settings = await importSettingsService.getSettings();
    
    log('📋 Current watcher configuration:', 'blue');
    console.log(JSON.stringify(settings, null, 2));
    
    // Check if watch paths exist
    log('\n📁 Checking watch paths...', 'blue');
    
    // Check Sun Simulator paths
    if (settings.sunSimulators && Array.isArray(settings.sunSimulators)) {
      for (let index = 0; index < settings.sunSimulators.length; index++) {
        const sunSim = settings.sunSimulators[index];
        if (sunSim.enabled) {
          try {
            await fs.access(sunSim.watchPath);
            log(`   ✅ Sun Simulator ${index + 1} (${sunSim.machineIdentifier || 'Unnamed'}) path exists: ${sunSim.watchPath}`, 'green');
          } catch {
            log(`   ⚠️  Sun Simulator ${index + 1} (${sunSim.machineIdentifier || 'Unnamed'}) path does not exist: ${sunSim.watchPath}`, 'yellow');
            log('   💡 Create this directory or update settings in Admin panel', 'yellow');
          }
        } else {
          log(`   ℹ️  Sun Simulator ${index + 1} (${sunSim.machineIdentifier || 'Unnamed'}) watcher is disabled`, 'yellow');
        }
      }
    } else {
      log('   ℹ️  No Sun Simulator configurations found', 'yellow');
    }
    
    // Check EL Machine paths
    if (settings.elMachines && Array.isArray(settings.elMachines)) {
      for (let index = 0; index < settings.elMachines.length; index++) {
        const elMachine = settings.elMachines[index];
        if (elMachine.enabled) {
          if (elMachine.frontWatchPath) {
            try {
              await fs.access(elMachine.frontWatchPath);
              log(`   ✅ EL Machine ${index + 1} (${elMachine.machineIdentifier || 'Unnamed'}) front path exists: ${elMachine.frontWatchPath}`, 'green');
            } catch {
              log(`   ⚠️  EL Machine ${index + 1} (${elMachine.machineIdentifier || 'Unnamed'}) front path does not exist: ${elMachine.frontWatchPath}`, 'yellow');
            }
          }
          if (elMachine.backWatchPath) {
            try {
              await fs.access(elMachine.backWatchPath);
              log(`   ✅ EL Machine ${index + 1} (${elMachine.machineIdentifier || 'Unnamed'}) back path exists: ${elMachine.backWatchPath}`, 'green');
            } catch {
              log(`   ⚠️  EL Machine ${index + 1} (${elMachine.machineIdentifier || 'Unnamed'}) back path does not exist: ${elMachine.backWatchPath}`, 'yellow');
            }
          }
          if (!elMachine.frontWatchPath && !elMachine.backWatchPath) {
            log(`   ⚠️  EL Machine ${index + 1} (${elMachine.machineIdentifier || 'Unnamed'}) has no watch paths configured`, 'yellow');
          }
        } else {
          log(`   ℹ️  EL Machine ${index + 1} (${elMachine.machineIdentifier || 'Unnamed'}) watcher is disabled`, 'yellow');
        }
      }
    } else {
      log('   ℹ️  No EL Machine configurations found', 'yellow');
    }
    
    return true;
  } catch (error) {
    log(`❌ File watcher setup test failed: ${error.message}`, 'red');
    return false;
  }
}

async function runAllTests() {
  log('\n' + '🔍'.repeat(30), 'cyan');
  log('IMPORT WATCHER DEBUG SCRIPT', 'cyan');
  log('🔍'.repeat(30) + '\n', 'cyan');
  
  const results = {
    database: false,
    settings: false,
    watchService: false,
    sunSimImport: false,
    elImport: false,
    databaseTables: false,
    watcherSetup: false
  };
  
  try {
    results.database = await testDatabaseConnection();
    if (!results.database) {
      log('\n❌ Database connection failed. Cannot continue.', 'red');
      return;
    }
    
    results.settings = await testImportSettings();
    results.watchService = await testWatchService();
    results.sunSimImport = await testSunSimImport();
    results.elImport = await testELImport();
    results.databaseTables = await checkDatabaseTables();
    results.watcherSetup = await testFileWatcherSetup();
    
    // Summary
    logSection('Test Summary');
    const passed = Object.values(results).filter(r => r).length;
    const total = Object.keys(results).length;
    
    log(`\n✅ Passed: ${passed}/${total}`, passed === total ? 'green' : 'yellow');
    log(`❌ Failed: ${total - passed}/${total}`, total - passed > 0 ? 'red' : 'green');
    
    console.log('\nDetailed Results:');
    for (const [test, result] of Object.entries(results)) {
      log(`   ${result ? '✅' : '❌'} ${test}`, result ? 'green' : 'red');
    }
    
    log('\n💡 Next Steps:', 'cyan');
    log('   1. Configure watch paths in Admin → Settings → Machine Import Settings', 'blue');
    log('   2. Ensure watch directories exist and are accessible', 'blue');
    log('   3. Restart backend server to activate watchers', 'blue');
    log('   4. Drop test files into watch directories to verify', 'blue');
    
  } catch (error) {
    log(`\n❌ Fatal error: ${error.message}`, 'red');
    console.error(error);
  } finally {
    // Cleanup
    try {
      await databaseManager.close();
    } catch (error) {
      // Ignore cleanup errors
    }
  }
}

// Run if called directly
runAllTests().catch((error) => {
  console.error('Fatal error in debug script:', error);
  process.exit(1);
});

export { runAllTests };

