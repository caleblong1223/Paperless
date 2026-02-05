/**
 * Test script to check if controller can import and call printerManagementService
 */
import { printerManagementService } from './services/printerManagementService.js';
import { databaseManager } from './config/database.js';

async function testControllerService() {
  try {
    console.log('🔍 Testing controller service integration...');

    // Check if database is connected
    if (!databaseManager.isConnected) {
      console.log('📊 Database not connected, initializing...');
      await databaseManager.initialize();
      console.log(`✅ Database connected: ${databaseManager.isConnected}`);
    }

    // Test service call
    console.log('🔧 Testing printerManagementService.getPrinterConfigurations()...');
    const result = await printerManagementService.getPrinterConfigurations({});

    console.log('✅ Service call successful');
    console.log('📊 Result:', {
      success: result.success,
      dataLength: result.data ? result.data.length : 'N/A',
      data: result.data
    });

    console.log('\n🏁 Test completed successfully.');
    process.exit(0);

  } catch (error) {
    console.error('💥 Test failed:', error);
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
      name: error.name,
      code: error.code
    });
    process.exit(1);
  }
}

testControllerService();