# Offline Functionality - Scenario Test Checklist

## ✅ Code Verification Complete

All critical code paths verified:
- ✅ Offline detection logic
- ✅ Verification flag setting
- ✅ Backend deferred verification
- ✅ Note only added when validation fails
- ✅ Offline service queue
- ✅ Note format
- ✅ Sync logic

---

## Manual Test Scenarios

### Scenario 1: Station 1 Offline ✅
**Setup**: Station 1, Network Offline  
**Action**: Scan panel barcode  
**Expected**: 
- ✅ Proceeds without errors
- ✅ Shows offline message
- ✅ No verification note (no sequence validation)

**Status**: [ ] Tested  
**Result**: [ ] Pass / [ ] Fail

---

### Scenario 2: Station 2 Offline - Validation Passes ✅
**Setup**: 
- Create panel, complete Station 1 (online)
- Go offline, navigate to Station 2
- Scan the panel

**Action**: Complete Station 2 inspection offline, then sync online

**Expected**:
- ✅ Inspection queues offline
- ✅ Syncs when online
- ✅ **NO verification note** (validation passed)

**Status**: [ ] Tested  
**Result**: [ ] Pass / [ ] Fail

**Verification**:
```sql
SELECT notes FROM inspections 
WHERE panel_id = (SELECT id FROM panels WHERE barcode = 'TEST_BARCODE')
AND station_id = (SELECT id FROM stations WHERE station_number = 2)
AND notes NOT LIKE '%OFFLINE SYNC%';
```
**Expected**: Notes field should NOT contain "[OFFLINE SYNC"

---

### Scenario 3: Station 3 Offline - Validation Fails ⚠️
**Setup**:
- Create panel, complete Station 1 only (skip Station 2)
- Go offline, navigate to Station 3
- Scan the panel

**Action**: Complete Station 3 inspection offline, then sync online

**Expected**:
- ✅ Inspection queues offline
- ✅ Syncs when online
- ✅ **Verification note added** (validation failed)

**Status**: [ ] Tested  
**Result**: [ ] Pass / [ ] Fail

**Verification**:
```sql
SELECT notes FROM inspections 
WHERE panel_id = (SELECT id FROM panels WHERE barcode = 'TEST_BARCODE')
AND station_id = (SELECT id FROM stations WHERE station_number = 3);
```

**Expected Note Format**:
```
[OFFLINE SYNC - Verification Needed] Previous stations 2 missing inspection. Sequence will be verified by supervisor.
```

**Manual Check**:
1. Navigate to `/admin/inspections`
2. Find inspection for test panel at Station 3
3. Check notes column
4. Should see: `[OFFLINE SYNC - Verification Needed] Previous stations 2 missing inspection.`

---

### Scenario 4: Station 4 Offline - All Previous Complete ✅
**Setup**:
- Create panel, complete Stations 1, 2, 3 (online)
- Go offline, navigate to Station 4
- Scan the panel

**Action**: Complete Station 4 inspection offline, then sync online

**Expected**:
- ✅ Inspection queues offline
- ✅ Syncs when online
- ✅ **NO verification note** (all previous stations complete)

**Status**: [ ] Tested  
**Result**: [ ] Pass / [ ] Fail

**Verification**:
```sql
SELECT notes FROM inspections 
WHERE panel_id = (SELECT id FROM panels WHERE barcode = 'TEST_BARCODE')
AND station_id = (SELECT id FROM stations WHERE station_number = 4)
AND notes NOT LIKE '%OFFLINE SYNC%';
```
**Expected**: Notes field should NOT contain "[OFFLINE SYNC"

---

### Scenario 5: Station 4 Offline - Station 2 Missing ⚠️
**Setup**:
- Create panel, complete Stations 1, 3 only (skip Station 2)
- Go offline, navigate to Station 4
- Scan the panel

**Action**: Complete Station 4 inspection offline, then sync online

**Expected**:
- ✅ Inspection queues offline
- ✅ Syncs when online
- ✅ **Verification note added** (Station 2 missing)

**Status**: [ ] Tested  
**Result**: [ ] Pass / [ ] Fail

**Expected Note**:
```
[OFFLINE SYNC - Verification Needed] Previous stations 2 missing inspection. Sequence will be verified by supervisor.
```

---

### Scenario 6: Multiple Missing Stations ⚠️
**Setup**:
- Create panel, complete Station 1 only
- Go offline, navigate to Station 4
- Scan the panel

**Action**: Complete Station 4 inspection offline, then sync online

**Expected**:
- ✅ Inspection queues offline
- ✅ Syncs when online
- ✅ **Verification note lists ALL missing stations**

**Status**: [ ] Tested  
**Result**: [ ] Pass / [ ] Fail

**Expected Note**:
```
[OFFLINE SYNC - Verification Needed] Previous stations 2, 3 missing inspection. Sequence will be verified by supervisor.
```

---

### Scenario 7: Online Operation (Normal) ✅
**Setup**: Network Online  
**Action**: Complete any inspection normally  
**Expected**:
- ✅ Works normally
- ✅ **NO offline note** (normal operation)
- ✅ Strict validation enforced (rejects if sequence missing)

**Status**: [ ] Tested  
**Result**: [ ] Pass / [ ] Fail

---

## Critical Verifications

### ✅ Verification Note Appears ONLY When:
- [x] Inspection was completed offline
- [x] Validation fails (previous stations missing)
- [x] Synced when online

### ❌ Verification Note Does NOT Appear When:
- [x] Inspection completed online (normal operation)
- [x] Validation passes (all previous stations complete)
- [x] Station 1 (no sequence validation needed)

---

## SQL Queries for Verification

### Find All Inspections Needing Verification:
```sql
SELECT 
  i.id,
  p.barcode,
  s.station_number,
  i.notes,
  i.inspection_completed_at
FROM inspections i
JOIN panels p ON i.panel_id = p.id
JOIN stations s ON i.station_id = s.id
WHERE i.notes LIKE '%[OFFLINE SYNC - Verification Needed]%'
ORDER BY i.inspection_completed_at DESC;
```

### Check Panel Sequence:
```sql
SELECT 
  s.station_number,
  i.overall_result,
  i.inspection_completed_at,
  i.notes
FROM inspections i
JOIN stations s ON i.station_id = s.id
WHERE i.panel_id = (SELECT id FROM panels WHERE barcode = 'YOUR_BARCODE')
ORDER BY s.station_number;
```

### Count Offline Syncs (Should be 0 for normal operations):
```sql
SELECT COUNT(*) as offline_syncs
FROM inspections
WHERE notes LIKE '%[OFFLINE SYNC%';
```

---

## Test Results Summary

| Scenario | Expected Result | Tested | Pass/Fail | Notes |
|----------|----------------|--------|-----------|-------|
| Station 1 Offline | No note | [ ] | [ ] | |
| Station 2 Offline - Pass | No note | [ ] | [ ] | |
| Station 3 Offline - Fail | Note added | [ ] | [ ] | |
| Station 4 Offline - Pass | No note | [ ] | [ ] | |
| Station 4 Offline - Fail | Note added | [ ] | [ ] | |
| Multiple Missing | Note lists all | [ ] | [ ] | |
| Online Normal | No note | [ ] | [ ] | |

---

## Expected Behavior Matrix

| Station | Previous Complete? | Offline? | Validation | Note Added? |
|---------|-------------------|----------|------------|-------------|
| 1 | N/A | Yes | N/A | ❌ No |
| 1 | N/A | No | N/A | ❌ No |
| 2-4 | ✅ Yes | Yes | ✅ Pass | ❌ No |
| 2-4 | ✅ Yes | No | ✅ Pass | ❌ No |
| 2-4 | ❌ No | Yes | ❌ Fail | ✅ **Yes** |
| 2-4 | ❌ No | No | ❌ Fail | ❌ Rejected (online) |

---

**Last Updated**: After implementation  
**Ready for Manual Testing**: ✅ Yes



