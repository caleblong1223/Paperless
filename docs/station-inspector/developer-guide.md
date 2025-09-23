# Station Inspector UI - Developer Guide

## Overview
- React + TypeScript components for station UIs (Stations 1–4)
- Key modules: StationWorkflow, BarcodeScanIntegration, OfflineStatusBar, StationHelpPanel
- Hooks: useStationStatus, useOfflineStorage, useBackgroundSync, useAnalytics
- Services: stationWorkflowService, barcodeScanningService, analyticsService

## Architecture
- Feature folders under `frontend/src/components/stations/` and core UI under `frontend/src/components/`
- Theming via `StationThemeContext` and high-contrast via `HighContrastContext`
- Analytics batching and offline queue via `analyticsService`

## Key Flows
- Scan → Inspect → Complete (handled by `StationWorkflow` and services)
- Offline-first: queue operations and show sync status (`OfflineStatusBar`)

## Testing
- Unit/Integration: Jest + RTL under `frontend/src/components/__tests__/`
- E2E: Playwright under `frontend/tests/e2e/`
- Accessibility: jest-axe basic checks

## Commands
- Unit/Integration: `npm run test`
- E2E: `npx playwright test` (server required)

## Extending
- Add new station-specific guidance in `StationHelpPanel`
- Add analytics events via `useAnalytics().track(type, props)`
