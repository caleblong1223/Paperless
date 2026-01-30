# Manual Offline Testing Guide

## Quick Test Guide

This guide provides step-by-step instructions for manually testing offline functionality.

---

## Test 1: Station Inspection - Offline Mode

### Setup
1. Open Chrome DevTools (F12)
2. Go to Network tab
3. Set throttling to "Offline"

### Test Station 1 (No Sequence Validation)
1. Navigate to `/stations/1`
2. Scan a panel barcode
3. **Expected**: 
   - ✅ Shows "📴 Working offline - we'll verify the sequence when connection is restored"
   - ✅ Panel scan proceeds
   - ✅ Workflow steps load
   - ✅ Can perform inspection

### Test Station 2-4 (Sequence Validation)
1. Navigate to `/stations/2` (or 3 or 4)
2. **Before scanning**: Verify you see the offline banner:
   - "📴 Working Offline - Sequence validation will be verified when connection is restored"
3. Scan a panel barcode
4. **Expected**:
   - ✅ Shows success message with "verify later" text
   - ✅ No blocking errors
   - ✅ Can complete inspection workflow

### Test Inspection Submission Offline
1. Complete an inspection while offline
2. Submit the inspection
3. **Expected**:
   - ✅ Shows "✅ Inspection saved offline - sequence verification will occur when connection is restored"
   - ✅ No errors
   - ✅ Inspection appears in queue

### Test Offline to Online Sync
1. Complete 2-3 inspections while offline
2. Set network back to "Online" in DevTools
3. Wait for automatic sync (or refresh page)
4. **Expected**:
   - ✅ Inspections sync to server
   - ✅ Queue status shows "synced"
   - ✅ Backend logs show verification flags when needed

---

## Test 2: Packout Operations - Current Status

### ⚠️ Known Limitation
**Packout (Pallet Manager) does NOT currently support offline mode**

### What Happens When Offline
1. Navigate to `/pallet-manager`
2. Set network to Offline
3. Try to scan a panel
4. **Expected**:
   - ❌ Network error
   - ❌ Operation fails
   - ❌ Cannot add panels to pallets

### Workaround
- Packout operators should verify network connection before starting work
- If network fails during packout, wait for connection before continuing

---

## Network Simulation Methods

### Method 1: Chrome DevTools (Recommended)
1. Open DevTools (F12)
2. Go to Network tab
3. Find throttling dropdown (usually shows "Online")
4. Select "Offline"

### Method 2: Service Worker
1. Open DevTools (F12)
2. Go to Application tab
3. Navigate to Service Workers
4. Check "Offline" checkbox

### Method 3: Disconnect Network
1. Turn off WiFi/Ethernet
2. **Note**: This may affect other services

---

## Verification Checklist

### Station Inspections ✅
After testing offline mode:

- [ ] Station 1 offline scan works without errors
- [ ] Station 2 shows "verify later" message
- [ ] Station 3 shows "verify later" message  
- [ ] Station 4 shows "verify later" message
- [ ] Offline banner visible on Stations 2-4
- [ ] Inspections queue when offline
- [ ] Queue status updates correctly
- [ ] Sync works when online
- [ ] Backend accepts synced inspections
- [ ] Verification notes added when needed

### Packout Operations ⚠️
- [ ] Confirmed: Packout fails when offline (NEEDS IMPLEMENTATION)
- [ ] Error messages are clear
- [ ] User understands operation requires network

---

## Troubleshooting

### Issue: Offline mode not detected
**Solution**: 
- Clear browser cache
- Hard refresh (Ctrl+Shift+R)
- Check Service Worker is registered

### Issue: Inspections not syncing
**Solution**:
- Check network connection is restored
- Verify queue status in UI
- Check browser console for errors
- Try manual refresh

### Issue: "Verify later" message not showing
**Solution**:
- Ensure you're on Station 2, 3, or 4
- Check network is actually offline
- Verify browser DevTools shows offline

---

## Expected User Experience

### When Offline
- Clear messaging about offline status
- Operations continue normally (for station inspections)
- User understands what will happen when online

### When Syncing
- Queue status shows progress
- Success messages when sync completes
- Clear indication of any issues

### When Online
- Normal operation
- Real-time updates
- Immediate feedback

---

## Notes

- Station inspections: ✅ Fully functional offline
- Packout operations: ❌ Requires network connection
- All offline operations use IndexedDB for local storage
- Queue limit: 1000 operations
- Storage limit: 800 panels, 100MB



