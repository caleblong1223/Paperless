/**
 * Chart Generation Service Tests
 * Task 18.4 - PDF Charts & Testing
 */

import chartGenerationService from '../services/chartGenerationService.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.join(__dirname, '../../test-results/charts');

// Ensure output directory exists
async function ensureOutputDir() {
  try {
    await fs.mkdir(OUTPUT_DIR, { recursive: true });
    console.log(`✓ Output directory created: ${OUTPUT_DIR}`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}

// Sample test data
const sampleProductionData = {
  dailyProduction: [
    { date: '2025-01-01', completed: 850, failed: 50 },
    { date: '2025-01-02', completed: 920, failed: 45 },
    { date: '2025-01-03', completed: 880, failed: 60 },
    { date: '2025-01-04', completed: 950, failed: 40 },
    { date: '2025-01-05', completed: 900, failed: 55 },
    { date: '2025-01-06', completed: 870, failed: 65 },
    { date: '2025-01-07', completed: 940, failed: 42 }
  ]
};

const sampleStationData = [
  { name: 'Station 1', efficiency: 95, failureRate: 5, total_panels_processed: 1200 },
  { name: 'Station 2', efficiency: 92, failureRate: 8, total_panels_processed: 980 },
  { name: 'Station 3', efficiency: 88, failureRate: 12, total_panels_processed: 850 },
  { name: 'Station 4', efficiency: 96, failureRate: 4, total_panels_processed: 1350 },
  { name: 'Inspector', efficiency: 98, failureRate: 2, total_panels_processed: 1500 }
];

const sampleFailureData = {
  'Visual Defect': 45,
  'Low Wattage': 32,
  'Electrical Issue': 28,
  'Physical Damage': 15,
  'Cell Mismatch': 10,
  'Lamination Issue': 8,
  'Other': 12
};

const sampleQualityMetrics = {
  passRate: 94.5,
  firstPassYield: 89.2,
  oee: 85.7,
  reworkRate: 5.3,
  failureRate: 5.5
};

const samplePanelTypeData = {
  'Type 36': 450,
  'Type 40': 380,
  'Type 60': 920,
  'Type 72': 1240,
  'Type 144': 210
};

const sampleHourlyData = [
  { hour: 6, panels: 45 },
  { hour: 7, panels: 78 },
  { hour: 8, panels: 95 },
  { hour: 9, panels: 110 },
  { hour: 10, panels: 125 },
  { hour: 11, panels: 118 },
  { hour: 12, panels: 85 },
  { hour: 13, panels: 102 },
  { hour: 14, panels: 130 },
  { hour: 15, panels: 115 },
  { hour: 16, panels: 98 },
  { hour: 17, panels: 75 }
];

// Test functions
async function testProductionTrendChart() {
  console.log('\n📊 Testing Production Trend Chart Generation...');
  try {
    const chartBuffer = await chartGenerationService.generateProductionTrendChart(
      sampleProductionData,
      { width: 800, height: 400, includeFailures: true }
    );

    const outputPath = path.join(OUTPUT_DIR, 'production-trend.png');
    await fs.writeFile(outputPath, chartBuffer);

    console.log(`  ✅ Chart generated successfully`);
    console.log(`     Size: ${chartBuffer.length} bytes`);
    console.log(`     Saved to: ${outputPath}`);
    return true;
  } catch (error) {
    console.error(`  ❌ Error: ${error.message}`);
    return false;
  }
}

async function testStationPerformanceChart() {
  console.log('\n📊 Testing Station Performance Chart Generation...');
  try {
    // Test efficiency chart
    const efficiencyBuffer = await chartGenerationService.generateStationPerformanceChart(
      sampleStationData,
      { width: 800, height: 400, metric: 'efficiency' }
    );

    await fs.writeFile(
      path.join(OUTPUT_DIR, 'station-efficiency.png'),
      efficiencyBuffer
    );

    console.log(`  ✅ Efficiency chart generated successfully`);

    // Test failure rate chart
    const failureBuffer = await chartGenerationService.generateStationPerformanceChart(
      sampleStationData,
      { width: 800, height: 400, metric: 'failureRate' }
    );

    await fs.writeFile(
      path.join(OUTPUT_DIR, 'station-failure-rate.png'),
      failureBuffer
    );

    console.log(`  ✅ Failure rate chart generated successfully`);
    return true;
  } catch (error) {
    console.error(`  ❌ Error: ${error.message}`);
    return false;
  }
}

async function testFailureRatePieChart() {
  console.log('\n📊 Testing Failure Rate Pie Chart Generation...');
  try {
    const chartBuffer = await chartGenerationService.generateFailureRatePieChart(
      sampleFailureData,
      { width: 600, height: 600 }
    );

    const outputPath = path.join(OUTPUT_DIR, 'failure-breakdown.png');
    await fs.writeFile(outputPath, chartBuffer);

    console.log(`  ✅ Chart generated successfully`);
    console.log(`     Size: ${chartBuffer.length} bytes`);
    console.log(`     Saved to: ${outputPath}`);
    return true;
  } catch (error) {
    console.error(`  ❌ Error: ${error.message}`);
    return false;
  }
}

async function testQualityRadarChart() {
  console.log('\n📊 Testing Quality Metrics Radar Chart Generation...');
  try {
    const chartBuffer = await chartGenerationService.generateQualityRadarChart(
      sampleQualityMetrics,
      { width: 600, height: 600 }
    );

    const outputPath = path.join(OUTPUT_DIR, 'quality-radar.png');
    await fs.writeFile(outputPath, chartBuffer);

    console.log(`  ✅ Chart generated successfully`);
    console.log(`     Size: ${chartBuffer.length} bytes`);
    console.log(`     Saved to: ${outputPath}`);
    return true;
  } catch (error) {
    console.error(`  ❌ Error: ${error.message}`);
    return false;
  }
}

async function testPanelTypeDistributionChart() {
  console.log('\n📊 Testing Panel Type Distribution Chart Generation...');
  try {
    const chartBuffer = await chartGenerationService.generatePanelTypeDistributionChart(
      samplePanelTypeData,
      { width: 800, height: 400 }
    );

    const outputPath = path.join(OUTPUT_DIR, 'panel-type-distribution.png');
    await fs.writeFile(outputPath, chartBuffer);

    console.log(`  ✅ Chart generated successfully`);
    console.log(`     Size: ${chartBuffer.length} bytes`);
    console.log(`     Saved to: ${outputPath}`);
    return true;
  } catch (error) {
    console.error(`  ❌ Error: ${error.message}`);
    return false;
  }
}

async function testHourlyProductionChart() {
  console.log('\n📊 Testing Hourly Production Chart Generation...');
  try {
    const chartBuffer = await chartGenerationService.generateHourlyProductionChart(
      sampleHourlyData,
      { width: 800, height: 400 }
    );

    const outputPath = path.join(OUTPUT_DIR, 'hourly-production.png');
    await fs.writeFile(outputPath, chartBuffer);

    console.log(`  ✅ Chart generated successfully`);
    console.log(`     Size: ${chartBuffer.length} bytes`);
    console.log(`     Saved to: ${outputPath}`);
    return true;
  } catch (error) {
    console.error(`  ❌ Error: ${error.message}`);
    return false;
  }
}

// Performance test
async function testPerformance() {
  console.log('\n⚡ Testing Chart Generation Performance...');
  try {
    const iterations = 5;
    const times = [];

    for (let i = 0; i < iterations; i++) {
      const startTime = Date.now();
      await chartGenerationService.generateStationPerformanceChart(
        sampleStationData,
        { width: 800, height: 400, metric: 'efficiency' }
      );
      const endTime = Date.now();
      times.push(endTime - startTime);
    }

    const avgTime = times.reduce((sum, time) => sum + time, 0) / times.length;
    const minTime = Math.min(...times);
    const maxTime = Math.max(...times);

    console.log(`  ✅ Performance test completed (${iterations} iterations)`);
    console.log(`     Average time: ${avgTime.toFixed(2)}ms`);
    console.log(`     Min time: ${minTime}ms`);
    console.log(`     Max time: ${maxTime}ms`);

    // Pass if average is under 1 second
    return avgTime < 1000;
  } catch (error) {
    console.error(`  ❌ Error: ${error.message}`);
    return false;
  }
}

// Main test runner
async function runTests() {
  console.log('═══════════════════════════════════════════════════════');
  console.log('  Chart Generation Service - Comprehensive Tests');
  console.log('═══════════════════════════════════════════════════════');

  await ensureOutputDir();

  const tests = [
    { name: 'Production Trend Chart', fn: testProductionTrendChart },
    { name: 'Station Performance Chart', fn: testStationPerformanceChart },
    { name: 'Failure Rate Pie Chart', fn: testFailureRatePieChart },
    { name: 'Quality Radar Chart', fn: testQualityRadarChart },
    { name: 'Panel Type Distribution Chart', fn: testPanelTypeDistributionChart },
    { name: 'Hourly Production Chart', fn: testHourlyProductionChart },
    { name: 'Performance Test', fn: testPerformance }
  ];

  const results = [];

  for (const test of tests) {
    const result = await test.fn();
    results.push({ name: test.name, passed: result });
  }

  // Summary
  console.log('\n═══════════════════════════════════════════════════════');
  console.log('  Test Summary');
  console.log('═══════════════════════════════════════════════════════');

  const passedCount = results.filter(r => r.passed).length;
  const totalCount = results.length;

  results.forEach(result => {
    const status = result.passed ? '✅ PASS' : '❌ FAIL';
    console.log(`  ${status} - ${result.name}`);
  });

  console.log('\n───────────────────────────────────────────────────────');
  console.log(`  Total: ${passedCount}/${totalCount} tests passed`);
  console.log(`  Chart files saved to: ${OUTPUT_DIR}`);
  console.log('═══════════════════════════════════════════════════════\n');

  process.exit(passedCount === totalCount ? 0 : 1);
}

// Run tests
runTests().catch(error => {
  console.error('\n❌ Fatal error running tests:', error);
  process.exit(1);
});

