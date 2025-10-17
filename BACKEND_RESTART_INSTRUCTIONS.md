# Backend Server Restart Instructions

## ⚠️ IMPORTANT: Backend Changes Require Restart

The backend validation middleware has been updated to accept alphanumeric barcode sequences.
**You must restart the backend server** for these changes to take effect.

---

## How to Restart the Backend

### Option 1: Stop and Restart Using npm (RECOMMENDED)

1. **Stop the current server:**
   - If running `npm run dev` in a terminal, press `Ctrl+C` twice
   - Wait for "Terminated" message

2. **Restart the server:**
   ```powershell
   npm run dev
   ```

### Option 2: Manual Process Termination

If the server won't stop gracefully:

1. **Find Node processes:**
   ```powershell
   Get-Process -Name node | Select-Object Id, ProcessName, StartTime
   ```

2. **Kill all Node processes:**
   ```powershell
   Get-Process -Name node | Stop-Process -Force
   ```

3. **Restart the server:**
   ```powershell
   npm run dev
   ```

---

## What Was Fixed

### 1. Sequence Length Validation
**File:** `backend/middleware/barcodeValidation.js` (Line 91)

**Before:**
```javascript
if (!panelType || sequenceNumber.length !== 5) {
  // Error: Expected exactly 5 characters
}
```

**After:**
```javascript
if (!panelType || sequenceNumber.length < 4 || sequenceNumber.length > 6) {
  // Now accepts 4-6 characters
}
```

### 2. Alphanumeric Sequence Parsing
**File:** `backend/middleware/barcodeValidation.js` (Line 189)

**Before:**
```javascript
const sequence = parseInt(components.sequence);
// parseInt("A00224") = NaN ❌
if (isNaN(sequence) || sequence < 1 || sequence > 99999) {
  return error;
}
```

**After:**
```javascript
const sequenceNumeric = parseInt(components.sequence.replace(/^[A-Z]+/, ''));
// parseInt("A00224".replace(/^[A-Z]+/, '')) = parseInt("00224") = 224 ✅
if (isNaN(sequenceNumeric) || sequenceNumeric < 1 || sequenceNumeric > 999999) {
  return error;
}
```

---

## Verification Steps

After restarting the backend:

1. **Test Manual Barcode Addition:**
   - Go to Manufacturing Orders → Select MO → Add Manual Barcode
   - Enter: `CRS25BT144A00224`
   - Should be accepted ✅

2. **Test Station Panel Scanning:**
   - Go to Station Panel → Manual barcode entry
   - Enter: `CRS25BT144A00224`
   - Should process successfully ✅

3. **Check Backend Console:**
   You should see:
   ```
   Barcode validation passed: { barcode: 'CRS25BT1...', ... }
   ```

---

## Expected Behavior

### Request Flow:
```
Frontend (Browser)
  ↓ POST /api/v1/barcode/process
  ↓ { barcode: "CRS25BT144A00224" }
  ↓
Backend Middleware
  ↓ barcodeSanitization ✅
  ↓ barcodeFormatValidation ✅ (NOW ACCEPTS ALPHANUMERIC)
  ↓ 
Route Handler
  ↓ processBarcodeComplete()
  ↓
Response ✅
  ↓ { success: true, data: {...} }
  ↓
Frontend (Success!)
```

---

## Troubleshooting

### Still getting 400 Bad Request?

1. **Verify backend restarted:**
   ```powershell
   # Check process start time (should be recent)
   Get-Process -Name node | Select-Object StartTime
   ```

2. **Check backend console logs:**
   - Look for "Barcode validation passed" message
   - OR look for specific error details

3. **Test with curl:**
   ```powershell
   curl -X POST http://localhost:3001/api/v1/barcode/process `
     -H "Content-Type: application/json" `
     -d '{"barcode":"CRS25BT144A00224"}'
   ```

### Still showing validation error?

If you see error message like:
```
Invalid panel type or sequence format
Expected: Valid panel type followed by 4-6 character sequence
Actual: 144A00224
```

This means the backend didn't restart properly. Try:
1. Kill all Node processes
2. Wait 5 seconds
3. Start fresh with `npm run dev`

---

## Summary

✅ **Frontend** - Already fixed (no restart needed)
✅ **Backend** - Fixed, **RESTART REQUIRED** ⚠️

**Next Steps:**
1. Stop backend server (Ctrl+C)
2. Restart: `npm run dev`
3. Refresh browser
4. Try adding/scanning barcode again!
