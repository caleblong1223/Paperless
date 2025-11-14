# Performance Load Tests

The station workflow scenario is our primary smoke/load test for production barcode scanning.

## Quick Run

```
npm run perf:k6:station
```

This uses the defaults from `backend/test/performance/k6/stationWorkflow.js`. The scenario now only targets Station 1 (new panels must enter at Station 1), generates PRD-compliant barcodes with a small duplicate pool, and keeps inspection calls opt-in.

## CI-Gated Run

```
# optional overrides: API_BASE_URL, VUS, DURATION, PANEL_COUNT, DUPLICATE_RATE, ENABLE_INSPECTION
npm run perf:k6:station:ci
```

The CI wrapper copied the performance scripts to a temporary workspace (avoiding path issues with spaces), runs `k6`, and exports a JSON summary to `backend/test/performance/k6/outputs/`. The scenario fails the build automatically if latency or success-rate thresholds regress.

### Example Overrides

```
DURATION=30s VUS=10 PANEL_COUNT=800 npm run perf:k6:station:ci
```

All overrides are passed through as environment variables so the same command can be used locally, in CI, or in a scheduled performance job.

## Offline Sync Scenario

### Quick Run

```
npm run perf:k6:offline
```

This exercises the offline queue + sync trigger flow using the same PRD-compliant barcode fixtures. By default it seeds a few hundred queued records and triggers a manual sync every three iterations.

### CI-Gated Run

```
# optional overrides: API_BASE_URL, VUS, DURATION, PANEL_COUNT, SYNC_EVERY, CYCLE_TIME_MS, INCLUDE_DEFECTS
npm run perf:k6:offline:ci
```

The offline wrapper mirrors the station workflow harness: it stages the scripts in a temp directory, runs k6, exports the summary into `backend/test/performance/k6/outputs/`, and fails the process if success rates or latency thresholds fall outside SLAs.
- You must supply a valid JWT via `API_TOKEN=<token>` (see `backend/README.md` for credentials) before running the CI script or the offline endpoints will reject the requests.
- Only VU 1 triggers `/api/v1/sync/trigger` in the CI profile to avoid the real service’s guard against concurrent syncs. Adjust `SYNC_EVERY` if you want a faster cadence, but expect the backend to return `SYNC_ALREADY_IN_PROGRESS` when overlapping requests occur.

## Trend & Reporting Assets

Every CI wrapper now calls `backend/test/performance/processK6Summary.js` after a successful run. The processor sweeps the `k6/outputs/` directory, aggregates the latest summaries, and emits:

- `trend-summary.json` – machine readable snapshot grouped by scenario (success percentage, p95/avg latency, iteration counts, threshold breaches).
- `trend-summary.md` – quick markdown table suitable for PR comments, ops updates, or changelog entries.

Because `k6/outputs/` is git-ignored, the trend reports stay local in CI artifacts. If you want to regenerate them locally (for instance to compare two branches), run:

```
node backend/test/performance/processK6Summary.js
```

Run the command after one or more of the `perf:k6:*:ci` scripts—each new summary file is timestamped in its name, and the processor sorts by the file’s modification time. To compare runs across commits or releases, capture the Markdown table as part of your CI artifact (or export it to your notes) and diff the success %, p95 latency, and iteration counts between builds.

