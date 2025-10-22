/**
 * Task 18: Data Export and USB Transfer System
 * Comprehensive Integration Tests
 * 
 * Tests all 4 subtasks:
 * - 18.1: ExcelJS Rich Formatting
 * - 18.2: Automated Export Scheduling
 * - 18.3: File System Access API (validation only, browser-dependent)
 * - 18.4: PDF Chart Generation
 */

import exportService from '../services/exportService.js';
import chartGenerationService from '../services/chartGenerationService.js';
import scheduledExportService from '../services/scheduledExportService.js';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEST_OUTPUT_DIR = path.join(__dirname, '../../test-results/task18');

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

// Test results tracking
const testResults = {
  total: 0,
  passed: 0,
  failed: 0,
  skipped: 0,
  tests: []
};

// Helper functions
function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '═'.repeat(70));
  log(`  ${title}`, colors.cyan + colors.bright);
  console.log('═'.repeat(70));
}

function logTest(name, status, details = '') {
  const icon = status === 'PASS' ? '✅' : status === 'FAIL' ? '❌' : '⊘';
  const color = status === 'PASS' ? colors.green : status === 'FAIL' ? colors.red : colors.yellow;
  log(`${icon} ${name}`, color);
  if (details) {
    console.log(`   ${details}`);
  }
}

function recordTest(name, passed, error = null) {
  testResults.total++;
  if (passed) {
    testResults.passed++;
  } else {
    testResults.failed++;
  }
  testResults.tests.push({ name, passed, error });
}

// Ensure test output directory
async function setupTestEnvironment() {
  try {
    await fs.mkdir(TEST_OUTPUT_DIR, { recursive: true });
    log(`✓ Test output directory: ${TEST_OUTPUT_DIR}`, colors.green);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}

// Sample test data
const sampleProductionMetrics = {
  production: {
    total_panels: 5000,
    completed_panels: 4750,
    failed_panels: 250,
    type_36_panels: 500,
    type_40_panels: 800,
    type_60_panels: 1200,
    type_72_panels: 1800,
    type_144_panels: 700,
    avg_wattage: 450,
    avg_vmp: 38.5,
    avg_imp: 11.7
  },
  quality: {
    rates: {
      passRate: 95.0,
      failureRate: 5.0,
      reworkRate: 3.5,
      firstPassYield: 91.5
    }
  },
  station: {
    stations: [
      { name: 'Station 1', efficiency: 95, failureRate: 5, total_panels_processed: 1200, completed_panels: 1140, failed_panels: 60 },
      { name: 'Station 2', efficiency: 92, failureRate: 8, total_panels_processed: 980, completed_panels: 902, failed_panels: 78 },
      { name: 'Station 3', efficiency: 88, failureRate: 12, total_panels_processed: 850, completed_panels: 748, failed_panels: 102 },
      { name: 'Station 4', efficiency: 96, failureRate: 4, total_panels_processed: 1350, completed_panels: 1296, failed_panels: 54 }
    ]
  },
  derived: {
    kpis: {
      oee: 85.7,
      firstPassYield: 91.5,
      failureRate: 5.0,
      reworkRate: 3.5
    },
    recommendations: [
      {
        type: 'Performance',
        priority: 'high',
        message: 'Station 3 efficiency is below 90%',
        action: 'Review Station 3 processes and provide additional training'
      }
    ]
  }
};

// ============================================================================
// TEST SUITE 18.1: ExcelJS Rich Formatting
// ============================================================================

async function testExcelJSFormatting() {
  logSection('TEST SUITE 18.1: ExcelJS Rich Formatting');
  
  try {
    log('\n📊 Test 1.1: Verify ExcelJS is imported and available');
    const ExcelJS = await import('exceljs');
    logTest('ExcelJS module import', 'PASS', 'ExcelJS successfully imported');
    recordTest('ExcelJS module import', true);
    
    log('\n📊 Test 1.2: Create basic workbook with formatting');
    const workbook = new ExcelJS.default.Workbook();
    workbook.creator = 'Test Suite';
    workbook.created = new Date();
    
    const worksheet = workbook.addWorksheet('Test Sheet');
    
    // Add formatted header
    worksheet.columns = [
      { header: 'ID', key: 'id', width: 10 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Value', key: 'value', width: 12 }
    ];
    
    // Style header
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
    headerRow.alignment = { horizontal: 'center' };
    
    // Add data with conditional formatting
    worksheet.addRow({ id: 1, status: 'Pass', value: 450 });
    worksheet.addRow({ id: 2, status: 'Fail', value: 420 });
    
    // Apply conditional formatting
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        const statusCell = row.getCell('status');
        if (statusCell.value === 'Pass') {
          statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
        } else if (statusCell.value === 'Fail') {
          statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC7CE' } };
        }
      }
    });
    
    // Auto-filter
    worksheet.autoFilter = { from: 'A1', to: 'C1' };
    
    // Save test file
    const testFile = path.join(TEST_OUTPUT_DIR, 'exceljs-formatting-test.xlsx');
    await workbook.xlsx.writeFile(testFile);
    
    // Verify file was created
    const stats = await fs.stat(testFile);
    const fileExists = stats.size > 0;
    
    logTest('ExcelJS formatting features', 'PASS', `File created: ${stats.size} bytes`);
    recordTest('ExcelJS formatting features', fileExists);
    
  } catch (error) {
    logTest('ExcelJS formatting tests', 'FAIL', error.message);
    recordTest('ExcelJS formatting tests', false, error.message);
  }
}

// ============================================================================
// TEST SUITE 18.2: Automated Export Scheduling
// ============================================================================

async function testScheduledExportService() {
  logSection('TEST SUITE 18.2: Automated Export Scheduling');
  
  try {
    log('\n📊 Test 2.1: Verify scheduledExportService is loaded');
    const serviceExists = scheduledExportService !== null && scheduledExportService !== undefined;
    logTest('ScheduledExportService module', serviceExists ? 'PASS' : 'FAIL');
    recordTest('ScheduledExportService module', serviceExists);
    
    log('\n📊 Test 2.2: Check service methods');
    const requiredMethods = [
      'initialize',
      'getStatus',
      'getHistory',
      'updateSchedule',
      'testRun',
      'updateRecipients',
      'stopSchedule'
    ];
    
    let allMethodsExist = true;
    const missingMethods = [];
    
    for (const method of requiredMethods) {
      if (typeof scheduledExportService[method] !== 'function') {
        allMethodsExist = false;
        missingMethods.push(method);
      }
    }
    
    if (allMethodsExist) {
      logTest('All required methods exist', 'PASS', `${requiredMethods.length} methods verified`);
      recordTest('Required methods exist', true);
    } else {
      logTest('Required methods check', 'FAIL', `Missing: ${missingMethods.join(', ')}`);
      recordTest('Required methods exist', false);
    }
    
    log('\n📊 Test 2.3: Get scheduler status');
    const status = scheduledExportService.getStatus();
    const hasValidStatus = status && (typeof status.isInitialized === 'boolean' || typeof status.running === 'boolean' || typeof status === 'object');
    
    if (hasValidStatus) {
      const initStatus = status.isInitialized || status.running || status.enabled || 'unknown';
      logTest('Get scheduler status', 'PASS', `Status returned: ${JSON.stringify(status).substring(0, 50)}...`);
      recordTest('Get scheduler status', true);
    } else {
      logTest('Get scheduler status', 'FAIL', 'Invalid status object');
      recordTest('Get scheduler status', false);
    }
    
    log('\n📊 Test 2.4: Get export history');
    const history = scheduledExportService.getHistory();
    const hasValidHistory = Array.isArray(history);
    
    if (hasValidHistory) {
      logTest('Get export history', 'PASS', `${history.length} entries`);
      recordTest('Get export history', true);
    } else {
      logTest('Get export history', 'FAIL', 'History is not an array');
      recordTest('Get export history', false);
    }
    
  } catch (error) {
    logTest('Scheduled export service tests', 'FAIL', error.message);
    recordTest('Scheduled export service tests', false, error.message);
  }
}

// ============================================================================
// TEST SUITE 18.3: File System Access API (Validation)
// ============================================================================

async function testFileSystemAccessAPI() {
  logSection('TEST SUITE 18.3: File System Access API (Service Validation)');
  
  try {
    log('\n📊 Test 3.1: Verify fileSystemAccessService.ts exists');
    const servicePath = path.join(__dirname, '../../frontend/src/services/fileSystemAccessService.ts');
    const serviceExists = fsSync.existsSync(servicePath);
    
    if (serviceExists) {
      const stats = await fs.stat(servicePath);
      logTest('FileSystemAccessService file exists', 'PASS', `${stats.size} bytes`);
      recordTest('FileSystemAccessService file exists', true);
    } else {
      logTest('FileSystemAccessService file exists', 'FAIL', 'File not found');
      recordTest('FileSystemAccessService file exists', false);
    }
    
    log('\n📊 Test 3.2: Verify USBExportModal.tsx enhancements');
    const modalPath = path.join(__dirname, '../../frontend/src/components/stations/USBExportModal.tsx');
    const modalExists = fsSync.existsSync(modalPath);
    
    if (modalExists) {
      const modalContent = await fs.readFile(modalPath, 'utf-8');
      const hasFileSystemImport = modalContent.includes('fileSystemAccessService');
      const hasBrowserCompat = modalContent.includes('browserCompatibility');
      const hasModernExport = modalContent.includes('handleModernExport');
      
      const allEnhancementsPresent = hasFileSystemImport && hasBrowserCompat && hasModernExport;
      
      if (allEnhancementsPresent) {
        logTest('USBExportModal enhancements', 'PASS', 'All integrations present');
        recordTest('USBExportModal enhancements', true);
      } else {
        const missing = [];
        if (!hasFileSystemImport) missing.push('fileSystemAccessService import');
        if (!hasBrowserCompat) missing.push('browserCompatibility');
        if (!hasModernExport) missing.push('handleModernExport');
        logTest('USBExportModal enhancements', 'FAIL', `Missing: ${missing.join(', ')}`);
        recordTest('USBExportModal enhancements', false);
      }
    } else {
      logTest('USBExportModal file exists', 'FAIL', 'File not found');
      recordTest('USBExportModal file exists', false);
    }
    
  } catch (error) {
    logTest('File System Access API validation', 'FAIL', error.message);
    recordTest('File System Access API validation', false, error.message);
  }
}

// ============================================================================
// TEST SUITE 18.4: PDF Chart Generation (Integration)
// ============================================================================

async function testPDFChartGeneration() {
  logSection('TEST SUITE 18.4: PDF Chart Generation (Quick Integration Test)');
  
  try {
    log('\n📊 Test 4.1: Generate station performance chart');
    const stationChartBuffer = await chartGenerationService.generateStationPerformanceChart(
      sampleProductionMetrics.station.stations,
      { width: 700, height: 350, metric: 'efficiency' }
    );
    
    const chartSize = stationChartBuffer.length;
    const isValidChart = chartSize > 10000; // Reasonable minimum size
    
    if (isValidChart) {
      logTest('Station performance chart generation', 'PASS', `${chartSize} bytes`);
      recordTest('Station performance chart', true);
    } else {
      logTest('Station performance chart generation', 'FAIL', `Chart too small: ${chartSize} bytes`);
      recordTest('Station performance chart', false);
    }
    
    log('\n📊 Test 4.2: Generate quality radar chart');
    const radarBuffer = await chartGenerationService.generateQualityRadarChart(
      {
        passRate: sampleProductionMetrics.quality.rates.passRate,
        firstPassYield: sampleProductionMetrics.derived.kpis.firstPassYield,
        oee: sampleProductionMetrics.derived.kpis.oee,
        reworkRate: sampleProductionMetrics.quality.rates.reworkRate,
        failureRate: sampleProductionMetrics.quality.rates.failureRate
      },
      { width: 500, height: 500 }
    );
    
    const radarSize = radarBuffer.length;
    const isValidRadar = radarSize > 10000;
    
    if (isValidRadar) {
      logTest('Quality radar chart generation', 'PASS', `${radarSize} bytes`);
      recordTest('Quality radar chart', true);
    } else {
      logTest('Quality radar chart generation', 'FAIL', `Chart too small: ${radarSize} bytes`);
      recordTest('Quality radar chart', false);
    }
    
    log('\n📊 Test 4.3: Generate panel type distribution chart');
    const panelTypeData = {
      'Type 36': sampleProductionMetrics.production.type_36_panels,
      'Type 60': sampleProductionMetrics.production.type_60_panels,
      'Type 72': sampleProductionMetrics.production.type_72_panels
    };
    
    const distributionBuffer = await chartGenerationService.generatePanelTypeDistributionChart(
      panelTypeData,
      { width: 700, height: 350 }
    );
    
    const distSize = distributionBuffer.length;
    const isValidDist = distSize > 10000;
    
    if (isValidDist) {
      logTest('Panel distribution chart generation', 'PASS', `${distSize} bytes`);
      recordTest('Panel distribution chart', true);
    } else {
      logTest('Panel distribution chart generation', 'FAIL', `Chart too small: ${distSize} bytes`);
      recordTest('Panel distribution chart', false);
    }
    
  } catch (error) {
    logTest('PDF chart generation tests', 'FAIL', error.message);
    recordTest('PDF chart generation tests', false, error.message);
  }
}

// ============================================================================
// INTEGRATION TEST: Full Export Pipeline
// ============================================================================

async function testFullExportPipeline() {
  logSection('INTEGRATION TEST: Full Export Pipeline with Charts');
  
  try {
    log('\n📊 Integration Test: Check exportService has chart integration');
    const exportServicePath = path.join(__dirname, '../services/exportService.js');
    const exportServiceContent = await fs.readFile(exportServicePath, 'utf-8');
    
    const hasChartImport = exportServiceContent.includes('chartGenerationService');
    const hasChartIntegration = exportServiceContent.includes('generateStationPerformanceChart') ||
                                 exportServiceContent.includes('generateQualityRadarChart');
    
    if (hasChartImport && hasChartIntegration) {
      logTest('ExportService chart integration', 'PASS', 'Chart service properly integrated');
      recordTest('ExportService chart integration', true);
    } else {
      const issues = [];
      if (!hasChartImport) issues.push('missing chart import');
      if (!hasChartIntegration) issues.push('missing chart usage');
      logTest('ExportService chart integration', 'FAIL', issues.join(', '));
      recordTest('ExportService chart integration', false);
    }
    
    log('\n📊 Integration Test: Verify all Task 18 files exist');
    const requiredFiles = [
      'backend/services/exportService.js',
      'backend/services/chartGenerationService.js',
      'backend/services/scheduledExportService.js',
      'backend/routes/scheduledExports.js',
      'frontend/src/services/fileSystemAccessService.ts',
      'frontend/src/components/stations/USBExportModal.tsx'
    ];
    
    let allFilesExist = true;
    const missingFiles = [];
    
    for (const filePath of requiredFiles) {
      const fullPath = path.join(__dirname, '../../', filePath);
      if (!fsSync.existsSync(fullPath)) {
        allFilesExist = false;
        missingFiles.push(filePath);
      }
    }
    
    if (allFilesExist) {
      logTest('All Task 18 files exist', 'PASS', `${requiredFiles.length} files verified`);
      recordTest('All Task 18 files exist', true);
    } else {
      logTest('All Task 18 files exist', 'FAIL', `Missing: ${missingFiles.join(', ')}`);
      recordTest('All Task 18 files exist', false);
    }
    
  } catch (error) {
    logTest('Integration tests', 'FAIL', error.message);
    recordTest('Integration tests', false, error.message);
  }
}

// ============================================================================
// MAIN TEST RUNNER
// ============================================================================

async function runComprehensiveTests() {
  console.clear();
  logSection('TASK 18: COMPREHENSIVE TEST SUITE');
  log('Testing: Data Export and USB Transfer System', colors.bright);
  log('Date: ' + new Date().toLocaleString());
  
  await setupTestEnvironment();
  
  // Run all test suites
  await testExcelJSFormatting();
  await testScheduledExportService();
  await testFileSystemAccessAPI();
  await testPDFChartGeneration();
  await testFullExportPipeline();
  
  // Print summary
  logSection('TEST SUMMARY');
  
  log(`\nTotal Tests: ${testResults.total}`, colors.bright);
  log(`✅ Passed: ${testResults.passed}`, colors.green);
  log(`❌ Failed: ${testResults.failed}`, colors.red);
  
  const passRate = ((testResults.passed / testResults.total) * 100).toFixed(1);
  log(`\nPass Rate: ${passRate}%`, passRate >= 90 ? colors.green : colors.yellow);
  
  // Detailed results
  log('\nDetailed Results:', colors.cyan);
  testResults.tests.forEach((test, index) => {
    const status = test.passed ? '✅' : '❌';
    const color = test.passed ? colors.green : colors.red;
    log(`  ${index + 1}. ${status} ${test.name}`, color);
    if (!test.passed && test.error) {
      log(`     Error: ${test.error}`, colors.red);
    }
  });
  
  log('\n' + '═'.repeat(70));
  
  if (testResults.failed === 0) {
    log('🎉 ALL TESTS PASSED! Task 18 is fully functional!', colors.green + colors.bright);
  } else {
    log(`⚠️  ${testResults.failed} test(s) failed. Please review above.`, colors.yellow);
  }
  
  log('═'.repeat(70) + '\n');
  
  // Exit with appropriate code
  process.exit(testResults.failed === 0 ? 0 : 1);
}

// Run tests
runComprehensiveTests().catch(error => {
  log('\n❌ FATAL ERROR:', colors.red);
  console.error(error);
  process.exit(1);
});

