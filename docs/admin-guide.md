# Admin Guide – Setup, Roles, Maintenance

## Overview
This guide is for system administrators responsible for setup, configuration, roles, maintenance, and recovery.

## Setup
- Environment:
  - Create `.env` at project root (copy from `env.example`).
  - DB optional in dev: backend runs without DB (logs will indicate dev mode).
  - Redis required for certain features; dev uses mock/test paths.
- Install:
  - npm ci
  - npx playwright install --with-deps
- Run:
  - Backend: `npm run backend` (set `SUPPRESS_NOISY_LOGS=true` to quiet dev)
  - Frontend (Vite): `cd frontend && npx vite`

## Roles & Access
- Default roles include `SYSTEM_ADMIN`, `PRODUCTION_SUPERVISOR`, `QC_MANAGER`, `STATION_INSPECTOR`.
- Route protection uses `ProtectedRoute` and backend `requireRole` middleware.
- Manual Sync route `/manual-sync` requires `SYSTEM_ADMIN` by default (adjust as policy allows).

## Offline & Sync
- Offline database (IndexedDB via Dexie) stores: inspections, syncQueue, conflicts, auditLogs, userSessions, storageMetrics.
- Background sync batches operations with exponential backoff and network-aware concurrency.
- Manual Sync page provides Export/Import and Force Sync.

## Maintenance Tasks
- Rotate logs in `backend/logs/` and root `logs/` as needed.
- Monitor `offline-storage/` sizes if used in desktop builds.
- Review conflicts via UI and server logs.
- Use `SUPPRESS_NOISY_LOGS=true` in dev/test to disable noisy schedulers.

## Backups & Recovery
- Operator export produces `.json` backup of offline data.
- For device replacement: Import backup, then Force Sync.
- Keep at least 2 recent backups per station device.

## Security Notes
- Web Crypto used in browser; tests skip encryption init via env guards.
- Ensure HTTPS in production to satisfy Service Worker and crypto requirements.
- Review CORS/CSRF settings if exposing APIs beyond internal network.

## E2E & Testing
- Unit/integration: Jest + RTL.
- E2E: Playwright against Vite dev server.
- Offline→Online spec navigates to `/`, toggles offline/online, asserts sync call (stub).
- To run single spec: `npx playwright test frontend/tests/e2e/offline-online.spec.ts --project=chromium`.

## Configuration Flags
- `SUPPRESS_NOISY_LOGS=true`: disables compliance/scheduler noise in dev/test.
- Vite port: 5173 (change in `frontend/vite.config.ts`).

## Observability
- Structured logs in `backend/logs`. Performance routes available; auth/DB may be required in non-dev.

## Change Control
- Commit with summaries tied to tasks. Keep docs updated when changing routes/roles.
