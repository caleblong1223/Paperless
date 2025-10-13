/**
 * Manual Test Script for Failure Classification Service
 * Run with: node backend/test-failure-classification-manual.js
 */

import { failureClassificationService } from './services/failureClassificationService.js';
import { databaseManager } from './config/database.js';

console.log('='.repeat(60));
console.log('Failure Classification Service - Manual Test');
console.log('='.repeat(60));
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

    // Test 1: Get all failure reasons
    console.log('2. Testing: getFailureReasons()');
    const allReasons = await failureClassificationService.getFailureReasons();
    console.log(`✓ Retrieved ${allReasons.length} failure reasons`);
    console.log(`  Categories: ${[...new Set(allReasons.map(r => r.category))].join(', ')}`);
    console.log('');

    // Test 2: Get by category
    console.log('3. Testing: getFailuresByCategory()');
    const cosmetic = await failureClassificationService.getFailuresByCategory('COSMETIC');
    console.log(`✓ COSMETIC: ${cosmetic.length} failures`);
    
    const functional = await failureClassificationService.getFailuresByCategory('FUNCTIONAL');
    console.log(`✓ FUNCTIONAL: ${functional.length} failures`);
    
    const electrical = await failureClassificationService.getFailuresByCategory('ELECTRICAL');
    console.log(`✓ ELECTRICAL: ${electrical.length} failures`);
    
    const structural = await failureClassificationService.getFailuresByCategory('STRUCTURAL');
    console.log(`✓ STRUCTURAL: ${structural.length} failures`);
    console.log('');

    // Test 3: Get specific failure code
    console.log('4. Testing: getFailureReasonByCode()');
    const scratch = await failureClassificationService.getFailureReasonByCode('COSMETIC_SCRATCH');
    console.log(`✓ Found: ${scratch.code} - ${scratch.description}`);
    console.log(`  Category: ${scratch.category}, Severity: ${scratch.severity}`);
    console.log(`  Rework time: ${scratch.typical_rework_time_minutes} minutes`);
    console.log('');

    // Test 4: Classify Station 1 failure (cosmetic)
    console.log('5. Testing: classifyFailure() - Station 1 (Cosmetic)');
    const station1Result = await failureClassificationService.classifyFailure({
      stationId: 1,
      failedCriteria: [
        { id: 'visual_inspection', result: 'FAIL' }
      ],
      criteriaResults: {
        'visual_inspection': 'FAIL'
      },
      notes: 'Surface scratch detected on panel'
    });
    console.log(`✓ Classified as: ${station1Result.code}`);
    console.log(`  Category: ${station1Result.category}`);
    console.log(`  Severity: ${station1Result.severity}`);
    console.log(`  Can skip to next: ${station1Result.canSkipToNext}`);
    console.log('');

    // Test 5: Classify Station 3 failure (electrical)
    console.log('6. Testing: classifyFailure() - Station 3 (Electrical)');
    const station3Result = await failureClassificationService.classifyFailure({
      stationId: 3,
      failedCriteria: [
        { id: 'connection_check', result: 'FAIL' }
      ],
      notes: 'Poor solder connection detected'
    });
    console.log(`✓ Classified as: ${station3Result.code}`);
    console.log(`  Category: ${station3Result.category}`);
    console.log(`  Severity: ${station3Result.severity}`);
    console.log(`  Requires specialist: ${station3Result.requiresSpecialist}`);
    console.log('');

    // Test 6: Classify Station 4 failure (functional - no output)
    console.log('7. Testing: classifyFailure() - Station 4 (No Output)');
    const station4NoOutput = await failureClassificationService.classifyFailure({
      stationId: 4,
      failedCriteria: [
        { id: 'power_output', result: 'FAIL' }
      ],
      measurements: {
        wattage_pmax: 0
      },
      notes: 'No power output detected'
    });
    console.log(`✓ Classified as: ${station4NoOutput.code}`);
    console.log(`  Category: ${station4NoOutput.category}`);
    console.log(`  Severity: ${station4NoOutput.severity}`);
    console.log(`  Restart from Station 1: ${station4NoOutput.restartFromStation1}`);
    console.log('');

    // Test 7: Classify Station 4 failure (functional - low output)
    console.log('8. Testing: classifyFailure() - Station 4 (Low Output)');
    const station4LowOutput = await failureClassificationService.classifyFailure({
      stationId: 4,
      failedCriteria: [
        { id: 'performance_test', result: 'FAIL' }
      ],
      measurements: {
        wattage_pmax: 250
      },
      notes: 'Output below specification'
    });
    console.log(`✓ Classified as: ${station4LowOutput.code}`);
    console.log(`  Category: ${station4LowOutput.category}`);
    console.log(`  Estimated time: ${station4LowOutput.estimatedTime} minutes`);
    console.log('');

    // Test 8: Get failure statistics
    console.log('9. Testing: getFailureStatistics()');
    const stats = await failureClassificationService.getFailureStatistics();
    console.log('✓ Failure Statistics:');
    stats.forEach(stat => {
      console.log(`  ${stat.category}:`);
      console.log(`    - Total codes: ${stat.count}`);
      console.log(`    - Occurrences: ${stat.total_occurrences}`);
      console.log(`    - Critical: ${stat.critical_count}, Major: ${stat.major_count}, Minor: ${stat.minor_count}`);
      console.log(`    - Avg rework time: ${Math.round(parseFloat(stat.avg_rework_time))} minutes`);
    });
    console.log('');

    // Test 9: Edge case - empty failed criteria
    console.log('10. Testing: Edge case - Empty failed criteria');
    const emptyResult = await failureClassificationService.classifyFailure({
      stationId: 1,
      failedCriteria: [],
      notes: ''
    });
    console.log(`✓ Default classification: ${emptyResult.code}`);
    console.log('');

    // Test 10: Edge case - multiple failures (escalation)
    console.log('11. Testing: Edge case - Multiple failures (severity escalation)');
    const multipleResult = await failureClassificationService.classifyFailure({
      stationId: 1,
      failedCriteria: [
        { id: 'visual1', result: 'FAIL' },
        { id: 'visual2', result: 'FAIL' },
        { id: 'visual3', result: 'FAIL' }
      ],
      notes: 'Multiple visual defects detected'
    });
    console.log(`✓ Classified as: ${multipleResult.code}`);
    console.log(`  Severity (should be escalated): ${multipleResult.severity}`);
    console.log('');

    // Test 11: Cache test
    console.log('12. Testing: Cache performance');
    const start1 = Date.now();
    await failureClassificationService.getFailureReasons();
    const time1 = Date.now() - start1;
    
    const start2 = Date.now();
    await failureClassificationService.getFailureReasons();
    const time2 = Date.now() - start2;
    
    console.log(`✓ First call: ${time1}ms`);
    console.log(`✓ Second call (cached): ${time2}ms`);
    console.log(`✓ Cache speedup: ${Math.round(time1 / time2)}x faster`);
    console.log('');

    console.log('='.repeat(60));
    console.log('✅ ALL TESTS PASSED');
    console.log('='.repeat(60));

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

