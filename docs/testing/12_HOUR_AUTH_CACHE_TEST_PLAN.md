# 12-Hour Offline Auth Cache - Test Plan

## Implementation Overview

The 12-hour authentication cache allows users to work offline for up to 12 hours after login, **ONLY when the system is offline**. When online, normal token expiry (15 minutes) is enforced.

---

## Test Scenarios

### Test 1: Login and Set 12-Hour Cache
**Objective**: Verify 12-hour cache is set on login

**Steps**:
1. Open browser DevTools → Application → Local Storage
2. Clear all localStorage
3. Login while online
4. Verify `auth_local_expiry` is set in localStorage
5. Verify expiry timestamp is ~12 hours from now

**Expected Results**:
- ✅ `auth_local_expiry` exists in localStorage
- ✅ Timestamp is approximately 12 hours in the future
- ✅ `auth_user` and `auth_tokens` are stored

---

### Test 2: Online - Token Expiry Enforced (No Cache)
**Objective**: Verify cache is NOT used when online

**Steps**:
1. Login while online
2. Wait for token to expire (~15 minutes) OR manually set expired token
3. Refresh page while online
4. Verify user is logged out

**Expected Results**:
- ✅ User is logged out when token expires (online)
- ✅ Console shows: "Token expired (ONLINE) - enforcing expiry"
- ✅ Redirected to login page
- ✅ 12-hour cache is ignored

---

### Test 3: Offline - Token Expiry with Valid Cache
**Objective**: Verify cache works when offline

**Steps**:
1. Login while online (cache is set)
2. Simulate offline: DevTools → Network → Offline
3. Wait for token to expire OR manually expire token
4. Refresh page while offline
5. Verify user remains authenticated

**Expected Results**:
- ✅ User remains authenticated when offline (even if token expired)
- ✅ Console shows: "Using 12-hour local auth cache (OFFLINE MODE)"
- ✅ Can continue working offline
- ✅ Cache allows continued authentication

---

### Test 4: Offline - Cache Expired
**Objective**: Verify expired cache triggers logout

**Steps**:
1. Login while online
2. Manually set `auth_local_expiry` to past timestamp
3. Simulate offline
4. Refresh page
5. Verify user is logged out

**Expected Results**:
- ✅ User is logged out when cache expired (offline)
- ✅ Console shows: "12-hour local auth cache expired (offline), clearing auth"
- ✅ All auth data cleared from localStorage
- ✅ Redirected to login page

---

### Test 5: API 401 Handling - Online
**Objective**: Verify 401 triggers logout when online (no cache)

**Steps**:
1. Login while online
2. Manually expire access token
3. Make API request while online
4. Verify 401 triggers logout

**Expected Results**:
- ✅ 401 triggers logout immediately (online)
- ✅ Console shows: "401 UNAUTHORIZED - ONLINE (token expired)"
- ✅ Redirected to login page
- ✅ Cache not checked (online)

---

### Test 6: API 401 Handling - Offline with Valid Cache
**Objective**: Verify 401 allows operation when offline with valid cache

**Steps**:
1. Login while online (cache is set)
2. Simulate offline
3. Manually expire access token
4. Make API request while offline
5. Verify operation queues (doesn't logout)

**Expected Results**:
- ✅ 401 doesn't trigger logout (offline with valid cache)
- ✅ Console shows: "Token expired but OFFLINE with valid 12-hour cache"
- ✅ Operation queues for later sync
- ✅ User remains authenticated

---

### Test 7: Login Page - Offline Detection
**Objective**: Verify login page shows warning when offline

**Steps**:
1. Logout
2. Simulate offline
3. Navigate to login page
4. Verify warning message appears
5. Verify login button is disabled

**Expected Results**:
- ✅ Red warning banner appears
- ✅ Message: "Network Unavailable - Login requires a network connection"
- ✅ Login button is disabled
- ✅ Note about logging in while online

---

### Test 8: Logout Clears Cache
**Objective**: Verify logout clears 12-hour cache

**Steps**:
1. Login while online
2. Verify `auth_local_expiry` exists
3. Logout
4. Verify `auth_local_expiry` is removed

**Expected Results**:
- ✅ `auth_local_expiry` removed from localStorage
- ✅ All auth data cleared
- ✅ User must re-login

---

### Test 9: Token Refresh - Online
**Objective**: Verify token refresh works when online

**Steps**:
1. Login while online
2. Wait for token refresh (2 minutes before expiry)
3. Verify new token is issued
4. Verify 12-hour cache persists

**Expected Results**:
- ✅ Token refreshes automatically
- ✅ New access token issued
- ✅ `auth_local_expiry` remains unchanged
- ✅ User remains authenticated

---

### Test 10: Transition Offline → Online
**Objective**: Verify behavior when going offline to online

**Steps**:
1. Login while online
2. Go offline
3. Work offline (token may expire)
4. Come back online
5. Verify token refresh attempts

**Expected Results**:
- ✅ User can work offline (cache allows)
- ✅ When online, token refresh attempts
- ✅ Operations sync when online
- ✅ Cache persists for remaining time

---

### Test 11: Transition Online → Offline
**Objective**: Verify behavior when going online to offline

**Steps**:
1. Login while online
2. Token expires while online → Logout
3. Go offline
4. Try to access app
5. Verify logout state persists

**Expected Results**:
- ✅ User is logged out (token expired online)
- ✅ Offline doesn't restore authentication
- ✅ Must re-login when online

---

## Manual Testing Checklist

### Setup
- [ ] Clear browser localStorage
- [ ] Clear browser cache
- [ ] Open DevTools → Application → Local Storage
- [ ] Open DevTools → Console (for logs)

### Test Execution

#### Online Tests
- [ ] **Test 1**: Login sets 12-hour cache
- [ ] **Test 2**: Online - Token expiry enforced (no cache)
- [ ] **Test 5**: API 401 handling - Online (logout)
- [ ] **Test 8**: Logout clears cache
- [ ] **Test 9**: Token refresh - Online

#### Offline Tests
- [ ] **Test 3**: Offline - Token expiry with valid cache
- [ ] **Test 4**: Offline - Cache expired (logout)
- [ ] **Test 6**: API 401 handling - Offline with valid cache
- [ ] **Test 7**: Login page - Offline detection

#### Transition Tests
- [ ] **Test 10**: Transition Offline → Online
- [ ] **Test 11**: Transition Online → Offline

---

## Console Log Verification

### Expected Log Messages

**On Login**:
```
[AuthContext] ✅ Saved to localStorage: { localAuthExpiry: "...", localAuthExpiresIn: "12 hours" }
```

**Online - Token Expired**:
```
[AuthContext] ❌ Token expired (ONLINE) - enforcing expiry (12-hour cache only works offline)
```

**Offline - Token Expired with Valid Cache**:
```
[AuthContext] ✅ Using 12-hour local auth cache (OFFLINE MODE)
```

**Offline - Cache Expired**:
```
[AuthContext] ❌ 12-hour local auth cache expired (offline), clearing auth
```

**API 401 - Online**:
```
[ApiClient] 401 UNAUTHORIZED - Status: ONLINE (token expired)
```

**API 401 - Offline with Valid Cache**:
```
[ApiClient] ⚠️ Token expired but OFFLINE with valid 12-hour cache
```

---

## Edge Cases

### Edge Case 1: Cache Set, But Token Not Expired
**Expected**: Normal authentication works (cache not checked)

### Edge Case 2: Multiple Tabs
**Expected**: Cache shared across tabs (localStorage)

### Edge Case 3: Browser Restart
**Expected**: Cache persists after restart (localStorage)

### Edge Case 4: Time Zone Changes
**Expected**: Cache uses absolute timestamps (ISO 8601), should work across timezones

### Edge Case 5: System Clock Changed
**Expected**: May cause issues if clock changed significantly

---

## Browser Compatibility

Test on:
- [ ] Chrome/Edge (Chromium)
- [ ] Firefox
- [ ] Safari
- [ ] Mobile browsers (iOS Safari, Chrome Mobile)

---

## Test Results Template

```
Test Date: ___________
Tester: ___________
Browser: ___________

Test 1: [ ] PASS [ ] FAIL - Notes: ___________
Test 2: [ ] PASS [ ] FAIL - Notes: ___________
Test 3: [ ] PASS [ ] FAIL - Notes: ___________
Test 4: [ ] PASS [ ] FAIL - Notes: ___________
Test 5: [ ] PASS [ ] FAIL - Notes: ___________
Test 6: [ ] PASS [ ] FAIL - Notes: ___________
Test 7: [ ] PASS [ ] FAIL - Notes: ___________
Test 8: [ ] PASS [ ] FAIL - Notes: ___________
Test 9: [ ] PASS [ ] FAIL - Notes: ___________
Test 10: [ ] PASS [ ] FAIL - Notes: ___________
Test 11: [ ] PASS [ ] FAIL - Notes: ___________

Overall: [ ] PASS [ ] FAIL

Issues Found: ___________
```

---

## Automated Test Suggestions

Future automated tests should cover:
1. Unit tests for `loadInitialAuth()` logic
2. Unit tests for API client 401 handling
3. Integration tests for online/offline transitions
4. E2E tests for login flow with cache
5. E2E tests for offline work with expired token



