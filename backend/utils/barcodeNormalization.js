/**
 * Normalize barcode input from scanners/manual entry.
 * - Uppercases
 * - Removes control characters and non-alphanumeric noise
 */
export function normalizeBarcodeInput(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .toUpperCase()
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

export default normalizeBarcodeInput;
