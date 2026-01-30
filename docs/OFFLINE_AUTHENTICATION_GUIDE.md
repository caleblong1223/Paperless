# Offline Authentication Guide

## Current Behavior

### ✅ What Works:
- **Already Logged In**: If user is logged in when system goes offline, they can continue working
- **Token Storage**: Authentication tokens stored in `localStorage`
- **Token Expiry**: Access tokens expire in 15 minutes, refresh tokens in 7 days

### ❌ Current Limitation:
- **Cannot Login Offline**: Login requires network connection to `/api/v1/auth/login`
- **Token Expiration**: If access token expires while offline, user gets logged out
- **No Offline Auth**: No cached credentials or offline-first authentication

---

## The Problem

**Scenario**: User is not logged in when system goes offline

1. User opens app while offline
2. User tries to login
3. ❌ **Fails** - Login requires network connection
4. User cannot access any features

**Scenario**: Token expires while offline

1. User logs in while online
2. System goes offline
3. Access token expires (15 minutes)
4. User gets logged out automatically
5. ❌ User cannot login again (needs network)

---

## Recommended Solution

### Option A: Extend Grace Period When Offline (Recommended)

**Strategy**: Allow cached authentication to persist when offline, even if token is expired.

**Implementation**:
- When offline and token expired: Allow continued work with expired token
- Mark all operations as needing verification when online
- Require re-authentication when connection restored

**Benefits**:
- ✅ Users can continue working offline
- ✅ No security compromise (operations verified when online)
- ✅ Simple implementation
- ✅ Clear user messaging

**User Experience**:
```
[User working offline with expired token]
✅ Can continue working
⚠️ Shows message: "Working offline - please log in again when connection is restored"
✅ Operations queued for sync
⚠️ When online: Requires re-login before operations can sync
```

---

### Option B: Warning on Login Page

**Strategy**: Show clear warning when offline on login page.

**Implementation**:
- Detect offline mode on login page
- Show warning: "Network unavailable - Please login while online"
- Disable login button when offline

**Benefits**:
- ✅ Clear user messaging
- ✅ Prevents confusion
- ❌ Doesn't solve the problem (user still can't work)

---

### Option C: Offline-First Authentication (Complex)

**Strategy**: Cache credentials locally with encryption.

**Implementation**:
- Store encrypted credentials in IndexedDB
- Attempt login when offline using cached credentials
- Sync authentication when online

**Benefits**:
- ✅ Full offline support
- ❌ Security concerns (storing passwords)
- ❌ Complex implementation
- ❌ Not recommended for production

---

## Recommended Implementation: Extend Grace Period

### Changes Needed:

#### 1. Update AuthContext Token Expiry Check

**Current** (line 80-86):
```typescript
if (tokens.expiresAt && tokens.expiresAt < now) {
  console.warn('[AuthContext] Token expired, not loading from localStorage');
  return { user: null, tokens: null, isAuthenticated: false };
}
```

**Proposed**:
```typescript
// Check if token is expired
const now = new Date();
const isOffline = !navigator.onLine;

if (tokens.expiresAt && tokens.expiresAt < now) {
  if (isOffline) {
    // Offline: Allow expired token with grace period
    console.warn('[AuthContext] Token expired but offline - allowing grace period', {
      expiresAt: tokens.expiresAt,
      now: now
    });
    // Return user but mark as expired for re-auth when online
    return { user, tokens, isAuthenticated: true, tokenExpired: true };
  } else {
    // Online: Enforce token expiry
    console.warn('[AuthContext] Token expired, not loading from localStorage');
    return { user: null, tokens: null, isAuthenticated: false };
  }
}
```

#### 2. Add Token Expiry Flag to AuthState

```typescript
export interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  tokenExpired?: boolean; // Flag for expired token when offline
}
```

#### 3. Handle Expired Token in API Client

```typescript
// In apiClient.ts - handle 401 errors
if (response.status === 401) {
  if (!navigator.onLine) {
    // Offline with expired token - allow operation but queue for verification
    // Continue with request, mark as needing re-auth
  } else {
    // Online with expired token - require re-login
    this.handleUnauthorized();
  }
}
```

#### 4. Show Warning When Token Expired Offline

```typescript
// In StationWorkflow component
{tokenExpired && !isOnline && (
  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
    <div className="flex items-start space-x-3">
      <ExclamationTriangleIcon className="h-5 w-5 text-amber-600 mt-0.5" />
      <div className="flex-1">
        <h4 className="text-sm font-medium text-amber-800">Authentication Expired</h4>
        <p className="text-sm text-amber-700 mt-1">
          Your session expired while offline. Please log in again when connection is restored.
          You can continue working, but operations will require verification when online.
        </p>
      </div>
    </div>
  </div>
)}
```

#### 5. Require Re-Login When Online with Expired Token

```typescript
// In AuthContext - when online detected
useEffect(() => {
  const handleOnline = () => {
    if (state.tokenExpired) {
      // Token expired while offline, now online - require re-login
      dispatch({ type: 'AUTH_LOGOUT' });
      // Redirect to login with message
      window.location.href = '/login?message=Please log in again - your session expired while offline';
    }
  };
  
  window.addEventListener('online', handleOnline);
  return () => window.removeEventListener('online', handleOnline);
}, [state.tokenExpired]);
```

---

## Alternative: Simple Message on Login Page

If you prefer to keep current behavior but improve messaging:

**Update Login Page**:
```typescript
// In StationLogin.tsx
const [isOffline, setIsOffline] = useState(!navigator.onLine);

useEffect(() => {
  const handleOffline = () => setIsOffline(true);
  const handleOnline = () => setIsOffline(false);
  
  window.addEventListener('offline', handleOffline);
  window.addEventListener('online', handleOnline);
  
  return () => {
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('online', handleOnline);
  };
}, []);

// Show warning when offline
{isOffline && (
  <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
    <div className="flex items-start space-x-3">
      <XCircleIcon className="h-5 w-5 text-red-600 mt-0.5" />
      <div className="flex-1">
        <h4 className="text-sm font-medium text-red-800">Network Unavailable</h4>
        <p className="text-sm text-red-700 mt-1">
          Login requires a network connection. Please ensure you're connected to the internet and try again.
        </p>
      </div>
    </div>
  </div>
)}
```

---

## Best Practice Recommendation

**For Manufacturing Environment**:

1. **Operators should login at shift start** (while online)
2. **System should work offline** once logged in
3. **Grace period for expired tokens** when offline (recommended)
4. **Clear messaging** about authentication status
5. **Automatic re-login prompt** when online with expired token

**Typical Workflow**:
```
1. Shift starts → Operator logs in (online)
2. System goes offline → Operator continues working
3. Token expires → Operator still works (grace period)
4. System comes online → Operator prompted to re-login
5. Re-login → Operations sync and verify
```

---

## Implementation Priority

### Priority 1: Login Page Warning (Quick)
- Add offline detection to login page
- Show clear message when offline
- **Time**: 15 minutes

### Priority 2: Grace Period for Expired Tokens (Recommended)
- Allow expired tokens when offline
- Show warning message
- Require re-login when online
- **Time**: 1-2 hours

### Priority 3: Full Offline Auth (Not Recommended)
- Cache credentials
- Offline-first authentication
- **Time**: Multiple days
- **Security Risk**: High

---

## Summary

**Current State**:
- ❌ Cannot login offline
- ❌ Token expiry logs out user offline
- ✅ Works fine if already logged in

**Recommended Approach**:
- ✅ Show warning on login page when offline
- ✅ Allow expired token when offline (grace period)
- ✅ Require re-login when online with expired token
- ✅ Clear messaging about authentication status

**User Experience**:
- Users login at shift start (online)
- Can work offline even if token expires
- Clear messaging about needing to re-login
- Operations continue but require verification



