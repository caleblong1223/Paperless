---
title: Offline Sync Sequence
description: Detailed flow for offline capture, background sync, and conflict handling.
---

# Offline Sync Sequence

```mermaid
sequenceDiagram
  autonumber
  participant Operator as Operator Tablet
  participant PWA as PWA Frontend
  participant ServiceWorker as Service Worker / Dexie
  participant OfflineDB as SQLite Offline Store
  participant SyncManager as Sync Engine Service
  participant API as Express API
  participant Postgres as PostgreSQL
  participant Redis as Redis / Notifications

  Note over Operator,PWA: Network unavailable
  Operator->>PWA: Enter inspection data
  PWA->>ServiceWorker: postMessage('queue-inspection', payload)
  ServiceWorker->>OfflineDB: INSERT inspections (status='pending')
  ServiceWorker-->>PWA: Ack + optimistic UI update

  Note over ServiceWorker: Background Sync Registration
  ServiceWorker->>ServiceWorker: registerSync('manufacturing-sync')

  Note over Operator,PWA: Network restored
  ServiceWorker->>SyncManager: triggerSync()
  SyncManager->>OfflineDB: SELECT pending operations
  loop For each pending operation
    SyncManager->>API: POST /api/v1/sync/operations\n(operation payload)
    API->>Postgres: Apply mutation (INSERT/UPDATE)
    API-->>SyncManager: 200 OK / conflict info
    alt success
      SyncManager->>OfflineDB: UPDATE sync_queue SET status='completed'
    else conflict detected
      SyncManager->>OfflineDB: UPDATE sync_queue SET status='failed', error_message
      SyncManager->>Redis: publishSyncAlert(panelId, conflictDetails)
    end
  end

  SyncManager-->>ServiceWorker: summary (completed vs failed)
  ServiceWorker-->>PWA: notifySuccess() / notifyConflict()
  PWA->>OfflineDB: UPDATE local caches (resolved data)
  PWA->>API: GET /api/v1/panels/:id (fresh status)
  API-->>PWA: latest panel state
```





