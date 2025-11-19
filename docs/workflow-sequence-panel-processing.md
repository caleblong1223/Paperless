---
title: Panel Processing Sequence
description: Detailed sequence for barcode scan through station completion.
---

# Panel Processing Sequence

```mermaid
sequenceDiagram
  autonumber
  participant Operator as Station Operator (Tablet)
  participant PWA as PWA Frontend
  participant API as Express API
  participant StationSvc as Station Workflow Service
  participant CriteriaSvc as Criteria Validation Service
  participant PanelSvc as Panel Workflow Engine
  participant Postgres as PostgreSQL
  participant Redis as Redis / SSE

  Operator->>PWA: Scan barcode (CRSYYFBPP#####)
  PWA->>API: POST /api/v1/barcode/scan\n(serialNumber, stationId, operatorId)
  API->>StationSvc: validateStationAssignment()
  StationSvc->>CriteriaSvc: loadActiveCriteria(stationId)
  CriteriaSvc-->>StationSvc: criteriaList
  StationSvc->>PanelSvc: ensurePanelExists(serialNumber)
  PanelSvc->>Postgres: UPSERT panels\n(status: in_progress, station=current)
  PanelSvc-->>StationSvc: panelContext
  StationSvc-->>API: workflowState\n(steps, required actions)
  API-->>PWA: 200 OK\n({workflowState, criteria})

  Operator->>PWA: Record inspection step results
  PWA->>API: POST /api/v1/inspections\n(panelId, stationId, criteriaResults)
  API->>CriteriaSvc: validateResults(criteriaResults)
  CriteriaSvc-->>API: validationOutcome
  API->>PanelSvc: applyInspectionOutcome(panelId, outcome)
  PanelSvc->>Postgres: INSERT station_results\nINSERT criteria_results
  PanelSvc->>Postgres: UPDATE panels\n(current_station / status)
  PanelSvc->>Redis: publishStationUpdate(panelId, status)
  Redis-->>PWA: SSE/WebSocket update\n(status badge, dashboard metrics)
  API-->>PWA: 201 Created\n({panelStatus, nextStation})
```





