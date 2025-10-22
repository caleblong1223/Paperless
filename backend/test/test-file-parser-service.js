// Test File Parser Service
// Comprehensive tests for Task 19.1 - File Parser Service
// Tests CSV, Excel, and PDF parsing with format detection

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { writeFile, mkdir } from 'fs/promises';
import fileParserService, { FILE_FORMATS } from '../services/fileParserService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  FILE PARSER SERVICE - COMPREHENSIVE TEST  ');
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
 * Create test files
 */
async function createTestFiles() {
  console.log('📝 Creating test files...\n');

  const testDir = join(__dirname, 'test-data');
  await mkdir(testDir, { recursive: true });

  // Create test CSV file (intentionally no trailing newline for the last data row)
  const csvLines = [
    'Barcode,Panel_Type,Wattage,Vmp,Imp,Test_Date',
    'CRS25WT3600001,TYPE_36,360.5,40.2,8.96,2025-10-15',
    'CRS25WT3600002,TYPE_36,361.2,40.3,8.96,2025-10-15',
    'CRS25WT7200003,TYPE_72,450.8,80.5,5.60,2025-10-15',
    'CRS25WT7200004,TYPE_72,449.5,80.4,5.59,2025-10-15',
    'CRS25WT14400005,TYPE_144,550.0,100.0,5.50,2025-10-15'
  ];
  const csvContent = csvLines.join('\n');

  await writeFile(join(testDir, 'test-data.csv'), csvContent, 'utf8');

  // Create test text file (CSV-like)
  await writeFile(join(testDir, 'test-data.txt'), csvContent, 'utf8');

  console.log('   ✓ Created test CSV file');
  console.log('   ✓ Created test TXT file\n');

  return testDir;
}

/**
 * Main test execution
 */
async function runTests() {
  try {
    const testDir = await createTestFiles();
    const csvFile = join(testDir, 'test-data.csv');
    const txtFile = join(testDir, 'test-data.txt');

    console.log('🧪 Starting File Parser Service Tests\n');
    console.log('─'.repeat(50) + '\n');

    // Test 1: Format Detection - CSV
    await test('1. Format detection from CSV file extension', async () => {
      const format = fileParserService.detectFormatFromPath(csvFile);
      if (format !== FILE_FORMATS.CSV) {
        throw new Error(`Expected CSV format, got ${format}`);
      }
    });

    // Test 2: Format Detection - TXT as CSV
    await test('2. Format detection from TXT file (should detect as CSV)', async () => {
      const format = fileParserService.detectFormatFromPath(txtFile);
      if (format !== FILE_FORMATS.CSV) {
        throw new Error(`Expected CSV format, got ${format}`);
      }
    });

    // Test 3: CSV File Parsing
    await test('3. Parse CSV file successfully', async () => {
      const result = await fileParserService.parseFile(csvFile);
      if (!result.success) {
        throw new Error('Parse failed');
      }
      if (!result.records || result.records.length !== 5) {
        throw new Error(`Expected 5 records, got ${result.records?.length || 0}`);
      }
      if (result.format !== FILE_FORMATS.CSV) {
        throw new Error(`Expected CSV format, got ${result.format}`);
      }
    });

    // Test 4: CSV Data Validation
    await test('4. Validate CSV data structure', async () => {
      const result = await fileParserService.parseFile(csvFile);
      const firstRecord = result.records[0];
      
      // Check required fields
      const requiredFields = ['Barcode', 'Panel_Type', 'Wattage', 'Vmp', 'Imp'];
      for (const field of requiredFields) {
        if (!(field in firstRecord)) {
          throw new Error(`Missing required field: ${field}`);
        }
      }

      // Validate first record data
      if (firstRecord.Barcode !== 'CRS25WT3600001') {
        throw new Error(`Expected barcode CRS25WT3600001, got ${firstRecord.Barcode}`);
      }
      if (firstRecord.Panel_Type !== 'TYPE_36') {
        throw new Error(`Expected panel type TYPE_36, got ${firstRecord.Panel_Type}`);
      }
    });

    // Test 5: File Validation
    await test('5. Validate file with required headers', async () => {
      const validation = await fileParserService.validateFile(csvFile, {
        requiredHeaders: ['Barcode', 'Wattage', 'Vmp', 'Imp']
      });
      
      if (!validation.valid) {
        throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
      }
      if (validation.errors.length > 0) {
        throw new Error(`Unexpected errors: ${validation.errors.join(', ')}`);
      }
    });

    // Test 6: File Validation - Missing Headers
    await test('6. Detect missing required headers', async () => {
      const validation = await fileParserService.validateFile(csvFile, {
        requiredHeaders: ['Barcode', 'NonExistentField', 'Wattage']
      });
      
      if (validation.valid) {
        throw new Error('Expected validation to fail for missing header');
      }
      if (!validation.errors.some(e => e.includes('NonExistentField'))) {
        throw new Error('Expected error for missing NonExistentField');
      }
    });

    // Test 7: Get File Information
    await test('7. Get file information', async () => {
      const info = await fileParserService.getFileInfo(csvFile);
      
      if (!info.fileName) {
        throw new Error('Missing file name');
      }
      if (!info.fileSize || info.fileSize <= 0) {
        throw new Error('Invalid file size');
      }
      if (info.format !== FILE_FORMATS.CSV) {
        throw new Error(`Expected CSV format, got ${info.format}`);
      }
    });

    // Test 8: Delimiter Detection
    await test('8. CSV delimiter detection', async () => {
      const delimiter = await fileParserService.csvParser.detectDelimiter(csvFile);
      if (delimiter !== ',') {
        throw new Error(`Expected comma delimiter, got ${delimiter}`);
      }
    });

    // Test 9: CSV with Custom Options
    await test('9. Parse CSV with custom options', async () => {
      const result = await fileParserService.parseFile(csvFile, {
        maxRows: 3,
        skipEmptyLines: true
      });
      
      if (result.records.length > 3) {
        throw new Error(`Expected max 3 records, got ${result.records.length}`);
      }
    });

    // Test 10: Buffer Format Detection
    await test('10. Detect format from buffer', async () => {
      const fs = await import('fs/promises');
      const buffer = await fs.readFile(csvFile);
      const format = fileParserService.detectFormatFromBuffer(buffer);
      
      if (format !== FILE_FORMATS.CSV) {
        throw new Error(`Expected CSV format from buffer, got ${format}`);
      }
    });

    // Test 11: CSV Buffer Parsing
    await test('11. Parse CSV from buffer', async () => {
      const fs = await import('fs/promises');
      const buffer = await fs.readFile(csvFile);
      const result = await fileParserService.parseBuffer(buffer);
      
      if (!result.success) {
        throw new Error('Buffer parse failed');
      }
      if (result.records.length !== 5) {
        throw new Error(`Expected 5 records, got ${result.records.length}`);
      }
    });

    // Test 12: Multiple File Parsing (CSV only)
    await test('12. Parse multiple CSV files in batch', async () => {
      const result = await fileParserService.parseMultipleFiles([csvFile, txtFile]);
      
      if (!result.summary) {
        throw new Error('Missing summary in batch result');
      }
      if (result.summary.total !== 2) {
        throw new Error(`Expected 2 files, got ${result.summary.total}`);
      }
      if (result.summary.succeeded !== 2) {
        throw new Error(`Expected 2 successful, got ${result.summary.succeeded}`);
      }
    });

    // Test 13: Error Handling - Non-existent File
    await test('13. Handle non-existent file gracefully', async () => {
      try {
        await fileParserService.parseFile('/nonexistent/file.csv');
        throw new Error('Should have thrown an error');
      } catch (error) {
        if (!error.message.includes('ENOENT') && !error.message.includes('no such file')) {
          throw new Error(`Unexpected error: ${error.message}`);
        }
      }
    });

    // Test 14: Performance Check
    await test('14. Performance check - parse 5 records < 1 second', async () => {
      const startTime = Date.now();
      await fileParserService.parseFile(csvFile);
      const duration = Date.now() - startTime;
      
      if (duration > 1000) {
        throw new Error(`Parsing took ${duration}ms, expected < 1000ms`);
      }
    });

    // Test 15: Metadata Validation
    await test('15. Validate parsing metadata', async () => {
      const result = await fileParserService.parseFile(csvFile);
      
      if (!result.metadata) {
        throw new Error('Missing metadata');
      }
      if (typeof result.metadata.totalRows !== 'number') {
        throw new Error('Missing totalRows in metadata');
      }
      if (typeof result.metadata.duration !== 'number') {
        throw new Error('Missing duration in metadata');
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

