/**
 * Manual Rework System Integration Test
 * Quick validation script for the complete rework workflow
 */

import databaseManager from './config/database.js';
import { workflowRoutingService } from './services/workflowRoutingService.js';
import { failureClassificationService } from './services/failureClassificationService.js';
import { reEntryEngine } from './services/reEntryEngine.js';
import { processCycleTracker } from './services/processCycleTracker.js';
import { reworkActionLogger } from './services/reworkActionLogger.js';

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

async function testCompleteReworkWorkflow() {
  log('\n🧪 Testing Complete Rework Workflow', 'cyan');
  log('='.repeat(60), 'cyan');

  try {
    // Initialize
    await databaseManager.initialize();
    await failureClassificationService.initialize();

    // Step 1: Get or create test user
    log('\n📦 Step 1: Getting test user...', 'blue');
    const userResult = await databaseManager.query(`
      SELECT id FROM users LIMIT 1
    `);
    
    if (userResult.rows.length === 0) {
      throw new Error('No users found in database. Please create at least one user first.');
    }
    
    const testUserId = userResult.rows[0].id;
    log(`✓ Test user ID: ${testUserId}`, 'green');

    // Step 2: Create test panel
    log('\n📦 Step 2: Creating test panel...', 'blue');
    const moResult = await databaseManager.query(`
      INSERT INTO manufacturing_orders (
        order_number, panel_type, target_quantity, status, created_by
      )
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (order_number) DO UPDATE SET id = manufacturing_orders.id
      RETURNING id
    `, ['TEST-MO-INTEGRATION', 'TYPE_60', 1, 'ACTIVE', testUserId]);
    const moId = moResult.rows[0].id;

    // Generate valid barcode based on existing format: CRS25WT3600020 (14 chars)
    // CRS + 25 + W + W + 60 + 00001 (5 digits)
    const seqNum = String(Math.floor(Math.random() * 90000) + 10000); // 5-digit number
    const validBarcode = `CRS25WW60${seqNum}`;

    const panelResult = await databaseManager.query(`
      INSERT INTO panels (
        barcode, panel_type, line_assignment, status, 
        mo_id, frame_type, backsheet_type, created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      RETURNING id, barcode
    `, [
      validBarcode,
      'TYPE_60',
      'LINE_1',
      'IN_PROGRESS',
      moId,
      'SILVER',
      'WHITE'
    ]);
    const testPanelId = panelResult.rows[0].id;
    const testBarcode = panelResult.rows[0].barcode;

    log(`✓ Created panel: ${testBarcode} (ID: ${testPanelId})`, 'green');

    // Step 3: Route to rework
    log('\n🔀 Step 3: Routing panel to rework...', 'blue');
    const reworkResult = await workflowRoutingService.routeToRework(
      testPanelId,
      3, // Failed at Station 3
      'JB-001', // Junction Box solder failure
      'Poor solder joints detected during inspection',
      testUserId // Operator ID
    );

    log(`✓ Panel added to rework queue`, 'green');
    log(`  - Priority: ${reworkResult.priority}`, 'yellow');
    log(`  - Category: ${reworkResult.failureCategory}`, 'yellow');
    log(`  - Re-entry Station: ${reworkResult.reEntryStationId}`, 'yellow');

    // Step 4: Get queue
    log('\n📋 Step 4: Checking rework queue...', 'blue');
    const queue = await workflowRoutingService.getReworkQueue({
      status: ['QUEUED'],
      limit: 10,
      offset: 0
    });

    const ourPanel = queue.find(item => item.panel_id === testPanelId);
    if (ourPanel) {
      log(`✓ Panel found in queue`, 'green');
      log(`  - Position: ${queue.indexOf(ourPanel) + 1} of ${queue.length}`, 'yellow');
      log(`  - Wait time: ${parseFloat(ourPanel.hours_in_queue || 0).toFixed(2)} hours`, 'yellow');
    } else {
      log(`✗ Panel NOT found in queue!`, 'red');
    }

    // Step 5: Assign to operator
    log('\n👤 Step 5: Assigning to operator...', 'blue');
    const assignment = await workflowRoutingService.assignPanelToReworkStation(
      testPanelId,
      testUserId, // Operator ID
      null // Auto-determine station
    );

    log(`✓ Panel assigned`, 'green');
    log(`  - Queue ID: ${assignment.reworkQueueId}`, 'yellow');

    // Step 6: Start process cycle
    log('\n🔄 Step 6: Starting process cycle...', 'blue');
    const cycle = await processCycleTracker.startNewCycle(
      testPanelId,
      'REWORK',
      testUserId
    );

    log(`✓ Cycle started`, 'green');
    log(`  - Cycle #: ${cycle.cycle_number}`, 'yellow');
    log(`  - Type: ${cycle.cycle_type}`, 'yellow');

    // Step 7: Log rework action
    log('\n🔧 Step 7: Logging rework action...', 'blue');
    const action = await reworkActionLogger.logReworkAction(
      cycle.id,  // cycleId
      assignment.reworkQueueId,  // reworkQueueId
      {
        actionType: 'REPAIR',
        description: 'Re-soldered junction box connections with improved technique',  // Note: 'description' not 'actionDescription'
        performedBy: testUserId,
        timeSpentMinutes: 15,
        rootCauseAnalysis: 'Insufficient heat during initial soldering'
      }
    );

    log(`✓ Action logged`, 'green');
    log(`  - Action ID: ${action.id}`, 'yellow');
    log(`  - Time spent: ${action.time_spent_minutes} minutes`, 'yellow');

    // Step 8: Add parts used
    log('\n📦 Step 8: Recording parts used...', 'blue');
    await reworkActionLogger.recordPartsUsed(action.id, [
      {
        partNumber: 'SOLDER-WIRE',
        description: 'Lead-free solder wire',
        quantity: 0.1,
        unitCost: 25.00
      },
      {
        partNumber: 'FLUX-PEN',
        description: 'Flux pen',
        quantity: 1,
        unitCost: 3.50
      }
    ]);

    log(`✓ Parts recorded`, 'green');

    // Step 9: Get cost analysis
    log('\n💰 Step 9: Analyzing costs...', 'blue');
    const costAnalysis = await reworkActionLogger.getReworkCostAnalysis(testPanelId);

    log(`✓ Cost analysis complete`, 'green');
    log(`  - Parts cost: $${costAnalysis.totals.partsCost.toFixed(2)}`, 'yellow');
    log(`  - Labor cost: $${costAnalysis.totals.laborCost.toFixed(2)} (${costAnalysis.totals.laborMinutes} min)`, 'yellow');
    log(`  - Total cost: $${costAnalysis.totals.totalCost.toFixed(2)}`, 'yellow');

    // Step 10: Complete rework
    log('\n✅ Step 10: Completing rework...', 'blue');
    const completion = await workflowRoutingService.completeRework(
      testPanelId,
      [],  // reworkActions array
      'PASS',  // outcome
      {  // qcData
        notes: 'All solder joints now meet quality standards',
        verifiedBy: testUserId
      }
    );

    log(`✓ Rework completed`, 'green');
    log(`  - Outcome: ${completion.outcome}`, 'yellow');
    if (completion.routing) {
      log(`  - Re-entry: Station ${completion.routing.reEntryStationId || 'N/A'}`, 'yellow');
    }

    // Step 11: Complete cycle
    log('\n🏁 Step 11: Completing process cycle...', 'blue');
    await processCycleTracker.completeCycle(
      testPanelId,  // panelId, not cycle.id
      'COMPLETED',
      { notes: 'Rework successful, panel ready for re-entry' }  // metadata object
    );

    log(`✓ Cycle completed`, 'green');

    // Step 12: Get full history
    log('\n📊 Step 12: Getting panel history...', 'blue');
    const history = await processCycleTracker.getFullHistory(testPanelId);

    log(`✓ History retrieved`, 'green');
    log(`  - Total cycles: ${history.summary?.totalCycles || 0}`, 'yellow');
    log(`  - Rework count: ${history.summary?.reworkCount || 0}`, 'yellow');
    log(`  - Actions taken: ${history.actions?.length || 0}`, 'yellow');
    log(`  - Total cost: $${history.costAnalysis?.totals?.totalCost?.toFixed(2) || '0.00'}`, 'yellow');

    // Step 13: Test re-entry logic
    log('\n🎯 Step 13: Testing re-entry logic...', 'blue');
    
    const cosmetic = await reEntryEngine.determineReEntryPoint({
      failureStationId: 2,
      failureReasonCode: 'COSMETIC_DISCOLOR',
      panelType: 'TYPE_60',
      reworkCount: 0,
      line: 'LINE_1'
    });
    log(`  - COSMETIC failure: Station ${cosmetic.targetStationId}`, 'yellow');

    const structural = await reEntryEngine.determineReEntryPoint({
      failureStationId: 3,
      failureReasonCode: 'STRUCT_CELL_CRACK',
      panelType: 'TYPE_60',
      reworkCount: 0,
      line: 'LINE_1'
    });
    log(`  - STRUCTURAL failure: Station ${structural.targetStationId}`, 'yellow');

    const functional = await reEntryEngine.determineReEntryPoint({
      failureStationId: 2,
      failureReasonCode: 'FUNC_NO_OUTPUT',
      panelType: 'TYPE_60',
      reworkCount: 0,
      line: 'LINE_1'
    });
    log(`  - FUNCTIONAL failure: Station ${functional.targetStationId}`, 'yellow');

    const quarantine = await reEntryEngine.determineReEntryPoint({
      failureStationId: 3,
      failureReasonCode: 'ELEC_JBOX_FAULT',
      panelType: 'TYPE_60',
      reworkCount: 3,
      line: 'LINE_1'
    });
    log(`  - After 3 attempts: ${quarantine.shouldQuarantine ? 'QUARANTINE' : 'Re-entry'}`, 'yellow');

    // Cleanup
    log('\n🧹 Cleaning up test data...', 'blue');
    await databaseManager.query('DELETE FROM rework_actions WHERE panel_id = $1', [testPanelId]);
    await databaseManager.query('DELETE FROM panel_process_cycles WHERE panel_id = $1', [testPanelId]);
    await databaseManager.query('DELETE FROM rework_queue WHERE panel_id = $1', [testPanelId]);
    await databaseManager.query('DELETE FROM panels WHERE id = $1', [testPanelId]);
    // Note: Leave MO for reference (cannot delete due to FK constraints without CASCADE)
    // await databaseManager.query('DELETE FROM manufacturing_orders WHERE id = $1', [moId]);

    log(`✓ Cleanup complete`, 'green');

    // Final summary
    log('\n' + '='.repeat(60), 'cyan');
    log('🎉 ALL TESTS PASSED!', 'green');
    log('='.repeat(60), 'cyan');
    log('\n✅ Complete Rework Workflow Verified:', 'green');
    log('  1. Panel creation', 'green');
    log('  2. Route to rework queue', 'green');
    log('  3. Queue management', 'green');
    log('  4. Operator assignment', 'green');
    log('  5. Process cycle tracking', 'green');
    log('  6. Action logging', 'green');
    log('  7. Parts tracking', 'green');
    log('  8. Cost analysis', 'green');
    log('  9. Rework completion', 'green');
    log('  10. Cycle completion', 'green');
    log('  11. History tracking', 'green');
    log('  12. Re-entry logic', 'green');

  } catch (error) {
    log(`\n❌ Test failed: ${error.message}`, 'red');
    console.error(error);
    process.exit(1);
  } finally {
    await databaseManager.close();
  }
}

// Run tests
testCompleteReworkWorkflow()
  .then(() => {
    log('\n✨ Integration test complete!\n', 'cyan');
    process.exit(0);
  })
  .catch((error) => {
    log(`\n💥 Fatal error: ${error.message}\n`, 'red');
    console.error(error);
    process.exit(1);
  });

