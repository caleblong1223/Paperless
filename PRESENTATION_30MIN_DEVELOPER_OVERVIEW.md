# Solar Panel Production Tracking — 30-Min Developer Overview

**Audience:** Developers  
**Duration:** ~30 minutes  
**Goal:** App knowledge, not deep implementation detail.

---

## 1. Functional Stuff (~8 min)

### What It Is
- **Digital MRP** for solar panel manufacturing: replaces paper-based tracking with a full-stack app.
- **Dual-line production:** Line 1 (36/40/60/72) and Line 2 (144/450W), 4 stations per line.
- **End-to-end flow:** Barcode → scan at stations → Pass/Fail inspection → pallet → MO completion.

### Core User Flows
- **Station inspectors:** Pick station + line → scan barcode → one-touch Pass or criteria-based Fail → notes for F/B → optional electrical entry at Station 4.
- **Line selection:** Line 1 / Line 2 switch per station; persisted (e.g. localStorage) and reflected in scans, inspections, and audit logs.
- **Admin:** MO creation and monitoring, pallet config (e.g. 25/26 panels), station assignments, F/B reporting, manual pallet sheets, user/role management.
- **Offline:** Queue inspections when offline; sync when back online so no data loss at the line.

### Key Business Rules
- **Barcode:** CRSYYFBPP##### (Crossroads, year, frame, backsheet, panel type, sequence).
- **Line assignment:** Auto from barcode (e.g. 144 → Line 2).
- **Workflow:** Must pass Station N before Station N+1; rework re-enters at failure station.
- **Pallets:** Prompt at N panels (configurable); pallet sheet = serials, electrical params, timestamps.
- **Quality:** Failed/cosmetic panels require notes; F/B list per MO.

### Feature Highlights (for demos)
- Station workflow UI with queue status and line toggle.
- Barcode scan → panel context → inspection submit.
- Pallet management: create, add panels, close, print sheet.
- Admin: MOs, users, audit logs, inspection list (with line), barcode history.
- Offline: queue, sync indicator, retry.

---

## 2. Technical Details / Decisions / Choices (~8 min)

### Stack (actual in repo)
- **Frontend:** React, TypeScript, Vite, Tailwind; PWA with service workers; IndexedDB for offline.
- **Backend:** Node.js, Express (with Fastify pieces in stack docs), PostgreSQL, optional Redis (graceful degradation).
- **Auth:** JWT, bcrypt, RBAC (e.g. Admin, Station Inspector).
- **Real-time:** WebSockets / Socket.io for station updates where used.
- **Deploy:** Ubuntu VPS, Nginx (reverse proxy + static), PM2, Certbot for SSL.

### Architecture Snapshot
- **API:** REST, versioned (e.g. `/api/v1/`); 50+ endpoints (stations, inspections, panels, pallets, MOs, users, audit, etc.).
- **DB:** PostgreSQL with many migrations (80+), enums for statuses, triggers for panel status, MO stats, pallet stats, audit logging.
- **Constraints:** Workflow progression (PENDING → IN_PROGRESS → COMPLETED/ON_PALLET/FAILED/REWORK), station sequence, failed-panel notes, barcode format.
- **Offline:** Queued inspections in IndexedDB; sync to server when online; line selection and station context preserved.

### Notable Technical Choices
- **PostgreSQL over NoSQL:** Strong consistency, constraints, and audit trail for manufacturing.
- **JWT + RBAC:** Stateless auth; roles drive UI and API access.
- **Dual-line in DB:** Stations table has line (LINE_1/LINE_2); panels have line_assignment; inspections/audit store inspector_line_selection.
- **Migration-driven schema:** All schema changes via migrations; constraint fixes (e.g. workflow, failed-panel notes) in migrations.
- **PWA + offline-first at stations:** Works in poor connectivity; sync when possible.
- **Env and security:** Secrets in env; no secrets in frontend bundle; safe access to env in browser (e.g. globalThis / import.meta.env).

### Codebase at a Glance
- **Backend:** `backend/` — routes, services, controllers, middleware, scripts.
- **Frontend:** `frontend/src/` — pages, components, services, hooks.
- **Database:** `database/migrations/`, `database/scripts/` — migrations and utilities.
- **Config:** `.env`, `ecosystem.config.cjs` (PM2), Nginx snippets in repo / deployment guide.

---

## 3. Vibe Coding / Approach / Experience (~7 min)

### Style
- **Incremental and iterative:** One feature at a time (e.g. line selection, then persistence, then backend, then admin display).
- **Fix as you go:** Constraint violations, migration errors, and deployment issues fixed in place (e.g. workflow constraint, column names like `inspection_completed_at`).
- **Pragmatic naming:** Real table/column names (e.g. `overall_result`, `inspector_line_selection`) used in migrations and code.
- **Docs as you build:** README, DEPLOYMENT_GUIDE, constraint docs, and inline comments reflect current behavior.

### What Worked Well
- **Clear user stories:** “Inspector selects Line 2, scans, submits → we want it to show Line 2 everywhere” drove the line-selection feature end-to-end.
- **Reproducible errors:** Sharing exact error messages (e.g. constraint name, column name) made fixes fast.
- **Layered fixes:** DB trigger (e.g. quality_notes for FAILED) → API (line in body) → frontend (line in UI and requests) so the whole stack stays consistent.
- **Deployment checklist:** Step-by-step (DB user, migrations, PM2, Nginx, SSL, permissions) reduced “works on my machine” issues.

### Pain Points (brief)
- **Schema drift:** Old migrations vs current schema (e.g. `completed_at` vs `inspection_completed_at`); fix by aligning code and migrations to actual schema.
- **Constraint vs existing data:** New constraints failing on existing rows; handled by data-fix steps in migrations before adding/altering constraints.
- **Env and build:** `process.env` in frontend and ESM vs CJS (e.g. ecosystem.config.cjs) — solved with env access safe for browser and correct file extension.

---

## 4. Overall Dev Process with AI (~7 min)

### How AI Was Used
- **Feature implementation:** From “we need line 1/line 2 selection” to DB, API, and UI changes with persistence and audit.
- **Bug fixing:** “Migration fails with constraint X” or “this column doesn’t exist” → trace to schema, fix migration or code.
- **Deployment:** “Step-by-step from scratch on Ubuntu” → guide plus concrete commands (DB, Nginx, PM2, SSL, permissions).
- **Refactors and consistency:** Renames, shared types (e.g. LineType), and making sure frontend and backend stay in sync.

### Workflow (high level)
- **Task-oriented:** Describe the outcome (e.g. “line selection everywhere”) and let the AI propose DB + API + UI changes.
- **Context by reference:** Point at files, error snippets, or terminal output so fixes are precise.
- **Iterate on errors:** Paste migration or runtime errors → get corrected SQL or code; repeat until green.
- **Review and own:** Human reviews diffs, runs migrations and tests, and deploys; AI doesn’t push or run production.

### Best Practices That Emerged
- **One concern per change:** One migration for one constraint or one feature slice (e.g. line selection) so rollback and review are clear.
- **Verify in real stack:** Run migrations against a real DB; run app and hit APIs; test offline and sync.
- **Document decisions:** Deployment steps, constraint rules, and “why we use X” in markdown so the next dev (or AI) can follow.
- **Cursor rules / taskmaster:** Use project rules and task lists so AI keeps style and scope (e.g. Taskmaster for task breakdown and status).

### Takeaways for the Group
- AI accelerates implementation and fixes but you still need clear requirements and real-world testing.
- Good error messages and exact file/line context make AI fixes much faster.
- Migrations and constraints are a team contract: keep them consistent and document data-fix steps when changing rules.
- A short, structured overview (like this doc) helps onboard devs and aligns demos and discussions.

---

## Quick Reference for Demos

| Topic              | Where to look / show                          |
|--------------------|-----------------------------------------------|
| Station workflow   | Station picker → scan → Pass/Fail → line toggle |
| Line selection     | Line 1/Line 2 switch; inspect DB/audit for line |
| Admin              | MO list, pallets, inspection list, barcode log  |
| Offline            | Disconnect network → scan/inspect → reconnect → sync |
| Tech stack         | `package.json`, `database/migrations/`, README, TECH_STACK |
| Deploy             | DEPLOYMENT_GUIDE.md, ecosystem.config.cjs, Nginx |

---

*Use this as a talking script or slide outline; adjust depth per section to fit the room and questions.*
