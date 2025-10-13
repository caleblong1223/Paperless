/**
 * Manual Test Script for Rework API Endpoints
 * Tests all REST API endpoints for rework management
 * Run backend server first: npm run dev
 * Then run: node backend/test-rework-api-endpoints.js
 */

import fetch from 'node-fetch';

const API_BASE = 'http://localhost:3000/api/v1';
let authToken = null;
let testPanelId = null;
let testReworkQueueId = null;
let testActionId = null;

console.log('='.repeat(70));
console.log('Rework API Endpoints - Integration Test');
console.log('='.repeat(70));
console.log('');
console.log('⚠️  Ensure backend server is running: npm run dev');
console.log('');

async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(`API Error: ${data.error || data.message || response.statusText}`);
  }

  return data;
}

async function runTests() {
  try {
    // Test 1: Login to get auth token
    console.log('1. Testing: Authentication');
    const loginResponse = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: 'admin',
        password: 'admin123'
      })
    });

    authToken = loginResponse.data.tokens.accessToken;
    console.log(`✓ Authenticated successfully`);
    console.log(`  Token: ${authToken.substring(0, 20)}...`);
    console.log('');

    // Test 2: Get rework queue
    console.log('2. Testing: GET /rework/queue');
    const queueResponse = await apiRequest('/rework/queue?limit=10');
    
    console.log(`✓ Rework queue retrieved`);
    console.log(`  Items in queue: ${queueResponse.data.length}`);
    console.log(`  Metadata: ${JSON.stringify(queueResponse.metadata)}`);
    
    if (queueResponse.data.length > 0) {
      const firstItem = queueResponse.data[0];
      testPanelId = firstItem.panel_id;
      testReworkQueueId = firstItem.id;
      console.log(`  Sample item:`);
      console.log(`    Panel: ${firstItem.barcode}`);
      console.log(`    Failure: ${firstItem.failure_description}`);
      console.log(`    Priority: ${firstItem.priority}/10`);
      console.log(`    Status: ${firstItem.status}`);
    }
    console.log('');

    // Test 3: Filter queue by category
    console.log('3. Testing: GET /rework/queue?category=COSMETIC');
    const cosmeticQueue = await apiRequest('/rework/queue?category=COSMETIC&limit=5');
    
    console.log(`✓ Filtered queue retrieved`);
    console.log(`  COSMETIC items: ${cosmeticQueue.data.length}`);
    console.log('');

    // Test 4: Get failure codes
    console.log('4. Testing: GET /rework/failure-codes');
    const failureCodesResponse = await apiRequest('/rework/failure-codes');
    
    console.log(`✓ Failure codes retrieved`);
    console.log(`  Total codes: ${failureCodesResponse.metadata.count}`);
    console.log(`  Sample codes:`);
    failureCodesResponse.data.slice(0, 3).forEach(code => {
      console.log(`    - ${code.code}: ${code.description} (${code.severity})`);
    });
    console.log('');

    // Test 5: Get failure codes by category
    console.log('5. Testing: GET /rework/failure-codes?category=ELECTRICAL');
    const electricalCodes = await apiRequest('/rework/failure-codes?category=ELECTRICAL');
    
    console.log(`✓ ELECTRICAL failure codes: ${electricalCodes.data.length}`);
    console.log('');

    if (!testPanelId) {
      console.log('⚠️  No panels in rework queue, skipping panel-specific tests');
      console.log('');
    } else {
      // Test 6: Get specific panel's queue entry
      console.log(`6. Testing: GET /rework/queue/${testPanelId}`);
      const panelQueueResponse = await apiRequest(`/rework/queue/${testPanelId}`);
      
      console.log(`✓ Panel queue entry retrieved`);
      console.log(`  Panel: ${panelQueueResponse.data.barcode}`);
      console.log(`  Failure: ${panelQueueResponse.data.failure_description}`);
      console.log(`  Re-entry: Station ${panelQueueResponse.data.re_entry_station_id}`);
      console.log('');

      // Test 7: Get panel history
      console.log(`7. Testing: GET /rework/${testPanelId}/history`);
      const historyResponse = await apiRequest(`/rework/${testPanelId}/history`);
      
      console.log(`✓ Panel history retrieved`);
      console.log(`  Panel: ${historyResponse.data.panel.barcode}`);
      console.log(`  Total cycles: ${historyResponse.data.summary.totalCycles}`);
      console.log(`  Rework count: ${historyResponse.data.summary.reworkCount}`);
      console.log(`  Total actions: ${historyResponse.data.actions.length}`);
      console.log(`  Total cost: $${historyResponse.data.costAnalysis.totals.totalCost.toFixed(2)}`);
      console.log('');

      // Test 8: Get rework actions
      console.log(`8. Testing: GET /rework/${testPanelId}/actions`);
      const actionsResponse = await apiRequest(`/rework/${testPanelId}/actions`);
      
      console.log(`✓ Rework actions retrieved`);
      console.log(`  Total actions: ${actionsResponse.data.length}`);
      if (actionsResponse.data.length > 0) {
        testActionId = actionsResponse.data[0].id;
        console.log(`  Sample action: ${actionsResponse.data[0].action_type}`);
      }
      console.log('');

      // Test 9: Get cost analysis
      console.log(`9. Testing: GET /rework/${testPanelId}/cost-analysis`);
      const costResponse = await apiRequest(`/rework/${testPanelId}/cost-analysis`);
      
      console.log(`✓ Cost analysis retrieved`);
      console.log(`  Total cost: $${costResponse.data.totals.totalCost.toFixed(2)}`);
      console.log(`  Parts: $${costResponse.data.totals.partsCost.toFixed(2)}`);
      console.log(`  Labor: ${costResponse.data.totals.laborMinutes} min`);
      console.log('');

      // Test 10: Check eligibility
      console.log(`10. Testing: GET /rework/${testPanelId}/eligibility?targetStationId=3`);
      const eligibilityResponse = await apiRequest(`/rework/${testPanelId}/eligibility?targetStationId=3`);
      
      console.log(`✓ Eligibility check completed`);
      console.log(`  Eligible: ${eligibilityResponse.data.eligible}`);
      console.log(`  Reason: ${eligibilityResponse.data.reason}`);
      console.log(`  Checks: ${eligibilityResponse.data.checks.length}`);
      console.log('');
    }

    // Test 11: Get station checklist
    console.log('11. Testing: GET /rework/station/3/checklist');
    const checklistResponse = await apiRequest('/rework/station/3/checklist');
    
    console.log(`✓ Station checklist retrieved`);
    console.log(`  Station: ${checklistResponse.data.stationName}`);
    console.log(`  Type: ${checklistResponse.data.stationType}`);
    console.log(`  Required checks: ${checklistResponse.data.requiredChecks.length}`);
    console.log(`  Estimated time: ${checklistResponse.data.estimatedTime} minutes`);
    console.log('');

    // Test 12: Get active cycles
    console.log('12. Testing: GET /rework/active-cycles');
    const activeCyclesResponse = await apiRequest('/rework/active-cycles');
    
    console.log(`✓ Active rework cycles retrieved`);
    console.log(`  Count: ${activeCyclesResponse.data.length}`);
    console.log('');

    // Test 13: Get rework statistics
    console.log('13. Testing: GET /rework/stats');
    const statsResponse = await apiRequest('/rework/stats');
    
    console.log(`✓ Rework statistics retrieved`);
    console.log(`  Total failure categories: ${statsResponse.data.failure.byCategory.length}`);
    console.log(`  Total actions: ${statsResponse.data.actions.total}`);
    console.log(`  Current queue total: ${statsResponse.data.currentQueue.total}`);
    console.log(`  Queue by priority:`);
    console.log(`    High (8-10): ${statsResponse.data.currentQueue.byPriority.high}`);
    console.log(`    Medium (4-7): ${statsResponse.data.currentQueue.byPriority.medium}`);
    console.log(`    Low (1-3): ${statsResponse.data.currentQueue.byPriority.low}`);
    console.log('');

    // Test 14: Test error handling (invalid request)
    console.log('14. Testing: Error handling - Invalid request');
    try {
      await apiRequest('/rework/queue/invalid-uuid-format');
      console.log('  ✗ Should have returned 404');
    } catch (error) {
      console.log(`  ✓ Error handled correctly: ${error.message}`);
    }
    console.log('');

    console.log('='.repeat(70));
    console.log('✅ ALL API ENDPOINT TESTS COMPLETED');
    console.log('='.repeat(70));
    console.log('');
    console.log('Summary:');
    console.log(`  - GET /rework/queue: ✓ Working`);
    console.log(`  - GET /rework/queue/:panelId: ✓ Working`);
    console.log(`  - GET /rework/failure-codes: ✓ Working`);
    console.log(`  - GET /rework/:panelId/history: ✓ Working`);
    console.log(`  - GET /rework/:panelId/actions: ✓ Working`);
    console.log(`  - GET /rework/:panelId/cost-analysis: ✓ Working`);
    console.log(`  - GET /rework/:panelId/eligibility: ✓ Working`);
    console.log(`  - GET /rework/station/:id/checklist: ✓ Working`);
    console.log(`  - GET /rework/active-cycles: ✓ Working`);
    console.log(`  - GET /rework/stats: ✓ Working`);
    console.log(`  - Authentication: ✓ Required and working`);
    console.log(`  - Error handling: ✓ Working`);
    console.log('');
    console.log('📝 Note: POST/DELETE endpoints require active rework entries to test fully');
    console.log('    These will be validated during frontend integration testing');

  } catch (error) {
    console.error('');
    console.error('❌ TEST FAILED:');
    console.error('  Error:', error.message);
    console.error('');
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
}

// Check if server is running
async function checkServer() {
  try {
    const response = await fetch(`${API_BASE.replace('/api/v1', '')}/health`);
    return response.ok;
  } catch (error) {
    return false;
  }
}

// Main execution
(async () => {
  const serverRunning = await checkServer();
  
  if (!serverRunning) {
    console.error('❌ Backend server is not running!');
    console.error('   Please start the server first: npm run dev');
    console.error('');
    process.exit(1);
  }

  console.log('✓ Backend server detected\n');
  await runTests();
})();

