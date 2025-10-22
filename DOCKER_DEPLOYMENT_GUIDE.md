# Docker Deployment Guide
## Solar Panel Production Tracking System

**Version**: 1.0.0  
**Last Updated**: 2025-10-16  
**Task**: 24.7 - Deployment Documentation

---

## 📋 **Table of Contents**

1. [Prerequisites](#prerequisites)
2. [Quick Start](#quick-start)
3. [Environment Setup](#environment-setup)
4. [Building Images](#building-images)
5. [Starting Services](#starting-services)
6. [Health Checks](#health-checks)
7. [Volume Management](#volume-management)
8. [Database Migrations](#database-migrations)
9. [Backup & Restore](#backup--restore)
10. [Troubleshooting](#troubleshooting)
11. [Production Deployment](#production-deployment)

---

## 🔧 **Prerequisites**

### **Required Software**
- Docker Engine 20.10+ ([Install](https://docs.docker.com/engine/install/))
- Docker Compose 2.0+ ([Install](https://docs.docker.com/compose/install/))
- Git (for cloning repository)

### **System Requirements**
- **CPU**: 2+ cores
- **RAM**: 4GB minimum, 8GB recommended
- **Disk**: 20GB available space
- **Network**: Open ports 80, 443, 3000, 5000, 5432

### **Verify Installation**
```bash
docker --version          # Should be 20.10+
docker-compose --version  # Should be 2.0+
```

---

## 🚀 **Quick Start**

### **1. Clone Repository**
```bash
git clone <repository-url>
cd solar-panel-production-tracking-C-Development
```

### **2. Configure Environment**
```bash
cp env.docker .env
# Edit .env with your configuration
nano .env
```

### **3. Create Required Directories**
```bash
mkdir -p docker-volumes/postgres backups logs backend/uploads/imports backend/uploads/temp exports offline-storage
```

### **4. Start Services**
```bash
# Production
docker-compose up -d

# Development
docker-compose -f docker-compose.dev.yml up
```

### **5. Verify Deployment**
```bash
# Check all services are healthy
docker-compose ps

# View logs
docker-compose logs -f
```

---

## ⚙️ **Environment Setup**

### **Required Environment Variables**

Create `.env` file from template:
```bash
cp env.docker .env
```

**Critical Variables** (MUST be changed):
```bash
# Database
DB_PASSWORD=<strong-password-here>

# Security
JWT_SECRET=<64-character-random-string>
SESSION_SECRET=<64-character-random-string>
```

**Generate Secure Secrets**:
```bash
# Generate JWT secret
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Generate session secret  
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### **Optional Variables**

```bash
# Ports
FRONTEND_PORT=3000
BACKEND_PORT=5000
DB_PORT=5432

# AI Services (for import/export features)
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...

# Email (for scheduled exports)
SMTP_HOST=smtp.gmail.com
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=app-specific-password
```

---

## 🏗️ **Building Images**

### **Build All Services**
```bash
# Production build
docker-compose build

# Development build
docker-compose -f docker-compose.dev.yml build
```

### **Build Specific Service**
```bash
# Backend only
docker-compose build backend

# Frontend only
docker-compose build frontend
```

### **Build with No Cache** (for clean rebuild)
```bash
docker-compose build --no-cache
```

### **Enable BuildKit** (faster builds)
```bash
export DOCKER_BUILDKIT=1
export COMPOSE_DOCKER_CLI_BUILD=1

docker-compose build
```

---

## ▶️ **Starting Services**

### **Production Mode**
```bash
# Start all services in background
docker-compose up -d

# Start specific service
docker-compose up -d backend

# View logs in real-time
docker-compose logs -f

# View logs for specific service
docker-compose logs -f backend
```

### **Development Mode**
```bash
# Start with hot reload
docker-compose -f docker-compose.dev.yml up

# In background
docker-compose -f docker-compose.dev.yml up -d
```

### **Stop Services**
```bash
# Stop all services
docker-compose down

# Stop and remove volumes (⚠️ DELETES DATA)
docker-compose down -v
```

---

## 🏥 **Health Checks**

### **Check Service Health**
```bash
# All services
docker-compose ps

# Backend health
curl http://localhost:5000/api/health

# Frontend health  
curl http://localhost:3000/health

# Database health
docker exec solar_panel_db pg_isready -U solaruser
```

### **Health Check Status**
```
healthy    - Service is operational
unhealthy  - Service failed health check
starting   - Service is initializing
```

---

## 📂 **Volume Management**

### **Data Volumes**

| Volume | Purpose | Backup Required |
|--------|---------|-----------------|
| `postgres_data` | PostgreSQL database | ✅ Yes - Critical |
| `./logs` | Application logs | ❌ No |
| `./backend/uploads` | Uploaded files | ✅ Yes |
| `./exports` | Generated exports | ❌ No |
| `./offline-storage` | SQLite offline DB | ✅ Yes |
| `./backups` | Database backups | ✅ Yes |

### **Inspect Volumes**
```bash
# List all volumes
docker volume ls

# Inspect specific volume
docker volume inspect solar-panel-production-tracking-c-development_postgres_data

# Check volume size
docker system df -v
```

### **Clean Up Unused Volumes**
```bash
# Remove unused volumes
docker volume prune

# Remove specific volume
docker volume rm <volume-name>
```

---

## 🗄️ **Database Migrations**

### **Automatic Migrations**

Migrations run automatically on backend container startup:
```dockerfile
CMD ["sh", "-c", "npm run db:migrate && node backend/server.js"]
```

### **Manual Migration**
```bash
# Run migrations manually
docker-compose exec backend npm run db:migrate

# Check migration status
docker-compose exec backend npm run db:migrate:status

# Rollback last migration
docker-compose exec backend npm run db:migrate:rollback
```

### **Migration Troubleshooting**

If backend fails to start due to migration errors:
```bash
# View migration logs
docker-compose logs backend

# Access database directly
docker-compose exec postgres psql -U solaruser -d solar_panel_production

# Run migrations manually
docker-compose exec backend npm run db:migrate
```

---

## 💾 **Backup & Restore**

### **Automated Backups**

The `db_backup` service runs daily backups automatically:
- **Schedule**: Every 24 hours
- **Retention**: 7 days (configurable via `BACKUP_RETENTION_DAYS`)
- **Location**: `./backups/`
- **Format**: PostgreSQL custom format (.dump)

### **Manual Backup**
```bash
# Create backup
docker-compose exec postgres pg_dump -U solaruser -Fc solar_panel_production > backups/manual_backup_$(date +%Y%m%d).dump

# Verify backup
ls -lh backups/
```

### **Restore from Backup**
```bash
# Stop backend to prevent connections
docker-compose stop backend

# Restore database
cat backups/backup_20251016_020000.dump | docker-compose exec -T postgres pg_restore -U solaruser -d solar_panel_production --clean --if-exists

# Restart backend
docker-compose start backend
```

### **Backup Verification**
```bash
# List backups
ls -lh backups/

# View backup service logs
docker-compose logs db_backup

# Test restore to new database
docker-compose exec postgres createdb -U solaruser test_restore
cat backups/backup_latest.dump | docker-compose exec -T postgres pg_restore -U solaruser -d test_restore
```

---

## 🔧 **Troubleshooting**

### **Container Won't Start**

1. **Check logs**:
   ```bash
   docker-compose logs backend
   docker-compose logs frontend
   docker-compose logs postgres
   ```

2. **Check health status**:
   ```bash
   docker-compose ps
   ```

3. **Inspect container**:
   ```bash
   docker inspect solar_panel_backend
   ```

### **Database Connection Errors**

```bash
# Verify postgres is healthy
docker-compose ps postgres

# Test connection from backend
docker-compose exec backend node -e "const{databaseManager}=require('./backend/config/database.js');databaseManager.testConnection()"

# Access database directly
docker-compose exec postgres psql -U solaruser -d solar_panel_production
```

### **Permission Errors**

```bash
# Fix permissions on volumes
sudo chown -R 1001:1001 logs uploads exports offline-storage

# Restart services
docker-compose restart
```

### **Out of Disk Space**

```bash
# Check disk usage
docker system df

# Clean up unused data
docker system prune -a --volumes

# Remove old logs
find logs/ -name "*.log" -mtime +30 -delete
```

---

## 🚀 **Production Deployment**

### **Pre-Deployment Checklist**

- [ ] Update `.env` with production values
- [ ] Generate strong JWT_SECRET and SESSION_SECRET
- [ ] Configure SSL certificates (if using HTTPS)
- [ ] Set up backup storage
- [ ] Configure firewall rules
- [ ] Set up monitoring and alerting
- [ ] Test backup/restore procedures
- [ ] Review security settings

### **Initial Deployment**

```bash
# 1. Ensure .env is configured
cat .env  # Verify no placeholder values

# 2. Create required directories
mkdir -p docker-volumes/postgres backups logs backend/uploads exports offline-storage

# 3. Build images
docker-compose build --no-cache

# 4. Start services
docker-compose up -d

# 5. Verify health
docker-compose ps
docker-compose logs -f

# 6. Test endpoints
curl http://localhost:5000/api/health
curl http://localhost:3000/health
```

### **Zero-Downtime Deployment** (Updates)

```bash
# 1. Pull latest code
git pull

# 2. Build new images
docker-compose build backend frontend

# 3. Rolling update (one service at a time)
docker-compose up -d --no-deps --build backend

# 4. Wait for health check
sleep 45

# 5. Update frontend
docker-compose up -d --no-deps --build frontend

# 6. Verify
docker-compose ps
```

### **Rollback Procedure**

```bash
# 1. Stop current containers
docker-compose down

# 2. Restore database from backup
cat backups/backup_<timestamp>.dump | docker-compose exec -T postgres pg_restore -U solaruser -d solar_panel_production --clean

# 3. Checkout previous version
git checkout <previous-commit>

# 4. Rebuild and start
docker-compose build
docker-compose up -d
```

---

## 📊 **Monitoring**

### **View Logs**
```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend

# Last 100 lines
docker-compose logs --tail=100 backend

# Follow with timestamps
docker-compose logs -f --timestamps backend
```

### **Resource Usage**
```bash
# Container stats
docker stats

# Specific container
docker stats solar_panel_backend

# Disk usage
docker system df
```

### **Service Status**
```bash
# List all containers
docker-compose ps

# Detailed service info
docker-compose config

# Inspect specific service
docker inspect solar_panel_backend
```

---

## 🔐 **Security Checklist**

- ✅ Non-root users in containers (nodejs:1001, nginx)
- ✅ Environment variables for secrets (.env)
- ✅ No hardcoded passwords in code
- ✅ SSL/TLS for production (configure in nginx)
- ✅ Network isolation (bridge network)
- ✅ Resource limits (configure in docker-compose.yml)
- ✅ Regular security updates (rebuild images monthly)
- ✅ Firewall rules (limit exposed ports)

---

## ⚡ **Common Commands Reference**

```bash
# Start services
docker-compose up -d

# Stop services
docker-compose down

# Restart service
docker-compose restart backend

# View logs
docker-compose logs -f backend

# Execute command in container
docker-compose exec backend npm run db:migrate

# Access database
docker-compose exec postgres psql -U solaruser -d solar_panel_production

# Rebuild and restart
docker-compose up -d --build backend

# Scale service (if needed)
docker-compose up -d --scale backend=3

# Clean up everything
docker-compose down -v
docker system prune -a
```

---

## 📝 **File Structure**

```
solar-panel-production-tracking-C-Development/
├── Dockerfile.backend          # Backend container definition
├── Dockerfile.frontend         # Frontend container definition  
├── docker-compose.yml          # Production orchestration
├── docker-compose.dev.yml      # Development orchestration
├── .dockerignore               # Files to exclude from build
├── env.docker                  # Environment template
├── .env                        # Actual environment (gitignored)
├── healthcheck.js              # Backend health check script
├── nginx/
│   ├── nginx.conf              # Main Nginx config
│   ├── frontend.conf           # Frontend server config
│   └── proxy.conf              # Reverse proxy config
├── docker-volumes/
│   └── postgres/               # PostgreSQL data
├── backups/                    # Database backups
├── logs/                       # Application logs
├── backend/uploads/            # Uploaded files
├── exports/                    # Generated exports
└── offline-storage/            # SQLite offline DB
```

---

*Complete deployment guide for Docker containerized Solar Panel Production Tracking System*

