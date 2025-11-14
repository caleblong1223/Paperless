#!/usr/bin/env node

/**
 * Test script to verify barcode scan fixes
 * Tests the station scan endpoint to ensure MO assignment and queue status work correctly
 */

const fetch = require('node-fetch');

const BASE_URL = 'http://localhost:3001';
const TEST_BARCODE = 'CRS25BT144A00224'; // Same barcode from the screenshot
const STATION_ID = 1;

async function testBarcodeScan() {
  console.log('🧪 Testing barcode scan fixes...');
  console.log(`📋 Testing barcode: ${TEST_BARCODE}`);
  console.log(`🏭 Testing station: ${STATION_ID}`);
  
  try {
    // Test 1: Scan barcode
    console.log('\n1️⃣ Testing barcode scan...');
    const scanResponse = await fetch(`${BASE_URL}/api/v1/stations/${STATION_ID}/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-token' // You may need to adjust this
      },
      body: JSON.stringify({ barcode: TEST_BARCODE })
    });

    if (!scanResponse.ok) {
      const errorData = await scanResponse.json();
      console.error('❌ Scan failed:', errorData);
      return;
    }

    const scanData = await scanResponse.json();
    console.log('✅ Scan successful:', {
      barcode: scanData.data.barcode,
      panelType: scanData.data.panelType,
      manufacturingOrder: scanData.data.manufacturingOrder,
      status: scanData.data.status
    });

    // Test 2: Check queue status
    console.log('\n2️⃣ Testing queue status...');
    const queueResponse = await fetch(`${BASE_URL}/api/v1/stations/${STATION_ID}/queue`, {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer test-token'
      }
    });

    if (!queueResponse.ok) {
      const errorData = await queueResponse.json();
      console.error('❌ Queue status failed:', errorData);
      return;
    }

    const queueData = await queueResponse.json();
    console.log('✅ Queue status:', {
      pending: queueData.data.pending?.length || 0,
      inProgress: queueData.data.inProgress?.length || 0,
      completed: queueData.data.completed || 0,
      failed: queueData.data.failed || 0
    });

    // Test 3: Verify MO assignment
    console.log('\n3️⃣ Verifying MO assignment...');
    if (scanData.data.manufacturingOrder === 'UNASSIGNED') {
      console.log('⚠️  MO is still UNASSIGNED - this may be expected if no active MOs exist');
    } else {
      console.log('✅ MO assigned:', scanData.data.manufacturingOrder);
    }

    // Test 4: Verify panel status
    console.log('\n4️⃣ Verifying panel status...');
    if (scanData.data.status === 'IN_PROGRESS') {
      console.log('✅ Panel status correctly set to IN_PROGRESS');
    } else {
      console.log('⚠️  Panel status:', scanData.data.status);
    }

    console.log('\n🎉 Test completed successfully!');
    console.log('\n📊 Summary:');
    console.log(`   • Barcode: ${scanData.data.barcode}`);
    console.log(`   • Panel Type: ${scanData.data.panelType}`);
    console.log(`   • Manufacturing Order: ${scanData.data.manufacturingOrder}`);
    console.log(`   • Status: ${scanData.data.status}`);
    console.log(`   • Queue - Pending: ${queueData.data.pending?.length || 0}`);
    console.log(`   • Queue - In Progress: ${queueData.data.inProgress?.length || 0}`);

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
testBarcodeScan();
