#!/usr/bin/env node

/**
 * Test script to verify correct MO assignment for barcode
 * Tests that barcode CRS25BT144A00224 is assigned to MO-20251017-080573, not MO-20251017-433313
 */

const fetch = require('node-fetch');

const BASE_URL = 'http://localhost:3001';
const TEST_BARCODE = 'CRS25BT144A00224'; // Same barcode from the screenshot
const EXPECTED_MO = 'MO-20251017-080573'; // The correct MO it should be assigned to
const STATION_ID = 1;

async function checkBarcodeAssociation() {
  console.log('🔍 Checking barcode association in database...');
  console.log(`📋 Barcode: ${TEST_BARCODE}`);
  console.log(`🎯 Expected MO: ${EXPECTED_MO}`);
  
  try {
    // Check what MO this barcode is associated with in mo_barcodes table
    const response = await fetch(`${BASE_URL}/api/v1/barcodes/${TEST_BARCODE}/info`, {
      headers: {
        'Authorization': 'Bearer test-token' // You may need to adjust this
      }
    });

    if (response.ok) {
      const result = await response.json();
      console.log('✅ Barcode info retrieved:');
      console.log('📊 Barcode data:', {
        barcode: result.data.barcode,
        moId: result.data.moId,
        orderNumber: result.data.orderNumber,
        status: result.data.status
      });
      
      if (result.data.orderNumber === EXPECTED_MO) {
        console.log('✅ CORRECT: Barcode is associated with the expected MO');
      } else {
        console.log('❌ INCORRECT: Barcode is associated with wrong MO');
        console.log(`   Expected: ${EXPECTED_MO}`);
        console.log(`   Found: ${result.data.orderNumber}`);
      }
    } else {
      const error = await response.text();
      console.log('❌ Failed to get barcode info:', error);
    }
  } catch (error) {
    console.log('❌ Error checking barcode association:', error.message);
  }
}

async function testBarcodeScan() {
  console.log('\\n🧪 Testing barcode scan with correct MO assignment...');
  
  try {
    // Test barcode scan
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

    // Verify MO assignment
    if (scanResult.data.panelData.manufacturingOrder === EXPECTED_MO) {
      console.log('✅ MO Assignment Fix: WORKING');
      console.log(`   Manufacturing Order: ${scanResult.data.panelData.manufacturingOrder}`);
    } else {
      console.log('❌ MO Assignment Fix: FAILED');
      console.log(`   Expected: ${EXPECTED_MO}`);
      console.log(`   Found: ${scanResult.data.panelData.manufacturingOrder}`);
    }

    // Test queue status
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
        pending: Array.isArray(queueResult.data.pending) ? queueResult.data.pending.length : queueResult.data.pending,
        inProgress: Array.isArray(queueResult.data.inProgress) ? queueResult.data.inProgress.length : queueResult.data.inProgress,
        completed: queueResult.data.completed,
        failed: queueResult.data.failed
      });
      
      // Check if queue status is working
      const totalQueue = (Array.isArray(queueResult.data.pending) ? queueResult.data.pending.length : queueResult.data.pending) + 
                        (Array.isArray(queueResult.data.inProgress) ? queueResult.data.inProgress.length : queueResult.data.inProgress);
      
      if (totalQueue > 0) {
        console.log('✅ Queue Status Fix: WORKING');
        console.log(`   Total panels in queue: ${totalQueue}`);
      } else {
        console.log('⚠️ Queue Status: No panels in queue (this might be expected if no other panels are queued)');
      }
    } else {
      const error = await queueResponse.text();
      console.log('❌ Queue status failed:', error);
    }

  } catch (error) {
    console.log('❌ Test failed:', error.message);
  }
}

async function main() {
  console.log('🚀 Starting Correct MO Assignment Test...');
  
  // Step 1: Check current barcode association
  await checkBarcodeAssociation();
  
  // Step 2: Test barcode scanning
  await testBarcodeScan();
  
  console.log('\\n🏁 Test completed!');
  console.log('\\n📝 Summary:');
  console.log('- Barcode should be associated with the correct MO from mo_barcodes table');
  console.log('- Queue status should show arrays with proper lengths');
  console.log('- Panel status should be IN_PROGRESS after scanning');
}

// Run the test
main().catch(console.error);
