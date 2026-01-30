# Offline Verification Test - Quick Guide

## Test Objective
Verify that offline inspections work correctly and verification notes are added only when validation fails.

---

## Test Setup

### 1. Start Backend & Frontend
```bash
# Terminal 1: Start backend
cd backend && npm run server

# Terminal 2: Start frontend
cd frontend && npm run dev
```

### 2. Open Browser DevTools
1. Open Chrome/Firefox DevTools (F12)
2. Go to **Network** tab
3. Set throttling to **"Offline"**

---

## Test 1: Station 1 - Offline (No Sequence Validation)

### Steps:
1. Navigate to `/stations/1`
2. Verify you see "Offline Mode" badge
3. Scan a panel barcode
4. **Expected**: 
   - ✅ Shows "📴 Working offline - we'll verify the sequence when connection is restored"
   - ✅ Scan proceeds without error
   - ✅ Can complete inspection

### Verification:
- [ ] Offline banner visible
- [ ] Scan succeeds offline
- [ ] Inspection workflow continues
- [ ] No errors blocking operation

---

## Test 2: Station 2-4 - Offline (With Sequence Validation)

### Steps (Repeat for Stations 2, 3, 4):
1. Navigate to `/stations/2` (or 3, 4)
2. Verify offline banner: "📴 Working Offline - Sequence validation will be verified when connection is restored"
3. Scan a panel barcode
4. **Expected**:
   - ✅ Shows "📴 Working offline - we'll verify the sequence when connection is restored"
   - ✅ Scan proceeds without blocking
   - ✅ Can complete inspection workflow

### Verification:
- [ ] Offline banner visible
- [ ] Scan succeeds offline
- [ ] No workflow violation errors
- [ ] Inspection can be completed

---

## Test 3: Offline Inspection Submission

### Steps:
1. While offline, complete an inspection at Station 3
2. Submit the inspection
3. **Expected**:
   - ✅ Shows "✅ Inspection saved offline - sequence verification will occur when connection is restored"
   - ✅ No errors
   - ✅ Inspection appears in queue

### Verification:
- [ ] Inspection queues successfully
- [ ] Queue status shows pending
- [ ] Clear offline messaging

---

## Test 4: Sync When Online (Validation Passes)

### Prerequisites:
- Create a panel that has completed Station 1 and Station 2 (online)
- Then go offline for Station 3 test

### Steps:
1. While offline, scan a panel that has completed Station 2
2. Complete Station 3 inspection offline
3. Submit inspection (it will queue)
4. Set network to **"Online"** in DevTools
5. Wait for sync (or refresh page)

### Expected Result:
- ✅ Inspection syncs successfully
- ✅ No verification note added (validation passed)
- ✅ Inspection record shows normal notes only

### Verification:
- [ ] Inspection syncs when online
- [ ] No "[OFFLINE SYNC - Verification Needed]" note in inspection record
- [ ] Inspection accepted normally

---

## Test 5: Sync When Online (Validation Fails)

### Prerequisites:
- Create a panel that ONLY completed Station 1 (no Station 2)
- Panel barcode: e.g., `CRS01YF01PP12345`

### Steps:
1. While **online**, create panel at Station 1 (scan, inspect, pass)
2. Verify it completed Station 1
3. **Go offline** (set Network to "Offline")
4. Navigate to Station 3
5. Scan the same panel barcode
6. Complete Station 3 inspection offline
7. Submit inspection (it will queue)
8. **Go online** (set Network to "Online")
9. Wait for sync (or refresh page)

### Expected Result:
- ✅ Inspection syncs successfully
- ✅ Verification note added: `[OFFLINE SYNC - Verification Needed] Previous stations 2 missing inspection. Sequence will be verified by supervisor.`
- ✅ Note appears in inspection record

### Verification:
1. Check inspection record:
   ```sql
   SELECT notes FROM inspections 
   WHERE panel_id = (SELECT id FROM panels WHERE barcode = 'CRS01YF01PP12345')
   AND station_id = (SELECT id FROM stations WHERE station_number = 3)
   ORDER BY inspection_completed_at DESC LIMIT 1;
   ```
   
2. **Expected Note Format**:
   ```
   [Original operator notes if any]
   
   [OFFLINE SYNC - Verification Needed] Previous stations 2 missing inspection. Sequence will be verified by supervisor.
   ```

### Manual Check:
1. Navigate to `/admin/inspections` or `/inspections`
2. Find inspection for the test panel at Station 3
3. Check notes column
4. **Expected**: Should see verification note if validation failed

---

## Test 6: Verify Note Format

### Check Inspection Record Notes:
The note should be:
- Clear: `[OFFLINE SYNC - Verification Needed]`
- Specific: Lists missing stations (e.g., "Previous stations 2 missing inspection")
- Actionable: "Sequence will be verified by supervisor"

### Format:
```
[OFFLINE SYNC - Verification Needed] Previous stations X missing inspection. Sequence will be verified by supervisor.
```

Where `X` is the station number(s) that are missing.

---

## Test 7: Verify Notes Only When Validation Fails

### Critical Test:
1. Create panel, complete Stations 1, 2, 3 online
2. Go offline
3. Complete Station 4 inspection offline
4. Sync when online

### Expected:
- ✅ Inspection syncs successfully
- ❌ **NO verification note** (validation passed - all previous stations completed)
- ✅ Normal inspection record

### Verification:
- [ ] Check inspection record notes
- [ ] Verify no "[OFFLINE SYNC" text appears
- [ ] Only operator notes present

---

## Success Criteria

✅ **Offline Operations**:
- All stations work offline
- Inspections queue correctly
- Sync works when online

✅ **Verification Notes**:
- Only added when validation fails
- Clear and visible in inspection records
- Shows which stations are missing

✅ **User Experience**:
- Clear offline messaging
- No blocking errors
- Smooth sync process

---

## Troubleshooting

### Issue: Note not appearing
- Check: Did validation actually fail? (Previous station missing?)
- Check: Is `deferredVerification` flag being sent?
- Check: Backend logs for "Sequence verification failed"

### Issue: Note appearing when it shouldn't
- Check: Previous stations are actually completed in database
- Check: Backend backfill logic is working correctly

### Issue: Sync not working
- Check: Network is actually online
- Check: Browser console for errors
- Check: Queue status in UI

---

## Quick SQL Queries for Verification

### Find Inspections Needing Verification:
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
  i.inspection_completed_at
FROM inspections i
JOIN stations s ON i.station_id = s.id
WHERE i.panel_id = (SELECT id FROM panels WHERE barcode = 'YOUR_BARCODE')
ORDER BY s.station_number;
```

---

## Expected Behavior Summary

| Scenario | Offline? | Validation | Note Added? |
|----------|----------|------------|-------------|
| Station 1 | Yes | N/A | ❌ No |
| Station 2-4, All previous complete | Yes | ✅ Pass | ❌ No |
| Station 2-4, Previous missing | Yes | ❌ Fail | ✅ Yes |
| Any station | No | N/A | ❌ No (normal operation) |

---

**Last Updated**: After offline implementation  
**Status**: Ready for testing



