---
description: Production server notes (Hostinger VPS) for Crossroads Solar Panel Production Tracking
---

## Purpose

Single place to store “what server is this?”, paths, and the commands needed to deploy/restart/debug.

## Server / Hosting

- **Provider**: Hostinger
- **Type**: Ubuntu VPS
- **Public hostname**: `srv1235730.hstgr.cloud`
- **Server IP**: `72.62.167.184`

## Users / Processes

- **PM2 user**: `solarapp`
- **PM2 app name**: `solar-panel-backend`
- **Backend script**: `/home/solarapp/solar-panel-production-tracking/backend/server.js`
- **Backend port**: `3000`
- **PM2 status** (run as solarapp):

```bash
sudo -iu solarapp pm2 status
sudo -iu solarapp pm2 logs solar-panel-backend --lines 200
```

## Database (Postgres)

- **DB host**: `localhost`
- **DB port**: `5432`
- **DB name**: `solar_panel_tracking`
- **DB user**: `solarapp_user`
- **Notes**:
  - Production issues were caused by missing tables/migrations (customers/session/security tables).
  - Also fixed login crash caused by `users.locked_until` missing and missing `audit_log` table.

## Frontend (PWA) build output

- **Served directory**: `/home/solarapp/solar-panel-production-tracking/frontend/dist`

### Deployment (no git on server)

- Build on Mac:

```bash
cd "/Users/caleblong/Documents/Crossroads Solar/solar-panel-production-tracking-C-Development/frontend"
npm install
npm run build
```

- Upload via SFTP (Cyberduck) to:
  - `/home/solarapp/solar-panel-production-tracking/frontend/dist`
  - Prefer “clean replace” (rename old `dist` → `dist_backup_YYYY-MM-DD_HHMM`, then upload fresh `dist`).

## Nginx

- Nginx **must** be able to traverse `/home/solarapp/...`.
  - Fix used: `sudo chmod 755 /home/solarapp`
- After changing files/config:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

- Quick checks:

```bash
curl -I https://srv1235730.hstgr.cloud/
curl -I https://srv1235730.hstgr.cloud/clear-sw.html
curl -I https://srv1235730.hstgr.cloud/sw.js
```

## PWA / Service Worker “stuck on old build” fix

- Open and click the button:
  - `https://srv1235730.hstgr.cloud/clear-sw.html`
- Then hard refresh: Cmd+Shift+R.

## Mixed content (HTTPS page calling HTTP API) fix

If the admin login console shows calls like:
- `http://10.20.10.129:3000/api/v1/auth/login`

Browsers will block it (mixed content). Fix is:
- **Production frontend must not use an HTTP `VITE_API_URL`** when served over HTTPS.
- Current code uses a “safe” base URL helper that falls back to same-origin `/api/...` if page is HTTPS and `VITE_API_URL` starts with `http://`.

## Common commands (copy/paste)

### Restart backend

```bash
sudo -iu solarapp pm2 restart solar-panel-backend --update-env
sudo -iu solarapp pm2 logs solar-panel-backend --lines 120
```

### Flush logs (to distinguish new vs old errors)

```bash
sudo -iu solarapp pm2 flush
```

### Health check (behind HTTPS enforcement)

```bash
curl -i -H "X-Forwarded-Proto: https" http://127.0.0.1:3000/api/v1/health
```

