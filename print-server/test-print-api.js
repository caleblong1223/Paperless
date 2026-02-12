/**
 * Test script to verify print server API
 */
const axios = require('axios');

async function testPrintAPI() {
  const testData = {
    zpl: '^XA^FO50,50^A0N,50,50^FDTest Print^FS^XZ',
    printerId: 'office-printer',
    copies: 1,
    jobId: 'debug-test-' + Date.now()
  };

  console.log('🖨️  Testing print server API...');
  console.log('📤 Sending data:', testData);

  try {
    const response = await axios.post('http://localhost:4177/print', testData, {
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 10000
    });

    console.log('✅ Print API test successful!');
    console.log('📄 Response:', response.data);
  } catch (error) {
    console.error('❌ Print API test failed:', error.message);
    if (error.response) {
      console.log('📄 Error response:', error.response.data);
    }
  }
}

if (require.main === module) {
  testPrintAPI();
}

module.exports = { testPrintAPI };