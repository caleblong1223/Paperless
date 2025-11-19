---
title: Data Flow Overview
description: End-to-end data movement through scanning, processing, storage, and analytics pipelines.
---

# Data Flow Overview

```mermaid
sequenceDiagram
  participant OperatorTablet as Operator Tablet (PWA)
  participant ServiceWorker as Service Worker / Dexie
  participant API as Express API Gateway
  participant WorkflowSvc as Workflow Services
  participant Postgres as PostgreSQL
  participant Redis as Redis Queues
  participant OfflineDB as SQLite Offline Store
  participant USB as USB Export Device

  OperatorTablet->>API: POST /api/v1/barcode/scan (panel barcode)
  API->>WorkflowSvc: validate barcode · determine station route
  WorkflowSvc-->>Postgres: SELECT/INSERT panels, manufacturing_orders
  WorkflowSvc-->>Redis: Publish station status update
  Redis-->>OperatorTablet: SSE/WebSocket push (live dashboard)

  OperatorTablet->>ServiceWorker: Save inspection draft (offline scenario)
  ServiceWorker->>OfflineDB: INSERT inspections · station3_operations
  ServiceWorker-->>API: Queue sync job when online (/api/v1/sync)
  API->>WorkflowSvc: Process queued inspection and criteria results
  WorkflowSvc-->>Postgres: UPDATE panel status · INSERT station_results

  OperatorTablet->>API: PATCH /api/v1/pallets/:id/add-panel
  API->>WorkflowSvc: Validate pallet rules
  WorkflowSvc-->>Postgres: UPDATE pallets · INSERT pallet_panels
  WorkflowSvc-->>Redis: Publish pallet update (analytics)

  API->>WorkflowSvc: GET /api/v1/security-events (dashboard)
  WorkflowSvc-->>Postgres: SELECT security_events with filters
  WorkflowSvc-->>OperatorTablet: JSON payload (paginated results)

  API->>WorkflowSvc: POST /api/v1/usb-export/generate
  WorkflowSvc-->>Postgres: Aggregate data snapshot
  WorkflowSvc-->>USB: Write JSON/CSV export bundle
  WorkflowSvc-->>Redis: Emit audit event
```

## Key Paths

- **Real-Time Loop**: Barcode/inspection updates flow through Workflow Services → PostgreSQL → Redis → SSE/WebSocket for live station dashboards.
- **Offline Loop**: Service worker caches panel/inspection operations in IndexedDB/SQLite, replayed via `/api/v1/sync` when connectivity returns.
- **Compliance Loop**: Security events, audit logs, and USB exports provide tamper-evident records for regulatory needs.





