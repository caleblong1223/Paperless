---
title: Rework Loop Sequence
description: Sequence chart for failed inspection routing through rework resolution.
---

# Rework Loop Sequence

```mermaid
sequenceDiagram
  autonumber
  participant Inspector as Station Inspector
  participant PWA as PWA Frontend
  participant API as Express API
  participant PanelSvc as Panel Workflow Engine
  participant ReworkSvc as Rework Flow Service
  participant AuditSvc as Audit Logging Service
  participant Postgres as PostgreSQL
  participant Redis as Redis / Alerts

  Inspector->>PWA: Submit inspection (FAIL + defect codes)
  PWA->>API: POST /api/v1/inspections\n(result: FAIL, defectDetails)
  API->>PanelSvc: recordInspectionFail(panelId, defectDetails)
  PanelSvc->>Postgres: INSERT station_results\nINSERT criteria_results
  PanelSvc->>Postgres: UPDATE panels SET status='failed', rework_flag=true
  PanelSvc->>ReworkSvc: openReworkSession(panelId, defectDetails)
  ReworkSvc->>Postgres: INSERT rework_sessions\nINSERT rework_actions (initial)
  ReworkSvc->>AuditSvc: logEvent('rework_opened', metadata)
  AuditSvc->>Postgres: INSERT audit_log
  ReworkSvc->>Redis: publishReworkAlert(panelId, defectSummary)

  ReworkSvc-->>API: {reworkSessionId, requiredActions}
  API-->>PWA: 201 Created\n(rework session details)

  Inspector->>PWA: Record corrective actions
  PWA->>API: PATCH /api/v1/rework/:sessionId/actions\n(action results, notes)
  API->>ReworkSvc: updateActionStatus(sessionId, action)
  ReworkSvc->>Postgres: UPDATE rework_actions\n(complete timestamps)
  ReworkSvc-->>API: updatedSession
  API-->>PWA: 200 OK

  Inspector->>PWA: Request re-inspection
  PWA->>API: POST /api/v1/rework/:sessionId/close\n(final outcome)
  API->>ReworkSvc: finalizeSession(sessionId, outcome='PASS')
  ReworkSvc->>Postgres: UPDATE rework_sessions (completed)
  ReworkSvc->>PanelSvc: clearReworkFlag(panelId)
  PanelSvc->>Postgres: UPDATE panels SET status='in_production'\n(current_station=next)
  PanelSvc->>Redis: publishStationUpdate(panelId, status='in_production')
  ReworkSvc->>AuditSvc: logEvent('rework_closed', metadata)
  API-->>PWA: 200 OK\n({panelStatus: 'in_production', nextStation})
```





