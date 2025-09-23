/**
 * Station 1 - Assembly & EL Testing Script
 * Comprehensive test of Station 1 workflow functionality
 */

import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Import the stations router
const stationsModule = await import('./routes/stations.js');
const stationsRouter = stationsModule.default;

// Create test app
const app = express();
app.use(express.json());
app.use('/api/v1/stations', stationsRouter);

console.log('🧪 Station 1 - Assembly & EL Testing');
console.log('=====================================');

// Test 1: Get Station 1 Info
console.log('\n📋 Test 1: Get Station 1 Information');
try {
  const response = await fetch('http://localhost:3000/api/v1/stations/1');
  if (response.ok) {
    const data = await response.json();
    console.log('✅ Station 1 info retrieved successfully');
    console.log(`   Station ID: ${data.data?.id}`);
    console.log(`   Station Name: ${data.data?.name}`);
    console.log(`   Station Type: ${data.data?.type}`);
    console.log(`   Line Number: ${data.data?.lineNumber}`);
  } else {
    console.log('❌ Failed to get Station 1 info - Server not running');
  }
} catch (error) {
  console.log('❌ Failed to get Station 1 info:', error.message);
}

// Test 2: Get Workflow Steps for ASSEMBLY_EL
console.log('\n📋 Test 2: Get ASSEMBLY_EL Workflow Steps');
try {
  const response = await fetch('http://localhost:3000/api/v1/stations/workflow/ASSEMBLY_EL/steps');
  if (response.ok) {
    const data = await response.json();
    console.log('✅ Workflow steps retrieved successfully');
    console.log(`   Number of steps: ${data.data?.length || 0}`);
    if (data.data) {
      data.data.forEach((step, index) => {
        console.log(`   Step ${index + 1}: ${step.name} - ${step.description}`);
      });
    }
  } else {
    console.log('❌ Failed to get workflow steps - Server not running');
  }
} catch (error) {
  console.log('❌ Failed to get workflow steps:', error.message);
}

// Test 3: Test Line-Specific Criteria
console.log('\n📋 Test 3: Test Line-Specific Criteria');
try {
  // Test LINE_1 criteria
  const response1 = await fetch('http://localhost:3000/api/v1/stations/1/criteria?line=LINE_1');
  if (response1.ok) {
    const data1 = await response1.json();
    console.log('✅ LINE_1 criteria retrieved successfully');
    console.log(`   Pass criteria count: ${data1.data?.criteria?.pass?.length || 0}`);
    console.log(`   Fail criteria count: ${data1.data?.criteria?.fail?.length || 0}`);
  } else {
    console.log('❌ Failed to get LINE_1 criteria - Server not running');
  }

  // Test LINE_2 criteria
  const response2 = await fetch('http://localhost:3000/api/v1/stations/1/criteria?line=LINE_2');
  if (response2.ok) {
    const data2 = await response2.json();
    console.log('✅ LINE_2 criteria retrieved successfully');
    console.log(`   Pass criteria count: ${data2.data?.criteria?.pass?.length || 0}`);
    console.log(`   Fail criteria count: ${data2.data?.criteria?.fail?.length || 0}`);
    console.log(`   N/A criteria count: ${data2.data?.notApplicable ? 'Present' : 'None'}`);
  } else {
    console.log('❌ Failed to get LINE_2 criteria - Server not running');
  }
} catch (error) {
  console.log('❌ Failed to test line-specific criteria:', error.message);
}

// Test 4: Test Barcode Scanning
console.log('\n📋 Test 4: Test Barcode Scanning');
try {
  const response = await fetch('http://localhost:3000/api/v1/stations/1/scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      barcode: 'TESTBARCODE123'
    })
  });
  
  if (response.ok) {
    const data = await response.json();
    console.log('✅ Barcode scan successful');
    console.log(`   Panel ID: ${data.data?.panelId}`);
    console.log(`   Panel Type: ${data.data?.panelType}`);
    console.log(`   Manufacturing Order: ${data.data?.manufacturingOrder}`);
  } else {
    console.log('❌ Failed to scan barcode - Server not running');
  }
} catch (error) {
  console.log('❌ Failed to test barcode scanning:', error.message);
}

console.log('\n🏁 Station 1 Testing Complete');
console.log('==============================');
