#!/usr/bin/env node

/**
 * Station 2 Test Runner
 * Comprehensive test runner for Station 2 Framing Implementation
 */

import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Test configuration
const testSuites = {
  unit: [
    'backend/services/__tests__/palletGenerationService.test.js',
    'backend/services/__tests__/palletDataService.test.js',
    'backend/services/__tests__/palletSheetService.test.js'
  ],
  integration: [
    'backend/routes/__tests__/pallets.integration.test.js',
    'backend/routes/__tests__/stations.station2.test.js'
  ],
  performance: [
    'backend/services/__tests__/station2.performance.test.js'
  ]
};

// Color codes for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

// Utility functions
const log = (message, color = colors.reset) => {
  console.log(`${color}${message}${colors.reset}`);
};

const runCommand = (command, args = [], options = {}) => {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: true,
      ...options
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve(code);
      } else {
        reject(new Error(`Command failed with exit code ${code}`));
      }
    });

    child.on('error', (error) => {
      reject(error);
    });
  });
};

// Test runner functions
const runUnitTests = async () => {
  log('\n🧪 Running Unit Tests...', colors.cyan);
  
  try {
    for (const testFile of testSuites.unit) {
      log(`\n  📋 Running ${testFile}`, colors.blue);
      await runCommand('npm', ['test', testFile]);
      log(`  ✅ ${testFile} passed`, colors.green);
    }
    
    log('\n✅ All unit tests passed!', colors.green);
    return true;
  } catch (error) {
    log(`\n❌ Unit tests failed: ${error.message}`, colors.red);
    return false;
  }
};

const runIntegrationTests = async () => {
  log('\n🔗 Running Integration Tests...', colors.cyan);
  
  try {
    for (const testFile of testSuites.integration) {
      log(`\n  📋 Running ${testFile}`, colors.blue);
      await runCommand('npm', ['test', testFile]);
      log(`  ✅ ${testFile} passed`, colors.green);
    }
    
    log('\n✅ All integration tests passed!', colors.green);
    return true;
  } catch (error) {
    log(`\n❌ Integration tests failed: ${error.message}`, colors.red);
    return false;
  }
};

const runPerformanceTests = async () => {
  log('\n⚡ Running Performance Tests...', colors.cyan);
  
  try {
    for (const testFile of testSuites.performance) {
      log(`\n  📋 Running ${testFile}`, colors.blue);
      await runCommand('npm', ['test', testFile, '--verbose']);
      log(`  ✅ ${testFile} passed`, colors.green);
    }
    
    log('\n✅ All performance tests passed!', colors.green);
    return true;
  } catch (error) {
    log(`\n❌ Performance tests failed: ${error.message}`, colors.red);
    return false;
  }
};

const runCoverageReport = async () => {
  log('\n📊 Running Coverage Report...', colors.cyan);
  
  try {
    await runCommand('npm', ['run', 'test:coverage']);
    log('\n✅ Coverage report generated!', colors.green);
    return true;
  } catch (error) {
    log(`\n❌ Coverage report failed: ${error.message}`, colors.red);
    return false;
  }
};

const runLinting = async () => {
  log('\n🔍 Running Linting...', colors.cyan);
  
  try {
    // Check if ESLint is available
    await runCommand('npx', ['eslint', '--version']);
    
    // Run linting on Station 2 related files
    const filesToLint = [
      'backend/services/palletGenerationService.js',
      'backend/services/palletDataService.js',
      'backend/services/palletSheetService.js',
      'backend/routes/pallets.js',
      'backend/services/__tests__',
      'backend/routes/__tests__'
    ];
    
    for (const file of filesToLint) {
      log(`\n  📋 Linting ${file}`, colors.blue);
      await runCommand('npx', ['eslint', file]);
      log(`  ✅ ${file} passed linting`, colors.green);
    }
    
    log('\n✅ All files passed linting!', colors.green);
    return true;
  } catch (error) {
    log(`\n⚠️  Linting failed or ESLint not available: ${error.message}`, colors.yellow);
    return false;
  }
};

const generateTestReport = (results) => {
  log('\n📋 Test Report Summary', colors.magenta);
  log('=' .repeat(50), colors.magenta);
  
  const totalTests = Object.keys(results).length;
  const passedTests = Object.values(results).filter(Boolean).length;
  const failedTests = totalTests - passedTests;
  
  log(`\nTotal Test Suites: ${totalTests}`, colors.bright);
  log(`Passed: ${passedTests}`, colors.green);
  log(`Failed: ${failedTests}`, colors.red);
  
  log('\nDetailed Results:', colors.bright);
  Object.entries(results).forEach(([suite, passed]) => {
    const status = passed ? '✅ PASSED' : '❌ FAILED';
    const color = passed ? colors.green : colors.red;
    log(`  ${suite}: ${status}`, color);
  });
  
  if (failedTests === 0) {
    log('\n🎉 All tests passed! Station 2 implementation is ready for production.', colors.green);
  } else {
    log('\n⚠️  Some tests failed. Please review the errors above.', colors.yellow);
  }
  
  log('\n' + '=' .repeat(50), colors.magenta);
};

// Main execution
const main = async () => {
  log('🚀 Starting Station 2 Test Suite', colors.bright);
  log('Station 2 Framing Implementation - Comprehensive Testing', colors.cyan);
  
  const startTime = Date.now();
  const results = {};
  
  try {
    // Run linting first
    results.linting = await runLinting();
    
    // Run unit tests
    results.unit = await runUnitTests();
    
    // Run integration tests
    results.integration = await runIntegrationTests();
    
    // Run performance tests
    results.performance = await runPerformanceTests();
    
    // Generate coverage report
    results.coverage = await runCoverageReport();
    
  } catch (error) {
    log(`\n💥 Test runner crashed: ${error.message}`, colors.red);
    process.exit(1);
  }
  
  const endTime = Date.now();
  const duration = endTime - startTime;
  
  // Generate final report
  generateTestReport(results);
  
  log(`\n⏱️  Total execution time: ${duration}ms`, colors.blue);
  
  // Exit with appropriate code
  const allPassed = Object.values(results).every(Boolean);
  process.exit(allPassed ? 0 : 1);
};

// Handle command line arguments
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  log('Station 2 Test Runner', colors.bright);
  log('Usage: node run-station2-tests.js [options]', colors.cyan);
  log('\nOptions:');
  log('  --help, -h     Show this help message');
  log('  --unit         Run only unit tests');
  log('  --integration  Run only integration tests');
  log('  --performance  Run only performance tests');
  log('  --coverage     Run only coverage report');
  log('  --lint         Run only linting');
  process.exit(0);
}

// Run specific test suite if requested
if (args.includes('--unit')) {
  runUnitTests().then(() => process.exit(0)).catch(() => process.exit(1));
} else if (args.includes('--integration')) {
  runIntegrationTests().then(() => process.exit(0)).catch(() => process.exit(1));
} else if (args.includes('--performance')) {
  runPerformanceTests().then(() => process.exit(0)).catch(() => process.exit(1));
} else if (args.includes('--coverage')) {
  runCoverageReport().then(() => process.exit(0)).catch(() => process.exit(1));
} else if (args.includes('--lint')) {
  runLinting().then(() => process.exit(0)).catch(() => process.exit(1));
} else {
  // Run all tests
  main();
}
