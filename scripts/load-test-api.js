#!/usr/bin/env node

/**
 * API Load Testing Script
 * Tests API endpoints under various load conditions to identify performance bottlenecks
 */

import { performance } from 'perf_hooks';

const BASE_URL = 'http://localhost:3000/api/v1';

class LoadTester {
  constructor() {
    this.results = {
      endpoints: {},
      summary: {
        totalRequests: 0,
        totalErrors: 0,
        avgResponseTime: 0,
        minResponseTime: Infinity,
        maxResponseTime: 0,
        p95ResponseTime: 0,
        p99ResponseTime: 0
      }
    };
  }

  async makeRequest(endpoint, method = 'GET', data = null) {
    const startTime = performance.now();
    const url = `${BASE_URL}${endpoint}`;

    try {
      const options = {
        method,
        headers: {
          'Content-Type': 'application/json'
        }
      };

      if (data && method !== 'GET') {
        options.body = JSON.stringify(data);
      }

      const response = await fetch(url, options);
      const endTime = performance.now();
      const responseTime = endTime - startTime;

      return {
        success: response.ok,
        status: response.status,
        responseTime,
        error: null
      };
    } catch (error) {
      const endTime = performance.now();
      const responseTime = endTime - startTime;

      return {
        success: false,
        status: null,
        responseTime,
        error: error.message
      };
    }
  }

  async testEndpoint(endpoint, method = 'GET', data = null, concurrentRequests = 10) {
    console.log(`\n🧪 Testing ${method} ${endpoint} with ${concurrentRequests} concurrent requests`);

    const promises = [];
    for (let i = 0; i < concurrentRequests; i++) {
      promises.push(this.makeRequest(endpoint, method, data));
    }

    const results = await Promise.all(promises);
    const responseTimes = results.map(r => r.responseTime);
    const errors = results.filter(r => !r.success);

    // Calculate percentiles
    const sortedTimes = responseTimes.sort((a, b) => a - b);
    const p95Index = Math.floor(sortedTimes.length * 0.95);
    const p99Index = Math.floor(sortedTimes.length * 0.99);

    const endpointResult = {
      endpoint,
      method,
      totalRequests: results.length,
      successfulRequests: results.length - errors.length,
      errorCount: errors.length,
      avgResponseTime: responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length,
      minResponseTime: Math.min(...responseTimes),
      maxResponseTime: Math.max(...responseTimes),
      p95ResponseTime: sortedTimes[p95Index] || 0,
      p99ResponseTime: sortedTimes[p99Index] || 0,
      errorRate: (errors.length / results.length) * 100
    };

    this.results.endpoints[`${method} ${endpoint}`] = endpointResult;

    console.log(`✅ Completed: ${endpointResult.successfulRequests}/${endpointResult.totalRequests} successful`);
    console.log(`⏱️  Avg: ${endpointResult.avgResponseTime.toFixed(2)}ms | P95: ${endpointResult.p95ResponseTime.toFixed(2)}ms | P99: ${endpointResult.p99ResponseTime.toFixed(2)}ms`);
    if (endpointResult.errorCount > 0) {
      console.log(`❌ Errors: ${endpointResult.errorCount} (${endpointResult.errorRate.toFixed(1)}%)`);
    }

    return endpointResult;
  }

  async runHealthCheck() {
    console.log('🏥 Running health check...');
    const healthResult = await this.makeRequest('/health');

    if (healthResult.success) {
      console.log('✅ API is healthy and responding');
      return true;
    } else {
      console.log('❌ API health check failed');
      return false;
    }
  }

  async runLoadTest() {
    console.log('🚀 Starting API Load Test Suite');
    console.log('================================');

    // First, check if API is healthy
    const isHealthy = await this.runHealthCheck();
    if (!isHealthy) {
      console.log('❌ Skipping load test due to unhealthy API');
      return;
    }

    // Test endpoints with different load patterns
    const testCases = [
      // Health endpoint - should be very fast
      { endpoint: '/health', method: 'GET', concurrent: 50 },

      // Inspections - main endpoint that was timing out
      { endpoint: '/inspections?limit=10', method: 'GET', concurrent: 20 },
      { endpoint: '/inspections?limit=100', method: 'GET', concurrent: 10 },

      // Stations
      { endpoint: '/stations', method: 'GET', concurrent: 30 },

      // Filtered endpoints
      { endpoint: '/inspections?station=1&limit=50', method: 'GET', concurrent: 15 },
      { endpoint: '/inspections?status=PASS&limit=50', method: 'GET', concurrent: 15 },
    ];

    for (const testCase of testCases) {
      await this.testEndpoint(
        testCase.endpoint,
        testCase.method,
        null,
        testCase.concurrent
      );

      // Small delay between tests
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    this.generateReport();
  }

  generateReport() {
    console.log('\n📊 Load Test Results Summary');
    console.log('===========================');

    let totalRequests = 0;
    let totalErrors = 0;
    let allResponseTimes = [];

    for (const [endpointKey, result] of Object.entries(this.results.endpoints)) {
      totalRequests += result.totalRequests;
      totalErrors += result.errorCount;
      allResponseTimes.push(...Array(result.totalRequests).fill(result.avgResponseTime));

      console.log(`\n${endpointKey}:`);
      console.log(`  Requests: ${result.successfulRequests}/${result.totalRequests}`);
      console.log(`  Error Rate: ${result.errorRate.toFixed(1)}%`);
      console.log(`  Response Time: ${result.avgResponseTime.toFixed(2)}ms (P95: ${result.p95ResponseTime.toFixed(2)}ms)`);

      // Performance assessment
      if (result.avgResponseTime > 1000) {
        console.log(`  ⚠️  SLOW: Average response time > 1s`);
      } else if (result.avgResponseTime > 500) {
        console.log(`  ⚠️  MODERATE: Average response time > 500ms`);
      } else {
        console.log(`  ✅ FAST: Response time acceptable`);
      }

      if (result.errorRate > 5) {
        console.log(`  ❌ HIGH ERROR RATE: ${result.errorRate.toFixed(1)}%`);
      }
    }

    // Overall summary
    const avgResponseTime = allResponseTimes.reduce((a, b) => a + b, 0) / allResponseTimes.length;
    const sortedTimes = allResponseTimes.sort((a, b) => a - b);
    const p95Index = Math.floor(sortedTimes.length * 0.95);
    const p99Index = Math.floor(sortedTimes.length * 0.99);

    console.log('\n🎯 Overall Performance:');
    console.log(`  Total Requests: ${totalRequests}`);
    console.log(`  Total Errors: ${totalErrors}`);
    console.log(`  Error Rate: ${((totalErrors / totalRequests) * 100).toFixed(1)}%`);
    console.log(`  Avg Response Time: ${avgResponseTime.toFixed(2)}ms`);
    console.log(`  P95 Response Time: ${sortedTimes[p95Index]?.toFixed(2) || 'N/A'}ms`);
    console.log(`  P99 Response Time: ${sortedTimes[p99Index]?.toFixed(2) || 'N/A'}ms`);

    // Recommendations
    console.log('\n💡 Recommendations:');
    if (avgResponseTime > 500) {
      console.log('  - Consider optimizing database queries');
      console.log('  - Add database indexes for frequently queried columns');
      console.log('  - Implement API response caching');
      console.log('  - Consider pagination improvements');
    }

    if (totalErrors / totalRequests > 0.05) {
      console.log('  - Investigate error causes in application logs');
      console.log('  - Check database connection pool settings');
      console.log('  - Verify API error handling');
    }

    if (avgResponseTime <= 500 && totalErrors / totalRequests <= 0.05) {
      console.log('  ✅ API performance looks good!');
    }
  }
}

// Run the load test
async function main() {
  const tester = new LoadTester();
  await tester.runLoadTest();
}

main().catch(console.error);