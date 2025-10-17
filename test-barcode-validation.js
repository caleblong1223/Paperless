/**
 * Test Barcode Validation for CRS25BT144A00224
 * Run this to verify the barcode format is now accepted
 */

// Test the regex pattern
const barcodePattern = /^CRS[0-9]{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$/;
const testBarcode = 'CRS25BT144A00224';

console.log('Testing barcode:', testBarcode);
console.log('Pattern:', barcodePattern.toString());
console.log('Test result:', barcodePattern.test(testBarcode));

// Parse components
if (barcodePattern.test(testBarcode)) {
  const year = testBarcode.substring(3, 5);
  const frame = testBarcode.substring(5, 6);
  const backsheet = testBarcode.substring(6, 7);
  const panel = testBarcode.substring(7, 10);
  const sequence = testBarcode.substring(10);
  
  console.log('\nParsed components:');
  console.log('  Year:', year);
  console.log('  Frame:', frame, '(B=Black)');
  console.log('  Backsheet:', backsheet, '(T=Transparent)');
  console.log('  Panel Type:', panel);
  console.log('  Sequence:', sequence);
  
  // Extract numeric sequence
  const numericSequence = parseInt(sequence.replace(/^[A-Z]+/, ''));
  console.log('  Numeric Sequence:', numericSequence);
} else {
  console.log('\n❌ Barcode validation FAILED');
  console.log('Expected format: CRSYYFBPP##### where:');
  console.log('  - CRS: Company prefix');
  console.log('  - YY: Year (00-99)');
  console.log('  - F: Frame type (W=Silver, B=Black)');
  console.log('  - B: Backsheet (T=Transparent, W=White, B=Black)');
  console.log('  - PP: Panel type (36, 40, 60, 72, 144)');
  console.log('  - #####: Sequence (4-6 alphanumeric characters)');
}

// Test with other examples
console.log('\n--- Testing other barcodes ---');
const testCases = [
  'CRS25BT144A00224',  // Your barcode
  'CRS25BW1440016',    // 4-digit numeric
  'CRS25WT3600001',    // 5-digit numeric
  'CRS25WT36Z99999',   // 5-digit alphanumeric
  'CRS25BT144ABC123',  // 6-digit alphanumeric
];

testCases.forEach(bc => {
  const result = barcodePattern.test(bc);
  console.log(`${result ? '✅' : '❌'} ${bc}`);
});
