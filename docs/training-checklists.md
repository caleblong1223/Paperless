# Training Checklists

## Operators (Stations)
- Log in with assigned role
- Confirm offline indicator shows status
- Complete one inspection offline
- View item in Sync Queue
- Export backup file
- Import backup (sample)
- Force Sync and confirm completion
- Identify and report a conflict scenario

## Supervisors / QC
- Access Manual Sync (if permitted)
- Review Conflicts panel
- Perform Force Sync after shift
- Verify performance dashboard loads

## Administrators
- Start backend with quiet logs (`SUPPRESS_NOISY_LOGS=true`)
- Start frontend (Vite) and verify PWA registration
- Adjust role access for `/manual-sync` if policy changes
- Run unit tests and Playwright E2E (Chromium at minimum)
- Verify backup/restore across devices
- Review logs and rotate as needed

## Safety & Best Practices
- Always export backup at end of shift in unstable networks
- Keep two recent backups per device
- Do not import stale backups without admin approval
- Ensure HTTPS in production for SW/crypto
