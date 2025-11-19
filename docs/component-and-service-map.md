---
title: Component & Service Map
description: High-level component relationships across frontend, backend, and shared infrastructure.
---

# Component & Service Map

```mermaid
graph TD
  subgraph Frontend["React PWA"]
    Layout[Layout Shell<br/>Navigation · Offline Banner]
    Dashboard[Dashboard Widgets<br/>Production KPIs]
    PanelScan[Panel Scan View<br/>Barcode Entry · Validation]
    Inspections[Inspection Screens<br/>Criteria Checklist]
    Settings[Settings & Admin Tools]
    ServicesWorker[Service Worker<br/>Workbox Strategies]
    IndexedDB[IndexedDB (Dexie)<br/>Offline Cache]
  end

  subgraph Backend["Express API"]
    AuthCtrl[Auth Controller<br/>JWT · Sessions]
    StationCtrl[Station Controller<br/>Workflow State]
    PanelCtrl[Panel Controller<br/>Lifecycle Ops]
    InspectionCtrl[Inspection Controller<br/>Criteria Results]
    PalletCtrl[Pallet Controller<br/>Assignments · Sheets]
    ReworkCtrl[Rework Controller<br/>Loop Management]
    AnalyticsCtrl[Analytics Controller<br/>KPIs]
    SecurityCtrl[Security Events Controller]

    WorkflowSvc[Workflow Routing Service]
    CriteriaSvc[Station Criteria Config/Validation]
    PanelSvc[Panel Workflow Engine]
    PalletSvc[Pallet Generation · Printer]
    OfflineSvc[Offline Storage · Sync Engine]
    ExportSvc[USB Export Scheduler]
    MonitoringSvc[Performance Monitoring Service]
    LoggingSvc[Manufacturing Logger · Activity Tracker]
  end

  subgraph Shared["Shared Infrastructure"]
    Postgres[(PostgreSQL<br/>Primary Data Store)]
    SQLite[(SQLite Offline Store<br/>Station Caching)]
    Redis[(Redis Queues / Pub-Sub)]
    Files[(File System / USB Export Bucket)]
  end

  Layout --> Dashboard
  Layout --> PanelScan
  Layout --> Inspections
  Layout --> Settings
  Layout --> ServicesWorker
  Dashboard -->|REST| StationCtrl
  PanelScan -->|REST| PanelCtrl
  Inspections -->|REST| InspectionCtrl
  Settings -->|REST| AuthCtrl
  ServicesWorker --> IndexedDB
  IndexedDB -->|Sync Jobs| OfflineSvc

  AuthCtrl --> WorkflowSvc
  StationCtrl --> WorkflowSvc
  StationCtrl --> CriteriaSvc
  PanelCtrl --> PanelSvc
  InspectionCtrl --> CriteriaSvc
  PalletCtrl --> PalletSvc
  ReworkCtrl --> WorkflowSvc
  AnalyticsCtrl --> MonitoringSvc
  SecurityCtrl --> LoggingSvc

  WorkflowSvc --> Postgres
  CriteriaSvc --> Postgres
  PanelSvc --> Postgres
  PalletSvc --> Postgres
  OfflineSvc --> SQLite
  OfflineSvc --> Redis
  ExportSvc --> Files
  MonitoringSvc --> Redis
  LoggingSvc --> Redis

  Redis -->|SSE / WebSocket Feeds| Layout
  Files -->|USB Transfer| External
```

## Notes

- Controllers focus on transport logic; domain services encapsulate manufacturing workflows and trigger orchestration.
- Redis channels support live telemetry, security dashboards, and offline resync queues.
- File exports capture compliance artifacts, printable labels, and data snapshots for air-gapped operations.





