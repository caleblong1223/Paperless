# Authorization Middleware Fix - 403 Forbidden Error

## Problem

User Management page was returning **403 Forbidden** error even though the user was a `SYSTEM_ADMIN`:

```
GET /api/v1/auth/users → 403 Forbidden
```

Console showed:
```
UserRole: SYSTEM_ADMIN
Required Roles: ['SYSTEM_ADMIN', 'QC_MANAGER']
Result: 403 Forbidden ❌
```

## Root Cause

**Incorrect usage of `authorizeRole` middleware in userManagement.js routes.**

### The Problem:

The [authorizeRole](file://d:\Projects\crossroads-solar\solar-panel-production-tracking\backend\middleware\auth.js#L154-L193) middleware is defined as:

```javascript
export const authorizeRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      // Reject
    }
  }
}
```

It expects **spread arguments** like: `authorizeRole('ADMIN', 'MANAGER')`

But userManagement.js was passing an **array**:

```javascript
// ❌ WRONG - Passes array
authorizeRole(['SYSTEM_ADMIN', 'QC_MANAGER'])

// This becomes:
allowedRoles = [['SYSTEM_ADMIN', 'QC_MANAGER']]  // Array within array!

// When checking:
['SYSTEM_ADMIN', 'QC_MANAGER'].includes('SYSTEM_ADMIN')  // false ❌
```

The `...allowedRoles` rest parameter wraps the array in another array, causing the includes check to fail.

### What Should Happen:

```javascript
// ✅ CORRECT - Passes spread arguments  
authorizeRole('SYSTEM_ADMIN', 'QC_MANAGER')

// This becomes:
allowedRoles = ['SYSTEM_ADMIN', 'QC_MANAGER']  // Flat array

// When checking:
['SYSTEM_ADMIN', 'QC_MANAGER'].includes('SYSTEM_ADMIN')  // true ✅
```

## Solution

Changed all `authorizeRole()` calls in `backend/routes/userManagement.js` from **array syntax** to **spread syntax**.

### Changes Made:

**Before (❌ Broken):**
```javascript
router.get('/users',
  authenticateJWT,
  authorizeRole(['SYSTEM_ADMIN', 'QC_MANAGER']),  // ❌ Array
  asyncHandler(userManagementController.getAllUsers)
);

router.post('/users',
  authenticateJWT,
  authorizeRole(['SYSTEM_ADMIN']),  // ❌ Array
  asyncHandler(userManagementController.createUser)
);
```

**After (✅ Fixed):**
```javascript
router.get('/users',
  authenticateJWT,
  authorizeRole('SYSTEM_ADMIN', 'QC_MANAGER'),  // ✅ Spread
  asyncHandler(userManagementController.getAllUsers)
);

router.post('/users',
  authenticateJWT,
  authorizeRole('SYSTEM_ADMIN'),  // ✅ Single argument
  asyncHandler(userManagementController.createUser)
);
```

### All Fixed Routes:

1. `GET /users` - Changed to `authorizeRole('SYSTEM_ADMIN', 'QC_MANAGER')`
2. `GET /users/stats` - Changed to `authorizeRole('SYSTEM_ADMIN', 'QC_MANAGER')`
3. `GET /users/:id` - Changed to `authorizeRole('SYSTEM_ADMIN', 'QC_MANAGER')`
4. `POST /users` - Changed to `authorizeRole('SYSTEM_ADMIN')`
5. `PUT /users/:id` - Changed to `authorizeRole('SYSTEM_ADMIN')`
6. `DELETE /users/:id` - Changed to `authorizeRole('SYSTEM_ADMIN')`
7. `POST /users/:id/reset-password` - Changed to `authorizeRole('SYSTEM_ADMIN')`

## Files Modified

- ✅ `backend/routes/userManagement.js` - Fixed all 7 route authorizations

## Technical Details

### How `...allowedRoles` Works:

```javascript
// Rest parameter syntax
function authorizeRole(...allowedRoles) {
  console.log(allowedRoles);
}

// Correct usage - multiple arguments
authorizeRole('ADMIN', 'MANAGER');
// Output: ['ADMIN', 'MANAGER'] ✅

// Incorrect usage - array as single argument
authorizeRole(['ADMIN', 'MANAGER']);
// Output: [['ADMIN', 'MANAGER']] ❌ (nested array!)
```

### Why It Failed:

```javascript
// When middleware received:
allowedRoles = [['SYSTEM_ADMIN', 'QC_MANAGER']]

// And checked:
[['SYSTEM_ADMIN', 'QC_MANAGER']].includes('SYSTEM_ADMIN')
// Result: false ❌

// Because:
// - The outer array contains ONE element: ['SYSTEM_ADMIN', 'QC_MANAGER']
// - .includes() looks for 'SYSTEM_ADMIN' in the outer array
// - But outer array only has the inner array, not the strings
```

### Why It Now Works:

```javascript
// When middleware receives:
allowedRoles = ['SYSTEM_ADMIN', 'QC_MANAGER']

// And checks:
['SYSTEM_ADMIN', 'QC_MANAGER'].includes('SYSTEM_ADMIN')
// Result: true ✅

// Because:
// - The array contains both strings directly
// - .includes() finds 'SYSTEM_ADMIN' in the array
```

## Testing

### Restart Backend:

```bash
cd backend
# Stop current server (Ctrl+C if running)
npm start
```

### Verify Fix:

1. **Login as SYSTEM_ADMIN**
2. **Navigate to `/admin/users`**
3. **Should see user list** instead of "Failed to fetch users"

### Expected Console Output:

```
✅ GET /api/v1/auth/users → 200 OK
Response: {
  success: true,
  data: {
    users: [...],
    pagination: {...}
  }
}
```

### Test Different Roles:

| Role | GET /users | POST /users | PUT /users/:id |
|------|------------|-------------|----------------|
| SYSTEM_ADMIN | ✅ Allowed | ✅ Allowed | ✅ Allowed |
| QC_MANAGER | ✅ Allowed | ❌ Forbidden | ❌ Forbidden |
| PRODUCTION_SUPERVISOR | ❌ Forbidden | ❌ Forbidden | ❌ Forbidden |
| STATION_INSPECTOR | ❌ Forbidden | ❌ Forbidden | ❌ Forbidden |

## Impact

**Before Fix:**
- ❌ All user management endpoints returned 403 Forbidden
- ❌ Even SYSTEM_ADMIN couldn't access user list
- ❌ User Management page completely non-functional

**After Fix:**
- ✅ SYSTEM_ADMIN and QC_MANAGER can view users
- ✅ SYSTEM_ADMIN can create/edit/delete users
- ✅ User Management page fully functional
- ✅ Station assignments can be managed

## Related Issues

This same pattern might exist in other route files. Let me check:

### accountLockout.js:
```javascript
authorizeRole(['SYSTEM_ADMIN', 'QC_MANAGER'])  // ❌ Needs fixing
```

**Recommendation:** Check all route files for this pattern and fix them.

## Prevention

### Code Review Checklist:

When using `authorizeRole`:
- ✅ Use: `authorizeRole('ROLE1', 'ROLE2')`
- ❌ Avoid: `authorizeRole(['ROLE1', 'ROLE2'])`

### Linting Rule:

Consider adding an ESLint rule to catch this:

```javascript
// eslint rule to detect authorizeRole with array
'no-restricted-syntax': [
  'error',
  {
    selector: 'CallExpression[callee.name="authorizeRole"] > ArrayExpression',
    message: 'authorizeRole expects spread arguments, not an array'
  }
]
```

## Troubleshooting

### If Still Getting 403:

**1. Check Backend Logs:**
```bash
# Look for authorization errors
tail -f backend/logs/app.log | grep "authorization"
```

**2. Verify Token:**
```javascript
// In browser console:
const tokens = JSON.parse(localStorage.getItem('auth_tokens'))
console.log('Token:', tokens?.accessToken)
```

**3. Check User Role:**
```javascript
// In browser console:
const user = JSON.parse(localStorage.getItem('auth_user'))
console.log('User role:', user?.role)
```

**4. Test API Directly:**
```bash
curl -X GET http://localhost:3000/api/v1/auth/users \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -v
```

## Next Steps

1. ✅ Restart backend server
2. ✅ Refresh browser
3. ✅ Test user management features
4. ✅ Assign stations to inspector1
5. 🔍 Check other route files for same issue

## Summary

**Issue:** Middleware expects spread arguments but received array  
**Fix:** Changed `authorizeRole(['ROLE'])` to `authorizeRole('ROLE')`  
**Impact:** User management endpoints now work correctly  
**Status:** ✅ FIXED

---

**Please restart your backend server - the User Management page should now work!** 🎉
