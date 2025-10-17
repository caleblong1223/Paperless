# Station Access Control Fix

## Issues Identified

### 1. **Station Access Not Properly Enforced**
**Problem**: Inspector1 assigned only Station 1 but can access Station 1 and Station 4
**Root Cause**: Station routes use `requiredPermission="scan_panels"` instead of `requiredStationAccess={stationId}`
**Impact**: Any user with scan_panels permission can access any station regardless of assignments

### 2. **500 Error on Station Queue Endpoint**
**Endpoint**: `GET /api/v1/stations/1/queue`
**Error Location**: `backend/services/workflowRoutingService.js:1093` - `getStationQueueStatus()`
**Root Cause**: Database query casts to `line_type` enum which may not exist or has incompatible format
**Query**: 
```sql
SELECT id FROM stations 
WHERE station_number = $1 AND line = $2::line_type
```

### 3. **Rework Station - "Failed to load rework queue"**
**Endpoint**: `GET /api/v1/rework/queue`
**Issue**: ReworkStation component requires authentication but endpoint may be failing
**Additional**: Rework station should be accessible to all authenticated users

### 4. **Missing Route Protection**
- **Scan Panel** (`/scan`): Should be accessible to all users
- **Rework Station** (`/rework-station`): Should be accessible to all users
- **Pallet Management** (`/pallet-manager`): Already has proper protection

## Fixes Applied

### 1. Station Access Control (App.tsx)
**Changed**: Station routes now use `requiredStationAccess` prop
```typescript
// Before
<Route path="/station-1" element={
  <ProtectedRoute requiredPermission="scan_panels">
    <StationOne />
  </ProtectedRoute>
} />

// After
<Route path="/station-1" element={
  <ProtectedRoute requiredStationAccess={1}>
    <StationOne />
  </ProtectedRoute>
} />
```

**Applied to**:
- `/station-1` → `requiredStationAccess={1}`
- `/station-2` → `requiredStationAccess={2}`
- `/station-3` → `requiredStationAccess={3}`
- `/station-4` → `requiredStationAccess={4}`

### 2. Public Access Routes (App.tsx)
**Removed protection** from:
- `/scan` → No ProtectedRoute wrapper (accessible to all)
- `/rework-station` → No ProtectedRoute wrapper (accessible to all)

### 3. User Data Normalization (AuthContext.tsx)
**Fixed**: Handle both `station_assignments` (snake_case) and `stationAssignments` (camelCase)
```typescript
const stationAssignments = Array.isArray(parsedUser.station_assignments) 
  ? parsedUser.station_assignments 
  : Array.isArray(parsedUser.stationAssignments)
  ? parsedUser.stationAssignments
  : [];
```

## Fixes Still Needed

### 1. Database Query Fix (workflowRoutingService.js)
**Line**: 1109
**Current**:
```javascript
WHERE station_number = $1 AND line = $2::line_type
```

**Solution Options**:
A. Remove the `::line_type` cast if column is VARCHAR:
```javascript
WHERE station_number = $1 AND line = $2
```

B. Check actual column type in stations table and adjust query accordingly

### 2. Error Handling in getReworkQueue
**File**: `backend/services/workflowRoutingService.js` or rework service
**Need to**: Add proper error handling and logging for rework queue retrieval

## Testing Checklist

- [ ] Login as inspector1 with only Station 1 assigned
- [ ] Verify access to Station 1 is granted
- [ ] Verify access to Station 2, 3, 4 is denied
- [ ] Check `/api/v1/stations/1/queue` returns 200 OK
- [ ] Check `/api/v1/rework/queue` loads without error
- [ ] Verify Scan Panel page loads for all users
- [ ] Verify Rework Station page loads for all users
- [ ] Verify admin users can still access all stations

## Additional Notes

- System Admins, QC Managers, and Production Supervisors maintain access to all stations (hasStationAccess logic)
- Station Inspectors are restricted to their assigned stations only
- The fix maintains backward compatibility with existing user data formats
