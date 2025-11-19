---
title: Project Summary & Diagrams
description: Consolidated architecture summary, system context, and schema highlights for the Solar Panel Production Tracking platform.
---

# Solar Panel Production Tracking & Prototyping Summary

## 1. System Overview

- **Objective**: Track dual-line solar panel manufacturing (Line 1: 36/40/60/72-cell, Line 2: 144-cell) from barcode intake through inspection, palletization, and export.
- **Form Factor**: Tablet-friendly Progressive Web App (PWA) with offline-first workflows and background sync.
- **Core Pillars**:
  - Manufacturing-optimized Express backend with domain services (workflow engines, pallets, rework, printer, analytics).
  - React/Vite frontend delivering touch-first dashboards, barcode scanning, and live telemetry via SSE/WebSocket.
  - PostgreSQL authoritative data store augmented by SQLite offline cache and Redis-backed queues.
  - Hardened security posture (Helmet/CORS/rate limiting, security events ledger, audit trails, adaptive threat mitigation).

## 2. Architecture Diagram

```mermaid
flowchart TD
  subgraph Client["Client Devices"]
    PWA[React 18 PWA<br/>Tailwind UI<br/>Workbox SW]
    Scanner[Barcode Scanners<br/>USB / Bluetooth]
  end

  subgraph Edge["Edge / Gateway"]
    Nginx[Nginx Reverse Proxy<br/>TLS Termination<br/>/socket.io proxy]
  end

  subgraph Backend["Express Manufacturing API"]
    subgraph Middleware["Security & Observability"]
      Security[Helmet • CORS • Rate Limits<br/>Adaptive Threat Mitigation]
      Logging[Request/Activity Logging<br/>Performance Metrics]
    end

    subgraph Routes["REST & Streaming Surface"]
      Auth[/api/v1/auth]
      Stations[/api/v1/stations]
      Panels[/api/v1/panels]
      Inspections[/api/v1/inspections]
      Pallets[/api/v1/pallets]
      Rework[/api/v1/rework]
      Analytics[/api/v1/analytics]
      SecurityEvents[/api/v1/security-events]
      Offline[/api/v1/offline|sync|usb-export]
    end

    subgraph Services["Domain Services & Engines"]
      Workflow[Workflow Routing · Criteria Validation]
      PanelEngine[Panel Workflow Engine]
      PalletOps[Pallet Generation · Sheet Builder · Printer]
      OfflineOps[Offline Storage · Sync Engine · USB Export]
      Monitoring[Performance Monitoring · Activity Tracker]
    end
  end

  subgraph Data["Data & Persistence"]
    Postgres[(PostgreSQL 15<br/>Manufacturing Orders · Panels · Stations · Pallets · Audit · Security Events)]
    OfflineDB[(SQLite Offline Store<br/>Panels · Inspections · Station3 Ops · Sync Queue)]
    Redis[(Redis Queues<br/>Sync Jobs · Socket Channels)]
    Files[(USB/CSV Exports<br/>Label Templates · Scheduled Batches)]
  end

  Client -->|HTTPS + JWT| Nginx --> Security
  Security --> Logging --> Routes --> Services
  Routes -->|SQL| Postgres
  Services -->|Replication/Sync| OfflineDB
  Services -->|Pub/Sub| Redis
  Services -->|Batch Export/Import| Files
  OfflineDB -->|IndexedDB Sync via Dexie| PWA
  Redis -->|SSE/WebSocket Feeds| PWA
```

## 3. Backend Highlights

- **Entry Point**: `backend/server.js` bootstraps configuration validation, Postgres pool (`databaseManager`), middleware stack, and core services prior to route mounting.
  ```147:266:backend/server.js
  await performanceMonitoringService.initialize();
  console.log('✅ Performance monitoring service initialized');
  ```
- **Domain Services** (select):
  - `stationCriteriaConfig`, `workflowRoutingService`, `panelWorkflowEngine` orchestrate station logic and enforcement.
  - `palletGenerationService`, `palletSheetService`, `printerService` finalize packaging workflow and label persistence.
  - `offlineStorageService`, `offlineOperationsService`, `syncEngineService` handle station downtime resilience.
  - `performanceMonitoringService`, `loggerMiddleware` capture KPIs, emit alerts, and feed `/status` telemetry.
- **API Surface**: `routes/index.js` consolidates versioned REST modules (auth, barcode, stations, panels, inspections, pallets, rework, analytics, security, compliance, offline sync, import/export, performance monitoring).
  ```1:272:backend/routes/index.js
  router.use('/api/v1/stations', stationsRoutes);
  router.use('/api/v1/panels', panelsRoutes);
  router.use('/api/v1/rework', reworkRoutes);
  router.use('/api/v1', barcodeManagementRoutes);
  ```
- **Security & Ops**:
  - Helmet, CORS preflight handler, manufacturing rate limiting, adaptive threat mitigation.
  - Structured success/error envelopes (`responseMiddleware`), request timing, manufacturing metadata injection.
  - Health endpoints (`/health`, `/status`, `/ready`) aggregate Postgres pool stats and manufacturing config.

## 4. Frontend PWA

- **Stack**: React 18 + TypeScript, Vite build, Tailwind CSS, Headless UI, Heroicons, Workbox-powered service worker.
- **Features**:
  - Dashboard (`src/pages/Dashboard.tsx`) with collapsible production widgets, station status, and quick actions.
  - Barcode scanning entrypoint, inspection views, settings, and security dashboard (SSE indicator states).
  - Offline-first architecture: Dexie.js IndexedDB integration (coming online with backend sync endpoints).
- **UX**: Large touch targets, high contrast for industrial lighting, gesture-friendly navigation, progressive enhancement for tablets/desktops.

## 5. Data Architecture

### 5.1 PostgreSQL (Authoritative Store)

| Table | Purpose | Notes |
| --- | --- | --- |
| `manufacturing_orders` | MO lifecycle (`mo_number`, `panel_type`, `quantity`, `status`, creator). | Indexed on `mo_number`, `status`; triggers for auto stats. |
| `panels` | Panel ledger with station state (`serial_number`, `mo_id`, `line_number`, `current_station`, `status`). | Supports CRSYYFBPP##### barcode. |
| `station_results`, `criteria_results` | Per-station outcome logging plus criterion enforcement and JSONB measurement payloads. | Tie to `users` operators and `station_criteria`. |
| `station_criteria`, `station_performance` | Configurable pass/fail checklists and performance metrics per station/line. | Managed via services. |
| `pallets`, `pallet_panels`, `label_templates`, `printer_jobs` | Packaging flow from pallet creation to label printing persistency. | Pallet status triggers handle completion rules. |
| `rework_actions`, `rework_sessions`, `rework_defects` | Rework loop tracking with root-cause, corrective steps, and session state. | Enforces re-entry gating. |
| `security_events`, `audit_log`, `user_sessions`, `encryption_keys` | Security posture: 7-year retention, GIN indexes on JSONB metadata, session rotation, key escrow. | Views/functions for analytics & cleanup. |
| `performance_monitoring_*` | KPI snapshots, station throughput metrics, alerts. | Feeds dashboards and alerts. |

> Full DDL lives in `database/migrations/*.sql`; consolidated reference: `DATABASE_SCHEMA.md`.

### 5.2 Offline SQLite Mirror (`backend/services/offlineStorageService.js`)

- Mirrors key tables (`panels`, `inspections`, `manufacturing_orders`, `station3_operations`) for station-specific caching.
- Maintains `sync_queue` with retry counters, priorities, and timestamps for eventual consistency.
- Periodic vacuum and cleanup tasks ensure storage health.
  ```70:154:backend/services/offlineStorageService.js
  CREATE TABLE IF NOT EXISTS sync_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    operation_type TEXT NOT NULL,
    table_name TEXT NOT NULL,
    record_id INTEGER,
    record_data TEXT,
    priority TEXT DEFAULT 'medium',
    retry_count INTEGER DEFAULT 0
  );
  ```

### 5.3 Redis + Filesystem

- **Redis**: Publishes sync jobs, performance monitoring feeds, and Socket.io/SSE channels for live dashboards.
- **Filesystem**: USB export/import workflows, scheduled CSV batches, label template repository (`database/exports`, `backend/services/usbExportService`).

## 6. Integration & Communication Patterns

- **Auth Flow**: JWT-based login, role enforcement (System Admin, Production Manager, Inspectors, Operators). Station association tracked in sessions.
- **Barcode Lifecycle**: Validation via `/api/v1/barcode`, workflow routing to station services, status updates persisted and pushed to clients.
- **Offline Sync**: Tablets buffer operations in IndexedDB/SQLite, queue operations (`sync_queue`), background worker replays to Express API once connectivity restored.
- **Monitoring**: `/status` surfaces uptime, memory, DB pool stats; performance service emits metrics for dashboards; security events viewable via `/api/v1/security-events`.
- **Exports**: USB job scheduler aggregates manufacturing data snapshots, label templates, compliance artifacts for offline transfer.

## 7. Prototyping Readiness Checklist

- ✅ Auto migration/setup (`database/scripts/auto-setup.js`) primes Postgres schema.
- ✅ Route scaffolding and services present for all manufacturing workflows (stations 1–4, rework, palletization).
- ✅ Offline services initialized at server start for station failover.
- ⚠️ **Next Steps**:
  - Wire frontend data fetching to live endpoints and ensure API base URLs via `.env`.
  - Configure Redis/socket transport in production env.
  - Execute dry-run migrations and smoke tests against staging Postgres.
  - Validate printer hardware integration and label template rendering.
  - Run E2E pass (Playwright/Playwright config) plus manual barcode + palletization rehearsal before floor deployment.

---

*Document generated for rapid onboarding, architectural review, and prototype readiness.* 





