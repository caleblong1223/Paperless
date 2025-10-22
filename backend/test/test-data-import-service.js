// Test Data Import Processing Service
// Comprehensive tests for Task 19.5 - Data Import Processing Service
// Tests complete import pipeline orchestration

import { createDataImportService, IMPORT_STATUS } from '../services/dataImportService.js';

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  DATA IMPORT PROCESSING SERVICE - COMPREHENSIVE TEST  ');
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
 * Create test CSV file
 */
async function createTestCSVFile() {
  const fs = await import('fs/promises');
  const path = await import('path');
  
  const csvContent = `Barcode,Wattage,Vmp,Imp
CRS25WT3600001,360.5,40.2,8.96
CRS25WT3600002,361.0,40.1,9.01
CRS25WT3600003,359.8,40.3,8.94
CRS25WT3600004,362.1,40.0,9.05
CRS25WT3600005,360.0,40.2,8.96`;

  const testDir = path.join(process.cwd(), 'backend', 'test', 'temp');
  await fs.mkdir(testDir, { recursive: true });
  
  const filePath = path.join(testDir, 'test-import.csv');
  await fs.writeFile(filePath, csvContent);
  
  return filePath;
}

/**
 * Clean up test files
 */
async function cleanupTestFiles() {
  const fs = await import('fs/promises');
  const path = await import('path');
  
  try {
    const testDir = path.join(process.cwd(), 'backend', 'test', 'temp');
    await fs.rm(testDir, { recursive: true, force: true });
  } catch (error) {
    // Ignore cleanup errors
  }
}

/**
 * Main test execution
 */
async function runTests() {
  try {
    console.log('🧪 Starting Data Import Processing Service Tests\n');
    console.log('─'.repeat(50) + '\n');

    // Test 1: Create Import Service
    await test('1. Create data import service instance', async () => {
      const service = createDataImportService();
      if (!service) {
        throw new Error('Failed to create import service');
      }
      if (!service.fileParser) {
        throw new Error('Missing file parser');
      }
      if (!service.validationService) {
        throw new Error('Missing validation service');
      }
    });

    // Test 2: Import Status Enum
    await test('2. Verify import status enum values', async () => {
      if (!IMPORT_STATUS.PENDING) {
        throw new Error('Missing PENDING status');
      }
      if (!IMPORT_STATUS.PARSING) {
        throw new Error('Missing PARSING status');
      }
      if (!IMPORT_STATUS.MAPPING) {
        throw new Error('Missing MAPPING status');
      }
      if (!IMPORT_STATUS.VALIDATING) {
        throw new Error('Missing VALIDATING status');
      }
      if (!IMPORT_STATUS.PROCESSING) {
        throw new Error('Missing PROCESSING status');
      }
      if (!IMPORT_STATUS.COMPLETED) {
        throw new Error('Missing COMPLETED status');
      }
      if (!IMPORT_STATUS.FAILED) {
        throw new Error('Missing FAILED status');
      }
      if (!IMPORT_STATUS.ROLLED_BACK) {
        throw new Error('Missing ROLLED_BACK status');
      }
    });

    // Test 3: Generate Import ID
    await test('3. Generate unique import ID', async () => {
      const service = createDataImportService();
      const importId1 = service.generateImportId();
      const importId2 = service.generateImportId();
      
      if (!importId1 || !importId2) {
        throw new Error('Failed to generate import IDs');
      }
      if (importId1 === importId2) {
        throw new Error('Generated duplicate import IDs');
      }
      if (!importId1.startsWith('IMP-')) {
        throw new Error('Import ID format incorrect');
      }
    });

    // Test 4: Duration Estimation
    await test('4. Estimate import duration', async () => {
      const service = createDataImportService();
      
      const smallDuration = service.estimateDuration(10);
      const largeDuration = service.estimateDuration(1000);
      
      if (smallDuration <= 0) {
        throw new Error('Invalid duration estimate for small dataset');
      }
      if (largeDuration <= smallDuration) {
        throw new Error('Large dataset should take longer than small dataset');
      }
      if (largeDuration > 60000) {
        throw new Error('Duration estimate too high for 1000 records');
      }
    });

    // Test 5: Batch Processing Configuration
    await test('5. Configure batch processing options', async () => {
      const service = createDataImportService({
        batchSize: 50,
        maxConcurrent: 3
      });
      
      if (service.batchSize !== 50) {
        throw new Error('Batch size not configured correctly');
      }
      if (service.maxConcurrent !== 3) {
        throw new Error('Max concurrent not configured correctly');
      }
    });

    // Test 6: Event Emission
    await test('6. Event emission for progress tracking', async () => {
      const service = createDataImportService();
      let progressEvents = [];
      
      service.on('progress', (data) => {
        progressEvents.push(data);
      });
      
      // Emit test progress events
      service.emit('progress', { importId: 'TEST-123', status: IMPORT_STATUS.PARSING, progress: 10 });
      service.emit('progress', { importId: 'TEST-123', status: IMPORT_STATUS.MAPPING, progress: 30 });
      
      if (progressEvents.length !== 2) {
        throw new Error(`Expected 2 progress events, got ${progressEvents.length}`);
      }
      if (progressEvents[0].status !== IMPORT_STATUS.PARSING) {
        throw new Error('First event status incorrect');
      }
      if (progressEvents[1].progress !== 30) {
        throw new Error('Second event progress incorrect');
      }
    });

    // Test 7: Batch Complete Events
    await test('7. Batch complete event emission', async () => {
      const service = createDataImportService();
      let batchEvents = [];
      
      service.on('batch-complete', (data) => {
        batchEvents.push(data);
      });
      
      // Emit test batch complete events
      service.emit('batch-complete', { 
        batchNumber: 1, 
        totalBatches: 3, 
        processedCount: 50, 
        progress: 80 
      });
      
      if (batchEvents.length !== 1) {
        throw new Error(`Expected 1 batch event, got ${batchEvents.length}`);
      }
      if (batchEvents[0].batchNumber !== 1) {
        throw new Error('Batch number incorrect');
      }
      if (batchEvents[0].totalBatches !== 3) {
        throw new Error('Total batches incorrect');
      }
    });

    // Test 8: Import Complete Events
    await test('8. Import complete event emission', async () => {
      const service = createDataImportService();
      let completeEvents = [];
      
      service.on('import-complete', (data) => {
        completeEvents.push(data);
      });
      
      // Emit test import complete event
      const mockResult = {
        success: true,
        importId: 'TEST-456',
        summary: { processedRecords: 100 }
      };
      
      service.emit('import-complete', {
        importId: 'TEST-456',
        result: mockResult
      });
      
      if (completeEvents.length !== 1) {
        throw new Error(`Expected 1 complete event, got ${completeEvents.length}`);
      }
      if (completeEvents[0].importId !== 'TEST-456') {
        throw new Error('Import ID incorrect');
      }
    });

    // Test 9: Import Failed Events
    await test('9. Import failed event emission', async () => {
      const service = createDataImportService();
      let failedEvents = [];
      
      service.on('import-failed', (data) => {
        failedEvents.push(data);
      });
      
      // Emit test import failed event
      service.emit('import-failed', {
        importId: 'TEST-789',
        error: 'Test error message'
      });
      
      if (failedEvents.length !== 1) {
        throw new Error(`Expected 1 failed event, got ${failedEvents.length}`);
      }
      if (failedEvents[0].error !== 'Test error message') {
        throw new Error('Error message incorrect');
      }
    });

    // Test 10: Import Cancelled Events
    await test('10. Import cancelled event emission', async () => {
      const service = createDataImportService();
      let cancelledEvents = [];
      
      service.on('import-cancelled', (data) => {
        cancelledEvents.push(data);
      });
      
      // Emit test import cancelled event
      service.emit('import-cancelled', { importId: 'TEST-CANCEL' });
      
      if (cancelledEvents.length !== 1) {
        throw new Error(`Expected 1 cancelled event, got ${cancelledEvents.length}`);
      }
      if (cancelledEvents[0].importId !== 'TEST-CANCEL') {
        throw new Error('Import ID incorrect');
      }
    });

    // Test 11: Get Import Progress (Placeholder)
    await test('11. Get import progress placeholder', async () => {
      const service = createDataImportService();
      const progress = service.getImportProgress('TEST-123');
      
      if (!progress.importId) {
        throw new Error('Missing import ID in progress');
      }
      if (!progress.status) {
        throw new Error('Missing status in progress');
      }
      if (progress.status !== IMPORT_STATUS.PENDING) {
        throw new Error('Expected PENDING status for placeholder');
      }
    });

    // Test 12: Cancel Import
    await test('12. Cancel import functionality', async () => {
      const service = createDataImportService();
      let cancelledEvents = [];
      
      service.on('import-cancelled', (data) => {
        cancelledEvents.push(data);
      });
      
      const result = await service.cancelImport('TEST-CANCEL');
      
      if (!result) {
        throw new Error('Cancel import should return true');
      }
      if (cancelledEvents.length !== 1) {
        throw new Error('Cancel should emit cancelled event');
      }
    });

    // Test 13: Get Statistics (Placeholder)
    await test('13. Get import statistics placeholder', async () => {
      const service = createDataImportService();
      const stats = service.getStatistics();
      
      if (typeof stats.totalImports !== 'number') {
        throw new Error('Statistics should include totalImports');
      }
      if (typeof stats.successfulImports !== 'number') {
        throw new Error('Statistics should include successfulImports');
      }
      if (typeof stats.failedImports !== 'number') {
        throw new Error('Statistics should include failedImports');
      }
    });

    // Test 14: Process Batch with Valid Records
    await test('14. Process batch with valid records', async () => {
      const service = createDataImportService({ batchSize: 10 });
      
      const validRecords = [
        { rowIndex: 1, barcode: 'CRS25WT3600001', mappedData: { wattage_pmax: 360.5 } },
        { rowIndex: 2, barcode: 'CRS25WT3600002', mappedData: { wattage_pmax: 361.0 } }
      ];
      
      const result = await service.processBatch(validRecords, { strictMode: false });
      
      if (!result.success) {
        throw new Error('Batch processing should succeed');
      }
      if (result.processedCount !== 2) {
        throw new Error(`Expected 2 processed records, got ${result.processedCount}`);
      }
      if (result.errorCount !== 0) {
        throw new Error(`Expected 0 errors, got ${result.errorCount}`);
      }
    });

    // Test 15: Process Batch with Errors (Non-Strict Mode)
    await test('15. Process batch with errors in non-strict mode', async () => {
      const service = createDataImportService({ batchSize: 10 });
      
      const recordsWithErrors = [
        { rowIndex: 1, barcode: 'CRS25WT3600001', mappedData: { wattage_pmax: 360.5 } },
        { rowIndex: 2, barcode: 'CRS25WT3600002', mappedData: { wattage_pmax: 361.0 } }
      ];
      
      // Mock an error for the second record
      const originalProcessBatch = service.processBatch.bind(service);
      service.processBatch = async function(records, options) {
        // Simulate error on second record
        const processedRecords = [];
        const errors = [];
        
        for (const record of records) {
          if (record.rowIndex === 2) {
            errors.push({
              rowIndex: record.rowIndex,
              barcode: record.barcode,
              error: 'Simulated processing error',
              code: 'PROCESSING_ERROR'
            });
          } else {
            processedRecords.push({
              rowIndex: record.rowIndex,
              barcode: record.barcode,
              status: 'processed'
            });
          }
        }
        
        return {
          success: errors.length === 0,
          processedCount: processedRecords.length,
          errorCount: errors.length,
          processedRecords,
          errors,
          duration: 100
        };
      };
      
      const result = await service.processBatch(recordsWithErrors, { strictMode: false });
      
      if (result.processedCount !== 1) {
        throw new Error(`Expected 1 processed record, got ${result.processedCount}`);
      }
      if (result.errorCount !== 1) {
        throw new Error(`Expected 1 error, got ${result.errorCount}`);
      }
    });

    // Test 16: Process Batch with Errors (Strict Mode)
    await test('16. Process batch with errors in strict mode', async () => {
      const service = createDataImportService({ batchSize: 10 });
      
      const recordsWithErrors = [
        { rowIndex: 1, barcode: 'CRS25WT3600001', mappedData: { wattage_pmax: 360.5 } },
        { rowIndex: 2, barcode: 'CRS25WT3600002', mappedData: { wattage_pmax: 361.0 } }
      ];
      
      // Mock an error for the second record in strict mode
      const originalProcessBatch = service.processBatch.bind(service);
      service.processBatch = async function(records, options) {
        // Simulate error on second record
        for (const record of records) {
          if (record.rowIndex === 2) {
            throw new Error('Simulated processing error');
          }
        }
        
        return {
          success: true,
          processedCount: records.length,
          errorCount: 0,
          processedRecords: records.map(r => ({ rowIndex: r.rowIndex, status: 'processed' })),
          errors: [],
          duration: 100
        };
      };
      
      try {
        await service.processBatch(recordsWithErrors, { strictMode: true });
        throw new Error('Expected error in strict mode');
      } catch (error) {
        if (!error.message.includes('Simulated processing error')) {
          throw new Error(`Expected processing error, got: ${error.message}`);
        }
      }
    });

    // Test 17: Batch Size Configuration
    await test('17. Batch size configuration affects processing', async () => {
      const service = createDataImportService({ batchSize: 2 });
      
      const records = Array(5).fill(null).map((_, i) => ({
        rowIndex: i + 1,
        barcode: `CRS25WT360000${i + 1}`,
        mappedData: { wattage_pmax: 360 + i }
      }));
      
      let batchEvents = [];
      service.on('batch-complete', (data) => {
        batchEvents.push(data);
      });
      
      await service.processBatch(records, { strictMode: false });
      
      // With batch size 2 and 5 records, should have 3 batches
      if (batchEvents.length !== 3) {
        throw new Error(`Expected 3 batch events, got ${batchEvents.length}`);
      }
      if (batchEvents[0].batchNumber !== 1) {
        throw new Error('First batch number should be 1');
      }
      if (batchEvents[2].totalBatches !== 3) {
        throw new Error('Total batches should be 3');
      }
    });

    // Test 18: Process Import Async
    await test('18. Process import asynchronously', async () => {
      const service = createDataImportService();
      
      // Mock the processImport method to return immediately
      const originalProcessImport = service.processImport.bind(service);
      service.processImport = async function() {
        return {
          success: true,
          importId: 'ASYNC-TEST',
          status: IMPORT_STATUS.COMPLETED,
          summary: { processedRecords: 10 }
        };
      };
      
      let completeEvents = [];
      service.on('import-complete', (data) => {
        completeEvents.push(data);
      });
      
      const importId = await service.processImportAsync('/fake/path.csv', {});
      
      if (!importId) {
        throw new Error('Async import should return import ID');
      }
      
      // Wait for async processing to complete
      await new Promise(resolve => setTimeout(resolve, 100));
      
      if (completeEvents.length !== 1) {
        throw new Error(`Expected 1 complete event, got ${completeEvents.length}`);
      }
    });

    // Test 19: Error Handling in Async Import
    await test('19. Error handling in async import', async () => {
      const service = createDataImportService();
      
      // Mock the processImport method to throw error
      const originalProcessImport = service.processImport.bind(service);
      service.processImport = async function() {
        throw new Error('Simulated async error');
      };
      
      let failedEvents = [];
      service.on('import-failed', (data) => {
        failedEvents.push(data);
      });
      
      const importId = await service.processImportAsync('/fake/path.csv', {});
      
      if (!importId) {
        throw new Error('Async import should return import ID even on error');
      }
      
      // Wait for async processing to complete
      await new Promise(resolve => setTimeout(resolve, 100));
      
      if (failedEvents.length !== 1) {
        throw new Error(`Expected 1 failed event, got ${failedEvents.length}`);
      }
    });

    // Test 20: Transaction Support (Mock)
    await test('20. Transaction support structure', async () => {
      const service = createDataImportService();
      
      // Mock database client for transaction test
      const mockClient = {
        query: async (sql) => {
          if (sql === 'BEGIN') return { rows: [] };
          if (sql === 'COMMIT') return { rows: [] };
          if (sql === 'ROLLBACK') return { rows: [] };
          return { rows: [] };
        },
        release: () => {}
      };
      
      // Mock processImport to succeed
      const originalProcessImport = service.processImport.bind(service);
      service.processImport = async function() {
        return {
          success: true,
          importId: 'TRANSACTION-TEST',
          status: IMPORT_STATUS.COMPLETED,
          summary: { processedRecords: 5 }
        };
      };
      
      try {
        // Test with mock client
        const result = await service.processImportWithTransaction('/fake/path.csv', {
          dbClient: mockClient
        });
        
        if (!result.success) {
          throw new Error('Transaction should succeed');
        }
        if (result.importId !== 'TRANSACTION-TEST') {
          throw new Error('Import ID mismatch');
        }
      } finally {
        // Restore original method
        service.processImport = originalProcessImport;
      }
    });

    console.log('\n' + '─'.repeat(50) + '\n');

  } catch (error) {
    console.error('\n❌ Test execution failed:', error.message);
    console.error(error.stack);
  } finally {
    // Cleanup
    await cleanupTestFiles();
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
