# Test Fix Priority List
## Solar Panel Production Tracking System

**Current Status**: 591 failing tests across 48 test suites (1102 passing, 328 skipped)

**Last Updated**: After fixing `offlineStateManager.test.ts` (21 passing, 4 skipped)

---

## Priority 1: Critical - Core Manufacturing Workflow ⚠️

**These tests block core production functionality. Must be fixed first.**

### 1.1 Station Interface Tests (Core Workflow)
- **`Station3Interface.test.tsx`** - Station 3 (Junction Box) interface
  - **Impact**: Blocks core station workflow at Station 3
  - **Estimated**: 15-20 failures
  - **Dependencies**: Station workflow service, barcode scanning
  
- **`Station4Interface.test.tsx`** - Station 4 (Performance & Final) interface
  - **Impact**: Final inspection station, critical for completion
  - **Status**: Previously fixed (verify still passing)
  
- **Backend Station Route Tests**:
  - `backend/test/station3/station3Integration.test.js`
  - `backend/test/station4/integration.test.js`
  - `backend/test/station4/services.test.js`
  - **Impact**: Backend API for station operations
  - **Estimated**: 20-30 failures total

### 1.2 Barcode Scanning (Core Data Entry)
- **`BarcodeScanner.test.tsx`** - Basic barcode scanner
- **`BarcodeScanner.enhanced.test.tsx`** - Enhanced scanner features
- **`barcodeScanningService.test.ts`** - Service layer
- **`barcodeFormatService.test.ts`** - Barcode validation
- **`backend/utils/__tests__/barcodeGenerator.test.js`** - Barcode generation
- **Impact**: All panel tracking starts with barcode scanning
- **Estimated**: 30-40 failures total

### 1.3 Authentication & Authorization
- **`ProtectedRoute.test.tsx`** - Route protection
- **`securityService.test.ts`** - Security service
- **Impact**: Blocks all authenticated operations
- **Estimated**: 5-10 failures

### 1.4 Pass/Fail Interface (Core QC)
- **`PassFailInterface.test.tsx`** - Pass/fail inspection UI
- **`usePassFailInterface.test.ts`** - Pass/fail hook
- **Impact**: Core quality control functionality
- **Estimated**: 10-15 failures

---

## Priority 2: High - Essential Manufacturing Features

**These are essential for production operations but don't block core workflow.**

### 2.1 Manual Entry (Required Data Input)
- **`ManualEntryFields.test.tsx`** - Manual numeric entry fields
  - **Impact**: Required for Wattage, Vmp, Imp entry
  - **Estimated**: 16 failures
  - **Note**: Critical for data completeness but may have workarounds
  
- **`useManualEntry.test.ts`** - Manual entry hook
- **`backend/routes/__tests__/manualEntry.test.js`** - Manual entry API

### 2.2 Rework Workflow (Quality Management)
- **`ReworkFlowInterface.test.tsx`** - Rework UI
  - **Impact**: Essential for failed panel rework
  - **Estimated**: 20 failures
  
- **`backend/routes/__tests__/reworkFlow.test.js`** - Rework API
- **`backend/test/failureClassificationService.test.js`** - Failure classification

### 2.3 Offline Sync & Background Operations
- **`offlineDatabase.test.ts`** - Offline data storage
- **`BackgroundSyncIntegration.test.ts`** - Sync integration
- **`useBackgroundSync.test.tsx`** - Background sync hook
- **`syncHealthService.test.ts`** - Sync health monitoring
- **Impact**: Critical for offline manufacturing capability
- **Estimated**: 20-30 failures

### 2.4 Station Configuration & Performance
- **`backend/services/__tests__/station2.performance.test.js`** - Station 2 performance
- **`backend/test/performanceMonitoring.test.js`** - Performance monitoring
- **`StationPerformanceDashboard.test.tsx`** - Performance dashboard UI
  - **Estimated**: 20 failures
- **Impact**: Operational visibility and optimization

---

## Priority 3: Medium - Supporting Features

**Important for full system functionality but not blocking core operations.**

### 3.1 Network & Connectivity
- **`networkService.test.ts`** - Network status service
  - **Status**: Previously partially fixed
- **`useNetworkStatus.test.tsx`** - Network status hook
- **`OfflineStatusIndicator.test.tsx`** - Offline status UI
- **Impact**: Important for sync operations but non-blocking

### 3.2 Sync Health & Conflict Resolution
- **`SyncHealthDashboard.test.tsx`** - Sync health UI
- **`SyncHealthIndicator.test.tsx`** - Sync health indicator
- **`ConflictResolutionPanel.test.tsx`** - Conflict resolution UI
- **Impact**: Important for data integrity

### 3.3 UI Components & Layout
- **`ui-components.test.tsx`** - Core UI components
- **`feedback-components.test.tsx`** - Feedback components
- **`layout-components.test.tsx`** - Layout components
- **`SyncStatusIndicator.test.tsx`** - Sync status indicator
- **Impact**: UI polish, may have workarounds

### 3.4 Progressive Enhancement
- **`ProgressiveEnhancementStatus.test.tsx`** - Progressive enhancement UI
- **`progressiveEnhancementService.test.ts`** - Progressive enhancement service
- **Impact**: Graceful degradation features

---

## Priority 4: Low - Advanced Features & Edge Cases

**Nice-to-have features or edge case handling.**

### 4.1 Advanced Features
- **`ManualSyncConsole.test.tsx`** - Manual sync console
- **`LabelPrintingManagement.test.tsx`** - Label printing
- **`backend/routes/__tests__/stationPerformance.test.js`** - Performance API
- **`backend/test/station3/usbExportService.test.js`** - USB export

### 4.2 Security & Storage
- **`secureStorageService.test.ts`** - Secure storage
- **`backend/services/__tests__/barcodeScannerService.test.js`** - Barcode scanner service
- **`backend/middleware/__tests__/errorHandler.test.js`** - Error handling
- **`backend/middleware/__tests__/validation.test.js`** - Validation middleware

### 4.3 Utilities & Helpers
- **`useAsyncOperation.test.tsx`** - Async operation hook
- **`backend/routes/__tests__/lineSpecificTests.test.js`** - Line-specific tests

---

## Recommended Fix Order

### Week 1: Critical Core Workflow (Priority 1)
1. **Day 1-2**: Barcode scanning tests (5 suites)
   - Start with service layer, then UI components
   - Fixes will likely cascade to other tests
   
2. **Day 3-4**: Station interface tests (3 suites)
   - Focus on Station3Interface first (most complex)
   - Verify Station4Interface still passes
   
3. **Day 5**: Authentication & Pass/Fail (3 suites)
   - Quick wins, likely shared mock issues

### Week 2: Essential Features (Priority 2)
4. **Day 1-2**: Manual entry tests (3 suites)
   - Critical for data completeness
   
5. **Day 3-4**: Rework workflow (3 suites)
   - Important for quality management
   
6. **Day 5**: Offline sync core (3 suites)
   - Start with offlineDatabase, then sync services

### Week 3: Supporting Features (Priority 3)
7. **Day 1-2**: Network & connectivity (3 suites)
   - Builds on offline sync work
   
8. **Day 3-4**: Sync health & conflicts (3 suites)
   - Depends on sync services being fixed
   
9. **Day 5**: UI components batch fix (4 suites)
   - May have shared component issues

### Week 4: Polish & Advanced (Priority 4)
10. **Remaining tests** - Fix as time permits

---

## Common Issues to Watch For

1. **Mock Path Resolution**: Jest not applying mocks correctly (seen in `offlineStateManager`)
   - **Pattern**: `jest.mock()` not intercepting imports
   - **Fix**: Use `jest.doMock()` or restructure mock setup

2. **Import.meta Issues**: Vite-specific syntax in Jest
   - **Pattern**: `import.meta.env` errors
   - **Fix**: Use `eval('typeof import.meta !== "undefined" ? import.meta : undefined')` or polyfill

3. **IndexedDB Mocking**: `fake-indexeddb` compatibility issues
   - **Pattern**: `ConstraintError` with Dexie.js
   - **Fix**: Skip with TODO (library limitation)

4. **Service Singleton State**: Shared state between tests
   - **Pattern**: Tests passing individually but failing together
   - **Fix**: Add `resetForTests()` methods, use `beforeEach` cleanup

5. **UI Component Updates**: Tests expecting old UI patterns
   - **Pattern**: Button text changes, component restructuring
   - **Fix**: Update assertions to match current implementation

---

## Success Metrics

- **Target**: <100 failing tests (from 591)
- **Critical Priority 1**: 0 failures (all must pass)
- **High Priority 2**: <20 failures (90%+ pass rate)
- **Overall**: >90% test pass rate (1819+ passing out of 2021 total)

---

## Notes

- Tests are organized by business impact, not technical difficulty
- Estimated failure counts are approximate based on test output
- Some suites may be fixed together if they share common dependencies
- Backend route tests may require database setup or mocking
- Frontend component tests may need updated mocks after service fixes

