# E2E Testing for Manufacturing Orders

This directory contains end-to-end tests for the Manufacturing Orders UI, specifically designed to catch UI refresh bugs like the caching issue we recently fixed.

## Test Files

### `manufacturing-orders.spec.ts`

Comprehensive E2E tests covering:

1. **Create Order Flow** - Verifies orders appear immediately after creation without page refresh
2. **Update Order Flow** - Verifies status/quantity changes appear immediately
3. **Barcode Generation Flow** - Verifies barcodes appear immediately after generation
4. **Cache-Busting Verification** - Ensures cache-busting parameters are used correctly
5. **Statistics Update** - Verifies dashboard statistics update immediately

### `user-management.spec.ts`

E2E tests for User Management UI covering:

1. **Create User Flow** - Verifies users appear immediately after creation without page refresh
2. **Update User Flow** - Verifies role/status/station assignment changes appear immediately
3. **Delete User Flow** - Verifies users disappear immediately after deletion
4. **Filter by Role** - Tests role-based filtering functionality
5. **Search Users** - Tests username/email search functionality

**Status:** ✅ All 5 tests passing

### `inspections.spec.ts`

E2E tests for Inspections UI covering:

1. **Filter by Station** - Tests station-based filtering functionality
2. **Filter by Result (Pass/Fail)** - Tests result-based filtering functionality
3. **Filter by Date Range** - Tests date range filtering functionality
4. **Search by Barcode** - Tests barcode search functionality
5. **Statistics Update** - Verifies statistics update when filters change

**Status:** ✅ All 5 tests passing

## Running Tests

### Prerequisites

1. **Install Playwright browsers** (if not already installed):
   ```bash
   npm run playwright:install
   ```

2. **Start the development servers**:
   ```bash
   npm run dev
   ```
   This starts both frontend (port 5173) and backend servers.

### Run All E2E Tests

```bash
npm run test:e2e
```

**Note:** For maximum stability, run tests sequentially to avoid route handler interference:
```bash
npm run test:e2e -- --workers=1
```

### Run Specific Test File

```bash
npm run test:e2e -- frontend/tests/e2e/manufacturing-orders.spec.ts
```

### Run Tests Sequentially (Recommended for Stability)

```bash
npm run test:e2e -- --workers=1
```

Tests may interfere with each other when run in parallel due to shared route handlers. Running sequentially ensures all tests pass reliably.

### Run in UI Mode (Interactive)

```bash
npx playwright test --ui
```

### Run in Debug Mode

```bash
npx playwright test --debug
```

### Run on Specific Browser

```bash
npx playwright test --project=chromium
npx playwright test --project=firefox
npx playwright test --project=webkit
```

## Test Coverage

**Current Status:** 
- Manufacturing Orders: 6 tests passing
- User Management: 5 tests passing
- Inspections: 5 tests passing
- Scan Panel: 1 basic test
- Barcode Audit Log: 1 test (skipped)
- Offline-Online: 1 test

**Total: 18 E2E tests (17 passing, 1 skipped)**

### ✅ Create Order Test
- Mocks initial empty order list
- Creates a new order via UI
- Verifies order appears in table immediately (no refresh)
- Verifies cache-busting parameter (`_t=`) is used in refresh request

### ✅ Update Order Test
- Mocks initial order list with one order
- Edits order status via UI
- Verifies status change appears immediately in table row
- Verifies cache-busting is used
- **Enhanced:** Focused on core functionality (table row update)

### ✅ Barcode Generation Test
- Mocks order list and barcode APIs
- Generates barcodes via UI
- Verifies barcodes appear in list immediately
- Verifies cache-busting is used for barcode list refresh
- **Enhanced:** Verifies exact row count (10 barcodes) and barcode pattern

### ✅ Cache-Busting Header Test
- Intercepts all API requests
- Verifies cache-busting query parameters are added
- Verifies Cache-Control headers are set correctly

### ✅ Statistics Update Test
- Verifies dashboard statistics update after order creation
- Tests that "Target Panels" metric updates correctly
- Verifies stat cards reflect changes immediately

## What These Tests Catch

These tests are specifically designed to catch:

1. **Browser Caching Issues** - Like the bug we fixed where orders didn't appear until hard refresh
2. **State Management Issues** - React state not updating after API calls
3. **Missing Cache-Busting** - API calls not using forceRefresh parameter
4. **UI Not Refreshing** - Components not re-rendering after data changes
5. **Race Conditions** - Multiple rapid operations causing duplicate calls

## Integration Tests

See also: `frontend/src/pages/__tests__/ManufacturingOrders.integration.test.tsx`

These React Testing Library tests verify:
- Component-level refresh behavior
- API client calls with correct parameters
- State updates after async operations

## Debugging Failed Tests

1. **Check if servers are running**:
   ```bash
   curl http://localhost:5173
   curl http://localhost:3000/api/v1/health
   ```

2. **Run with verbose logging**:
   ```bash
   DEBUG=pw:api npm run test:e2e
   ```

3. **View test traces**:
   ```bash
   npx playwright show-trace trace.zip
   ```

4. **Screenshot on failure**:
   Tests automatically capture screenshots on failure in `test-results/`

## CI/CD Integration

These tests can be integrated into CI/CD pipelines:

```yaml
# Example GitHub Actions
- name: Install Playwright
  run: npm run playwright:install

- name: Run E2E tests
  run: npm run test:e2e
```

## Test Stability

**Important:** These tests are designed to run sequentially (`--workers=1`) for maximum reliability. When run in parallel, route handlers may interfere with each other, causing intermittent failures. This is acceptable for E2E tests and ensures consistent results.

**Recommended command for CI/CD:**
```bash
npm run test:e2e -- --workers=1 --project=chromium
```

## Best Practices

1. **Always mock API responses** - Don't rely on real backend data
2. **Use waitFor** - Wait for elements to appear, don't use fixed timeouts
3. **Test user flows** - Test complete workflows, not just individual actions
4. **Verify cache-busting** - Always check that forceRefresh is used after mutations
5. **Test edge cases** - Rapid clicks, network failures, etc.
6. **Run sequentially** - Use `--workers=1` to avoid route handler conflicts

## Future Test Additions

Consider adding:

- [ ] Visual regression tests (screenshots)
- [ ] Accessibility tests (axe-core)
- [ ] Performance tests (load time, render time)
- [ ] Cross-browser compatibility tests
- [ ] Mobile viewport tests
- [ ] Offline/online transition tests

