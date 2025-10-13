/**
 * Manual Test Script for Process Cycle Tracking Service
 * Run with: node backend/test-process-cycle-tracker-manual.js
 */

import { processCycleTracker, CYCLE_TYPE, CYCLE_STATUS } from './services/processCycleTracker.js';
import { databaseManager } from './config/database.js';

console.log('='.repeat(70));
console.log('Process Cycle Tracking Service - Manual Test');
console.log('='.repeat(70));
console.log('');

async function runTests() {
  let testPanelId = null;
  let testUserId = null;
  let initialCycleId = null;
  let reworkCycleId = null;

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
    
    const panelQuery = 'SELECT id, barcode, panel_type FROM panels LIMIT 1';
    const panelResult = await databaseManager.query(panelQuery);
    testPanelId = panelResult.rows[0].id;
    const testPanelBarcode = panelResult.rows[0].barcode;
    console.log(`✓ Test panel: ${testPanelBarcode}`);

    const userQuery = 'SELECT id, username FROM users LIMIT 1';
    const userResult = await databaseManager.query(userQuery);
    testUserId = userResult.rows[0].id;
    console.log(`✓ Test user: ${userResult.rows[0].username}\n`);

    // Test 1: Start initial cycle
    console.log('3. Testing: startNewCycle() - INITIAL cycle');
    const initialCycle = await processCycleTracker.startNewCycle(
      testPanelId,
      CYCLE_TYPE.INITIAL,
      { notes: 'Test initial production cycle' }
    );

    console.log(`✓ Initial cycle started`);
    console.log(`  Cycle ID: ${initialCycle.id}`);
    console.log(`  Cycle Number: ${initialCycle.cycle_number}`);
    console.log(`  Cycle Type: ${initialCycle.cycle_type}`);
    console.log(`  Status: ${initialCycle.cycle_status}`);
    console.log(`  Started at: ${initialCycle.started_at}`);

    initialCycleId = initialCycle.id;
    console.log('');

    // Test 2: Record station visits
    console.log('4. Testing: recordStationVisit()');
    
    await processCycleTracker.recordStationVisit(
      testPanelId,
      1,
      'VISUAL_INSPECTION',
      testUserId
    );
    console.log(`✓ Recorded visit to Station 1`);

    await processCycleTracker.recordStationVisit(
      testPanelId,
      2,
      'ASSEMBLY_CHECK',
      testUserId
    );
    console.log(`✓ Recorded visit to Station 2`);

    await processCycleTracker.recordStationVisit(
      testPanelId,
      3,
      'JUNCTION_BOX_INSTALL',
      testUserId
    );
    console.log(`✓ Recorded visit to Station 3`);
    console.log('');

    // Test 3: Record failure point
    console.log('5. Testing: recordFailurePoint()');
    await processCycleTracker.recordFailurePoint(
      testPanelId,
      3,
      {
        failureReasonCode: 'ELEC_POOR_CONNECTION',
        severity: 'MAJOR',
        failedCriteria: ['connection_check', 'solder_quality'],
        notes: 'Poor solder connection detected'
      }
    );

    console.log(`✓ Failure point recorded at Station 3`);
    console.log('');

    // Test 4: Get current cycle
    console.log('6. Testing: getCurrentCycle()');
    const currentCycle = await processCycleTracker.getCurrentCycle(testPanelId);
    
    console.log(`✓ Current cycle retrieved`);
    console.log(`  Cycle ID: ${currentCycle.id}`);
    console.log(`  Cycle Number: ${currentCycle.cycle_number}`);
    console.log(`  Stations visited: ${currentCycle.stations_visited.length}`);
    console.log(`  Failure points: ${currentCycle.failure_points.length}`);
    console.log(`  Failed inspections: ${currentCycle.failed_inspection_count}`);
    console.log('');

    // Test 5: Complete initial cycle (failed)
    console.log('7. Testing: completeCycle() - FAILED status');
    const completedInitialCycle = await processCycleTracker.completeCycle(
      testPanelId,
      CYCLE_STATUS.FAILED,
      {
        finalOutcome: 'REWORK_REQUIRED',
        nextAction: 'Route to rework for electrical repair',
        completedBy: testUserId
      }
    );

    console.log(`✓ Initial cycle completed with FAILED status`);
    console.log(`  Cycle time: ${completedInitialCycle.total_cycle_time_minutes} minutes`);
    console.log(`  First pass yield: ${completedInitialCycle.first_pass_yield}`);
    console.log(`  Final outcome: ${completedInitialCycle.final_outcome}`);
    console.log('');

    // Test 6: Start rework cycle
    console.log('8. Testing: startNewCycle() - REWORK cycle');
    
    // First, create a rework queue entry for the panel
    const createReworkQuery = `
      INSERT INTO rework_queue (
        panel_id, failure_station_id, failure_reason_code,
        failure_category, severity, re_entry_station_id,
        priority, status
      ) VALUES ($1, 3, 'ELEC_POOR_CONNECTION', 'ELECTRICAL', 'MAJOR', 3, 6, 'IN_PROGRESS')
      RETURNING id
    `;
    const reworkQueueResult = await databaseManager.query(createReworkQuery, [testPanelId]);
    console.log(`✓ Created rework queue entry: ${reworkQueueResult.rows[0].id}`);

    const reworkCycle = await processCycleTracker.startNewCycle(
      testPanelId,
      CYCLE_TYPE.REWORK,
      { notes: 'Rework cycle for electrical repair' }
    );

    console.log(`✓ Rework cycle started`);
    console.log(`  Cycle ID: ${reworkCycle.id}`);
    console.log(`  Cycle Number: ${reworkCycle.cycle_number} (incremented)`);
    console.log(`  Cycle Type: ${reworkCycle.cycle_type}`);
    console.log(`  Original failure station: ${reworkCycle.original_failure_station_id}`);
    console.log(`  Original failure code: ${reworkCycle.original_failure_reason_code}`);

    reworkCycleId = reworkCycle.id;
    console.log('');

    // Test 7: Record rework action
    console.log('9. Testing: recordReworkAction()');
    await processCycleTracker.recordReworkAction(
      reworkCycleId,
      {
        actionType: 'REPAIR',
        description: 'Re-soldered junction box connections',
        performedBy: testUserId,
        timeSpent: 25
      }
    );

    console.log(`✓ Rework action recorded`);
    console.log('');

    // Test 8: Record station visit for rework cycle
    console.log('10. Testing: Station visits in rework cycle');
    await processCycleTracker.recordStationVisit(
      testPanelId,
      3,
      'REWORK_ELECTRICAL',
      testUserId
    );
    console.log(`✓ Recorded rework visit to Station 3`);
    console.log('');

    // Test 9: Update cycle notes
    console.log('11. Testing: updateCycleNotes()');
    await processCycleTracker.updateCycleNotes(
      testPanelId,
      'Additional note: Used lead-free solder per spec',
      'operator_notes'
    );

    console.log(`✓ Cycle notes updated`);
    console.log('');

    // Test 10: Complete rework cycle (success)
    console.log('12. Testing: completeCycle() - COMPLETED status');
    const completedReworkCycle = await processCycleTracker.completeCycle(
      testPanelId,
      CYCLE_STATUS.COMPLETED,
      {
        finalOutcome: 'PASS',
        nextAction: 'Continue to Station 4',
        qualityNotes: 'Electrical repairs verified',
        completedBy: testUserId
      }
    );

    console.log(`✓ Rework cycle completed successfully`);
    console.log(`  Cycle time: ${completedReworkCycle.total_cycle_time_minutes} minutes`);
    console.log(`  Final outcome: ${completedReworkCycle.final_outcome}`);
    console.log('');

    // Test 11: Get full history
    console.log('13. Testing: getFullHistory()');
    const history = await processCycleTracker.getFullHistory(testPanelId);

    console.log(`✓ Full history retrieved`);
    console.log(`  Panel: ${history.summary.panelBarcode}`);
    console.log(`  Total cycles: ${history.summary.totalCycles}`);
    console.log(`  Rework count: ${history.summary.reworkCount}`);
    console.log(`  Total processing time: ${history.summary.totalProcessingTime} minutes`);
    console.log(`  First pass yield: ${history.summary.firstPassYield}`);
    console.log(`  Total stations visited: ${history.summary.totalStationsVisited}`);
    console.log(`  Total failure points: ${history.summary.totalFailurePoints}`);
    console.log(`  Completed cycles: ${history.summary.completedCycles}`);
    console.log(`  Failed cycles: ${history.summary.failedCycles}`);
    console.log('');

    console.log('  Cycle details:');
    history.cycles.forEach((cycle, index) => {
      console.log(`    ${index + 1}. Cycle ${cycle.cycle_number} (${cycle.cycle_type}):`);
      console.log(`       Status: ${cycle.cycle_status}`);
      console.log(`       Time: ${cycle.total_cycle_time_minutes} minutes`);
      console.log(`       Stations: ${cycle.stations_visited.length}`);
      console.log(`       Failures: ${cycle.failure_points.length}`);
    });
    console.log('');

    // Test 12: Get cycle statistics
    console.log('14. Testing: getCycleStatistics()');
    const stats = await processCycleTracker.getCycleStatistics({});

    console.log(`✓ Cycle statistics retrieved`);
    if (stats.statistics.length > 0) {
      console.log('  Statistics by cycle type and status:');
      stats.statistics.forEach(stat => {
        console.log(`    ${stat.cycle_type} - ${stat.cycle_status}:`);
        console.log(`      Count: ${stat.count}`);
        if (stat.avg_cycle_time) {
          console.log(`      Avg time: ${Math.round(parseFloat(stat.avg_cycle_time))} min`);
        }
        console.log(`      First pass: ${stat.first_pass_count}`);
      });
    }
    console.log('');

    // Test 13: Get active cycles
    console.log('15. Testing: getActiveCycles()');
    const activeCycles = await processCycleTracker.getActiveCycles();

    console.log(`✓ Active cycles retrieved: ${activeCycles.length}`);
    if (activeCycles.length > 0) {
      console.log('  Active cycle details:');
      activeCycles.forEach((cycle, index) => {
        console.log(`    ${index + 1}. ${cycle.barcode} - Cycle ${cycle.cycle_number} (${cycle.cycle_type})`);
        console.log(`       Started: ${cycle.started_at}`);
      });
    }
    console.log('');

    console.log('='.repeat(70));
    console.log('✅ ALL TESTS COMPLETED SUCCESSFULLY');
    console.log('='.repeat(70));
    console.log('');
    console.log('Summary:');
    console.log(`  - Start initial cycle: ✓ Working`);
    console.log(`  - Start rework cycle: ✓ Working`);
    console.log(`  - Record station visits: ✓ Working`);
    console.log(`  - Record failure points: ✓ Working`);
    console.log(`  - Record rework actions: ✓ Working`);
    console.log(`  - Update cycle notes: ✓ Working`);
    console.log(`  - Complete cycles: ✓ Working`);
    console.log(`  - Get current cycle: ✓ Working`);
    console.log(`  - Get full history: ✓ Working`);
    console.log(`  - Get statistics: ✓ Working`);
    console.log(`  - Get active cycles: ✓ Working`);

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
    // Cleanup: Delete test cycles
    if (testPanelId) {
      try {
        await databaseManager.query(
          'DELETE FROM panel_process_cycles WHERE panel_id = $1',
          [testPanelId]
        );
        console.log('\n✓ Cleanup: Test cycles deleted');
      } catch (e) {
        console.warn('\n⚠ Cleanup warning:', e.message);
      }
    }

    // Close database connection
    await databaseManager.close();
  }
}

// Run tests
runTests().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});

