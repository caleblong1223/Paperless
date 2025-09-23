# Troubleshooting Playbook

## Offline / Sync
- Sync not starting after going online:
  - Click Force Sync on `/manual-sync`.
  - Ensure Service Worker active (PWA test). Reload page.
- Repeated failures in Sync Queue:
  - Check last error message; export backup and escalate with timestamp.
- Conflicts keep returning:
  - Resolve on server side; verify timestamps/sources. Export backup for support.

## IndexedDB / Backup
- Import fails:
  - Ensure `.json` file and valid structure; try smaller file.
- Large queues sluggish UI:
  - Let background sync drain; avoid opening multiple heavy tabs.

## Service Worker / PWA
- SW not registering in dev:
  - Vite dev uses plugin in generateSW mode; ensure served over http(s) and correct scope.
- Cache stale:
  - Hard reload or unregister SW from browser devtools.

## Vite Dev Server
- Port conflict (5173):
  - Kill process on 5173 and restart: `lsof -ti:5173 | xargs -r kill -9`.
- JSX/exports errors:
  - Ensure `frontend/vite.config.ts` has React plugin and esbuild loader for `.js` JSX.
  - Ensure UI components export named members used by imports (`Card`, `LoadingSpinner`, `StatusIndicator`).

## Backend Noise / Dev Mode
- Compliance/DB alerts noisy:
  - Run with `SUPPRESS_NOISY_LOGS=true npm run backend`.
- DB auth failures in dev:
  - Expected if no DB creds; backend continues in dev mode.

## Playwright E2E
- Navigation fails when offline:
  - Navigate while online first, then toggle offline.
- `/manual-sync` requires auth:
  - Use root `/` for public mount in tests or seed `localStorage` tokens in `addInitScript`.
- Flaky network events:
  - Dispatch `window.dispatchEvent(new Event('online'))` and explicitly call the sync endpoint.

## Encryption / Crypto
- Tests fail with Web Crypto in Node:
  - Encryption init is skipped in test/E2E contexts via env guards.

## Quick Commands
- Single E2E run (Chromium):
  - `npx playwright test frontend/tests/e2e/offline-online.spec.ts --project=chromium`
- Start frontend:
  - `cd frontend && npx vite`
- Start backend (quiet):
  - `SUPPRESS_NOISY_LOGS=true npm run backend`
