// Automated Performance Testing Suite
// Runs comprehensive performance tests and generates reports

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('🚀 Automated Performance Testing Suite');
console.log('======================================\n');

// Performance test suites
const performanceTests = [
  {
    name: 'Station Workflow Performance',
    command: 'node backend/test/performance/runStationWorkflowCi.js',
    description: 'Tests station workflow performance under load',
    expectedDuration: '30-60 seconds'
  },
  {
    name: 'Offline Sync Performance',
    command: 'node backend/test/performance/runOfflineSyncCi.js',
    description: 'Tests offline data synchronization performance',
    expectedDuration: '45-90 seconds'
  },
  {
    name: 'K6 Load Testing (Station Workflow)',
    command: 'npm run perf:k6:station:ci',
    description: 'K6 load testing for station workflow',
    expectedDuration: '60-120 seconds',
    requires: 'k6'
  },
  {
    name: 'K6 Load Testing (Offline Sync)',
    command: 'npm run perf:k6:offline:ci',
    description: 'K6 load testing for offline sync',
    expectedDuration: '60-120 seconds',
    requires: 'k6'
  }
];

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const testResults = [];

// Check if required tools are available
function checkRequirements(test) {
  if (test.requires === 'k6') {
    try {
      execSync('which k6', { stdio: 'pipe' });
      return true;
    } catch {
      console.log(`⚠️  Skipping ${test.name} - k6 not installed`);
      return false;
    }
  }
  return true;
}

// Run performance tests
for (const test of performanceTests) {
  if (!checkRequirements(test)) {
    continue;
  }

  console.log(`\n🔬 Running: ${test.name}`);
  console.log(`   ${test.description}`);
  console.log(`   Expected duration: ${test.expectedDuration}`);
  console.log('   ' + '='.repeat(test.name.length + 9));

  totalTests++;
  const startTime = Date.now();

  try {
    execSync(test.command, {
      stdio: 'inherit',
      cwd: path.join(__dirname, '..', '..'),
      timeout: 300000, // 5 minute timeout per test
      maxBuffer: 1024 * 1024 * 10 // 10MB buffer
    });

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`✅ ${test.name} - PASSED (${duration}s)`);
    passedTests++;

    testResults.push({
      name: test.name,
      status: 'PASSED',
      duration: `${duration}s`,
      description: test.description
    });

  } catch (error) {
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`❌ ${test.name} - FAILED (${duration}s)`);
    console.log(`   Error: ${error.message}`);
    failedTests++;

    testResults.push({
      name: test.name,
      status: 'FAILED',
      duration: `${duration}s`,
      error: error.message,
      description: test.description
    });
  }
}

// Generate performance report
console.log('\n📊 Performance Test Results');
console.log('=============================');
console.log(`Total Tests: ${totalTests}`);
console.log(`✅ Passed: ${passedTests}`);
console.log(`❌ Failed: ${failedTests}`);
console.log(`Success Rate: ${((passedTests / totalTests) * 100).toFixed(1)}%`);

if (testResults.length > 0) {
  console.log('\n📋 Detailed Results:');
  testResults.forEach((result, index) => {
    console.log(`${index + 1}. ${result.name}: ${result.status} (${result.duration})`);
    if (result.status === 'FAILED') {
      console.log(`   Error: ${result.error}`);
    }
  });

  // Save results to file
  const reportPath = path.join(__dirname, '..', '..', 'performance-report.json');
  fs.writeFileSync(reportPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    summary: {
      totalTests,
      passedTests,
      failedTests,
      successRate: ((passedTests / totalTests) * 100).toFixed(1) + '%'
    },
    results: testResults
  }, null, 2));

  console.log(`\n💾 Report saved to: ${reportPath}`);
}

if (failedTests === 0) {
  console.log('\n🎉 All performance tests passed! System meets performance requirements.');
  process.exit(0);
} else {
  console.log(`\n⚠️  ${failedTests} performance test(s) failed. Check the detailed results above.`);
  process.exit(1);
}