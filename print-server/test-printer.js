/**
 * Test script to verify printer configuration
 * Run with: node test-printer.js
 */

const { exec } = require('child_process');
const { promisify } = require('util');
const { writeFile, unlink } = require('fs/promises');
const { join } = require('path');
const { tmpdir } = require('os');

const execAsync = promisify(exec);

// Test ZPL for Zebra printers
const testZPL = `^XA
^FO50,50^A0N,50,50^FDPrinter Test^FS
^FO50,120^A0N,30,30^FDZDesigner ZT411-300dpi ZPL^FS
^FO50,160^A0N,30,30^FDTest completed successfully^FS
^XZ`;

async function testPrinter() {
  const printerName = 'ZDesigner ZT411-300dpi ZPL';
  const tempFile = join(tmpdir(), `test_${Date.now()}.zpl`);

  console.log('🖨️  Testing printer:', printerName);
  console.log('📄 Creating test ZPL file...');

  try {
    // Create temp ZPL file
    await writeFile(tempFile, testZPL, 'utf8');
    console.log('✅ Test ZPL file created:', tempFile);

    // Test print command (Windows)
    const command = `print /D:"${printerName}" /RAW "${tempFile}"`;
    console.log('🔄 Executing print command:', command);

    const { stdout, stderr } = await execAsync(command, {
      timeout: 30000,
      maxBuffer: 10 * 1024 * 1024
    });

    console.log('✅ Print command executed successfully!');
    if (stdout) console.log('📤 stdout:', stdout);
    if (stderr) console.log('⚠️  stderr:', stderr);

    console.log('🎉 Printer test completed! Check if the label printed.');

  } catch (error) {
    console.error('❌ Print test failed:', error.message);
    console.log('🔍 Troubleshooting tips:');
    console.log('   1. Verify printer name is exactly as shown in Windows');
    console.log('   2. Check if printer is online and has paper');
    console.log('   3. Try printing a test page from Windows first');
    console.log('   4. Ensure printer drivers are installed');
  } finally {
    // Clean up temp file
    try {
      await unlink(tempFile);
      console.log('🧹 Cleaned up temporary file');
    } catch (e) {
      console.warn('⚠️  Could not delete temp file:', e.message);
    }
  }
}

// Run test if called directly
if (require.main === module) {
  testPrinter();
}

module.exports = { testPrinter };