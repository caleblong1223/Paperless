# 12-Hour Local Authentication Cache Implementation

## Overview
Implemented a 12-hour local authentication cache that allows users to work offline for up to 12 hours after login, even if the access token expires.

**IMPORTANT**: The 12-hour cache **ONLY works when the system is OFFLINE**. When online, normal token expiry (15 minutes) is enforced for security.

## Problem Solved
**Original Issue**: Users could not login when offline, and if their token expired while offline, they would be logged out.

**Solution**: Store a 12-hour timestamp in localStorage when user logs in. This timestamp allows authentication to persist locally for 12 hours, regardless of token expiry, enabling offline work.

---

## Implementation Details

### 1. Local Cache Storage

**When User Logs In** (`frontend/src/contexts/AuthContext.tsx`):
```typescript
// Store 12-hour expiry timestamp
const localExpiry = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12 hours
localStorage.setItem('auth_local_expiry', localExpiry.toISOString());
```

**Storage Key**: `auth_local_expiry`  
**Format**: ISO 8601 timestamp string  
**Duration**: 12 hours from login time

---

### 2. Authentication Check Logic

**Priority Order** (`loadInitialAuth` function):

1. **Check Token Expiry First**
   - If token not expired → Allow authentication (works online/offline)
   - If token expired → Continue to step 2

2. **If Token Expired, Check Offline Status**
   - **If OFFLINE** → Check 12-hour cache
     - If cache valid → Allow authentication (OFFLINE MODE)
     - If cache expired → Clear auth, require re-login
   - **If ONLINE** → Enforce token expiry (logout immediately, no cache)

3. **Clear Everything if Cache Expired**
   - Remove all auth data
   - Require re-login

---

### 3. API Client Handling

**When 401 Unauthorized Received** (`frontend/src/services/apiClient.ts`):

1. **Check if OFFLINE**
   - If offline → Check 12-hour cache
     - If cache valid → Allow operation to queue offline (don't logout)
     - If cache expired → Normal 401 handling (logout)
   - If online → Normal 401 handling (logout immediately, no cache check)

2. **12-hour cache ONLY works when offline**
   - Online: Normal token expiry enforced (security)
   - Offline: 12-hour cache allows continued work (convenience)

---

### 4. Logout Behavior

**Clear Cache on Logout**:
- Remove `auth_local_expiry` from localStorage
- Remove all other auth data
- Force re-login on next access

---

## How It Works

### Scenario 1: User Logs In (Online)
1. User logs in successfully
2. Access token: 15 minutes expiry
3. Refresh token: 7 days expiry
4. **Local cache**: 12 hours expiry (NEW)
5. All stored in localStorage

### Scenario 2: Token Expires Within 12 Hours (OFFLINE)
1. Access token expires (15 minutes)
2. **System is OFFLINE**
3. **12-hour cache still valid**
4. ✅ User remains authenticated (OFFLINE MODE)
5. Can continue working offline
6. Token refresh attempts when online

### Scenario 2b: Token Expires Within 12 Hours (ONLINE)
1. Access token expires (15 minutes)
2. **System is ONLINE**
3. ❌ User logged out immediately (no cache used)
4. Must re-login (12-hour cache ignored when online)

### Scenario 3: 12-Hour Cache Expired
1. 12 hours pass since login
2. Cache expired
3. ❌ All auth data cleared
4. User must re-login

### Scenario 4: Offline Operation
1. User logged in while online
2. System goes offline
3. Token expires (15 minutes)
4. **12-hour cache valid**
5. ✅ Can continue working offline
6. Operations queue for sync
7. When online: Token refresh attempts

---

## User Experience

### ✅ Benefits:
- **Work offline for up to 12 hours** after login (when system is down)
- **No password storage** (only timestamp)
- **Automatic expiry** after 12 hours
- **Seamless offline operation**
- **Token refresh when online**
- **Security maintained** - cache only works offline, normal expiry enforced online

### ⚠️ Limitations:
- **Must login while online** (initial authentication)
- **12-hour limit** (after that, re-login required)
- **Token still expires** (but cache allows continued work **only when offline**)
- **Operations verified when syncing**
- **Cache only works when offline** - online enforces normal token expiry for security

---

## Security Considerations

### ✅ Security Maintained:
- **No password storage** - only timestamp
- **Limited duration** - 12 hours maximum
- **Online login required** - secure authentication
- **Operations verified** - when syncing online
- **Automatic expiry** - cache clears after 12 hours

### 🔒 Security Model:
- Initial login requires network (secure)
- 12-hour cache allows offline work
- Token refresh attempts when online
- Re-authentication after 12 hours

---

## Files Modified

### 1. `frontend/src/contexts/AuthContext.tsx`
- **`loadInitialAuth()`**: Added 12-hour cache check (priority)
- **`login()`**: Set `auth_local_expiry` timestamp on login
- **`logout()`**: Clear `auth_local_expiry` on logout

### 2. `frontend/src/services/apiClient.ts`
- **401 handling**: Check 12-hour cache before forcing logout
- **`handleUnauthorized()`**: Clear cache when unauthorized

---

## Testing Scenarios

### Test 1: Login and Work Offline
1. ✅ Login while online
2. ✅ Go offline
3. ✅ Token expires (15 minutes)
4. ✅ Can still work (12-hour cache)
5. ✅ Operations queue

### Test 2: 12-Hour Expiry
1. ✅ Login while online
2. ✅ Wait 12 hours (or set future timestamp)
3. ✅ Reload app
4. ✅ Auth cleared, login required

### Test 3: Token Refresh When Online
1. ✅ Login while online
2. ✅ Token expires
3. ✅ 12-hour cache valid
4. ✅ Come online
5. ✅ Token refresh attempts
6. ✅ New tokens issued

### Test 4: Logout Clears Cache
1. ✅ Login (creates cache)
2. ✅ Logout
3. ✅ Cache cleared
4. ✅ Re-login required

---

## Configuration

### Current Settings:
- **Access Token**: 15 minutes
- **Refresh Token**: 7 days
- **Local Auth Cache**: 12 hours ⭐ (NEW)

### To Change Cache Duration:
Edit `frontend/src/contexts/AuthContext.tsx`:
```typescript
// Change from 12 hours to different duration
const localExpiry = new Date(Date.now() + 8 * 60 * 60 * 1000); // 8 hours
```

---

## Summary

**Problem**: Cannot login offline, token expiry logs out user offline  
**Solution**: 12-hour local authentication cache (OFFLINE ONLY)  
**Result**: Users can work offline for 12 hours after login when system is down  

**Workflow (OFFLINE)**:
1. Login while online → Cache set for 12 hours
2. System goes offline → Token can expire, cache allows continued work
3. Work offline → 12-hour cache enables authentication
4. System comes online → Token refresh attempts
5. 12 hours pass → Cache expires, re-login required

**Workflow (ONLINE)**:
1. Login while online → Cache set for 12 hours
2. Token expires (15 minutes) → **User logged out immediately**
3. Cache ignored when online → Normal token expiry enforced
4. Must re-login → Security maintained

**Security**: No password storage, limited duration, online login required, **cache only works offline**

