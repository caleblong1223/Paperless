#!/usr/bin/env node
/**
 * Test Script: Import Watcher Live Test
 * Tests the folder watcher in real-time by creating test files and monitoring the watcher
 */

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { databaseManager } from '../config/database.js';
import importSettingsService from '../services/importSettingsService.js';
import importWatchService from '../services/importWatchService.js';
import { PanelService } from '../services/panelService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Test directories (will be created in project root)
const TEST_BASE_DIR = path.join(process.cwd(), 'test-import-watcher');
const SUN_SIM_DIR = path.join(TEST_BASE_DIR, 'sunsim');
const EL_DIR = path.join(TEST_BASE_DIR, 'el');

// Color output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(title, 'cyan');
  console.log('='.repeat(60));
}

async function setupTestEnvironment() {
  logSection('1. Setting Up Test Environment');
  
  try {
    // Create test directories
    await fs.mkdir(SUN_SIM_DIR, { recursive: true });
    await fs.mkdir(EL_DIR, { recursive: true });
    log(`✅ Created test directories:`, 'green');
    log(`   Sun Simulator: ${SUN_SIM_DIR}`, 'blue');
    log(`   EL Images: ${EL_DIR}`, 'blue');
    
    // Initialize database
    await databaseManager.initialize();
    log('✅ Database connected', 'green');
    
    return true;
  } catch (error) {
    log(`❌ Failed to setup test environment: ${error.message}`, 'red');
    return false;
  }
}

async function configureWatcher() {
  logSection('2. Configuring Import Watcher');
  
  try {
    // Get or create a test panel first (needed for EL import)
    const panelService = new PanelService();
    let testBarcode = 'TEST-200WT-001';
    
    // Check if panel exists, if not create one
    const existingPanel = await panelService.findByBarcode(testBarcode);
    if (!existingPanel) {
      log(`⚠️  Test panel ${testBarcode} not found. Creating test panel...`, 'yellow');
      // We'll need an MO to create a panel - for now, just note it
      log(`   Note: You may need to create a test panel with barcode ${testBarcode}`, 'yellow');
      log(`   Or update the test script to use an existing barcode`, 'yellow');
    } else {
      log(`✅ Test panel found: ${testBarcode}`, 'green');
    }
    
    // Configure import settings
    const testSettings = {
      sunSimulator: {
        enabled: true,
        watchPath: SUN_SIM_DIR,
        filePattern: '*.csv',
        mappingTemplate: 'SUN_SIMULATOR',
        archiveSubfolder: 'archive'
      },
      el: {
        enabled: true,
        watchPath: EL_DIR,
        imagePattern: '*.jpg;*.jpeg;*.png',
        archiveSubfolder: 'archive'
      },
      pollingIntervalMs: 5000
    };
    
    log('📋 Updating import settings...', 'blue');
    await importSettingsService.updateSettings(testSettings, {
      userId: null // System update
    });
    log('✅ Import settings configured', 'green');
    log(`   Sun Simulator: ${SUN_SIM_DIR} (enabled)`, 'blue');
    log(`   EL Images: ${EL_DIR} (enabled)`, 'blue');
    
    return { testBarcode, settings: testSettings };
  } catch (error) {
    log(`❌ Failed to configure watcher: ${error.message}`, 'red');
    throw error;
  }
}

async function initializeWatcher() {
  logSection('3. Initializing Import Watcher');
  
  try {
    await importWatchService.initialize();
    const status = importWatchService.getStatus();
    
    log('✅ Watcher initialized', 'green');
    log('📊 Watcher Status:', 'blue');
    console.log(JSON.stringify(status, null, 2));
    
    return true;
  } catch (error) {
    log(`❌ Failed to initialize watcher: ${error.message}`, 'red');
    throw error;
  }
}

async function createTestFiles(testBarcode) {
  logSection('4. Creating Test Files');
  
  try {
    // Create Sun Simulator CSV
    const sunSimCsv = `Panel_ID,Panel_Type,Pmax_W,Vmp_V,Imp_A,Voc_V,Isc_A,Test_DateTime
${testBarcode},200WT,200.5,30.0,10.0,40.0,12.0,2026-01-21 12:00:00
TEST-220WT-002,220WT,220.3,32.0,11.0,42.0,13.0,2026-01-21 12:05:00`;
    
    const sunSimFile = path.join(SUN_SIM_DIR, `test-sunsim-${Date.now()}.csv`);
    await fs.writeFile(sunSimFile, sunSimCsv);
    log(`✅ Created Sun Simulator CSV: ${path.basename(sunSimFile)}`, 'green');
    
    // Create a dummy EL image (just a text file for testing - real images would be binary)
    // Note: The watcher checks file extensions, so we'll create a .jpg file
    const elImageFile = path.join(EL_DIR, `${testBarcode}_${Date.now()}.jpg`);
    const elImageContent = `This is a test EL image file for barcode ${testBarcode}\nCreated at ${new Date().toISOString()}`;
    await fs.writeFile(elImageFile, elImageContent);
    log(`✅ Created EL image file: ${path.basename(elImageFile)}`, 'green');
    
    return { sunSimFile, elImageFile };
  } catch (error) {
    log(`❌ Failed to create test files: ${error.message}`, 'red');
    throw error;
  }
}

async function waitAndCheckResults(testBarcode, files) {
  logSection('5. Monitoring Watcher (Waiting 10 seconds...)');
  
  log('⏳ Waiting for watcher to process files...', 'yellow');
  log('   (Watch the backend logs for processing messages)', 'yellow');
  
  // Wait for processing
  await new Promise(resolve => setTimeout(resolve, 10000));
  
  // Check if files were archived
  try {
    const sunSimArchiveDir = path.join(SUN_SIM_DIR, 'archive');
    const elArchiveDir = path.join(EL_DIR, 'archive');
    
    const sunSimArchived = await fs.readdir(sunSimArchiveDir).catch(() => []);
    const elArchived = await fs.readdir(elArchiveDir).catch(() => []);
    
    log('\n📊 Processing Results:', 'blue');
    
    if (sunSimArchived.length > 0) {
      log(`✅ Sun Simulator file archived: ${sunSimArchived[0]}`, 'green');
    } else {
      log(`⚠️  Sun Simulator file not yet archived (may still be processing)`, 'yellow');
    }
    
    if (elArchived.length > 0) {
      log(`✅ EL image file archived: ${elArchived[0]}`, 'green');
    } else {
      log(`⚠️  EL image file not yet archived (may still be processing)`, 'yellow');
    }
    
    // Check database for new records
    log('\n📊 Database Check:', 'blue');
    
    // Check sun_simulator_measurements
    const sunSimResult = await databaseManager.query(
      `SELECT COUNT(*) as count FROM sun_simulator_measurements WHERE barcode = $1`,
      [testBarcode]
    );
    const sunSimCount = parseInt(sunSimResult.rows[0].count);
    if (sunSimCount > 0) {
      log(`✅ Found ${sunSimCount} sun simulator measurement(s) for ${testBarcode}`, 'green');
    } else {
      log(`⚠️  No sun simulator measurements found yet (may still be processing)`, 'yellow');
    }
    
    // Check el_tests
    const elResult = await databaseManager.query(
      `SELECT COUNT(*) as count FROM el_tests WHERE barcode = $1`,
      [testBarcode]
    );
    const elCount = parseInt(elResult.rows[0].count);
    if (elCount > 0) {
      log(`✅ Found ${elCount} EL test(s) for ${testBarcode}`, 'green');
    } else {
      log(`⚠️  No EL tests found yet (may still be processing or panel not found)`, 'yellow');
    }
    
  } catch (error) {
    log(`⚠️  Error checking results: ${error.message}`, 'yellow');
  }
}

async function cleanup() {
  logSection('6. Cleanup');
  
  try {
    log('🧹 Cleaning up test files...', 'blue');
    
    // Remove test directories (optional - comment out if you want to keep them)
    // await fs.rm(TEST_BASE_DIR, { recursive: true, force: true });
    // log('✅ Test directories removed', 'green');
    
    log('ℹ️  Test directories kept for inspection:', 'yellow');
    log(`   ${TEST_BASE_DIR}`, 'blue');
    log('   (You can manually delete them later)', 'yellow');
    
    // Reset import settings to defaults (optional)
    log('\n📋 Resetting import settings to defaults...', 'blue');
    await importSettingsService.updateSettings({
      sunSimulator: { enabled: false, watchPath: '' },
      el: { enabled: false, watchPath: '' }
    });
    log('✅ Import settings reset', 'green');
    
  } catch (error) {
    log(`⚠️  Cleanup warning: ${error.message}`, 'yellow');
  }
}

async function runTest() {
  console.log('\n' + '🧪'.repeat(30));
  log('IMPORT WATCHER LIVE TEST', 'magenta');
  log('Testing folder watcher with real file operations', 'magenta');
  console.log('🧪'.repeat(30) + '\n');
  
  let testBarcode = null;
  let files = null;
  
  try {
    // Setup
    const setupOk = await setupTestEnvironment();
    if (!setupOk) {
      throw new Error('Test environment setup failed');
    }
    
    // Configure
    const config = await configureWatcher();
    testBarcode = config.testBarcode;
    
    // Initialize watcher
    await initializeWatcher();
    
    // Create test files
    files = await createTestFiles(testBarcode);
    
    log('\n' + '💡'.repeat(30), 'cyan');
    log('IMPORTANT: Watch your backend server logs!', 'cyan');
    log('You should see messages like:', 'cyan');
    log('  - "Detected new Sun Simulator file"', 'blue');
    log('  - "Sun Simulator file processed successfully"', 'blue');
    log('  - "Detected new EL image file"', 'blue');
    log('  - "EL image file archived"', 'blue');
    log('💡'.repeat(30) + '\n', 'cyan');
    
    // Wait and check
    await waitAndCheckResults(testBarcode, files);
    
    log('\n✅ Test completed!', 'green');
    log('📝 Next steps:', 'cyan');
    log('   1. Check backend logs for processing messages', 'blue');
    log('   2. Verify files were moved to archive folders', 'blue');
    log('   3. Check database for new records', 'blue');
    log('   4. Run cleanup to reset settings', 'blue');
    
  } catch (error) {
    log(`\n❌ Test failed: ${error.message}`, 'red');
    console.error(error);
  } finally {
    // Ask user if they want to cleanup
    log('\n❓ Cleanup? (This will reset import settings)', 'yellow');
    log('   Run: node backend/scripts/test-import-watcher.js cleanup', 'blue');
    
    // Cleanup on exit
    try {
      await cleanup();
    } catch (error) {
      // Ignore cleanup errors
    }
    
    try {
      await databaseManager.close();
    } catch (error) {
      // Ignore
    }
  }
}

// Handle cleanup command
if (process.argv[2] === 'cleanup') {
  (async () => {
    await databaseManager.initialize();
    await cleanup();
    await databaseManager.close();
    process.exit(0);
  })().catch(console.error);
} else {
  // Run test
  runTest().catch(console.error);
}


