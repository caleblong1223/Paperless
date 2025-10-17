# Session Isolation Testing Guide

## Overview
This guide provides step-by-step instructions to test the session isolation fix between Admin Panel and Station Panel.

## Prerequisites
- Backend server running
- Frontend development server running
- Test accounts:
  - Manager/Station Inspector account (role: `STATION_INSPECTOR`)
  - Admin account (role: `PRODUCTION_SUPERVISOR`, `QC_MANAGER`, or `SYSTEM_ADMIN`)

## Test Scenarios

### Test 1: Manager Cannot Access Admin Panel

**Objective**: Verify that a manager logged in via Station Panel cannot access Admin Panel

**Steps**:
1. Open browser and navigate to `http://localhost:5173/login`
2. Login with manager credentials (STATION_INSPECTOR role)
3. Verify successful login and redirect to `/station-1`
4. Manually navigate to `http://localhost:5173/admin/dashboard` in address bar
5. **Expected Result**: 
   - Should be redirected to `/unauthorized`
   - See message: "You do not have permission to access the Admin Panel"
   - See current role displayed: "STATION_INSPECTOR"
   - "Go to Dashboard" button should redirect to `/station-1`

**Status**: [ ] PASS [ ] FAIL

---

### Test 2: Manager Cannot Access Admin Login When Logged In

**Objective**: Verify that a logged-in manager is blocked from accessing admin login page

**Steps**:
1. Already logged in as manager from Test 1 (or login again)
2. Navigate to `http://localhost:5173/admin/login`
3. **Expected Result**:
   - Should be redirected to `/unauthorized`
   - Cannot access admin login while logged in as non-admin user

**Status**: [ ] PASS [ ] FAIL

---

### Test 3: Admin Can Access Both Panels

**Objective**: Verify that admins have access to both admin and station panels

**Steps**:
1. Logout from manager account
2. Navigate to `http://localhost:5173/admin/login`
3. Login with admin credentials (PRODUCTION_SUPERVISOR or higher)
4. Verify redirect to `/admin/dashboard`
5. Navigate to `http://localhost:5173/station-1`
6. **Expected Result**:
   - Admin login successful
   - Can access admin panel
   - Can also access station panel (no restrictions)

**Status**: [ ] PASS [ ] FAIL

---

### Test 4: Admin Warning on Station Login

**Objective**: Verify that logged-in admins are warned when accessing station login

**Steps**:
1. Already logged in as admin from Test 3 (or login again via `/admin/login`)
2. Navigate to `http://localhost:5173/login` (station login)
3. **Expected Result**:
   - See warning message: "Already Logged In"
   - Shows current username and role
   - Message: "Admin users should access the Admin Panel instead"
   - Two buttons visible:
     - "Go to Admin Panel" → redirects to `/admin/dashboard`
     - "Logout and Login as Station User" → logs out and refreshes page

**Status**: [ ] PASS [ ] FAIL

---

### Test 5: Direct URL Access Without Authentication

**Objective**: Verify proper redirect for unauthenticated users

**Steps**:
1. Ensure logged out (clear session or use incognito window)
2. Navigate directly to `http://localhost:5173/admin/dashboard`
3. **Expected Result**:
   - Should be redirected to `/admin/login`
   - NOT to `/login` (station login)

**Steps** (continued):
4. Navigate directly to `http://localhost:5173/station-1`
5. **Expected Result**:
   - Should be redirected to `/login` (station login)

**Status**: [ ] PASS [ ] FAIL

---

### Test 6: Navigation Menu Visibility

**Objective**: Verify correct navigation menu is displayed based on role

**Steps**:
1. Login as manager via `/login`
2. **Expected Result**:
   - See station navigation menu (Station 1, Station 2, Station 3, etc.)
   - NOT see admin navigation menu

**Steps** (continued):
3. Logout and login as admin via `/admin/login`
4. **Expected Result**:
   - See admin navigation menu (Dashboard, Manufacturing Orders, etc.)
   - Can still navigate to station pages if needed

**Status**: [ ] PASS [ ] FAIL

---

### Test 7: Browser Tab Isolation

**Objective**: Verify behavior when using multiple tabs

**Steps**:
1. Tab 1: Login as manager via `/login`
2. Tab 2: In same browser, navigate to `/admin/login`
3. **Expected Result**:
   - Tab 2 should show redirect to `/unauthorized`
   - Cannot access admin login while logged in as manager

**Steps** (continued):
4. Logout from Tab 1
5. In Tab 2, try accessing `/admin/login` again
6. **Expected Result**:
   - Should now show admin login form (because logged out)

**Status**: [ ] PASS [ ] FAIL

---

### Test 8: Role-Based Route Protection

**Objective**: Verify all admin routes are properly protected

**Test each of these URLs while logged in as manager**:
- `http://localhost:5173/admin/dashboard` → [ ] Blocked
- `http://localhost:5173/admin/manufacturing-orders` → [ ] Blocked
- `http://localhost:5173/admin/pallet-management` → [ ] Blocked
- `http://localhost:5173/admin/inspections` → [ ] Blocked
- `http://localhost:5173/admin/settings` → [ ] Blocked
- `http://localhost:5173/admin/manual-sync` → [ ] Blocked
- `http://localhost:5173/admin/performance` → [ ] Blocked
- `http://localhost:5173/admin/security` → [ ] Blocked
- `http://localhost:5173/admin/rework` → [ ] Blocked

**Expected Result**: All should redirect to `/unauthorized`

**Status**: [ ] PASS [ ] FAIL

---

## Console Logging Verification

During testing, check browser console for proper logging:

### Expected Console Messages

**When manager tries to access admin panel**:
```
Layout: Non-admin user attempting to access admin panel, redirecting to unauthorized {
  userRole: "STATION_INSPECTOR",
  path: "/admin/dashboard"
}
```

**When role check fails in ProtectedRoute**:
```
ProtectedRoute: Role check failed {
  userRole: "STATION_INSPECTOR",
  requiredRole: "PRODUCTION_SUPERVISOR",
  path: "/admin/dashboard"
}
```

---

## Cleanup After Testing

1. Clear browser localStorage: `localStorage.clear()`
2. Clear browser cookies
3. Close all tabs
4. Restart browser to ensure clean state

---

## Known Issues / Notes

- Pre-existing TypeScript errors in Layout.tsx related to navigation type definitions (not related to this fix)
- Session data is stored in localStorage with keys:
  - `auth_user`
  - `auth_tokens`
  - `auth_session`

---

## Success Criteria

All tests must PASS for the fix to be considered successful:
- ✓ Managers cannot access admin panel
- ✓ Admins can access both panels
- ✓ Proper redirects for unauthenticated users
- ✓ Correct navigation menus displayed
- ✓ Clear error messages on unauthorized access
- ✓ Proper console logging for debugging

---

## Rollback Instructions

If issues are found, revert these files:
1. `frontend/src/components/Layout.tsx`
2. `frontend/src/pages/AdminLogin.tsx`
3. `frontend/src/pages/StationLogin.tsx`
4. `frontend/src/App.tsx`
5. `frontend/src/components/auth/ProtectedRoute.tsx`
6. `frontend/src/pages/Unauthorized.tsx`

Use git to restore previous versions:
```bash
cd frontend
git checkout HEAD~1 src/components/Layout.tsx
git checkout HEAD~1 src/pages/AdminLogin.tsx
git checkout HEAD~1 src/pages/StationLogin.tsx
git checkout HEAD~1 src/App.tsx
git checkout HEAD~1 src/components/auth/ProtectedRoute.tsx
git checkout HEAD~1 src/pages/Unauthorized.tsx
```
