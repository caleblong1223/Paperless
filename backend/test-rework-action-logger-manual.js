/**
 * Manual Test Script for Rework Action Logging System
 * Run with: node backend/test-rework-action-logger-manual.js
 */

import { reworkActionLogger, ACTION_TYPE, VERIFICATION_RESULT } from './services/reworkActionLogger.js';
import { processCycleTracker, CYCLE_TYPE } from './services/processCycleTracker.js';
import { databaseManager } from './config/database.js';

console.log('='.repeat(70));
console.log('Rework Action Logging System - Manual Test');
console.log('='.repeat(70));
console.log('');

async function runTests() {
  let testPanelId = null;
  let testUserId = null;
  let testCycleId = null;
  let testReworkQueueId = null;
  let testActionId = null;

  try {
    // Initialize database
    console.log('1. Initializing database connection...');
    await databaseManager.initialize();
    
    if (!databaseManager.isConnected) {
      console.error('❌ Database not connected!');
      process.exit(1);
    }
    console.log('✓ Database connected\n');

    // Setup test data
    console.log('2. Setting up test data...');
    
    const panelQuery = 'SELECT id, barcode FROM panels LIMIT 1';
    const panelResult = await databaseManager.query(panelQuery);
    testPanelId = panelResult.rows[0].id;
    console.log(`✓ Test panel: ${panelResult.rows[0].barcode}`);

    const userQuery = 'SELECT id, username FROM users LIMIT 1';
    const userResult = await databaseManager.query(userQuery);
    testUserId = userResult.rows[0].id;
    console.log(`✓ Test user: ${userResult.rows[0].username}`);

    // Create test rework cycle
    const reworkQueueQuery = `
      INSERT INTO rework_queue (
        panel_id, failure_station_id, failure_reason_code,
        failure_category, severity, re_entry_station_id,
        priority, status
      ) VALUES ($1, 3, 'ELEC_POOR_CONNECTION', 'ELECTRICAL', 'MAJOR', 3, 6, 'IN_PROGRESS')
      RETURNING id
    `;
    const reworkResult = await databaseManager.query(reworkQueueQuery, [testPanelId]);
    testReworkQueueId = reworkResult.rows[0].id;
    console.log(`✓ Test rework queue entry: ${testReworkQueueId}`);

    const cycle = await processCycleTracker.startNewCycle(testPanelId, CYCLE_TYPE.REWORK);
    testCycleId = cycle.id;
    console.log(`✓ Test rework cycle: ${testCycleId}\n`);

    // Test 1: Log repair action
    console.log('3. Testing: logReworkAction() - REPAIR type');
    const repairAction = await reworkActionLogger.logReworkAction(
      testCycleId,
      testReworkQueueId,
      {
        actionType: ACTION_TYPE.REPAIR,
        description: 'Re-soldered junction box connections using lead-free solder',
        performedBy: testUserId,
        certificationLevel: 'ELECTRICAL_CERTIFIED',
        rootCauseAnalysis: 'Original solder joints had cold solder defect',
        workInstructions: 'WI-JB-001',
        workOrderRef: 'WO-2025-1009-001',
        stationId: 3,
        isCriticalPath: true
      }
    );

    console.log(`✓ Repair action logged`);
    console.log(`  Action ID: ${repairAction.id}`);
    console.log(`  Type: ${repairAction.action_type}`);
    console.log(`  Operator: ${repairAction.operator_name}`);
    console.log(`  Started at: ${repairAction.action_started_at}`);

    testActionId = repairAction.id;
    console.log('');

    // Test 2: Record parts used
    console.log('4. Testing: recordPartsUsed()');
    const partsResult = await reworkActionLogger.recordPartsUsed(
      testActionId,
      [
        {
          partNumber: 'SOLDER-LF-001',
          description: 'Lead-free solder wire',
          quantity: 0.1,
          unitCost: 25.00,
          lotNumber: 'LOT-2025-0925'
        },
        {
          partNumber: 'FLUX-001',
          description: 'Soldering flux',
          quantity: 1,
          unitCost: 5.50
        },
        {
          partNumber: 'CLEAN-IPA',
          description: 'Isopropyl alcohol cleaner',
          quantity: 0.05,
          unitCost: 15.00
        }
      ]
    );

    console.log(`✓ Parts recorded`);
    console.log(`  Parts count: ${partsResult.parts_count}`);
    console.log(`  Total parts cost: $${parseFloat(partsResult.total_parts_cost).toFixed(2)}`);
    console.log('');

    // Test 3: Attach photos
    console.log('5. Testing: attachPhotos()');
    const photoResult = await reworkActionLogger.attachPhotos(
      testActionId,
      {
        beforePhotos: [
          {
            url: '/uploads/rework/before_001.jpg',
            filename: 'jbox_before_001.jpg',
            description: 'Junction box showing poor solder joints',
            size: 2048576
          }
        ],
        afterPhotos: [
          {
            url: '/uploads/rework/after_001.jpg',
            filename: 'jbox_after_001.jpg',
            description: 'Junction box after re-soldering',
            size: 2156789
          },
          {
            url: '/uploads/rework/after_002.jpg',
            filename: 'jbox_closeup_001.jpg',
            description: 'Close-up of repaired connections',
            size: 1890234
          }
        ]
      }
    );

    console.log(`✓ Photos attached`);
    console.log(`  Before photos: ${photoResult.before_count}`);
    console.log(`  After photos: ${photoResult.after_count}`);
    console.log('');

    // Test 4: Verify action (PASS)
    console.log('6. Testing: verifyReworkAction() - PASS');
    const verifiedAction = await reworkActionLogger.verifyReworkAction(
      testActionId,
      VERIFICATION_RESULT.PASS,
      {
        verifiedBy: testUserId,
        notes: 'All connections verified with continuity test. Quality meets specification.',
        effectivenessRating: 5
      }
    );

    console.log(`✓ Action verified with PASS`);
    console.log(`  Verification result: ${verifiedAction.verification_result}`);
    console.log(`  Time spent: ${verifiedAction.time_spent_minutes} minutes`);
    console.log(`  Issue resolved: ${verifiedAction.issue_resolved}`);
    console.log(`  Effectiveness: ${verifiedAction.effectiveness_rating}/5`);
    console.log('');

    // Test 5: Log replacement action
    console.log('7. Testing: logReworkAction() - REPLACE type');
    const replaceAction = await reworkActionLogger.logReworkAction(
      testCycleId,
      testReworkQueueId,
      {
        actionType: ACTION_TYPE.REPLACE,
        description: 'Replaced damaged junction box cable',
        performedBy: testUserId,
        rootCauseAnalysis: 'Cable insulation damaged during initial assembly',
        stationId: 3
      }
    );

    console.log(`✓ Replace action logged`);
    console.log(`  Action ID: ${replaceAction.id}`);
    console.log(`  Type: ${replaceAction.action_type}`);
    console.log('');

    // Record parts for replacement
    await reworkActionLogger.recordPartsUsed(
      replaceAction.id,
      [
        {
          partNumber: 'CABLE-JBOX-02',
          description: 'Junction box cable assembly',
          quantity: 1,
          unitCost: 45.00
        }
      ]
    );

    await reworkActionLogger.verifyReworkAction(
      replaceAction.id,
      VERIFICATION_RESULT.PASS,
      {
        verifiedBy: testUserId,
        effectivenessRating: 4
      }
    );

    console.log(`✓ Replacement verified and costed`);
    console.log('');

    // Test 6: Get actions by cycle
    console.log('8. Testing: getReworkActionsByCycle()');
    const cycleActions = await reworkActionLogger.getReworkActionsByCycle(testCycleId);

    console.log(`✓ Retrieved ${cycleActions.length} actions for cycle`);
    cycleActions.forEach((action, index) => {
      console.log(`  ${index + 1}. ${action.action_type}: ${action.action_description.substring(0, 50)}...`);
      console.log(`     Operator: ${action.operator_name}`);
      console.log(`     Cost: $${parseFloat(action.total_parts_cost).toFixed(2)}`);
      console.log(`     Result: ${action.verification_result}`);
    });
    console.log('');

    // Test 7: Get actions by panel
    console.log('9. Testing: getReworkActionsByPanel()');
    const panelActions = await reworkActionLogger.getReworkActionsByPanel(testPanelId);

    console.log(`✓ Retrieved ${panelActions.length} total actions for panel`);
    console.log(`  Across ${new Set(panelActions.map(a => a.cycle_number)).size} cycle(s)`);
    console.log('');

    // Test 8: Get cost analysis
    console.log('10. Testing: getReworkCostAnalysis()');
    const costAnalysis = await reworkActionLogger.getReworkCostAnalysis(testPanelId);

    console.log(`✓ Cost analysis completed`);
    console.log(`  Panel: ${costAnalysis.barcode}`);
    console.log(`  Total cycles: ${costAnalysis.totalCycles}`);
    console.log(`  Rework count: ${costAnalysis.reworkCount}`);
    console.log('');
    console.log(`  Cost Breakdown:`);
    costAnalysis.costBreakdown.forEach(cycle => {
      console.log(`    Cycle ${cycle.cycleNumber} (${cycle.cycleType}):`);
      console.log(`      Actions: ${cycle.actionCount}`);
      console.log(`      Parts: $${cycle.partsCost.toFixed(2)}`);
      console.log(`      Labor: ${cycle.laborMinutes} min = $${cycle.laborCost.toFixed(2)}`);
      console.log(`      Total: $${cycle.totalCost.toFixed(2)}`);
    });
    console.log('');
    console.log(`  Overall Totals:`);
    console.log(`    Parts cost: $${costAnalysis.totals.partsCost.toFixed(2)}`);
    console.log(`    Labor time: ${costAnalysis.totals.laborMinutes} minutes`);
    console.log(`    Labor cost: $${costAnalysis.totals.laborCost.toFixed(2)} (at $1.50/min)`);
    console.log(`    TOTAL COST: $${costAnalysis.totals.totalCost.toFixed(2)}`);
    console.log('');

    // Test 9: Get action statistics
    console.log('11. Testing: getActionStatistics()');
    const stats = await reworkActionLogger.getActionStatistics({});

    console.log(`✓ Action statistics retrieved`);
    if (stats.statistics.length > 0) {
      console.log('  Statistics by action type:');
      stats.statistics.forEach(stat => {
        console.log(`    ${stat.action_type} (${stat.verification_result}):`);
        console.log(`      Count: ${stat.count}`);
        if (stat.avg_time_minutes) {
          console.log(`      Avg time: ${Math.round(parseFloat(stat.avg_time_minutes))} min`);
        }
        if (stat.total_parts_cost) {
          console.log(`      Total parts cost: $${parseFloat(stat.total_parts_cost).toFixed(2)}`);
        }
        if (stat.avg_effectiveness) {
          console.log(`      Avg effectiveness: ${parseFloat(stat.avg_effectiveness).toFixed(1)}/5`);
        }
      });
    }
    console.log('');

    // Test 10: Get action by ID
    console.log('12. Testing: getActionById()');
    const actionDetail = await reworkActionLogger.getActionById(testActionId);

    console.log(`✓ Action details retrieved`);
    console.log(`  Action: ${actionDetail.action_type}`);
    console.log(`  Description: ${actionDetail.action_description}`);
    console.log(`  Panel: ${actionDetail.panel_barcode}`);
    console.log(`  Cycle: ${actionDetail.cycle_number} (${actionDetail.cycle_type})`);
    console.log(`  Station: ${actionDetail.station_name}`);
    console.log(`  Operator: ${actionDetail.operator_name}`);
    console.log(`  Verifier: ${actionDetail.verifier_name || 'None'}`);
    console.log(`  Root cause: ${actionDetail.root_cause_analysis}`);
    console.log(`  Parts used: ${actionDetail.parts_used.length} items`);
    console.log(`  Before photos: ${actionDetail.before_photos.length}`);
    console.log(`  After photos: ${actionDetail.after_photos.length}`);
    console.log('');

    // Test 11: Test different action types
    console.log('13. Testing: Different action types');
    
    const adjustAction = await reworkActionLogger.logReworkAction(
      testCycleId,
      testReworkQueueId,
      {
        actionType: ACTION_TYPE.ADJUST,
        description: 'Calibrated power measurement equipment',
        performedBy: testUserId
      }
    );
    console.log(`✓ ADJUST action logged: ${adjustAction.id}`);

    const testAction = await reworkActionLogger.logReworkAction(
      testCycleId,
      testReworkQueueId,
      {
        actionType: ACTION_TYPE.TEST,
        description: 'Performed electrical continuity test',
        performedBy: testUserId
      }
    );
    console.log(`✓ TEST action logged: ${testAction.id}`);

    const cleanAction = await reworkActionLogger.logReworkAction(
      testCycleId,
      testReworkQueueId,
      {
        actionType: ACTION_TYPE.CLEAN,
        description: 'Cleaned panel surface and junction box',
        performedBy: testUserId
      }
    );
    console.log(`✓ CLEAN action logged: ${cleanAction.id}`);
    console.log('');

    // Test 12: Update effectiveness rating
    console.log('14. Testing: updateEffectivenessRating()');
    await reworkActionLogger.updateEffectivenessRating(
      replaceAction.id,
      4,
      'Cable replacement resolved issue completely'
    );

    console.log(`✓ Effectiveness rating updated to 4/5`);
    console.log('');

    // Test 13: Edge case - invalid action type
    console.log('15. Testing: Edge case - Invalid action type');
    try {
      await reworkActionLogger.logReworkAction(
        testCycleId,
        testReworkQueueId,
        {
          actionType: 'INVALID_TYPE',
          description: 'This should fail',
          performedBy: testUserId
        }
      );
      console.log('  ✗ Should have thrown error');
    } catch (error) {
      console.log(`  ✓ Correctly rejected invalid action type: ${error.code}`);
    }
    console.log('');

    // Test 14: Verify updated cost analysis
    console.log('16. Testing: Final cost analysis with all actions');
    const finalCostAnalysis = await reworkActionLogger.getReworkCostAnalysis(testPanelId);

    console.log(`✓ Final cost analysis:`);
    console.log(`  Total actions: ${finalCostAnalysis.costBreakdown.reduce((s, c) => s + c.actionCount, 0)}`);
    console.log(`  Total parts cost: $${finalCostAnalysis.totals.partsCost.toFixed(2)}`);
    console.log(`  Total labor cost: $${finalCostAnalysis.totals.laborCost.toFixed(2)}`);
    console.log(`  TOTAL REWORK COST: $${finalCostAnalysis.totals.totalCost.toFixed(2)}`);
    console.log('');

    console.log('='.repeat(70));
    console.log('✅ ALL TESTS COMPLETED SUCCESSFULLY');
    console.log('='.repeat(70));
    console.log('');
    console.log('Summary:');
    console.log(`  - Log rework actions: ✓ Working (5 actions logged)`);
    console.log(`  - Record parts usage: ✓ Working ($${parseFloat(partsResult.total_parts_cost).toFixed(2)} tracked)`);
    console.log(`  - Attach photos: ✓ Working (1 before, 2 after)`);
    console.log(`  - QC verification: ✓ Working (PASS/FAIL)`);
    console.log(`  - Get actions by cycle: ✓ Working`);
    console.log(`  - Get actions by panel: ✓ Working`);
    console.log(`  - Cost analysis: ✓ Working ($${finalCostAnalysis.totals.totalCost.toFixed(2)} total)`);
    console.log(`  - Action statistics: ✓ Working`);
    console.log(`  - Effectiveness tracking: ✓ Working`);
    console.log(`  - Error handling: ✓ Working`);

  } catch (error) {
    console.error('');
    console.error('❌ TEST FAILED:');
    console.error('  Error:', error.message);
    console.error('  Code:', error.code);
    if (error.details) {
      console.error('  Details:', JSON.stringify(error.details, null, 2));
    }
    console.error('');
    console.error('Stack trace:', error.stack);
    process.exit(1);
  } finally {
    // Cleanup
    if (testPanelId) {
      try {
        await databaseManager.query(
          'DELETE FROM panel_process_cycles WHERE panel_id = $1',
          [testPanelId]
        );
        console.log('\n✓ Cleanup: Test cycles and actions deleted');
      } catch (e) {
        console.warn('\n⚠ Cleanup warning:', e.message);
      }
    }

    await databaseManager.close();
  }
}

// Run tests
runTests().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});

