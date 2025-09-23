/**
 * Station 4 Test Runner
 * Comprehensive test execution for Station 4 implementation
 */

import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

class Station4TestRunner {
  constructor() {
    this.testResults = {
      integration: null,
      services: null,
      performance: null,
      frontend: null
    };
    this.totalTests = 0;
    this.passedTests = 0;
    this.failedTests = 0;
  }

  async runAllTests() {
    console.log('🚀 Starting Station 4 Comprehensive Testing...\n');

    try {
      // Run backend integration tests
      await this.runIntegrationTests();
      
      // Run service unit tests
      await this.runServiceTests();
      
      // Run performance tests
      await this.runPerformanceTests();
      
      // Run frontend tests
      await this.runFrontendTests();
      
      // Generate test report
      this.generateTestReport();
      
    } catch (error) {
      console.error('❌ Test execution failed:', error.message);
      process.exit(1);
    }
  }

  async runIntegrationTests() {
    console.log('📋 Running Integration Tests...');
    
    try {
      const output = execSync('npm test -- --testPathPattern=station4/integration.test.js --verbose', {
        cwd: process.cwd(),
        encoding: 'utf8'
      });
      
      this.testResults.integration = {
        status: 'passed',
        output: output,
        tests: this.parseTestOutput(output)
      };
      
      console.log('✅ Integration tests passed');
    } catch (error) {
      this.testResults.integration = {
        status: 'failed',
        output: error.stdout || error.message,
        error: error.message
      };
      console.log('❌ Integration tests failed');
    }
    
    console.log('');
  }

  async runServiceTests() {
    console.log('🔧 Running Service Unit Tests...');
    
    try {
      const output = execSync('npm test -- --testPathPattern=station4/services.test.js --verbose', {
        cwd: process.cwd(),
        encoding: 'utf8'
      });
      
      this.testResults.services = {
        status: 'passed',
        output: output,
        tests: this.parseTestOutput(output)
      };
      
      console.log('✅ Service tests passed');
    } catch (error) {
      this.testResults.services = {
        status: 'failed',
        output: error.stdout || error.message,
        error: error.message
      };
      console.log('❌ Service tests failed');
    }
    
    console.log('');
  }

  async runPerformanceTests() {
    console.log('⚡ Running Performance Tests...');
    
    try {
      const output = execSync('npm test -- --testPathPattern=station4/performance.test.js --verbose', {
        cwd: process.cwd(),
        encoding: 'utf8'
      });
      
      this.testResults.performance = {
        status: 'passed',
        output: output,
        tests: this.parseTestOutput(output)
      };
      
      console.log('✅ Performance tests passed');
    } catch (error) {
      this.testResults.performance = {
        status: 'failed',
        output: error.stdout || error.message,
        error: error.message
      };
      console.log('❌ Performance tests failed');
    }
    
    console.log('');
  }

  async runFrontendTests() {
    console.log('🎨 Running Frontend Tests...');
    
    try {
      // Change to frontend directory
      const frontendDir = path.join(process.cwd(), '..', 'frontend');
      
      const output = execSync('npm test -- --testPathPattern=Station4Interface.test.tsx --verbose --coverage', {
        cwd: frontendDir,
        encoding: 'utf8'
      });
      
      this.testResults.frontend = {
        status: 'passed',
        output: output,
        tests: this.parseTestOutput(output)
      };
      
      console.log('✅ Frontend tests passed');
    } catch (error) {
      this.testResults.frontend = {
        status: 'failed',
        output: error.stdout || error.message,
        error: error.message
      };
      console.log('❌ Frontend tests failed');
    }
    
    console.log('');
  }

  parseTestOutput(output) {
    const lines = output.split('\n');
    const tests = [];
    
    for (const line of lines) {
      if (line.includes('✓') || line.includes('PASS')) {
        tests.push({ status: 'passed', description: line.trim() });
        this.passedTests++;
      } else if (line.includes('✗') || line.includes('FAIL')) {
        tests.push({ status: 'failed', description: line.trim() });
        this.failedTests++;
      }
    }
    
    this.totalTests = this.passedTests + this.failedTests;
    return tests;
  }

  generateTestReport() {
    console.log('📊 Test Report Summary');
    console.log('=' .repeat(50));
    
    const testSuites = [
      { name: 'Integration Tests', result: this.testResults.integration },
      { name: 'Service Unit Tests', result: this.testResults.services },
      { name: 'Performance Tests', result: this.testResults.performance },
      { name: 'Frontend Tests', result: this.testResults.frontend }
    ];

    testSuites.forEach(suite => {
      const status = suite.result?.status === 'passed' ? '✅' : '❌';
      console.log(`${status} ${suite.name}: ${suite.result?.status || 'not run'}`);
    });

    console.log('');
    console.log(`Total Tests: ${this.totalTests}`);
    console.log(`Passed: ${this.passedTests}`);
    console.log(`Failed: ${this.failedTests}`);
    console.log(`Success Rate: ${this.totalTests > 0 ? ((this.passedTests / this.totalTests) * 100).toFixed(1) : 0}%`);

    // Save detailed report
    const reportPath = path.join(process.cwd(), 'test-reports', 'station4-test-report.json');
    const reportDir = path.dirname(reportPath);
    
    if (!fs.existsSync(reportDir)) {
      fs.mkdirSync(reportDir, { recursive: true });
    }

    const detailedReport = {
      timestamp: new Date().toISOString(),
      summary: {
        totalTests: this.totalTests,
        passedTests: this.passedTests,
        failedTests: this.failedTests,
        successRate: this.totalTests > 0 ? (this.passedTests / this.totalTests) * 100 : 0
      },
      testSuites: this.testResults,
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch
      }
    };

    fs.writeFileSync(reportPath, JSON.stringify(detailedReport, null, 2));
    console.log(`\n📄 Detailed report saved to: ${reportPath}`);

    // Exit with appropriate code
    if (this.failedTests > 0) {
      console.log('\n❌ Some tests failed. Please review the results.');
      process.exit(1);
    } else {
      console.log('\n🎉 All tests passed! Station 4 is ready for production.');
      process.exit(0);
    }
  }
}

// Run tests if this script is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const testRunner = new Station4TestRunner();
  testRunner.runAllTests();
}

export default Station4TestRunner;
