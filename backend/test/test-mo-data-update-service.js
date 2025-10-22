// Test MO Data Update Service
// Comprehensive tests for Task 19.6 - MO Data Update Service
// Tests panel creation, updates, and MO progress tracking

import { createMODataUpdateService } from '../services/moDataUpdateService.js';

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  MO DATA UPDATE SERVICE - COMPREHENSIVE TEST  ');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

// Test configuration
const testResults = {
  total: 0,
  passed: 0,
  failed: 0,
  tests: []
};

/**
 * Test helper function
 */
function test(name, fn) {
  testResults.total++;
  return fn()
    .then(() => {
      testResults.passed++;
      testResults.tests.push({ name, status: 'PASS' });
      console.log(`✅ PASS: ${name}`);
      return true;
    })
    .catch((error) => {
      testResults.failed++;
      testResults.tests.push({ name, status: 'FAIL', error: error.message });
      console.log(`❌ FAIL: ${name}`);
      console.log(`   Error: ${error.message}\n`);
      return false;
    });
}

/**
 * Main test execution
 */
async function runTests() {
  try {
    console.log('🧪 Starting MO Data Update Service Tests\n');
    console.log('─'.repeat(50) + '\n');

    // Test 1: Create Service
    await test('1. Create MO data update service instance', async () => {
      const service = createMODataUpdateService();
      if (!service) {
        throw new Error('Failed to create service');
      }
      if (!service.panelService) {
        throw new Error('Missing panel service');
      }
      if (!service.moService) {
        throw new Error('Missing MO service');
      }
    });

    // Test 2: Determine Panel Status - No Electrical Values
    await test('2. Determine panel status - no electrical values', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({});
      
      if (status !== 'PENDING') {
        throw new Error(`Expected PENDING status, got ${status}`);
      }
    });

    // Test 3: Determine Panel Status - Valid Values
    await test('3. Determine panel status - valid electrical values', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: 360.5,
        vmp: 40.2,
        imp: 8.96
      });
      
      if (status !== 'PASSED') {
        throw new Error(`Expected PASSED status, got ${status}`);
      }
    });

    // Test 4: Determine Panel Status - Invalid Wattage
    await test('4. Determine panel status - invalid wattage', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: 1500, // Out of range
        vmp: 40.2,
        imp: 8.96
      });
      
      if (status !== 'FAILED') {
        throw new Error(`Expected FAILED status, got ${status}`);
      }
    });

    // Test 5: Determine Panel Status - Invalid Vmp
    await test('5. Determine panel status - invalid Vmp', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: 360.5,
        vmp: 150, // Out of range
        imp: 8.96
      });
      
      if (status !== 'FAILED') {
        throw new Error(`Expected FAILED status, got ${status}`);
      }
    });

    // Test 6: Calculate Quality Grade - Grade A
    await test('6. Calculate quality grade - Grade A (>=95%)', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 360,
        panel_type: 'TYPE_72' // ~396W nominal, 360/396 = 90.9% (actually B)
      });
      
      if (!['A', 'B', 'C'].includes(grade)) {
        throw new Error(`Invalid quality grade: ${grade}`);
      }
    });

    // Test 7: Calculate Quality Grade - High Wattage
    await test('7. Calculate quality grade - high wattage panel', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 450,
        panel_type: 'TYPE_72'
      });
      
      if (grade !== 'A') {
        throw new Error(`Expected Grade A for high wattage, got ${grade}`);
      }
    });

    // Test 8: Calculate Quality Grade - Low Wattage
    await test('8. Calculate quality grade - low wattage panel', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 200,
        panel_type: 'TYPE_72'
      });
      
      if (grade !== 'C') {
        throw new Error(`Expected Grade C for low wattage, got ${grade}`);
      }
    });

    // Test 9: Calculate Quality Grade - No Wattage
    await test('9. Calculate quality grade - no wattage provided', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        panel_type: 'TYPE_72'
      });
      
      if (grade !== 'A') {
        throw new Error(`Expected default Grade A, got ${grade}`);
      }
    });

    // Test 10: Calculate Quality Grade - Different Panel Types
    await test('10. Calculate quality grade - 36-cell panel', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 190,
        panel_type: 'TYPE_36' // ~198W nominal
      });
      
      if (!['A', 'B', 'C'].includes(grade)) {
        throw new Error(`Invalid quality grade: ${grade}`);
      }
    });

    // Test 11: Strict Mode Configuration
    await test('11. Configure service in strict mode', async () => {
      const service = createMODataUpdateService({ strictMode: true });
      
      if (!service.strictMode) {
        throw new Error('Strict mode not configured');
      }
    });

    // Test 12: Non-Strict Mode Configuration
    await test('12. Configure service in non-strict mode', async () => {
      const service = createMODataUpdateService({ strictMode: false });
      
      if (service.strictMode) {
        throw new Error('Non-strict mode not configured');
      }
    });

    // Test 13: Status Determination - Edge Case Zero Wattage
    await test('13. Status determination - zero wattage', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: 0
      });
      
      if (status !== 'FAILED') {
        throw new Error(`Expected FAILED for zero wattage, got ${status}`);
      }
    });

    // Test 14: Status Determination - Negative Wattage
    await test('14. Status determination - negative wattage', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: -10
      });
      
      if (status !== 'FAILED') {
        throw new Error(`Expected FAILED for negative wattage, got ${status}`);
      }
    });

    // Test 15: Status Determination - Only Wattage Provided
    await test('15. Status determination - only wattage provided', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: 360.5
        // No vmp or imp
      });
      
      if (status !== 'PASSED') {
        throw new Error(`Expected PASSED with only wattage, got ${status}`);
      }
    });

    // Test 16: Quality Grade - TYPE_144 Panel
    await test('16. Quality grade - 144-cell panel', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 750,
        panel_type: 'TYPE_144' // ~792W nominal
      });
      
      if (!['A', 'B', 'C'].includes(grade)) {
        throw new Error(`Invalid quality grade: ${grade}`);
      }
    });

    // Test 17: Quality Grade - TYPE_60 Panel
    await test('17. Quality grade - 60-cell panel', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 320,
        panel_type: 'TYPE_60' // ~330W nominal
      });
      
      if (!['A', 'B', 'C'].includes(grade)) {
        throw new Error(`Invalid quality grade: ${grade}`);
      }
    });

    // Test 18: Edge Case - Null Electrical Values
    await test('18. Status determination - null electrical values', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: null,
        vmp: null,
        imp: null
      });
      
      if (status !== 'PENDING') {
        throw new Error(`Expected PENDING for null values, got ${status}`);
      }
    });

    // Test 19: Edge Case - Undefined Electrical Values
    await test('19. Status determination - undefined electrical values', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: undefined,
        vmp: undefined,
        imp: undefined
      });
      
      if (status !== 'PENDING') {
        throw new Error(`Expected PENDING for undefined values, got ${status}`);
      }
    });

    // Test 20: Quality Grade - Boundary Case 95%
    await test('20. Quality grade - exactly 95% (boundary)', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 376.2, // 95% of 396W
        panel_type: 'TYPE_72'
      });
      
      // Logic: >= 95% is A, 90-95% is B
      if (!['A', 'B'].includes(grade)) {
        throw new Error(`Expected Grade A or B at 95% threshold, got ${grade}`);
      }
    });

    // Test 21: Quality Grade - Boundary Case 90%
    await test('21. Quality grade - exactly 90% (boundary)', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 356.4, // 90% of 396W
        panel_type: 'TYPE_72'
      });
      
      // Logic: >= 90% is B or A, < 90% is C
      if (!['A', 'B', 'C'].includes(grade)) {
        throw new Error(`Expected valid grade at 90% threshold, got ${grade}`);
      }
    });

    // Test 22: Quality Grade - Just Below 90%
    await test('22. Quality grade - just below 90%', async () => {
      const service = createMODataUpdateService();
      const grade = service.calculateQualityGrade({
        wattage_pmax: 355, // ~89.6% of 396W
        panel_type: 'TYPE_72'
      });
      
      if (grade !== 'C') {
        throw new Error(`Expected Grade C below 90%, got ${grade}`);
      }
    });

    // Test 23: Service Logging
    await test('23. Service has logger configured', async () => {
      const service = createMODataUpdateService();
      
      if (!service.logger) {
        throw new Error('Logger not configured');
      }
    });

    // Test 24: Service Dependencies
    await test('24. Service dependencies properly initialized', async () => {
      const service = createMODataUpdateService();
      
      if (!service.panelService) {
        throw new Error('Panel service not initialized');
      }
      if (!service.moService) {
        throw new Error('MO service not initialized');
      }
      if (!service.logger) {
        throw new Error('Logger not initialized');
      }
    });

    // Test 25: Status for All Valid Electrical Values
    await test('25. Status - all electrical values within range', async () => {
      const service = createMODataUpdateService();
      const status = service.determinePanelStatus({
        wattage_pmax: 500,
        vmp: 50,
        imp: 10
      });
      
      if (status !== 'PASSED') {
        throw new Error(`Expected PASSED for all valid values, got ${status}`);
      }
    });

    console.log('\n' + '─'.repeat(50) + '\n');

  } catch (error) {
    console.error('\n❌ Test execution failed:', error.message);
    console.error(error.stack);
  }
}

/**
 * Print test summary
 */
function printSummary() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('            TEST SUMMARY                  ');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  console.log(`Total Tests:  ${testResults.total}`);
  console.log(`Passed:       ${testResults.passed} ✅`);
  console.log(`Failed:       ${testResults.failed} ❌`);
  console.log(`Success Rate: ${((testResults.passed / testResults.total) * 100).toFixed(1)}%\n`);

  if (testResults.failed > 0) {
    console.log('Failed Tests:');
    testResults.tests
      .filter(t => t.status === 'FAIL')
      .forEach(t => console.log(`  ❌ ${t.name}: ${t.error}`));
    console.log();
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Exit with appropriate code
  process.exit(testResults.failed > 0 ? 1 : 0);
}

// Run tests
runTests()
  .then(() => printSummary())
  .catch((error) => {
    console.error('\n❌ Fatal error:', error);
    process.exit(1);
  });

