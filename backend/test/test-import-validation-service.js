// Test Import Validation Service
// Comprehensive tests for Task 19.4 - Import Validation Service
// Tests three layers: format, business rules, database constraints

import { createImportValidationService, VALIDATION_SEVERITY } from '../services/importValidationService.js';

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  IMPORT VALIDATION SERVICE - COMPREHENSIVE TEST  ');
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
 * Test data - valid records
 */
const validRecords = [
  {
    rowIndex: 1,
    originalData: {},
    mappedData: {
      barcode: 'CRS25WT3600001',
      panel_type: 'TYPE_36',
      wattage_pmax: 360.5,
      vmp: 40.2,
      imp: 8.96
    }
  },
  {
    rowIndex: 2,
    originalData: {},
    mappedData: {
      barcode: 'CRS25WT7200002',
      panel_type: 'TYPE_72',
      wattage_pmax: 450.8,
      vmp: 80.5,
      imp: 5.60
    }
  }
];

/**
 * Test data - invalid records
 */
const invalidRecords = [
  {
    rowIndex: 1,
    originalData: {},
    mappedData: {
      barcode: 'INVALID_BARCODE',
      wattage_pmax: 1500, // Out of range
      vmp: 40.2,
      imp: 8.96
    }
  },
  {
    rowIndex: 2,
    originalData: {},
    mappedData: {
      barcode: '', // Missing barcode
      wattage_pmax: 360.5,
      vmp: 150, // Out of range
      imp: 8.96
    }
  }
];

/**
 * Main test execution
 */
async function runTests() {
  try {
    console.log('🧪 Starting Import Validation Service Tests\n');
    console.log('─'.repeat(50) + '\n');

    // Test 1: Create Validation Service
    await test('1. Create import validation service instance', async () => {
      const service = createImportValidationService();
      if (!service) {
        throw new Error('Failed to create validation service');
      }
    });

    // Test 2: Format Validation - Valid Data
    await test('2. Format validation - valid data', async () => {
      const service = createImportValidationService();
      const result = service.validateFormat(validRecords[0].mappedData);
      
      if (result.errors.length > 0) {
        throw new Error(`Unexpected errors: ${result.errors.map(e => e.message).join(', ')}`);
      }
    });

    // Test 3: Format Validation - Missing Barcode
    await test('3. Format validation - detect missing barcode', async () => {
      const service = createImportValidationService();
      const result = service.validateFormat({ wattage_pmax: 360.5 });
      
      if (result.errors.length === 0) {
        throw new Error('Expected error for missing barcode');
      }
      if (!result.errors.some(e => e.code === 'MISSING_BARCODE')) {
        throw new Error('Expected MISSING_BARCODE error');
      }
    });

    // Test 4: Format Validation - Invalid Data Type
    await test('4. Format validation - detect invalid data type', async () => {
      const service = createImportValidationService();
      const result = service.validateFormat({
        barcode: 'CRS25WT3600001',
        wattage_pmax: 'not_a_number'
      });
      
      if (result.errors.length === 0) {
        throw new Error('Expected error for invalid wattage type');
      }
      if (!result.errors.some(e => e.code === 'INVALID_TYPE')) {
        throw new Error('Expected INVALID_TYPE error');
      }
    });

    // Test 5: Business Rule Validation - Valid Barcode
    await test('5. Business rule validation - valid barcode', async () => {
      const service = createImportValidationService();
      const result = await service.validateBusinessRules(validRecords[0].mappedData);
      
      if (result.errors.length > 0) {
        throw new Error(`Unexpected errors: ${result.errors.map(e => e.message).join(', ')}`);
      }
    });

    // Test 6: Business Rule Validation - Invalid Barcode Format
    await test('6. Business rule validation - invalid barcode format', async () => {
      const service = createImportValidationService();
      const result = await service.validateBusinessRules({
        barcode: 'INVALID_BARCODE',
        wattage_pmax: 360.5
      });
      
      if (result.errors.length === 0) {
        throw new Error('Expected error for invalid barcode');
      }
      if (!result.errors.some(e => e.code === 'INVALID_BARCODE_FORMAT')) {
        throw new Error('Expected INVALID_BARCODE_FORMAT error');
      }
    });

    // Test 7: Business Rule Validation - Wattage Out of Range
    await test('7. Business rule validation - wattage out of range', async () => {
      const service = createImportValidationService();
      const result = await service.validateBusinessRules({
        barcode: 'CRS25WT3600001',
        wattage_pmax: 1500 // Out of range
      });
      
      if (result.errors.length === 0) {
        throw new Error('Expected error for out-of-range wattage');
      }
      if (!result.errors.some(e => e.code === 'WATTAGE_OUT_OF_RANGE')) {
        throw new Error('Expected WATTAGE_OUT_OF_RANGE error');
      }
    });

    // Test 8: Business Rule Validation - Vmp Out of Range
    await test('8. Business rule validation - Vmp out of range', async () => {
      const service = createImportValidationService();
      const result = await service.validateBusinessRules({
        barcode: 'CRS25WT3600001',
        vmp: 150 // Out of range
      });
      
      if (result.errors.length === 0) {
        throw new Error('Expected error for out-of-range Vmp');
      }
      if (!result.errors.some(e => e.code === 'VMP_OUT_OF_RANGE')) {
        throw new Error('Expected VMP_OUT_OF_RANGE error');
      }
    });

    // Test 9: Business Rule Validation - Imp Out of Range
    await test('9. Business rule validation - Imp out of range', async () => {
      const service = createImportValidationService();
      const result = await service.validateBusinessRules({
        barcode: 'CRS25WT3600001',
        imp: 25 // Out of range
      });
      
      if (result.errors.length === 0) {
        throw new Error('Expected error for out-of-range Imp');
      }
      if (!result.errors.some(e => e.code === 'IMP_OUT_OF_RANGE')) {
        throw new Error('Expected IMP_OUT_OF_RANGE error');
      }
    });

    // Test 10: Business Rule Validation - Warning for Unusual Wattage
    await test('10. Business rule validation - warning for unusual wattage', async () => {
      const service = createImportValidationService();
      const result = await service.validateBusinessRules({
        barcode: 'CRS25WT3600001',
        wattage_pmax: 50 // Unusually low
      });
      
      if (result.warnings.length === 0) {
        throw new Error('Expected warning for unusual wattage');
      }
      if (!result.warnings.some(w => w.code === 'WATTAGE_UNUSUAL')) {
        throw new Error('Expected WATTAGE_UNUSUAL warning');
      }
    });

    // Test 11: File Structure Validation - Valid Structure
    await test('11. File structure validation - valid structure', async () => {
      const service = createImportValidationService();
      const result = service.validateFileStructure({
        headers: ['barcode', 'wattage_pmax', 'vmp', 'imp'],
        records: validRecords.map(r => r.mappedData)
      }, {
        requiredColumns: ['barcode', 'wattage_pmax']
      });
      
      if (!result.valid) {
        throw new Error(`Unexpected errors: ${result.errors.map(e => e.message).join(', ')}`);
      }
    });

    // Test 12: File Structure Validation - Missing Required Column
    await test('12. File structure validation - missing required column', async () => {
      const service = createImportValidationService();
      const result = service.validateFileStructure({
        headers: ['barcode', 'vmp', 'imp'],
        records: validRecords.map(r => r.mappedData)
      }, {
        requiredColumns: ['barcode', 'wattage_pmax', 'vmp', 'imp']
      });
      
      if (result.valid) {
        throw new Error('Expected validation to fail for missing column');
      }
      if (!result.errors.some(e => e.code === 'MISSING_REQUIRED_COLUMN')) {
        throw new Error('Expected MISSING_REQUIRED_COLUMN error');
      }
    });

    // Test 13: File Structure Validation - Too Many Records
    await test('13. File structure validation - too many records', async () => {
      const service = createImportValidationService();
      const largeDataset = Array(150).fill(validRecords[0]);
      
      const result = service.validateFileStructure({
        headers: ['barcode'],
        records: largeDataset.map(r => r.mappedData)
      }, {
        maxRecords: 100
      });
      
      if (result.valid) {
        throw new Error('Expected validation to fail for too many records');
      }
      if (!result.errors.some(e => e.code === 'TOO_MANY_RECORDS')) {
        throw new Error('Expected TOO_MANY_RECORDS error');
      }
    });

    // Test 14: Batch Integrity - Duplicate Detection
    await test('14. Batch integrity validation - detect duplicates', async () => {
      const service = createImportValidationService();
      const duplicateRecords = [
        {
          rowIndex: 1,
          mappedData: { barcode: 'CRS25WT3600001', wattage_pmax: 360.5 }
        },
        {
          rowIndex: 2,
          mappedData: { barcode: 'CRS25WT3600001', wattage_pmax: 361.0 }
        }
      ];
      
      const result = service.validateBatchIntegrity(duplicateRecords);
      
      if (result.valid) {
        throw new Error('Expected validation to fail for duplicates');
      }
      if (!result.errors.some(e => e.code === 'DUPLICATE_BARCODES_IN_BATCH')) {
        throw new Error('Expected DUPLICATE_BARCODES_IN_BATCH error');
      }
    });

    // Test 15: Batch Integrity - Mixed Panel Types Warning
    await test('15. Batch integrity validation - mixed panel types', async () => {
      const service = createImportValidationService();
      const mixedRecords = [
        {
          rowIndex: 1,
          mappedData: { barcode: 'CRS25WT3600001', panel_type: 'TYPE_36' }
        },
        {
          rowIndex: 2,
          mappedData: { barcode: 'CRS25WT7200002', panel_type: 'TYPE_72' }
        }
      ];
      
      const result = service.validateBatchIntegrity(mixedRecords);
      
      if (result.warnings.length === 0) {
        throw new Error('Expected warning for mixed panel types');
      }
      if (!result.warnings.some(w => w.code === 'MIXED_PANEL_TYPES')) {
        throw new Error('Expected MIXED_PANEL_TYPES warning');
      }
    });

    // Test 16: Get Validation Summary
    await test('16. Get validation summary for UI display', async () => {
      const service = createImportValidationService();
      const validationResult = await service.validateRecords(validRecords);
      const summary = service.getValidationSummary(validationResult);
      
      if (!summary.isValid) {
        throw new Error('Expected summary to show valid');
      }
      if (!summary.summary) {
        throw new Error('Missing summary object');
      }
      if (summary.summary.total !== 2) {
        throw new Error(`Expected total 2, got ${summary.summary.total}`);
      }
    });

    // Test 17: Validate Records - All Valid
    await test('17. Validate records - all valid', async () => {
      const service = createImportValidationService();
      const result = await service.validateRecords(validRecords);
      
      if (!result.success) {
        throw new Error('Expected validation to succeed');
      }
      if (result.summary.validRecords !== 2) {
        throw new Error(`Expected 2 valid records, got ${result.summary.validRecords}`);
      }
      if (result.summary.invalidRecords !== 0) {
        throw new Error(`Expected 0 invalid records, got ${result.summary.invalidRecords}`);
      }
    });

    // Test 18: Validate Records - With Errors
    await test('18. Validate records - detect errors', async () => {
      const service = createImportValidationService();
      const result = await service.validateRecords(invalidRecords);
      
      if (result.success) {
        throw new Error('Expected validation to fail');
      }
      if (result.summary.invalidRecords === 0) {
        throw new Error('Expected invalid records to be detected');
      }
      if (result.summary.errorCount === 0) {
        throw new Error('Expected errors to be counted');
      }
    });

    // Test 19: Full Validation Pipeline
    await test('19. Full validation pipeline - valid import', async () => {
      const service = createImportValidationService();
      const result = await service.validateImport(validRecords);
      
      if (!result.success) {
        throw new Error('Expected pipeline to succeed');
      }
      if (!result.summary) {
        throw new Error('Missing summary');
      }
      if (result.summary.totalRecords !== 2) {
        throw new Error(`Expected 2 records, got ${result.summary.totalRecords}`);
      }
    });

    // Test 20: Full Validation Pipeline - Invalid Import
    await test('20. Full validation pipeline - invalid import', async () => {
      const service = createImportValidationService();
      const result = await service.validateImport(invalidRecords);
      
      if (result.success) {
        throw new Error('Expected pipeline to fail for invalid data');
      }
      if (result.summary.invalidRecords === 0) {
        throw new Error('Expected invalid records to be detected');
      }
    });

    // Test 21: Severity Levels
    await test('21. Validate severity levels exist', async () => {
      if (!VALIDATION_SEVERITY.ERROR) {
        throw new Error('Missing ERROR severity');
      }
      if (!VALIDATION_SEVERITY.WARNING) {
        throw new Error('Missing WARNING severity');
      }
      if (!VALIDATION_SEVERITY.INFO) {
        throw new Error('Missing INFO severity');
      }
    });

    // Test 22: Strict Mode
    await test('22. Strict mode enforces all errors', async () => {
      const service = createImportValidationService({ strictMode: true });
      const result = await service.validateRecords(invalidRecords);
      
      if (result.success) {
        throw new Error('Expected strict mode to fail validation');
      }
    });

    // Test 23: Non-Strict Mode
    await test('23. Non-strict mode allows warnings', async () => {
      const service = createImportValidationService({ strictMode: false });
      const recordsWithWarnings = [
        {
          rowIndex: 1,
          mappedData: {
            barcode: 'CRS25WT3600001',
            wattage_pmax: 50 // Unusually low, but not invalid
          }
        }
      ];
      
      const result = await service.validateRecords(recordsWithWarnings);
      
      // Should succeed in non-strict mode even with warnings
      if (result.summary.warningRecords === 0) {
        throw new Error('Expected warnings to be detected');
      }
    });

    // Test 24: Error Grouping
    await test('24. Error grouping by type in summary', async () => {
      const service = createImportValidationService();
      const result = await service.validateImport(invalidRecords);
      const summary = service.getValidationSummary(result);
      
      if (!summary.errorBreakdown) {
        throw new Error('Missing error breakdown');
      }
      if (Object.keys(summary.errorBreakdown).length === 0) {
        throw new Error('Expected error breakdown to have entries');
      }
    });

    // Test 25: Performance - Validate 50 Records
    await test('25. Performance check - validate 50 records < 2 seconds', async () => {
      const service = createImportValidationService();
      const largeDataset = Array(50).fill(null).map((_, i) => ({
        rowIndex: i + 1,
        mappedData: {
          barcode: `CRS25WT36${String(i).padStart(5, '0')}`,
          wattage_pmax: 360 + Math.random() * 10,
          vmp: 40 + Math.random(),
          imp: 8.9 + Math.random()
        }
      }));
      
      const startTime = Date.now();
      const result = await service.validateRecords(largeDataset);
      const duration = Date.now() - startTime;
      
      if (duration > 2000) {
        throw new Error(`Validation took ${duration}ms, expected < 2000ms`);
      }
      if (result.summary.totalRecords !== 50) {
        throw new Error(`Expected 50 records, got ${result.summary.totalRecords}`);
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

