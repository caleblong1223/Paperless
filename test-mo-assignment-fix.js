#!/usr/bin/env node

/**
 * Test script to verify Manufacturing Order assignment fixes
 * Creates a DRAFT MO and tests barcode scanning to ensure MO assignment works
 */

const fetch = require('node-fetch');

const BASE_URL = 'http://localhost:3001';
const TEST_BARCODE = 'CRS25BT144A00224'; // Same barcode from the screenshot
const STATION_ID = 1;

async function createTestManufacturingOrder() {
  console.log('🏭 Creating test Manufacturing Order...');
  
  const moData = {
    order_number: 'MO-TEST-001',
    panel_type: 'TYPE_144',
    target_quantity: 100,
    frame_type: 'BLACK',
    backsheet_type: 'BLACK',
    year_code: '25',
    notes: 'Test MO for barcode scan fix'
  };

  try {
    const response = await fetch(`${BASE_URL}/api/v1/manufacturing-orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-token' // You may need to adjust this
      },
      body: JSON.stringify(moData)
    });

    if (response.ok) {
      const result = await response.json();
      console.log('✅ Manufacturing Order created:', result.data.order_number);
      return result.data;
    } else {
      const error = await response.text();
      console.log('❌ Failed to create MO:', error);
      return null;
    }
  } catch (error) {
    console.log('❌ Error creating MO:', error.message);
    return null;
  }
}

async function testBarcodeScan() {
  console.log('\\n🧪 Testing barcode scan with MO assignment...');
  console.log(`📋 Testing barcode: ${TEST_BARCODE}`);
  console.log(`🏭 Testing station: ${STATION_ID}`);
  
  try {
    // Test 1: Scan barcode
    console.log('\\n1️⃣ Testing barcode scan...');
    const scanResponse = await fetch(`${BASE_URL}/api/v1/stations/${STATION_ID}/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-token' // You may need to adjust this
      },
      body: JSON.stringify({ barcode: TEST_BARCODE })
    });

    if (!scanResponse.ok) {
      const error = await scanResponse.text();
      console.log('❌ Scan failed:', error);
      return;
    }

    const scanResult = await scanResponse.json();
    console.log('✅ Scan successful!');
    console.log('📊 Panel data:', {
      barcode: scanResult.data.panelData.barcode,
      manufacturingOrder: scanResult.data.panelData.manufacturingOrder,
      status: scanResult.data.panelData.status,
      panelType: scanResult.data.panelData.panelType
    });

    // Test 2: Check queue status
    console.log('\\n2️⃣ Testing queue status...');
    const queueResponse = await fetch(`${BASE_URL}/api/v1/stations/${STATION_ID}/queue`, {
      headers: {
        'Authorization': 'Bearer test-token' // You may need to adjust this
      }
    });

    if (queueResponse.ok) {
      const queueResult = await queueResponse.json();
      console.log('✅ Queue status retrieved!');
      console.log('📊 Queue status:', {
        pending: queueResult.data.pending,
        inProgress: queueResult.data.inProgress,
        completed: queueResult.data.completed,
        failed: queueResult.data.failed
      });
    } else {
      const error = await queueResponse.text();
      console.log('❌ Queue status failed:', error);
    }

    // Test 3: Verify fixes
    console.log('\\n3️⃣ Verifying fixes...');
    const panelData = scanResult.data.panelData;
    
    if (panelData.manufacturingOrder !== 'UNASSIGNED') {
      console.log('✅ MO Assignment Fix: WORKING');
      console.log(`   Manufacturing Order: ${panelData.manufacturingOrder}`);
    } else {
      console.log('❌ MO Assignment Fix: FAILED');
      console.log('   Manufacturing Order: UNASSIGNED');
    }

    if (panelData.status === 'IN_PROGRESS') {
      console.log('✅ Status Update Fix: WORKING');
      console.log(`   Panel Status: ${panelData.status}`);
    } else {
      console.log('❌ Status Update Fix: FAILED');
      console.log(`   Panel Status: ${panelData.status}`);
    }

  } catch (error) {
    console.log('❌ Test failed:', error.message);
  }
}

async function main() {
  console.log('🚀 Starting MO Assignment Fix Test...');
  
  // Step 1: Create a test Manufacturing Order
  const mo = await createTestManufacturingOrder();
  
  if (!mo) {
    console.log('❌ Cannot proceed without Manufacturing Order');
    return;
  }
  
  // Step 2: Test barcode scanning
  await testBarcodeScan();
  
  console.log('\\n🏁 Test completed!');
  console.log('\\n📝 Summary:');
  console.log('- Manufacturing Order assignment should now work with DRAFT status');
  console.log('- Queue status should show actual counts instead of zeros');
  console.log('- Panel status should be IN_PROGRESS after scanning');
}

// Run the test
main().catch(console.error);
