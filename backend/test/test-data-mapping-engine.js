// Test Data Mapping Engine
// Comprehensive tests for Task 19.2 - Data Mapping and Validation Engine
// Tests column mapping, data conversion, validation, and duplicate detection

import { createDataMappingEngine, MAPPING_TEMPLATES, DATA_CONVERTERS, VALIDATION_RULES } from '../services/dataMappingEngine.js';

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  DATA MAPPING ENGINE - COMPREHENSIVE TEST  ');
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
 * Test data
 */
const testRecords = [
  {
    'Barcode': 'CRS25WT3600001',
    'Panel Type': '36',
    'Wattage': '360.5',
    'Vmp': '40.2',
    'Imp': '8.96',
    'Test Date': '2025-10-15'
  },
  {
    'Serial Number': 'CRS25WT7200002',
    'Type': '72',
    'Power (W)': '450.8',
    'Vmp (V)': '80.5',
    'Imp (A)': '5.60'
  },
  {
    'Barcode': 'CRS25WT14400003',
    'Panel Type': '144',
    'Pmax': '550.0',
    'Voltage at Max Power': '100.0',
    'Current at Max Power': '5.50'
  }
];

/**
 * Main test execution
 */
async function runTests() {
  try {
    console.log('🧪 Starting Data Mapping Engine Tests\n');
    console.log('─'.repeat(50) + '\n');

    // Test 1: Create Mapping Engine
    await test('1. Create data mapping engine instance', async () => {
      const engine = createDataMappingEngine();
      if (!engine) {
        throw new Error('Failed to create mapping engine');
      }
      if (engine.template !== 'GENERIC') {
        throw new Error(`Expected GENERIC template, got ${engine.template}`);
      }
    });

    // Test 2: Template Availability
    await test('2. Verify mapping templates exist', async () => {
      if (!MAPPING_TEMPLATES.GENERIC) {
        throw new Error('GENERIC template not found');
      }
      if (!MAPPING_TEMPLATES.SUN_SIMULATOR) {
        throw new Error('SUN_SIMULATOR template not found');
      }
      if (Object.keys(MAPPING_TEMPLATES).length < 3) {
        throw new Error('Expected at least 3 templates');
      }
    });

    // Test 3: Column Mapping - Exact Match
    await test('3. Map column with exact match', async () => {
      const engine = createDataMappingEngine();
      const result = engine.mapColumn('Barcode');
      if (result !== 'barcode') {
        throw new Error(`Expected 'barcode', got '${result}'`);
      }
    });

    // Test 4: Column Mapping - Case Insensitive
    await test('4. Map column with case-insensitive match', async () => {
      const engine = createDataMappingEngine();
      const result = engine.mapColumn('barcode');
      if (result !== 'barcode') {
        throw new Error(`Expected 'barcode', got '${result}'`);
      }
    });

    // Test 5: Column Mapping - Alternative Names
    await test('5. Map column with alternative name', async () => {
      const engine = createDataMappingEngine();
      const result = engine.mapColumn('Serial Number');
      if (result !== 'barcode') {
        throw new Error(`Expected 'barcode', got '${result}'`);
      }
    });

    // Test 6: Data Converter - To Decimal
    await test('6. Convert string to decimal', async () => {
      const result = DATA_CONVERTERS.toDecimal('360.567', 2);
      if (result !== 360.57) {
        throw new Error(`Expected 360.57, got ${result}`);
      }
    });

    // Test 7: Data Converter - To Integer
    await test('7. Convert string to integer', async () => {
      const result = DATA_CONVERTERS.toInteger('42');
      if (result !== 42) {
        throw new Error(`Expected 42, got ${result}`);
      }
    });

    // Test 8: Data Converter - Panel Type Enum
    await test('8. Convert panel type to enum', async () => {
      const result = DATA_CONVERTERS.toPanelTypeEnum('72');
      if (result !== 'TYPE_72') {
        throw new Error(`Expected 'TYPE_72', got '${result}'`);
      }
    });

    // Test 9: Map Single Record
    await test('9. Map single record successfully', async () => {
      const engine = createDataMappingEngine();
      const result = engine.mapRecord(testRecords[0]);
      
      if (!result.success) {
        throw new Error('Mapping failed');
      }
      if (result.data.barcode !== 'CRS25WT3600001') {
        throw new Error(`Expected barcode 'CRS25WT3600001', got '${result.data.barcode}'`);
      }
      if (result.data.wattage_pmax !== 360.5) {
        throw new Error(`Expected wattage 360.5, got ${result.data.wattage_pmax}`);
      }
    });

    // Test 10: Map Multiple Records
    await test('10. Map array of records', async () => {
      const engine = createDataMappingEngine();
      const result = engine.mapRecords(testRecords);
      
      if (result.records.length !== 3) {
        throw new Error(`Expected 3 mapped records, got ${result.records.length}`);
      }
      if (result.summary.totalRecords !== 3) {
        throw new Error(`Expected summary totalRecords 3, got ${result.summary.totalRecords}`);
      }
    });

    // Test 11: Duplicate Detection
    await test('11. Detect duplicate barcodes', async () => {
      const engine = createDataMappingEngine();
      const duplicateRecords = [
        { 'Barcode': 'CRS25WT3600001', 'Wattage': '360.5' },
        { 'Barcode': 'CRS25WT3600001', 'Wattage': '361.0' }, // Duplicate
        { 'Barcode': 'CRS25WT3600002', 'Wattage': '362.0' }
      ];
      
      const result = engine.mapRecords(duplicateRecords);
      
      if (result.duplicates.length !== 1) {
        throw new Error(`Expected 1 duplicate, found ${result.duplicates.length}`);
      }
      if (result.duplicates[0].barcode !== 'CRS25WT3600001') {
        throw new Error(`Expected duplicate barcode 'CRS25WT3600001'`);
      }
    });

    // Test 12: Validate Mapped Record - Valid
    await test('12. Validate valid mapped record', async () => {
      const engine = createDataMappingEngine();
      const validation = engine.validateRecord({
        barcode: 'CRS25WT3600001',
        wattage_pmax: 360.5,
        vmp: 40.2,
        imp: 8.96
      });
      
      if (!validation.valid) {
        throw new Error(`Validation failed: ${validation.errors.map(e => e.error).join(', ')}`);
      }
    });

    // Test 13: Validate Mapped Record - Out of Range
    await test('13. Detect out-of-range values', async () => {
      const engine = createDataMappingEngine();
      const validation = engine.validateRecord({
        barcode: 'CRS25WT3600001',
        wattage_pmax: 1500, // Out of range (max 1000)
        vmp: 40.2
      });
      
      if (validation.valid) {
        throw new Error('Expected validation to fail for out-of-range wattage');
      }
      if (validation.errors.length === 0) {
        throw new Error('Expected validation errors');
      }
    });

    // Test 14: Suggest Column Mappings
    await test('14. Suggest column mappings from headers', async () => {
      const engine = createDataMappingEngine();
      const headers = ['Barcode', 'Wattage', 'Vmp', 'Imp', 'Unknown_Column'];
      const result = engine.suggestMappings(headers);
      
      if (Object.keys(result.suggestions).length < 4) {
        throw new Error(`Expected at least 4 suggestions, got ${Object.keys(result.suggestions).length}`);
      }
      if (result.unmapped.length !== 1) {
        throw new Error(`Expected 1 unmapped column, got ${result.unmapped.length}`);
      }
      if (result.unmapped[0] !== 'Unknown_Column') {
        throw new Error(`Expected 'Unknown_Column' to be unmapped`);
      }
    });

    // Test 15: Custom Template
    await test('15. Use custom mapping template', async () => {
      const engine = createDataMappingEngine({
        template: 'SUN_SIMULATOR'
      });
      
      const result = engine.mapColumn('Panel_ID');
      if (result !== 'barcode') {
        throw new Error(`Expected 'barcode', got '${result}'`);
      }
    });

    // Test 16: Custom Mappings Override
    await test('16. Override with custom mappings', async () => {
      const engine = createDataMappingEngine({
        customMappings: {
          'CustomField': 'barcode'
        }
      });
      
      const result = engine.mapColumn('CustomField');
      if (result !== 'barcode') {
        throw new Error(`Expected 'barcode', got '${result}'`);
      }
    });

    // Test 17: Null Value Handling
    await test('17. Handle null values correctly', async () => {
      const engine = createDataMappingEngine();
      const result = engine.mapRecord({
        'Barcode': 'CRS25WT3600001',
        'Wattage': null,
        'Vmp': '',
        'Imp': undefined
      });
      
      if (!result.success) {
        throw new Error('Mapping should succeed with null values');
      }
      if (result.data.wattage_pmax !== null) {
        throw new Error('Expected null for wattage_pmax');
      }
    });

    // Test 18: Strict Mode - Error on Invalid Data
    await test('18. Strict mode enforces validation', async () => {
      const engine = createDataMappingEngine({ strictMode: true });
      const result = engine.mapRecord({
        'Barcode': 'CRS25WT3600001',
        'Wattage': 'invalid_number'
      });
      
      if (result.success) {
        throw new Error('Expected mapping to fail in strict mode');
      }
      if (result.errors.length === 0) {
        throw new Error('Expected errors in strict mode');
      }
    });

    // Test 19: Non-Strict Mode - Continue on Errors
    await test('19. Non-strict mode allows partial mapping', async () => {
      const engine = createDataMappingEngine({ strictMode: false });
      const result = engine.mapRecord({
        'Barcode': 'CRS25WT3600001',
        'Wattage': 'invalid_number',
        'Vmp': '40.2'
      });
      
      if (result.data.barcode !== 'CRS25WT3600001') {
        throw new Error('Expected barcode to be mapped');
      }
      if (result.data.vmp !== 40.2) {
        throw new Error('Expected vmp to be mapped');
      }
    });

    // Test 20: Performance - Map 100 Records
    await test('20. Performance check - map 100 records < 1 second', async () => {
      const engine = createDataMappingEngine();
      const largeDataset = Array(100).fill(null).map((_, i) => ({
        'Barcode': `CRS25WT36${String(i).padStart(5, '0')}`,
        'Wattage': String(360 + Math.random() * 10),
        'Vmp': String(40 + Math.random()),
        'Imp': String(8.9 + Math.random())
      }));
      
      const startTime = Date.now();
      const result = engine.mapRecords(largeDataset);
      const duration = Date.now() - startTime;
      
      if (duration > 1000) {
        throw new Error(`Mapping took ${duration}ms, expected < 1000ms`);
      }
      if (result.records.length !== 100) {
        throw new Error(`Expected 100 records, got ${result.records.length}`);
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

