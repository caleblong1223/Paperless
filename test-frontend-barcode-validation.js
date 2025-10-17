/**
 * Test Frontend Barcode Validation for CRS25BT144A00224
 */

// This is the updated validation pattern from AddBarcodeModal.tsx
const barcodePattern = /^CRS\d{2}[WB][TWB](36|40|60|72|144)[A-Z0-9]{4,6}$/;

console.log('=== Frontend Barcode Validation Test ===\n');

const testCases = [
  { barcode: 'CRS25BT144A00224', expected: true, description: 'Your barcode (144 panel with alphanumeric sequence)' },
  { barcode: 'CRS25BW1440016', expected: true, description: '144 panel with 4-digit numeric sequence' },
  { barcode: 'CRS25WT3600001', expected: true, description: '36 panel with 5-digit numeric sequence' },
  { barcode: 'CRS25WT36Z99999', expected: true, description: '36 panel with 5-digit alphanumeric sequence' },
  { barcode: 'CRS25BT144ABC123', expected: true, description: '144 panel with 6-digit alphanumeric sequence' },
  { barcode: 'CRS25BT144ABCD12', expected: true, description: '144 panel with 6-digit alphanumeric sequence' },
  { barcode: 'CRS25BT144123', expected: true, description: '144 panel with 3-digit sequence (should FAIL - too short)' },
  { barcode: 'CRS25BT144ABCDEFG', expected: false, description: '144 panel with 7-digit sequence (should FAIL - too long)' },
];

testCases.forEach(({ barcode, expected, description }) => {
  const result = barcodePattern.test(barcode);
  const status = (result === expected) ? '✅ PASS' : '❌ FAIL';
  const valid = result ? 'VALID' : 'INVALID';
  
  console.log(`${status} ${barcode}`);
  console.log(`     ${valid} - ${description}`);
  if (result !== expected) {
    console.log(`     ⚠️  Expected: ${expected ? 'VALID' : 'INVALID'}, Got: ${result ? 'VALID' : 'INVALID'}`);
  }
  console.log('');
});

console.log('=== Pattern Details ===');
console.log('Pattern:', barcodePattern.toString());
console.log('\nFormat: CRS + YY + F + B + PP + #####');
console.log('  - CRS: Company prefix (literal)');
console.log('  - YY: Year (2 digits)');
console.log('  - F: Frame type (W=Silver, B=Black)');
console.log('  - B: Backsheet type (T=Transparent, W=White, B=Black)');
console.log('  - PP: Panel type (36, 40, 60, 72, or 144)');
console.log('  - #####: Sequence (4-6 alphanumeric characters, A-Z and 0-9)');
