# Offline Functionality Test Plan

## Overview
This document outlines comprehensive testing procedures for offline functionality in the Solar Panel Production Tracking system, specifically covering:
1. **Station Inspections** (Stations 1-4) - ✅ Implemented
2. **Packout Operations** (Station 99/Pallet Manager) - ⚠️ Needs Implementation

---

## Test Environment Setup

### Prerequisites
1. Development server running (`npm run dev`)
2. Backend API server running (`npm run server`)
3. Database with test data
4. Chrome DevTools for network simulation

### Network Simulation
- Use Chrome DevTools → Network tab → Throttling
- Set to "Offline" to simulate network failure
- Or use Service Worker → Network conditions

---

## Test Suite 1: Station Inspection Offline Functionality ✅

### Test 1.1: Station 1 - Offline Scan Detection
**Objective**: Verify Station 1 handles offline mode gracefully

**Steps**:
1. Open Station 1 interface (`/stations/1`)
2. Set network to Offline in DevTools
3. Scan a panel barcode
4. Verify:
   - ✅ Shows "📴 Working offline - we'll verify the sequence when connection is restored"
   - ✅ Panel scan proceeds without error
   - ✅ Workflow steps load normally
   - ✅ Can perform inspection

**Expected Result**: 
- No blocking errors
- Operation continues normally
- User sees friendly offline message

---

### Test 1.2: Station 2-4 - Offline Scan with Sequence Verification
**Objective**: Verify Stations 2-4 show "verify later" message when offline

**Steps** (Repeat for Stations 2, 3, and 4):
1. Open Station interface (e.g., `/stations/2`)
2. Set network to Offline
3. Scan a panel barcode
4. Verify:
   - ✅ Shows offline banner: "📴 Working Offline - Sequence validation will be verified when connection is restored"
   - ✅ Shows success message: "📴 Working offline - we'll verify the sequence when connection is restored"
   - ✅ Scan proceeds without blocking
   - ✅ Can perform inspection workflow

**Expected Result**:
- No workflow violation errors
- User understands sequence will be verified later
- Inspection can be completed offline

---

### Test 1.3: Offline Inspection Submission
**Objective**: Verify inspections are queued when offline

**Steps**:
1. Set network to Offline
2. Complete an inspection at any station
3. Submit inspection results
4. Verify:
   - ✅ Shows "✅ Inspection saved offline - sequence verification will occur when connection is restored"
   - ✅ Inspection appears in offline queue
   - ✅ No errors during submission

**Expected Result**:
- Inspection queued successfully
- Clear messaging about offline sync
- Queue status updated

---

### Test 1.4: Offline to Online Sync
**Objective**: Verify queued inspections sync when network returns

**Steps**:
1. Complete multiple inspections while offline (Stations 2, 3, 4)
2. Set network back to Online
3. Wait for sync to trigger (or manually trigger)
4. Verify:
   - ✅ Inspections sync to server
   - ✅ Sequence verification flags set correctly
   - ✅ Backend adds verification notes when needed
   - ✅ Queue status shows "synced"

**Expected Result**:
- All queued inspections sync successfully
- Backend validates sequence and adds notes if needed
- No data loss

---

### Test 1.5: Sequence Verification on Sync
**Objective**: Verify backend handles deferred verification correctly

**Steps**:
1. Create inspection at Station 3 while offline (no Station 2 inspection in DB)
2. Go online and sync
3. Check backend inspection record
4. Verify:
   - ✅ Inspection accepted by backend
   - ✅ Notes include: "[OFFLINE SYNC - Verification Needed] Previous stations X missing inspection..."
   - ✅ Inspection marked as needing verification

**Expected Result**:
- Backend accepts inspection with verification flag
- Supervisor can review flagged inspections
- System maintains data integrity

---

### Test 1.6: Offline Status Indicators
**Objective**: Verify UI shows clear offline status

**Steps**:
1. Open any station interface
2. Set network to Offline
3. Verify UI shows:
   - ✅ "Offline Mode" badge in header
   - ✅ Offline banner (Stations 2-4) with friendly message
   - ✅ Queue status if pending operations exist

**Expected Result**:
- Clear visual indicators
- User understands system status
- No confusion about why operations behave differently

---

## Test Suite 2: Packout Offline Functionality ⚠️

### Current Status
**Packout operations (Pallet Manager) do NOT currently support offline mode**

### Test 2.1: Packout Scan - Offline Detection (NEEDS IMPLEMENTATION)
**Objective**: Verify packout handles offline gracefully

**Current Behavior**:
- ❌ Fails with network error
- ❌ Cannot scan panels when offline
- ❌ No offline queue

**Required Implementation**:
1. Add offline detection to PalletManager
2. Queue panel additions when offline
3. Sync when network returns
4. Handle pallet creation offline

---

### Test 2.2: Add Panel to Pallet - Offline Queue (NEEDS IMPLEMENTATION)
**Steps** (After implementation):
1. Set network to Offline
2. Scan panel barcode in Pallet Manager
3. Complete final visual inspection
4. Add panel to pallet
5. Verify:
   - ✅ Panel addition queued
   - ✅ Shows offline message
   - ✅ Can continue scanning more panels

---

### Test 2.3: Pallet Creation - Offline Mode (NEEDS IMPLEMENTATION)
**Steps** (After implementation):
1. Set network to Offline
2. Create new pallet
3. Verify:
   - ✅ Pallet created locally
   - ✅ Queued for sync
   - ✅ Can add panels to local pallet

---

## Implementation Requirements for Packout Offline

### 1. Create Offline Pallet Service
**File**: `frontend/src/services/offlinePalletService.ts`

**Features**:
- Queue panel additions when offline
- Store pallet creation locally
- Sync queue management
- Conflict resolution

### 2. Update PalletManager Component
**File**: `frontend/src/pages/PalletManager.tsx`

**Changes**:
- Add offline detection
- Use offline service for panel additions
- Show offline status indicators
- Handle offline pallet operations

### 3. Backend Support
**File**: `backend/routes/pallets.js`

**Changes**:
- Accept offline sync flag
- Handle deferred pallet validations
- Support batch sync operations

---

## Manual Testing Checklist

### Station Inspections ✅
- [ ] Station 1 offline scan works
- [ ] Station 2 offline scan shows "verify later"
- [ ] Station 3 offline scan shows "verify later"
- [ ] Station 4 offline scan shows "verify later"
- [ ] Offline inspection submission queues
- [ ] Sync works when online
- [ ] Sequence verification notes added
- [ ] Offline status indicators visible

### Packout Operations ⚠️
- [ ] Packout offline detection (NEEDS IMPLEMENTATION)
- [ ] Panel addition offline queue (NEEDS IMPLEMENTATION)
- [ ] Pallet creation offline (NEEDS IMPLEMENTATION)
- [ ] Offline sync for packout (NEEDS IMPLEMENTATION)

---

## Automated Test Scenarios

### Unit Tests Needed
1. `offlineInspectionService.test.ts`
   - Queue inspection when offline
   - Sync inspection when online
   - Handle sequence verification flags

2. `StationWorkflow.offline.test.tsx`
   - Offline scan detection
   - "Verify later" message display
   - Workflow continuation offline

### Integration Tests Needed
1. `offline-sync.integration.test.ts`
   - End-to-end offline inspection flow
   - Sync with backend
   - Sequence verification handling

---

## Known Limitations

1. **Packout Offline Support**: Not yet implemented - packout operations will fail when offline
2. **Real-time Updates**: Offline operations don't trigger real-time updates
3. **Conflict Resolution**: Basic conflict resolution exists, may need enhancement

---

## Success Criteria

✅ **Station Inspections**:
- 100% functionality offline
- Clear user messaging
- Successful sync when online
- Sequence verification handled

⚠️ **Packout Operations**:
- Needs implementation to match station inspection offline support
- Same user experience patterns
- Same sync mechanisms

---

## Notes

- Offline functionality uses IndexedDB via Dexie.js
- Service Worker handles background sync
- Queue size limited to prevent storage issues
- All offline operations include timestamps for conflict resolution



