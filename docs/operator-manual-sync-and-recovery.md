# Manual Sync & Recovery – Operator Guide

## Who this is for
Operators on the shop floor who need to manage offline data and ensure it syncs to the server when connectivity returns.

## Where to find it
- App route: `/manual-sync` (requires `SYSTEM_ADMIN` by default; supervisors may have access depending on roles)
- Visible in the left navigation as “Manual Sync” when authorized.

## Key Panels
- Sync Queue
  - Shows pending, processing, failed, and completed operations.
  - Use “Refresh” to reload current queue; use “Force Sync” to immediately attempt sending pending items.
- Export Backup
  - Downloads a backup of local offline data (IndexedDB) to a `.json` file.
- Import Backup
  - Restores previously exported data. Use when replacing a device or recovering after a browser reset.
- Conflicts
  - Displays detected conflicts (e.g., record changed locally and on server). Follow guidance in the UI to resolve or escalate.

## Typical Scenarios
- You worked offline for a while and are back online
  1) Open Manual Sync
  2) Press “Force Sync”
  3) Confirm processing completes without errors; review Conflicts
- Moving to a new device
  1) On the old device: Export Backup and save the file
  2) On the new device: Import Backup
  3) Open Manual Sync and Force Sync
- Investigating failures
  - Check the “failed” status in the Sync Queue
  - Retry with Force Sync
  - If failures persist, Export Backup and contact support with the backup file timestamp

## Best Practices
- Force Sync after long offline periods or before shift handoff
- Export Backup at the end of each shift when operating in unstable networks
- Keep browser open until Force Sync finishes

## Safety Notes
- Import Backup merges records; it will not delete existing items
- Do not import backups older than the current device state unless directed by an admin

## Troubleshooting Quick Hits
- Sync doesn’t start after coming online: press “Force Sync”, or refresh the page
- Import button not responding: ensure the file is `.json` and under the site’s file size limits
- Conflicts keep reappearing: capture a backup and escalate to an admin for server-side resolution
