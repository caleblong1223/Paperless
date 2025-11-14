// Test Import API Endpoints
// Comprehensive tests for Task 19.3 - File Upload Middleware and API Endpoints
// Tests file upload, validation, processing, and cleanup

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { writeFile, mkdir, unlink } from 'fs/promises';
import { existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  IMPORT API ENDPOINTS - COMPREHENSIVE TEST  ');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

// Test configuration
const testResults = {
  total: 0,
  passed: 0,
  failed: 0,
  tests: []
};

// API base URL (assuming server is running on port 3000)
const API_BASE = 'http://localhost:3000/api/v1';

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

  // Create test CSV file
  const csvContent = [
    'Barcode,Panel_Type,Wattage,Vmp,Imp,Test_Date',
    'CRS25WT3600001,36,360.5,40.2,8.96,2025-10-15',
    'CRS25WT3600002,36,361.2,40.3,8.96,2025-10-15',
    'CRS25WT7200003,72,450.8,80.5,5.60,2025-10-15'
  ].join('\n');

  await writeFile(join(testDir, 'test-import.csv'), csvContent, 'utf8');

  // Create test file with invalid data
  const invalidCsvContent = [
    'Barcode,Panel_Type,Wattage,Vmp,Imp',
    'INVALID_BARCODE,36,999,40,9',
    'CRS25WT3600002,36,361.2,40.3,8.96'
  ].join('\n');

  await writeFile(join(testDir, 'test-invalid.csv'), invalidCsvContent, 'utf8');

  console.log('   ✓ Created test CSV file');
  console.log('   ✓ Created test invalid CSV file\n');

  return testDir;
}

/**
 * Check if server is running
 */
async function checkServer() {
  const endpoints = [
    `${API_BASE}/health`,
    'http://localhost:3000/health'
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, { method: 'GET' });
      if (response.ok) {
        return true;
      }
    } catch (error) {
      // Try next candidate
    }
  }

  return false;
}

/**
 * Simulate multipart file upload
 */
async function uploadFile(endpoint, filePath, fieldName = 'file') {
  const fs = await import('fs/promises');
  const { FormData } = await import('formdata-node');
  const { fileFromPath } = await import('formdata-node/file-from-path');
  
  const form = new FormData();
  const file = await fileFromPath(filePath);
  form.append(fieldName, file);
  
  const response = await fetch(endpoint, {
    method: 'POST',
    body: form
  });
  
  return response;
}

/**
 * Main test execution
 */
async function runTests() {
  try {
    // Check if server is running
    const serverRunning = await checkServer();
    if (!serverRunning) {
      console.log('⚠️  Server is not running on port 3000');
      console.log('   These tests require the backend server to be running.');
      console.log('   Run: npm run dev (or npm start) in another terminal\n');
      console.log('   Testing only middleware and service components instead...\n');
      
      // Test middleware components without server
      await testMiddlewareComponents();
      return;
    }

    const testDir = await createTestFiles();
    const testFile = join(testDir, 'test-import.csv');
    const invalidFile = join(testDir, 'test-invalid.csv');

    console.log('🧪 Starting Import API Endpoint Tests\n');
    console.log('─'.repeat(50) + '\n');

    // Test 1: Get Upload Config
    await test('1. GET /api/v1/import/config - Get upload configuration', async () => {
      const response = await fetch(`${API_BASE}/import/config`);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${data.message || data.error}`);
      }
      if (!data.config) {
        throw new Error('Missing config in response');
      }
      if (!data.config.maxFileSizeMB) {
        throw new Error('Missing maxFileSizeMB in config');
      }
    });

    // Test 2: Upload Valid File
    await test('2. POST /api/v1/import/upload - Upload valid CSV file', async () => {
      const response = await uploadFile(`${API_BASE}/import/upload`, testFile);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${data.message || data.error}`);
      }
      if (!data.file) {
        throw new Error('Missing file info in response');
      }
      if (!data.preview) {
        throw new Error('Missing preview in response');
      }
      if (data.preview.totalRecords !== 3) {
        throw new Error(`Expected 3 records, got ${data.preview.totalRecords}`);
      }
    });

    // Test 3: Upload Without File
    await test('3. POST /api/v1/import/upload - Reject empty upload', async () => {
      const response = await fetch(`${API_BASE}/import/upload`, {
        method: 'POST',
        body: new FormData()
      });
      const data = await response.json();
      
      if (response.ok) {
        throw new Error('Expected error response for empty upload');
      }
      if (!data.error) {
        throw new Error('Missing error message');
      }
    });

    // Test 4: Validate File
    await test('4. POST /api/v1/import/validate - Validate uploaded file', async () => {
      // First upload a file
      const uploadResponse = await uploadFile(`${API_BASE}/import/upload`, testFile);
      const uploadData = await uploadResponse.json();
      
      if (!uploadData.file || !uploadData.file.filename) {
        throw new Error('Failed to upload file for validation test');
      }
      
      // Now validate it
      const response = await fetch(`${API_BASE}/import/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: uploadData.file.filename,
          mappingTemplate: 'GENERIC',
          requiredHeaders: ['Barcode', 'Wattage']
        })
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${data.message || data.error}`);
      }
      if (!data.validation) {
        throw new Error('Missing validation data');
      }
      if (!data.validation.mappingSuggestions) {
        throw new Error('Missing mapping suggestions');
      }
    });

    // Test 5: Process Import
    await test('5. POST /api/v1/import/process - Process import data', async () => {
      // First upload a file
      const uploadResponse = await uploadFile(`${API_BASE}/import/upload`, testFile);
      const uploadData = await uploadResponse.json();
      
      if (!uploadData.file || !uploadData.file.filename) {
        throw new Error('Failed to upload file for process test');
      }
      
      // Now process it
      const response = await fetch(`${API_BASE}/import/process`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: uploadData.file.filename,
          mappingTemplate: 'GENERIC',
          options: { strictMode: false }
        })
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${data.message || data.error}`);
      }
      if (!data.result) {
        throw new Error('Missing result data');
      }
      if (!data.result.mappedRecords) {
        throw new Error('Missing mapped records');
      }
    });

    // Test 6: Get Import History
    await test('6. GET /api/v1/import/history - Get import history', async () => {
      const response = await fetch(`${API_BASE}/import/history?limit=10`);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${data.message || data.error}`);
      }
      // Placeholder endpoint, just check it responds
      if (!data.imports) {
        throw new Error('Missing imports array');
      }
    });

    // Test 7: Rollback Import
    await test('7. POST /api/v1/import/rollback - Rollback import', async () => {
      const response = await fetch(`${API_BASE}/import/rollback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          importId: 'test-import-id'
        })
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${data.message || data.error}`);
      }
      // Placeholder endpoint, just check it responds
    });

    console.log('\n' + '─'.repeat(50) + '\n');

  } catch (error) {
    console.error('\n❌ Test execution failed:', error.message);
    console.error(error.stack);
  }
}

/**
 * Test middleware components without server
 */
async function testMiddlewareComponents() {
  console.log('🧪 Testing Middleware Components (No Server Required)\n');
  console.log('─'.repeat(50) + '\n');

  // Test 1: Import middleware module
  await test('1. Import file upload middleware module', async () => {
    const fileUpload = await import('../middleware/fileUpload.js');
    if (!fileUpload.singleFileUpload) {
      throw new Error('Missing singleFileUpload export');
    }
    if (!fileUpload.multipleFileUpload) {
      throw new Error('Missing multipleFileUpload export');
    }
    if (!fileUpload.getUploadConfig) {
      throw new Error('Missing getUploadConfig export');
    }
  });

  // Test 2: Get upload config
  await test('2. Get upload configuration', async () => {
    const { getUploadConfig } = await import('../middleware/fileUpload.js');
    const config = getUploadConfig();
    
    if (!config.maxFileSizeMB) {
      throw new Error('Missing maxFileSizeMB');
    }
    if (config.maxFileSizeMB !== 50) {
      throw new Error(`Expected maxFileSizeMB 50, got ${config.maxFileSizeMB}`);
    }
    if (!config.allowedExtensions || config.allowedExtensions.length === 0) {
      throw new Error('Missing allowedExtensions');
    }
  });

  // Test 3: Import routes module
  await test('3. Import routes module', async () => {
    const importRoutes = await import('../routes/import.js');
    if (!importRoutes.default) {
      throw new Error('Missing default export (router)');
    }
  });

  // Test 4: Verify upload directories exist
  await test('4. Verify upload directories exist', async () => {
    const { UPLOAD_CONFIG } = await import('../middleware/fileUpload.js');
    
    if (!existsSync(UPLOAD_CONFIG.UPLOAD_DIR)) {
      throw new Error(`Upload directory does not exist: ${UPLOAD_CONFIG.UPLOAD_DIR}`);
    }
    if (!existsSync(UPLOAD_CONFIG.TEMP_DIR)) {
      throw new Error(`Temp directory does not exist: ${UPLOAD_CONFIG.TEMP_DIR}`);
    }
  });

  // Test 5: File type validation
  await test('5. Validate allowed file extensions', async () => {
    const { UPLOAD_CONFIG } = await import('../middleware/fileUpload.js');
    const allowedExts = UPLOAD_CONFIG.ALLOWED_EXTENSIONS;
    
    if (!allowedExts.includes('.csv')) {
      throw new Error('CSV extension not allowed');
    }
    if (!allowedExts.includes('.xlsx')) {
      throw new Error('XLSX extension not allowed');
    }
    if (!allowedExts.includes('.pdf')) {
      throw new Error('PDF extension not allowed');
    }
  });

  console.log('\n' + '─'.repeat(50) + '\n');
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

