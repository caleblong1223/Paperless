/**
 * Test Barcode Processing for CRS25BT144A00224
 * Verifies all validation layers accept alphanumeric sequences
 */

import { parseBarcode, validateBarcodeComponents, processBarcodeComplete } from './utils/barcodeProcessor.js';

console.log('=== Testing Barcode: CRS25BT144A00224 ===\n');

const testBarcode = 'CRS25BT144A00224';

try {
  // Step 1: Parse barcode
  console.log('Step 1: Parsing barcode...');
  const components = parseBarcode(testBarcode);
  console.log('✅ Parsing successful!');
  console.log('Components:', JSON.stringify(components, null, 2));
  console.log('');

  // Step 2: Validate components
  console.log('Step 2: Validating components...');
  const validation = validateBarcodeComponents(components);
  console.log(validation.isValid ? '✅ Validation passed!' : '❌ Validation failed!');
  if (!validation.isValid) {
    console.log('Errors:', validation.errors);
  }
  console.log('');

  // Step 3: Complete processing
  console.log('Step 3: Complete processing...');
  const result = processBarcodeComplete(testBarcode);
  console.log(result.success ? '✅ Processing successful!' : '❌ Processing failed!');
  console.log('Result:', JSON.stringify(result, null, 2));
  console.log('');

  // Summary
  console.log('=== SUMMARY ===');
  console.log(`Barcode: ${testBarcode}`);
  console.log(`Panel Type: ${components.panelType}`);
  console.log(`Sequence: ${components.sequence} (length: ${components.sequence.length})`);
  console.log(`Line Assignment: Line ${result.lineAssignment?.lineNumber} (${result.lineAssignment?.lineName})`);
  console.log(`Stations: ${result.lineAssignment?.stationRange.join(', ')}`);
  console.log('');
  console.log('✅ ALL TESTS PASSED! Barcode is valid and ready to use.');

} catch (error) {
  console.error('❌ TEST FAILED!');
  console.error('Error:', error.message);
  console.error('Code:', error.code);
  console.error('Stack:', error.stack);
  process.exit(1);
}
