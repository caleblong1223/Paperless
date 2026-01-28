/**
 * Debug Script: Manufacturing Order Validation for Pallets
 * Tests that panels from different MOs cannot be added to the same pallet
 */

import db from './config/database.js';
import palletGenerationService from './services/palletGenerationService.js';

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

async function testMOValidation() {
  log('\n🧪 Testing Manufacturing Order Validation for Pallets', 'cyan');
  log('='.repeat(70), 'cyan');

  let testUserId = null;
  let mo1Id = null;
  let mo2Id = null;
  let pallet1Id = null;
  let panel1Id = null; // Panel from MO1
  let panel2Id = null; // Panel from MO2
  let cleanupIds = {
    users: [],
    mos: [],
    pallets: [],
    panels: []
  };

  try {
    // Initialize database connection
    log('\n📦 Step 1: Initializing database connection...', 'blue');
    await db.initialize();
    log('✓ Database connected', 'green');

    // Step 2: Get or create test user
    log('\n📦 Step 2: Setting up test user...', 'blue');
    const userResult = await db.query(`
      SELECT id FROM users LIMIT 1
    `);

    if (userResult.rows.length === 0) {
      log('⚠ No users found, creating test user...', 'yellow');
      const newUserResult = await db.query(`
        INSERT INTO users (username, email, password_hash, role, created_at, updated_at)
        VALUES ('test_mo_validation', 'test_mo_validation@test.com', 'hash', 'INSPECTOR', NOW(), NOW())
        RETURNING id
      `);
      testUserId = newUserResult.rows[0].id;
      cleanupIds.users.push(testUserId);
      log(`✓ Created test user: ${testUserId}`, 'green');
    } else {
      testUserId = userResult.rows[0].id;
      log(`✓ Using existing user: ${testUserId}`, 'green');
    }

    // Step 3: Create two manufacturing orders
    log('\n📦 Step 3: Creating test manufacturing orders...', 'blue');
    
    // Generate unique order numbers using timestamp
    const timestamp = Date.now();
    const mo1OrderNumber = `MO-VALIDATION-${timestamp}-001`;
    const mo2OrderNumber = `MO-VALIDATION-${timestamp}-002`;
    
    // Create MO1
    const mo1Result = await db.query(`
      INSERT INTO manufacturing_orders (
        order_number, panel_type, target_quantity, status, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      RETURNING id, order_number
    `, [mo1OrderNumber, 'TYPE_60', 100, 'ACTIVE', testUserId]);
    mo1Id = mo1Result.rows[0].id;
    cleanupIds.mos.push(mo1Id);
    log(`✓ Created MO1: ${mo1Result.rows[0].order_number} (ID: ${mo1Id})`, 'green');

    // Create MO2
    const mo2Result = await db.query(`
      INSERT INTO manufacturing_orders (
        order_number, panel_type, target_quantity, status, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      RETURNING id, order_number
    `, [mo2OrderNumber, 'TYPE_60', 100, 'ACTIVE', testUserId]);
    mo2Id = mo2Result.rows[0].id;
    cleanupIds.mos.push(mo2Id);
    log(`✓ Created MO2: ${mo2Result.rows[0].order_number} (ID: ${mo2Id})`, 'green');

    // Step 4: Create test pallet for MO1
    log('\n📦 Step 4: Creating test pallet for MO1...', 'blue');
    const palletNumber = `PLTVALIDATION${timestamp}001`;
    const palletResult = await db.query(`
      INSERT INTO pallets (
        pallet_number, mo_id, max_capacity, current_panel_count, status, 
        panel_type, line_assignment, created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
      RETURNING id, pallet_number, mo_id
    `, [
      palletNumber,
      mo1Id,
      25,
      0,
      'OPEN',
      'TYPE_60',
      'LINE_1',
      testUserId
    ]);
    pallet1Id = palletResult.rows[0].id;
    cleanupIds.pallets.push(pallet1Id);
    log(`✓ Created pallet: ${palletResult.rows[0].pallet_number} (ID: ${pallet1Id}, MO: ${palletResult.rows[0].mo_id})`, 'green');

    // Step 5: Get station ID for LINE_1 Station 4
    log('\n📦 Step 5: Getting Station 4 ID for LINE_1...', 'blue');
    const stationResult = await db.query(`
      SELECT id FROM stations WHERE station_number = 4 AND line = 'LINE_1' LIMIT 1
    `);
    if (stationResult.rows.length === 0) {
      throw new Error('Station 4 for LINE_1 not found in database');
    }
    const station4Id = stationResult.rows[0].id;
    log(`✓ Found Station 4 ID: ${station4Id}`, 'green');

    // Step 6: Create completed panel from MO1
    log('\n📦 Step 6: Creating completed panel from MO1...', 'blue');
    const seqNum1 = String(Math.floor(Math.random() * 90000) + 10000);
    const barcode1 = `CRS25WW60${seqNum1}`;
    
    const panel1Result = await db.query(`
      INSERT INTO panels (
        barcode, panel_type, frame_type, backsheet_type, line_assignment,
        status, mo_id, wattage_pmax, vmp, imp, 
        current_station_id, station_1_completed_at, station_2_completed_at, 
        station_3_completed_at, station_4_completed_at,
        created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 
              NOW() - INTERVAL '4 hours', NOW() - INTERVAL '3 hours',
              NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour',
              $12, NOW(), NOW())
      RETURNING id, barcode, mo_id, status
    `, [
      barcode1,
      'TYPE_60',
      'SILVER',
      'WHITE',
      'LINE_1',
      'COMPLETED',
      mo1Id,
      300.5,
      40.2,
      7.5,
      station4Id,
      testUserId
    ]);
    panel1Id = panel1Result.rows[0].id;
    cleanupIds.panels.push(panel1Id);
    log(`✓ Created panel 1: ${barcode1} (ID: ${panel1Id}, MO: ${panel1Result.rows[0].mo_id}, Status: ${panel1Result.rows[0].status})`, 'green');

    // Step 7: Create completed panel from MO2
    log('\n📦 Step 7: Creating completed panel from MO2...', 'blue');
    const seqNum2 = String(Math.floor(Math.random() * 90000) + 10000);
    const barcode2 = `CRS25WW60${seqNum2}`;
    
    const panel2Result = await db.query(`
      INSERT INTO panels (
        barcode, panel_type, frame_type, backsheet_type, line_assignment,
        status, mo_id, wattage_pmax, vmp, imp,
        current_station_id, station_1_completed_at, station_2_completed_at,
        station_3_completed_at, station_4_completed_at,
        created_by, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
              NOW() - INTERVAL '4 hours', NOW() - INTERVAL '3 hours',
              NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour',
              $12, NOW(), NOW())
      RETURNING id, barcode, mo_id, status
    `, [
      barcode2,
      'TYPE_60',
      'SILVER',
      'WHITE',
      'LINE_1',
      'COMPLETED',
      mo2Id,
      300.5,
      40.2,
      7.5,
      station4Id,
      testUserId
    ]);
    panel2Id = panel2Result.rows[0].id;
    cleanupIds.panels.push(panel2Id);
    log(`✓ Created panel 2: ${barcode2} (ID: ${panel2Id}, MO: ${panel2Result.rows[0].mo_id}, Status: ${panel2Result.rows[0].status})`, 'green');

    // Step 8: Test 1 - Add panel from MO1 to pallet (should succeed)
    log('\n📦 Step 7: Test 1 - Adding panel from MO1 to pallet (should succeed)...', 'blue');
    try {
      const result1 = await palletGenerationService.addPanelToPallet({
        palletId: pallet1Id,
        panelId: panel1Id,
        addedBy: testUserId,
        finalGrade: 'A'
      });
      log(`✓ SUCCESS: Panel ${barcode1} added to pallet (Position: ${result1.position})`, 'green');
    } catch (error) {
      log(`✗ FAILED: ${error.message}`, 'red');
      log(`  Error code: ${error.code}`, 'red');
      throw new Error(`Test 1 failed unexpectedly: ${error.message}`);
    }

    // Step 9: Test 2 - Add panel from MO2 to pallet (should fail)
    log('\n📦 Step 8: Test 2 - Adding panel from MO2 to pallet (should fail)...', 'blue');
    let test2Passed = false;
    try {
      await palletGenerationService.addPanelToPallet({
        palletId: pallet1Id,
        panelId: panel2Id,
        addedBy: testUserId,
        finalGrade: 'A'
      });
      log(`✗ FAILED: Panel ${barcode2} was incorrectly added to pallet`, 'red');
      throw new Error('Test 2 failed: Panel from different MO was added to pallet');
    } catch (error) {
      if (error.code === 'MO_MISMATCH') {
        log(`✓ SUCCESS: Validation correctly rejected panel from different MO`, 'green');
        log(`  Error message: ${error.message}`, 'yellow');
        test2Passed = true;
      } else {
        log(`✗ FAILED: Wrong error type. Expected MO_MISMATCH, got: ${error.code}`, 'red');
        log(`  Error message: ${error.message}`, 'red');
        throw new Error(`Test 2 failed with unexpected error: ${error.message}`);
      }
    }

    // Summary
    log('\n' + '='.repeat(70), 'cyan');
    log('📊 Test Summary', 'cyan');
    log('='.repeat(70), 'cyan');
    log('✓ Test 1: Adding panel from same MO - PASSED', 'green');
    if (test2Passed) {
      log('✓ Test 2: Rejecting panel from different MO - PASSED', 'green');
    } else {
      log('✗ Test 2: Rejecting panel from different MO - FAILED', 'red');
    }
    log('\n✅ All MO validation tests passed!', 'green');

  } catch (error) {
    log('\n' + '='.repeat(70), 'red');
    log('❌ Test Failed', 'red');
    log('='.repeat(70), 'red');
    log(`Error: ${error.message}`, 'red');
    if (error.stack) {
      log(`Stack: ${error.stack}`, 'red');
    }
    throw error;
  } finally {
    // Cleanup test data
    log('\n🧹 Cleaning up test data...', 'blue');
    try {
      // Remove pallet_panels
      if (pallet1Id && panel1Id) {
        await db.query(`DELETE FROM pallet_panels WHERE pallet_id = $1 AND panel_id = $2`, [pallet1Id, panel1Id]);
      }

      // Remove panels
      for (const panelId of cleanupIds.panels) {
        await db.query(`DELETE FROM panels WHERE id = $1`, [panelId]);
      }

      // Remove pallets
      for (const palletId of cleanupIds.pallets) {
        await db.query(`DELETE FROM pallets WHERE id = $1`, [palletId]);
      }

      // Remove manufacturing orders
      for (const moId of cleanupIds.mos) {
        await db.query(`DELETE FROM manufacturing_orders WHERE id = $1`, [moId]);
      }

      // Remove test user (only if we created it)
      for (const userId of cleanupIds.users) {
        await db.query(`DELETE FROM users WHERE id = $1`, [userId]);
      }

      log('✓ Cleanup completed', 'green');
    } catch (cleanupError) {
      log(`⚠ Cleanup error (non-fatal): ${cleanupError.message}`, 'yellow');
    }

    // Close database connection
    if (db && db.close) {
      await db.close();
      log('✓ Database connection closed', 'green');
    }
  }
}

// Run the test
testMOValidation()
  .then(() => {
    log('\n🎉 All tests completed successfully!', 'green');
    process.exit(0);
  })
  .catch((error) => {
    log('\n💥 Test suite failed!', 'red');
    console.error(error);
    process.exit(1);
  });

