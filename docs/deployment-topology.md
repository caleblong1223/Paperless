---
title: Deployment Topology
description: Environment layout showing edge, application, data, and monitoring components.
---

# Deployment Topology

```mermaid
graph LR
  subgraph PlantFloor["Manufacturing Floor"]
    Tablets[Operator Tablets<br/>Windows/Android<br/>Barcode Scanners]
    EdgeSwitch[Industrial Switch / Wi-Fi AP]
  end

  subgraph DMZ["DMZ / Edge Layer"]
    Nginx[Nginx Proxy<br/>TLS Termination<br/>Static Asset Caching]
    WAF[Optional WAF / IPS]
  end

  subgraph AppTier["Application Tier"]
    Express[Express API Cluster<br/>systemd / PM2]
    Socket[Socket.io / SSE gateway]
    Worker[Background Workers<br/>Sync · Exports · Alerts]
  end

  subgraph DataTier["Data & Messaging"]
    Postgres[(PostgreSQL<br/>HA Pair / Streaming Replica)]
    Redis[(Redis (HA) · Sentinel)]
    OfflineNAS[(Offline Export NAS<br/>USB Mount Point)]
    Backup[(Backup Server<br/>pgBackRest · WAL Archive)]
  end

  subgraph Monitoring["Monitoring & Ops"]
    Prometheus[Prometheus / Telegraf]
    Grafana[Grafana Dashboards]
    Alerting[Alertmanager / PagerDuty]
    LoggingStack[ELK / Loki Stack]
  end

  Tablets --> EdgeSwitch --> Nginx
  Nginx --> Express
  Nginx --> Socket
  Express --> Postgres
  Express --> Redis
  Express --> Worker
  Worker --> Postgres
  Worker --> Redis
  Worker --> OfflineNAS
  Postgres --> Backup
  Redis --> Backup

  Express --> Prometheus
  Socket --> Prometheus
  Postgres --> Prometheus
  Redis --> Prometheus
  Prometheus --> Grafana
  Prometheus --> Alerting
  Express --> LoggingStack
  Nginx --> LoggingStack
  Tablets -->|Offline Sync| OfflineNAS
```

## Environment Notes

- **Deployment Targets**: Supports on-premises racks or containerized edge deployments; Express tier sized for eight concurrent stations with headroom.
- **Resilience**:
  - Postgres streaming replica recommended for rapid failover.
  - Redis Sentinel or clustered mode for queue durability.
  - PM2/systemd keep-alive on Express/Worker nodes; graceful shutdown tied to database manager.
- **Observability**: Prometheus scrapes `/status` metrics and system exporters; Grafana dashboards visualize throughput, errors, and station KPIs.
- **Security Controls**: WAF/IP filtering optional, TLS termination at Nginx, JWT auth, audit logs persisted in Postgres (`security_events`, `audit_log`).





