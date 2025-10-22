# 🐳 Docker Quick Start Guide
## Solar Panel Production Tracking System

**One-command deployment for production-ready manufacturing tracking system**

---

## 🚀 **Quick Start** (5 minutes to deployment)

```bash
# 1. Configure environment
cp env.docker .env
nano .env  # Update DB_PASSWORD, JWT_SECRET, SESSION_SECRET

# 2. Create directories
mkdir -p docker-volumes/postgres backups logs backend/uploads exports offline-storage

# 3. Deploy!
docker-compose up -d

# 4. Verify
docker-compose ps  # All services should show "healthy"
```

**That's it! Your system is running at:**
- 🌐 Frontend: http://localhost:3000
- 🔌 Backend API: http://localhost:5000
- 🗄️ Database: localhost:5432

---

## 📚 **Documentation**

- **[DOCKER_DEPLOYMENT_GUIDE.md](./DOCKER_DEPLOYMENT_GUIDE.md)** - Complete deployment guide
- **[DOCKER_TROUBLESHOOTING.md](./DOCKER_TROUBLESHOOTING.md)** - Troubleshooting guide
- **[TASK_24_DOCKER_RESEARCH_AND_RECOMMENDATIONS.md](./TASK_24_DOCKER_RESEARCH_AND_RECOMMENDATIONS.md)** - Architecture decisions

---

## 🏗️ **Architecture**

```
┌─────────────────────────────────────┐
│   Nginx Reverse Proxy (Port 80)    │
│   Routes traffic to services        │
└──────────┬───────────────┬──────────┘
           │               │
    ┌──────▼──────┐ ┌──────▼──────────┐
    │  Frontend   │ │   Backend API   │
    │  React PWA  │ │   Node.js +     │
    │  + Nginx    │ │   Express       │
    │  Port 3000  │ │   Port 5000     │
    └─────────────┘ └────────┬─────────┘
                             │
                      ┌──────▼──────────────┐
                      │   PostgreSQL DB     │
                      │   + Auto Backups    │
                      │   Port 5432         │
                      └─────────────────────┘
```

---

## ⚙️ **Services**

| Service | Container | Port | Purpose |
|---------|-----------|------|---------|
| **frontend** | solar_panel_frontend | 3000 | React PWA with Nginx |
| **backend** | solar_panel_backend | 5000 | Node.js API server |
| **postgres** | solar_panel_db | 5432 | PostgreSQL database |
| **db_backup** | solar_panel_backup | - | Auto backups (daily) |
| **nginx** | solar_panel_nginx | 80, 443 | Reverse proxy (optional) |

---

## 🔧 **Common Commands**

```bash
# View status
docker-compose ps

# View logs (all services)
docker-compose logs -f

# View logs (specific service)
docker-compose logs -f backend

# Restart service
docker-compose restart backend

# Stop all
docker-compose down

# Update and restart
docker-compose up -d --build backend
```

---

## 💾 **Backups**

**Automatic**:
- Daily backups at 2 AM
- 7-day retention
- Location: `./backups/`

**Manual Backup**:
```bash
docker-compose exec postgres pg_dump -U solaruser -Fc solar_panel_production > backups/manual_$(date +%Y%m%d).dump
```

**Restore**:
```bash
docker-compose stop backend
cat backups/backup_<timestamp>.dump | docker-compose exec -T postgres pg_restore -U solaruser -d solar_panel_production --clean
docker-compose start backend
```

---

## 🏥 **Health Checks**

```bash
# Backend
curl http://localhost:5000/api/health

# Frontend
curl http://localhost:3000/health

# Database
docker exec solar_panel_db pg_isready -U solaruser
```

---

## 🔒 **Security**

- ✅ Non-root users in all containers
- ✅ Environment variables for secrets
- ✅ Network isolation
- ✅ No hardcoded credentials
- ⚠️ Enable SSL/TLS for production (see deployment guide)

---

## 📊 **Monitoring**

```bash
# Resource usage
docker stats

# Disk usage
docker system df

# Container details
docker inspect solar_panel_backend
```

---

## 🆘 **Troubleshooting**

**Container won't start?**
```bash
docker-compose logs <service-name>
```

**Database connection issues?**
```bash
docker-compose restart postgres
docker-compose restart backend
```

**Need to reset everything?**
```bash
docker-compose down -v
docker-compose up -d
```

**See [DOCKER_TROUBLESHOOTING.md](./DOCKER_TROUBLESHOOTING.md) for detailed solutions.**

---

## 🎯 **Next Steps**

1. ✅ Configure environment variables
2. ✅ Start services
3. ✅ Verify health checks
4. ⏳ Set up SSL for production
5. ⏳ Configure backups to external storage
6. ⏳ Set up monitoring and alerting

---

*Complete Docker containerization for Solar Panel Manufacturing Tracking System - Task 24 ✅*

