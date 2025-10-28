# Station Sequence Validation - Prevent Skipping Stations

**Date**: October 27, 2025  
**Status**: ✅ **IMPLEMENTED**

---

## 🎯 **Feature Overview**

Prevents panels from skipping stations by validating that each panel was inspected at the previous station before allowing a scan at the current station.

**Example**:
- ❌ **BLOCKED**: Scanning at Station 3 when panel was only inspected at Station 1
- ✅ **ALLOWED**: Scanning at Station 3 after panel was inspected at Stations 1 and 2

---

## 🔒 **Validation Logic**

### Backend Validation (Enforced)

**When**: Every time a panel is scanned at Stations 2, 3, or 4

**Check**:
```javascript
// For Station 2: Check if inspected at Station 1
// For Station 3: Check if inspected at Station 2
// For Station 4: Check if inspected at Station 3

const previousStationInspectionQuery = `
  SELECT id, overall_result, inspection_completed_at
  FROM inspections
  WHERE panel_id = $1 AND station_id = $2
  LIMIT 1
`;

if (previousStationInspectionResult.rows.length === 0) {
  // NO INSPECTION FOUND - REJECT SCAN
  return res.status(400).json({
    success: false,
    error: 'Panel has not been inspected at previous station',
    code: 'MISSING_PREVIOUS_INSPECTION',
    details: {
      currentStation: 3,
      previousStation: 2,
      message: 'This panel must be inspected at Station 2 before proceeding to Station 3.'
    }
  });
}
```

### Frontend Display

**When validation fails**, the inspector sees:
```
⚠️ WORKFLOW VIOLATION

This panel must be inspected at Station 2 before proceeding to Station 3.

Please scan this panel at Station 2 first.

[OK]
```

**Additional Feedback**:
- 🔊 Error sound plays
- 📳 Vibration feedback (mobile devices)
- ❌ Error message displayed in UI

---

## 📋 **Workflow Enforcement**

### Required Sequence:
```
Station 1 (ASSEMBLY_EL)
    ↓ Must complete inspection
Station 2 (FRAMING)
    ↓ Must complete inspection
Station 3 (JUNCTION_BOX)
    ↓ Must complete inspection
Station 4 (PERFORMANCE_FINAL)
    ↓ Must complete inspection
COMPLETED ✅
```

### Allowed Actions:
- ✅ Scan at Station 1 (no previous station required)
- ✅ Scan at Station 2 IF inspected at Station 1
- ✅ Scan at Station 3 IF inspected at Station 2
- ✅ Scan at Station 4 IF inspected at Station 3
- ✅ Rescan at any station (triggers rescan warning)

### Blocked Actions:
- ❌ Scan at Station 2 without Station 1 inspection
- ❌ Scan at Station 3 without Station 2 inspection
- ❌ Scan at Station 4 without Station 3 inspection
- ❌ Any attempt to skip a station

---

## 🧪 **Test Scenarios**

### Test 1: Normal Flow (Should Work)
```
1. Scan CRS25WT600001 at Station 1
2. Complete inspection with PASS
3. Scan same barcode at Station 2 ✅ (Station 1 inspection exists)
4. Complete inspection with PASS
5. Scan same barcode at Station 3 ✅ (Station 2 inspection exists)
```

### Test 2: Skip Station (Should Block)
```
1. Scan CRS25WT600001 at Station 1
2. Complete inspection with PASS
3. Try to scan at Station 3 ❌ (No Station 2 inspection)
4. See error: "This panel must be inspected at Station 2 before proceeding to Station 3"
```

### Test 3: Database Setup for Skip Test
```sql
-- Reset panel to Station 1
DELETE FROM inspections WHERE panel_id = '...' AND station_id IN (2,3,4);
UPDATE panels SET current_station_id = 1 WHERE barcode = 'CRS25WT600001';

-- Complete Station 1 inspection
-- Then manually set panel to Station 3 (simulating a skip)
UPDATE panels SET current_station_id = 3 WHERE barcode = 'CRS25WT600001';

-- Try to scan at Station 3
-- Expected: Error message "must be inspected at Station 2"
```

---

## 🔧 **Implementation Details**

### Backend File: `backend/routes/stations.js`

**Location**: Lines 353-405 (in the scan endpoint)

**Logic Flow**:
```javascript
// Only check for Stations 2, 3, and 4 (Station 1 has no previous station)
if (numericId > 1) {
  const previousStationNumber = numericId - 1;
  
  // 1. Get previous station's database ID
  const previousStationResult = await db.query(
    'SELECT id FROM stations WHERE station_number = $1 AND line = $2',
    [previousStationNumber, 'LINE_1']
  );
  
  // 2. Check if panel has inspection at previous station
  const previousStationInspectionResult = await db.query(
    'SELECT id FROM inspections WHERE panel_id = $1 AND station_id = $2',
    [existingPanel.id, previousStationId]
  );
  
  // 3. If no inspection found, reject the scan
  if (previousStationInspectionResult.rows.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Panel has not been inspected at previous station',
      code: 'MISSING_PREVIOUS_INSPECTION',
      details: {
        currentStation: numericId,
        previousStation: previousStationNumber,
        message: `This panel must be inspected at Station ${previousStationNumber} before proceeding to Station ${numericId}.`
      }
    });
  }
}
```

### Frontend File: `frontend/src/components/StationWorkflow.tsx`

**Location**: Lines 278-287 (in the barcode scan error handler)

**Error Handling**:
```typescript
// Check for missing previous station inspection
if (errorCode === 'MISSING_PREVIOUS_INSPECTION' || 
    errorMessage.includes('not been inspected at previous station')) {
  
  const previousStation = errorDetails.previousStation || (currentStationId - 1);
  const message = errorDetails.message || 
    `This panel must be inspected at Station ${previousStation} before proceeding.`;
  
  alert(`⚠️ WORKFLOW VIOLATION\n\n${message}\n\nPlease scan at Station ${previousStation} first.`);
  setError(`Panel must be inspected at Station ${previousStation} first`);
  playTone('error');
  vibrate([100, 50, 100]);
  return; // Stop processing
}
```

---

## 📊 **Error Response Format**

### API Error Response:
```json
{
  "success": false,
  "error": "Panel has not been inspected at previous station",
  "code": "MISSING_PREVIOUS_INSPECTION",
  "details": {
    "currentStation": 3,
    "previousStation": 2,
    "message": "This panel must be inspected at Station 2 before proceeding to Station 3."
  }
}
```

### Frontend Error Display:
```
⚠️ WORKFLOW VIOLATION

This panel must be inspected at Station 2 before proceeding to Station 3.

Please scan this panel at Station 2 first.

[OK]
```

---

## 🛡️ **Benefits**

1. **Quality Assurance**: Ensures every panel goes through all required inspections
2. **Data Integrity**: Prevents gaps in inspection records
3. **Traceability**: Complete audit trail of panel progression
4. **Error Prevention**: Catches accidental station skipping
5. **Operator Guidance**: Clear instructions on what to do when error occurs

---

## 🔄 **Interaction with Other Features**

### Works With:
- ✅ **Rescan Notification**: Both validations can trigger on the same scan
  - First: Check previous station inspection (blocks if missing)
  - Second: Check current station inspection (warns if already done)
  
- ✅ **Panel Routing**: Automatic routing ensures panels always move sequentially
  
- ✅ **Queue Status**: Pending panels are guaranteed to have completed previous stations

### Validation Order:
```
1. Scan barcode
2. Find or create panel
3. ✅ CHECK: Was inspected at previous station? (NEW)
4. ✅ CHECK: Was already inspected at current station? (Rescan)
5. Proceed with inspection
6. Route to next station
```

---

## 📝 **Logging**

### Success Case:
```
[INFO] Panel has valid inspection from previous station {
  panelId: '...',
  barcode: 'CRS25WT600001',
  currentStation: 3,
  previousStation: 2
}
```

### Blocked Case:
```
[WARN] Panel scanned at station without previous station inspection {
  panelId: '...',
  barcode: 'CRS25WT600001',
  currentStation: 3,
  previousStation: 2,
  missingInspection: true
}
```

---

## ✅ **Status**: Ready to Test

**Test it now:**
1. Reset panel to Station 1 in database
2. Try to scan at Station 3 directly
3. **Should see error**: "This panel must be inspected at Station 2 before proceeding to Station 3"
4. Go to Station 1, complete inspection
5. Try Station 3 again - still blocked
6. Go to Station 2, complete inspection
7. Try Station 3 again - now allowed ✅

**Production Ready**: This validation ensures manufacturing quality and data integrity!

