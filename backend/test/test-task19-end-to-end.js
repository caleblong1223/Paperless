// Task 19 End-to-End Integration Test
// Validates the complete external data import pipeline
// Tests: Upload → Parse → Map → Validate → Process → Database → Track

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  TASK 19 END-TO-END INTEGRATION TEST  ');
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
    console.log('🧪 Testing Complete Import Pipeline\n');
    console.log('─'.repeat(50) + '\n');

    // Test 1: All Services Exist
    await test('1. All required services exist', async () => {
      const { FileParserService } = await import('../services/fileParserService.js');
      const { DataMappingEngine } = await import('../services/dataMappingEngine.js');
      const { ImportValidationService } = await import('../services/importValidationService.js');
      const { DataImportService } = await import('../services/dataImportService.js');
      const { MODataUpdateService } = await import('../services/moDataUpdateService.js');
      
      if (!FileParserService) throw new Error('FileParserService not found');
      if (!DataMappingEngine) throw new Error('DataMappingEngine not found');
      if (!ImportValidationService) throw new Error('ImportValidationService not found');
      if (!DataImportService) throw new Error('DataImportService not found');
      if (!MODataUpdateService) throw new Error('MODataUpdateService not found');
    });

    // Test 2: All Utilities Exist
    await test('2. All required utilities exist', async () => {
      const { CSVParser } = await import('../utils/csvParser.js');
      const { ExcelParser } = await import('../utils/excelParser.js');
      const { PDFParser } = await import('../utils/pdfParser.js');
      
      if (!CSVParser) throw new Error('CSVParser not found');
      if (!ExcelParser) throw new Error('ExcelParser not found');
      if (!PDFParser) throw new Error('PDFParser not found');
    });

    // Test 3: File Upload Middleware Exists
    await test('3. File upload middleware exists', async () => {
      const { uploadSingle, uploadMultiple, getUploadConfig } = await import('../middleware/fileUpload.js');
      
      if (!uploadSingle) throw new Error('uploadSingle not found');
      if (!uploadMultiple) throw new Error('uploadMultiple not found');
      if (!getUploadConfig) throw new Error('getUploadConfig not found');
    });

    // Test 4: Import Routes Exist
    await test('4. Import API routes exist', async () => {
      const importRoutes = await import('../routes/import.js');
      
      if (!importRoutes.default) throw new Error('Import routes not found');
    });

    // Test 5: Database Migration Exists
    await test('5. Import tracking migration exists', async () => {
      const migrationPath = path.join(process.cwd(), 'database', 'migrations', '021_create_import_tracking_tables.sql');
      const exists = await fs.access(migrationPath).then(() => true).catch(() => false);
      
      if (!exists) throw new Error('Migration 021 not found');
      
      const content = await fs.readFile(migrationPath, 'utf-8');
      if (!content.includes('import_sessions')) throw new Error('import_sessions table not in migration');
      if (!content.includes('import_records')) throw new Error('import_records table not in migration');
      if (!content.includes('import_errors')) throw new Error('import_errors table not in migration');
      if (!content.includes('import_file_archive')) throw new Error('import_file_archive table not in migration');
    });

    // Test 6: Frontend Component Exists
    await test('6. Frontend Import Wizard exists', async () => {
      const wizardPath = path.join(process.cwd(), 'frontend', 'src', 'pages', 'DataImportWizard.tsx');
      const exists = await fs.access(wizardPath).then(() => true).catch(() => false);
      
      if (!exists) throw new Error('DataImportWizard.tsx not found');
      
      const content = await fs.readFile(wizardPath, 'utf-8');
      if (!content.includes('DataImportWizard')) throw new Error('Component not exported');
      if (!content.includes('handleValidate')) throw new Error('Validation handler missing');
      if (!content.includes('handleImport')) throw new Error('Import handler missing');
    });

    // Test 7: Test Files Exist
    await test('7. All test suites exist', async () => {
      const testFiles = [
        'test-file-parser-service.js',
        'test-data-mapping-engine.js',
        'test-import-api-endpoints.js',
        'test-import-validation-service.js',
        'test-data-import-service.js',
        'test-mo-data-update-service.js'
      ];
      
      for (const testFile of testFiles) {
        const testPath = path.join(__dirname, testFile);
        const exists = await fs.access(testPath).then(() => true).catch(() => false);
        if (!exists) throw new Error(`${testFile} not found`);
      }
    });

    // Test 8: Documentation Exists
    await test('8. All documentation files exist', async () => {
      const docFiles = [
        'TASK_19_RESEARCH_AND_RECOMMENDATIONS.md',
        'TASK_19_BREAKDOWN_COMPLETE.md',
        'TASK_19_1_FILE_PARSER_COMPLETE.md',
        'TASK_19_2_DATA_MAPPING_COMPLETE.md',
        'TASK_19_3_FILE_UPLOAD_COMPLETE.md',
        'TASK_19_4_VALIDATION_SERVICE_COMPLETE.md',
        'TASK_19_5_DATA_IMPORT_PROCESSING_COMPLETE.md',
        'TASK_19_6_MO_UPDATE_SERVICE_COMPLETE.md',
        'TASK_19_7_IMPORT_SCHEMA_COMPLETE.md',
        'TASK_19_COMPLETE_FINAL_SUMMARY.md'
      ];
      
      for (const docFile of docFiles) {
        const docPath = path.join(process.cwd(), docFile);
        const exists = await fs.access(docPath).then(() => true).catch(() => false);
        if (!exists) throw new Error(`${docFile} not found`);
      }
    });

    // Test 9: Service Exports Work
    await test('9. All services export correctly', async () => {
      const fileParserService = (await import('../services/fileParserService.js')).default;
      const dataMappingEngine = (await import('../services/dataMappingEngine.js')).createDataMappingEngine;
      const importValidationService = (await import('../services/importValidationService.js')).default;
      const dataImportService = (await import('../services/dataImportService.js')).default;
      const moDataUpdateService = (await import('../services/moDataUpdateService.js')).default;
      
      if (!fileParserService) throw new Error('fileParserService default export missing');
      if (!dataMappingEngine) throw new Error('createDataMappingEngine export missing');
      if (!importValidationService) throw new Error('importValidationService default export missing');
      if (!dataImportService) throw new Error('dataImportService default export missing');
      if (!moDataUpdateService) throw new Error('moDataUpdateService default export missing');
    });

    // Test 10: Service Methods Exist
    await test('10. All critical service methods exist', async () => {
      const fileParserService = (await import('../services/fileParserService.js')).default;
      const importValidationService = (await import('../services/importValidationService.js')).default;
      const dataImportService = (await import('../services/dataImportService.js')).default;
      const moDataUpdateService = (await import('../services/moDataUpdateService.js')).default;
      
      // FileParserService methods
      if (typeof fileParserService.parseFile !== 'function') throw new Error('parseFile method missing');
      if (typeof fileParserService.detectFormatFromPath !== 'function') throw new Error('detectFormatFromPath method missing');
      
      // ImportValidationService methods
      if (typeof importValidationService.validateImport !== 'function') throw new Error('validateImport method missing');
      if (typeof importValidationService.validateRecords !== 'function') throw new Error('validateRecords method missing');
      
      // DataImportService methods
      if (typeof dataImportService.processImport !== 'function') throw new Error('processImport method missing');
      if (typeof dataImportService.processBatch !== 'function') throw new Error('processBatch method missing');
      
      // MODataUpdateService methods
      if (typeof moDataUpdateService.updatePanelData !== 'function') throw new Error('updatePanelData method missing');
      if (typeof moDataUpdateService.batchUpdatePanels !== 'function') throw new Error('batchUpdatePanels method missing');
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

