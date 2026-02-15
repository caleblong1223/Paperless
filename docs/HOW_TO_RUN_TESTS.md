# How to Run Tests

Run all commands from the **project root** unless noted.

---

## Quick start

| Goal | Command |
|------|--------|
| **Default test run** (compliance + offline + workflow + E2E smoke) | `npm test` |
| **Backend-only** (no Playwright) | `npm run test:backend` |
| **Jest unit tests** | `npm run test:jest` or `npm run test:unit` |
| **E2E smoke** (one Playwright test) | `npm run test:e2e:smoke` |
| **Full E2E** (Playwright, Chromium) | `npm run test:e2e:full` |
| **Comprehensive** (backend + E2E smoke + performance) | `npm run test:comprehensive` |
| **CI-style** (shell script) | `npm run test:ci` (Linux/Mac; needs `./scripts/run-comprehensive-tests.sh`) |

---

## By category

### 1. Main test entry points

- **`npm test`**  
  Runs `backend/test/run-tests.js`: compliance, offline/online, workflow engine, sync health, and two Playwright E2E tests.  
  **Requires:** Playwright browsers installed (`npx playwright install` if needed).

- **`npm run test:backend`**  
  Runs three Node scripts (no browser):
  - `test-compliance-simple.js`
  - `test-offline-online-transition.js`
  - `test-workflow-engine.js`

- **`npm run test:comprehensive`**  
  `test:backend` + `test:e2e:smoke` + `test:performance`.

- **`npm run test:ci`**  
  Runs `./scripts/run-comprehensive-tests.sh` (full CI pipeline; Unix only).

### 2. Jest (unit / integration)

- **`npm run test:jest`**  
  Jest with `--passWithNoTests` (won’t fail if no tests match).

- **`npm run test:unit`**  
  Jest limited to `__tests__` directories:  
  `jest --testPathPattern=__tests__`

- **`npm run test:integration`**  
  Jest limited to `integration`:  
  `jest --testPathPattern=integration`

- **`npm run test:watch`**  
  Jest in watch mode.

- **`npm run test:coverage`**  
  Jest with coverage report.

- **`npm run test:rework`**  
  Rework-related tests only:  
  `jest --selectProjects backend --runTestsByPath backend/test/rework-system.test.js ...`

### 3. E2E (Playwright)

- **`npm run test:e2e`**  
  Playwright, Chromium, specific grep (basic scan UI + invalid barcode).

- **`npm run test:e2e:smoke`**  
  Single smoke test: “loads and renders basic scan UI”.

- **`npm run test:e2e:full`**  
  Full Playwright suite, Chromium, 60s timeout.

- **`npm run test:e2e:parallel`**  
  Playwright with 2 workers, 45s timeout.

**First-time E2E:** install browsers:

```bash
npx playwright install --with-deps
# or
npm run playwright:install
```

### 4. Backend Node scripts (single files)

Run with `node <path>` from project root, or use the npm script if listed:

| Script | npm command (if any) | Description |
|--------|----------------------|-------------|
| `backend/test/test-compliance-simple.js` | (part of `test:backend`) | Compliance / security |
| `backend/test/test-offline-online-transition.js` | (part of `test:backend`) | Offline/online sync |
| `backend/test/test-workflow-engine.js` | (part of `test:backend`) | Workflow engine |
| `backend/test/run-performance-tests.js` | `npm run test:performance` | Performance suite |
| `backend/middleware/__tests__/validation.test.js` | `npm run test-validation` | Validation middleware |
| `backend/utils/__tests__/responseUtils.test.js` | `npm run test-response-utils` | Response utils |
| `backend/services/__tests__/workflowService.test.js` | `npm run test-workflow-engine` | Workflow service |
| `backend/services/__tests__/barcodeScannerService.test.js` | `npm run test-barcode-scanning` | Barcode scanning |
| `backend/scripts/test-import-watcher.js` | `npm run test:import-watcher` | Import watcher |
| `backend/scripts/test-api-routes.js` | `npm run test-api-routes` | API routes |
| `backend/scripts/test-postgresql-pool.js` | `npm run test-db-pool` | DB pool (needs DB) |

### 5. Station-specific runners

- **Station 2**  
  - `npm run test:station2` — full Station 2 suite  
  - `npm run test:station2:unit`  
  - `npm run test:station2:integration`  
  - `npm run test:station2:performance`  
  - `npm run test:station2:coverage`  
  - `npm run test:station2:lint`

- **Station 4**  
  Run the Station 4 runner directly (no npm script in root by default):

  ```bash
  node backend/test/station4/run-tests.js
  ```

  It runs Jest integration/service tests, performance, and optional frontend checks.

- **Station 3**  
  ```bash
  node backend/test/station3/runTests.js
  ```

### 6. Dev workflow / backend helpers

These use `backend/scripts/dev-workflow.js`:

- `npm run dev:test` — dev workflow test
- `npm run dev:test:quick` — quick dev test
- `npm run dev:test:db` — DB tests
- `npm run dev:test:validation` — validation
- `npm run dev:test:workflow` — workflow
- `npm run dev:test:load` — load
- `npm run dev:test:benchmark` — benchmark
- `npm run dev:health` — health check
- `npm run dev:status` — status

### 7. Load / performance (k6 and scripts)

- **Load test:**  
  `npm run load-test`  
  (optional stress: `npm run load-test-stress`)

- **Benchmark / cache:**  
  `npm run benchmark`  
  `npm run cache-test`

- **Performance (Node runner):**  
  `npm run test:performance`  
  (`backend/test/run-performance-tests.js`)

- **k6 (if k6 installed):**  
  - `npm run perf:k6:station`  
  - `npm run perf:k6:offline`  
  CI wrappers: `perf:k6:station:ci`, `perf:k6:offline:ci`

---

## Prerequisites

- **Node/npm:** Install dependencies with `npm install` at project root.
- **E2E:** For any `test:e2e*` or `npm test` (which runs E2E), run `npx playwright install` (or `npm run playwright:install`) once.
- **Database:** Some tests (e.g. `test-db-pool`, integration tests that hit the API) expect PostgreSQL. Use a test DB or the same DB with test env (e.g. `NODE_ENV=test` or a `database/.env` for tests). See repo env templates.
- **test:ci:** Requires `./scripts/run-comprehensive-tests.sh` to be executable (Unix).

---

## One-liner cheat sheet

```bash
npm install
npx playwright install --with-deps   # once, for E2E

npm test                              # full default run
npm run test:backend                  # backend only, no browser
npm run test:jest                     # all Jest
npm run test:e2e:smoke               # one E2E test
npm run test:station4                # node backend/test/station4/run-tests.js
```
