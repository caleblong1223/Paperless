# Offline Authentication Implementation

## Problem
**How do users login when offline?** - Login requires network connection to authenticate credentials.

## Solution Implemented

### 1. Login Page Warning ✅
**What**: Shows clear message when offline on login page  
**File**: `frontend/src/pages/StationLogin.tsx`

**Features**:
- Detects offline mode on login page
- Shows warning: "Network Unavailable - Login requires a network connection"
- Disables login button when offline
- Clear messaging about needing to login while online

### 2. Token Grace Period When Offline ✅
**What**: Allows expired tokens to persist when offline  
**File**: `frontend/src/contexts/AuthContext.tsx`

**Features**:
- If token expires while offline: User can continue working
- If token expires while online: User is logged out normally
- Token refresh skipped when offline (no logout)
- Grace period allows continued work

**Key Changes**:
```typescript
// Before: Always logout when token expired
if (tokens.expiresAt && tokens.expiresAt < now) {
  return { user: null, tokens: null, isAuthenticated: false };
}

// After: Allow expired token when offline
if (tokens.expiresAt && tokens.expiresAt < now) {
  if (isOffline) {
    // Offline: Allow grace period
    return { user, tokens, isAuthenticated: true };
  } else {
    // Online: Enforce expiry
    return { user: null, tokens: null, isAuthenticated: false };
  }
}
```

### 3. Token Refresh Handling ✅
**What**: Skips token refresh when offline  
**File**: `frontend/src/contexts/AuthContext.tsx`

**Features**:
- Token refresh skipped when offline
- No logout when refresh fails offline
- Normal refresh behavior when online

---

## How It Works

### Scenario 1: User Logged In When Offline ✅
1. User logged in while online
2. System goes offline
3. **User can continue working**
4. Token expires (15 minutes) → **Still can work** (grace period)
5. When online → Token refresh attempts automatically

### Scenario 2: User NOT Logged In When Offline ❌
1. User not logged in
2. System offline
3. User tries to login
4. **Login button disabled**
5. **Warning shown**: "Network Unavailable - Login requires network connection"
6. User must wait for network to login

### Scenario 3: Token Expires While Offline ✅
1. User working offline
2. Access token expires (15 minutes)
3. **User can continue working** (grace period)
4. When online → Token refresh attempts
5. If refresh fails → User prompted to re-login

---

## User Experience

### Login Page When Offline:
```
[RED WARNING BANNER]
⚠️ Network Unavailable
Login requires a network connection. Please ensure you're 
connected to the internet and try again.

Note: If you were already logged in, you can continue working offline. 
Please login while online at the start of your shift.

[LOGIN BUTTON - DISABLED]
"Login (Offline)"
"Login disabled while offline. Please connect to the network first."
```

### Working with Expired Token Offline:
```
User working offline → Token expires → Can continue working
When online → Token refresh attempts → If fails → Prompt to re-login
```

---

## Token Expiry Timeline

### Online Operation:
- Access token expires in **15 minutes**
- Auto-refresh **2 minutes before expiry**
- If refresh fails → **Logout immediately**

### Offline Operation:
- Access token expires in **15 minutes**
- **Grace period**: Can continue working with expired token
- Refresh skipped when offline (no logout)
- When online → Refresh attempts
- If refresh fails → **Logout and prompt to re-login**

---

## Best Practice Workflow

### For Operators:
1. **Shift Start**: Login while online
2. **System Goes Offline**: Continue working normally
3. **Token Expires Offline**: Still can work (grace period)
4. **System Comes Online**: Token refreshes automatically
5. **If Refresh Fails**: Prompt to re-login

### For Supervisors:
1. **Check Network**: Verify connection before shift
2. **Login Online**: Always login while online
3. **Monitor Status**: Watch for offline/online indicators
4. **Re-login When Needed**: If token refresh fails

---

## Implementation Details

### Files Modified:
1. `frontend/src/pages/StationLogin.tsx`
   - Added offline detection
   - Added warning banner
   - Disabled login button when offline

2. `frontend/src/contexts/AuthContext.tsx`
   - Modified token expiry check (grace period when offline)
   - Modified token refresh (skip when offline)
   - Allow expired tokens when offline

3. `frontend/src/components/StationWorkflow.tsx`
   - Enhanced offline banner (shows for all stations)

---

## Security Considerations

### ✅ Security Maintained:
- Login still requires network (secure authentication)
- Tokens not extended permanently (only grace period)
- Re-authentication required when online if refresh fails
- Operations verified when syncing (with notes)

### ⚠️ Trade-offs:
- Expired tokens allowed offline (grace period)
- Token refresh skipped when offline
- **Acceptable**: Users should login while online at shift start

---

## Summary

**Problem**: Cannot login offline  
**Solution**: 
- ✅ Login requires network (secure)
- ✅ Clear warning when offline
- ✅ Grace period for expired tokens when offline
- ✅ Token refresh skipped when offline
- ✅ Re-login required when online if refresh fails

**User Workflow**:
1. Login while online (shift start)
2. Work offline (even with expired token - grace period)
3. Token refreshes when online
4. Re-login if refresh fails

**Result**: Users can work offline if already logged in, but must login while online.



