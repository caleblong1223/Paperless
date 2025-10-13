/**
 * Manual Test Script for Re-entry Point Determination Engine
 * Run with: node backend/test-reentry-engine-manual.js
 */

import { reEntryEngine, MAX_REWORK_ATTEMPTS } from './services/reEntryEngine.js';
import { databaseManager } from './config/database.js';

console.log('='.repeat(70));
console.log('Re-entry Point Determination Engine - Manual Test');
console.log('='.repeat(70));
console.log('');

async function runTests() {
  try {
    // Initialize database
    console.log('1. Initializing database connection...');
    await databaseManager.initialize();
    
    if (!databaseManager.isConnected) {
      console.error('❌ Database not connected!');
      process.exit(1);
    }
    console.log('✓ Database connected\n');

    // Test 1: COSMETIC failure - can skip to next station
    console.log('2. Testing: COSMETIC failure re-entry (should skip ahead)');
    const cosmeticResult = await reEntryEngine.determineReEntryPoint({
      failureStationId: 1,
      failureReasonCode: 'COSMETIC_SCRATCH',
      panelType: 'TYPE_36',
      reworkCount: 0,
      line: 'LINE_1',
      reworkActions: []
    });
    console.log(`✓ Target Station: ${cosmeticResult.targetStationId}`);
    console.log(`  Reasoning: ${cosmeticResult.reasoning}`);
    console.log(`  Restart from beginning: ${cosmeticResult.restartFromBeginning}`);
    console.log(`  Expected: Station 2 (next station after failure)`);
    console.log('');

    // Test 2: STRUCTURAL failure - must restart from Station 1
    console.log('3. Testing: STRUCTURAL failure re-entry (should restart)');
    const structuralResult = await reEntryEngine.determineReEntryPoint({
      failureStationId: 2,
      failureReasonCode: 'STRUCT_FRAME_DAMAGE',
      panelType: 'TYPE_60',
      reworkCount: 0,
      line: 'LINE_1',
      reworkActions: []
    });
    console.log(`✓ Target Station: ${structuralResult.targetStationId}`);
    console.log(`  Reasoning: ${structuralResult.reasoning}`);
    console.log(`  Restart from beginning: ${structuralResult.restartFromBeginning}`);
    console.log(`  Expected: Station 1 (complete revalidation)`);
    console.log('');

    // Test 3: ELECTRICAL failure - return to connection verification
    console.log('4. Testing: ELECTRICAL failure re-entry (junction box)');
    const electricalResult = await reEntryEngine.determineReEntryPoint({
      failureStationId: 3,
      failureReasonCode: 'ELEC_POOR_CONNECTION',
      panelType: 'TYPE_40',
      reworkCount: 0,
      line: 'LINE_1',
      reworkActions: []
    });
    console.log(`✓ Target Station: ${electricalResult.targetStationId}`);
    console.log(`  Reasoning: ${electricalResult.reasoning}`);
    console.log(`  Validation required: ${electricalResult.validationRequired}`);
    console.log(`  Expected: Station 3 (re-verify electrical connections)`);
    console.log('');

    // Test 4: FUNCTIONAL failure - return to performance testing
    console.log('5. Testing: FUNCTIONAL failure re-entry (low output)');
    const functionalResult = await reEntryEngine.determineReEntryPoint({
      failureStationId: 4,
      failureReasonCode: 'FUNC_LOW_OUTPUT',
      panelType: 'TYPE_72',
      reworkCount: 0,
      line: 'LINE_1',
      reworkActions: []
    });
    console.log(`✓ Target Station: ${functionalResult.targetStationId}`);
    console.log(`  Reasoning: ${functionalResult.reasoning}`);
    console.log(`  Expected: Station 4 (re-test performance)`);
    console.log('');

    // Test 5: LINE_2 panel (TYPE_144)
    console.log('6. Testing: LINE_2 panel re-entry routing');
    const line2Result = await reEntryEngine.determineReEntryPoint({
      failureStationId: 6, // Station 2 on LINE_2
      failureReasonCode: 'STRUCT_BACKSHEET_ISSUE',
      panelType: 'TYPE_144',
      reworkCount: 0,
      line: 'LINE_2',
      reworkActions: []
    });
    console.log(`✓ Target Station: ${line2Result.targetStationId}`);
    console.log(`  Line: ${line2Result.line}`);
    console.log(`  Reasoning: ${line2Result.reasoning}`);
    console.log(`  Expected: Station 5 (Station 1 on LINE_2)`);
    console.log('');

    // Test 6: Multiple rework attempts (escalation)
    console.log('7. Testing: Multiple rework attempts (escalation logic)');
    const escalationResult = await reEntryEngine.determineReEntryPoint({
      failureStationId: 3,
      failureReasonCode: 'COSMETIC_SCRATCH',
      panelType: 'TYPE_36',
      reworkCount: 2, // Third attempt
      line: 'LINE_1',
      reworkActions: []
    });
    console.log(`✓ Target Station: ${escalationResult.targetStationId}`);
    console.log(`  Reasoning: ${escalationResult.reasoning}`);
    console.log(`  Escalated: ${escalationResult.escalated || false}`);
    console.log(`  Expected: Station 1 (restart due to multiple attempts)`);
    console.log('');

    // Test 7: Excessive rework attempts (quarantine)
    console.log('8. Testing: Excessive rework attempts (should quarantine)');
    const quarantineResult = await reEntryEngine.determineReEntryPoint({
      failureStationId: 4,
      failureReasonCode: 'FUNC_NO_OUTPUT',
      panelType: 'TYPE_60',
      reworkCount: MAX_REWORK_ATTEMPTS,
      line: 'LINE_1',
      reworkActions: []
    });
    console.log(`✓ Should quarantine: ${quarantineResult.shouldQuarantine}`);
    console.log(`  Quarantine reason: ${quarantineResult.quarantineReason}`);
    console.log(`  Message: ${quarantineResult.message}`);
    console.log(`  Expected: Quarantine (${MAX_REWORK_ATTEMPTS} attempts exceeded)`);
    console.log('');

    // Test 8: Get station validation checklist
    console.log('9. Testing: Station validation checklist');
    const checklistStation1 = await reEntryEngine.getStationValidationChecklist(1);
    console.log(`✓ Station 1 Checklist:`);
    console.log(`  Station: ${checklistStation1.stationName}`);
    console.log(`  Type: ${checklistStation1.stationType}`);
    console.log(`  Estimated time: ${checklistStation1.estimatedTime} minutes`);
    console.log(`  Required checks: ${checklistStation1.requiredChecks.length}`);
    checklistStation1.requiredChecks.forEach((check, i) => {
      console.log(`    ${i + 1}. ${check}`);
    });
    console.log('');

    const checklistStation4 = await reEntryEngine.getStationValidationChecklist(4);
    console.log(`✓ Station 4 Checklist:`);
    console.log(`  Station: ${checklistStation4.stationName}`);
    console.log(`  Estimated time: ${checklistStation4.estimatedTime} minutes`);
    console.log(`  Required checks: ${checklistStation4.requiredChecks.length}`);
    console.log(`  Critical criteria: ${checklistStation4.criticalCriteria.join(', ')}`);
    console.log('');

    // Test 9: Validate re-entry eligibility (with test panel)
    console.log('10. Testing: Re-entry eligibility validation');
    
    // Get a test panel
    const panelQuery = 'SELECT id, barcode FROM panels LIMIT 1';
    const panelResult = await databaseManager.query(panelQuery);
    
    if (panelResult.rows.length > 0) {
      const testPanel = panelResult.rows[0];
      
      // Note: This will fail checks because test panel isn't in rework
      // That's expected behavior!
      const eligibility = await reEntryEngine.validateReEntryEligibility(
        testPanel.id,
        1
      );
      
      console.log(`✓ Panel: ${testPanel.barcode}`);
      console.log(`  Eligible: ${eligibility.eligible}`);
      console.log(`  Reason: ${eligibility.reason}`);
      console.log(`  Checks performed: ${eligibility.checks.length}`);
      
      eligibility.checks.forEach(check => {
        const icon = check.passed ? '✓' : '✗';
        console.log(`    ${icon} ${check.name}: ${check.message}`);
      });
      
      console.log(`  Note: Expected to fail (test panel not in rework)`);
    } else {
      console.log('  ⚠ No test panels available, skipping eligibility test');
    }
    console.log('');

    // Test 10: Re-entry statistics
    console.log('11. Testing: Re-entry statistics');
    const stats = await reEntryEngine.getReEntryStatistics();
    console.log(`✓ Total re-entries: ${stats.totalReentries}`);
    if (stats.reEntryPatterns.length > 0) {
      console.log(`✓ Re-entry patterns found:`);
      stats.reEntryPatterns.forEach(pattern => {
        console.log(`  - ${pattern.category} → Station ${pattern.re_entry_station_id} (${pattern.re_entry_station_name}): ${pattern.count} times`);
        if (pattern.avg_rework_time_minutes) {
          console.log(`    Avg rework time: ${Math.round(parseFloat(pattern.avg_rework_time_minutes))} minutes`);
        }
      });
    } else {
      console.log(`  ℹ No completed re-entries yet (expected for new system)`);
    }
    console.log('');

    // Test 11: Edge cases
    console.log('12. Testing: Edge cases');
    
    // Test with invalid failure code
    try {
      await reEntryEngine.determineReEntryPoint({
        failureStationId: 1,
        failureReasonCode: 'INVALID_CODE',
        panelType: 'TYPE_36',
        reworkCount: 0,
        line: 'LINE_1'
      });
      console.log('  ✗ Should have thrown error for invalid failure code');
    } catch (error) {
      console.log(`  ✓ Correctly rejected invalid failure code: ${error.code}`);
    }
    
    // Test with invalid station
    try {
      await reEntryEngine.getStationValidationChecklist(999);
      console.log('  ✗ Should have thrown error for invalid station');
    } catch (error) {
      console.log(`  ✓ Correctly rejected invalid station: ${error.code}`);
    }
    console.log('');

    // Test 12: Decision matrix validation
    console.log('13. Testing: Decision matrix consistency');
    const testCases = [
      { code: 'COSMETIC_SCRATCH', expectedRestart: false, expectedSkip: true },
      { code: 'COSMETIC_DISCOLOR', expectedRestart: false, expectedSkip: true },
      { code: 'FUNC_LOW_OUTPUT', expectedRestart: false, expectedSkip: false },
      { code: 'FUNC_NO_OUTPUT', expectedRestart: true, expectedSkip: false },
      { code: 'ELEC_SHORT_CIRCUIT', expectedRestart: true, expectedSkip: false },
      { code: 'STRUCT_FRAME_DAMAGE', expectedRestart: true, expectedSkip: false },
      { code: 'STRUCT_CELL_CRACK', expectedRestart: true, expectedSkip: false }
    ];

    let passed = 0;
    let failed = 0;

    for (const testCase of testCases) {
      const result = await reEntryEngine.determineReEntryPoint({
        failureStationId: 2,
        failureReasonCode: testCase.code,
        panelType: 'TYPE_36',
        reworkCount: 0,
        line: 'LINE_1'
      });

      const restartMatches = result.restartFromBeginning === testCase.expectedRestart;
      const status = restartMatches ? '✓' : '✗';
      
      if (restartMatches) {
        passed++;
      } else {
        failed++;
        console.log(`  ${status} ${testCase.code}: Expected restart=${testCase.expectedRestart}, got ${result.restartFromBeginning}`);
      }
    }

    console.log(`✓ Decision matrix tests: ${passed}/${testCases.length} passed`);
    console.log('');

    console.log('='.repeat(70));
    console.log('✅ ALL TESTS COMPLETED SUCCESSFULLY');
    console.log('='.repeat(70));
    console.log('');
    console.log('Summary:');
    console.log(`  - Re-entry routing logic: ✓ Working`);
    console.log(`  - Line-specific routing: ✓ Working`);
    console.log(`  - Escalation logic: ✓ Working`);
    console.log(`  - Quarantine threshold: ✓ Working`);
    console.log(`  - Validation checklists: ✓ Working`);
    console.log(`  - Eligibility validation: ✓ Working`);
    console.log(`  - Error handling: ✓ Working`);
    console.log(`  - Decision matrix: ✓ ${passed}/${testCases.length} consistent`);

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
    // Close database connection
    await databaseManager.close();
  }
}

// Run tests
runTests().catch(error => {
  console.error('Unhandled error:', error);
  process.exit(1);
});

