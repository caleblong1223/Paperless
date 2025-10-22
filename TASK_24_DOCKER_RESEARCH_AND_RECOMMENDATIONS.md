# Task 24: Docker Containerization Research & Recommendations
## Best Practices for Node.js + React Vite + PostgreSQL Stack

**Date**: 2025-10-16  
**Task**: Docker Containerization and Deployment Setup  
**Tech Stack**: Node.js 22 (ES modules), React 18 + Vite 5, PostgreSQL, SQLite

---

## 📋 **Project-Specific Context**

### **Current Stack**
- **Backend**: Node.js 22.x with Express 5.x (ES modules)
- **Frontend**: React 18 + Vite 5 + TypeScript
- **Database**: PostgreSQL (primary), SQLite (offline storage)
- **PWA**: Service workers, IndexedDB (Dexie)
- **Dependencies**: 60+ npm packages, file uploads, exports

### **Production Requirements**
- 8 concurrent station users
- <2 second response time
- Offline capability
- File upload/export support
- Real-time WebSocket connections
- Database migrations on startup

---

## 🐳 **Docker Architecture Recommendations**

### **1. Multi-Container Setup**

```
Recommended Architecture:

┌────────────────────────────────────────────┐
│         NGINX Reverse Proxy                │
│         (Port 80/443)                      │
└──────────┬─────────────────┬───────────────┘
           │                 │
    ┌──────▼──────┐   ┌──────▼──────┐
    │   Frontend  │   │   Backend   │
    │  (React +   │   │  (Node.js + │
    │   Nginx)    │   │   Express)  │
    │  Port 3000  │   │  Port 5000  │
    └─────────────┘   └──────┬──────┘
                             │
                      ┌──────▼──────────┐
                      │   PostgreSQL    │
                      │   (Database)    │
                      │   Port 5432     │
                      └─────────────────┘
```

---

## 📝 **Dockerfile Best Practices**

### **Backend Dockerfile (Node.js ES Modules)**

**Key Recommendations**:
- ✅ Use multi-stage builds to reduce image size
- ✅ Use Node.js 22 Alpine for smallest footprint
- ✅ Install only production dependencies
- ✅ Use `.dockerignore` to exclude unnecessary files
- ✅ Run as non-root user for security
- ✅ Use health checks for container monitoring
- ✅ Leverage BuildKit for better caching

**Multi-Stage Build Structure**:
```dockerfile
# Stage 1: Dependencies
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

# Stage 2: Build (if needed for TypeScript)
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Add any build steps here

# Stage 3: Production
FROM node:22-alpine AS production
WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

# Copy dependencies
COPY --from=deps --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --chown=nodejs:nodejs . .

# Create necessary directories
RUN mkdir -p logs uploads exports offline-storage && \
    chown -R nodejs:nodejs logs uploads exports offline-storage

# Switch to non-root user
USER nodejs

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
  CMD node healthcheck.js || exit 1

EXPOSE 5000

CMD ["node", "backend/server.js"]
```

---

### **Frontend Dockerfile (React + Vite)**

**Key Recommendations**:
- ✅ Multi-stage build: Build stage + Production stage
- ✅ Use Node for build, Nginx for serving
- ✅ Optimize Nginx configuration for PWA
- ✅ Enable Gzip compression
- ✅ Configure proper caching headers
- ✅ Support service workers
- ✅ Handle SPA routing (try_files)

**Multi-Stage Build Structure**:
```dockerfile
# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# Stage 2: Production with Nginx
FROM nginx:alpine AS production

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/nginx.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf

# Copy built files
COPY --from=builder /app/dist /usr/share/nginx/html

# Create non-root user
RUN addgroup -g 1001 -S nginx && adduser -S nginx -u 1001 -G nginx

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://localhost || exit 1

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
```

---

## ⚙️ **Docker Compose Orchestration**

### **Recommended docker-compose.yml Structure**

```yaml
version: '3.9'

services:
  # PostgreSQL Database
  postgres:
    image: postgres:16-alpine
    container_name: solar_panel_db
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${DB_NAME}
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    ports:
      - "${DB_PORT:-5432}:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./database/migrations:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER} -d ${DB_NAME}"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - solar_panel_network

  # Backend API
  backend:
    build:
      context: .
      dockerfile: Dockerfile.backend
      args:
        NODE_ENV: production
    container_name: solar_panel_backend
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      NODE_ENV: production
      DB_HOST: postgres
      DB_PORT: 5432
      DB_NAME: ${DB_NAME}
      DB_USER: ${DB_USER}
      DB_PASSWORD: ${DB_PASSWORD}
      JWT_SECRET: ${JWT_SECRET}
      PORT: 5000
    ports:
      - "${BACKEND_PORT:-5000}:5000"
    volumes:
      - ./logs:/app/logs
      - ./uploads:/app/uploads
      - ./exports:/app/exports
      - ./offline-storage:/app/offline-storage
    healthcheck:
      test: ["CMD", "node", "healthcheck.js"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s
    networks:
      - solar_panel_network

  # Frontend PWA
  frontend:
    build:
      context: .
      dockerfile: Dockerfile.frontend
      args:
        VITE_API_BASE_URL: ${VITE_API_BASE_URL}
    container_name: solar_panel_frontend
    restart: unless-stopped
    depends_on:
      - backend
    ports:
      - "${FRONTEND_PORT:-3000}:3000"
    healthcheck:
      test: ["CMD", "wget", "--quiet", "--tries=1", "--spider", "http://localhost:3000"]
      interval: 30s
      timeout: 5s
      retries: 3
    networks:
      - solar_panel_network

  # Nginx Reverse Proxy (Optional)
  nginx:
    image: nginx:alpine
    container_name: solar_panel_nginx
    restart: unless-stopped
    depends_on:
      - frontend
      - backend
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/ssl:/etc/nginx/ssl:ro
    networks:
      - solar_panel_network

networks:
  solar_panel_network:
    driver: bridge

volumes:
  postgres_data:
    driver: local
```

---

## 📂 **Volume Management Best Practices**

### **Persistent Data Volumes**

1. **PostgreSQL Data** ✅
   ```yaml
   volumes:
     - postgres_data:/var/lib/postgresql/data
   ```
   - **Purpose**: Persist database data across container restarts
   - **Backup Strategy**: Regular pg_dump to external volume

2. **Application Logs** ✅
   ```yaml
   volumes:
     - ./logs:/app/logs
   ```
   - **Purpose**: Access logs from host for monitoring
   - **Retention**: Rotate logs (winston-daily-rotate-file already configured)

3. **File Uploads** ✅
   ```yaml
   volumes:
     - ./uploads:/app/uploads
   ```
   - **Purpose**: Persist uploaded files (import system)
   - **Size**: Monitor disk usage

4. **Export Files** ✅
   ```yaml
   volumes:
     - ./exports:/app/exports
   ```
   - **Purpose**: Generated export files (CSV, XLSX, PDF)
   - **Cleanup**: Automated cleanup after download

5. **Offline Storage** ✅
   ```yaml
   volumes:
     - ./offline-storage:/app/offline-storage
   ```
   - **Purpose**: SQLite offline database files
   - **Sync**: Auto-sync with PostgreSQL

---

## 🔐 **Environment Variable Management**

### **Recommended Approach**

**Use `.env` File for Sensitive Data**:
```bash
# .env (NOT committed to git)
DB_NAME=solar_panel_production
DB_USER=solaruser
DB_PASSWORD=<secure-password>
JWT_SECRET=<secure-random-string>
ANTHROPIC_API_KEY=<your-key>
```

**Use `.env.example` Template**:
```bash
# .env.example (committed to git)
DB_NAME=solar_panel_production
DB_USER=solaruser
DB_PASSWORD=change_me_in_production
JWT_SECRET=change_me_in_production
```

**.dockerignore** File:
```
.env
.env.local
.git
.gitignore
node_modules
npm-debug.log
logs/*
*.md
.taskmaster/
test-results/
coverage/
.cursor/
```

---

## 🏥 **Health Checks**

### **Backend Health Check Script**

**Create `healthcheck.js`**:
```javascript
import http from 'http';

const options = {
  host: 'localhost',
  port: 5000,
  timeout: 2000,
  path: '/api/health'
};

const request = http.request(options, (res) => {
  if (res.statusCode === 200) {
    process.exit(0);
  } else {
    process.exit(1);
  }
});

request.on('error', () => {
  process.exit(1);
});

request.end();
```

### **Frontend Health Check**

Built into Nginx image:
```dockerfile
HEALTHCHECK --interval=30s --timeout=5s \
  CMD wget --quiet --tries=1 --spider http://localhost:3000 || exit 1
```

---

## 🔧 **Nginx Configuration for PWA**

### **nginx/default.conf**

```nginx
server {
    listen 3000;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    # Enable Gzip compression
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;
    gzip_min_length 1000;

    # Cache static assets
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Service worker - no cache
    location /sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        add_header Pragma "no-cache";
        add_header Expires 0;
    }

    # SPA routing - all routes serve index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Health check endpoint
    location /health {
        access_log off;
        return 200 "OK\n";
        add_header Content-Type text/plain;
    }
}
```

---

## 🚀 **Development vs Production**

### **Development Setup (docker-compose.dev.yml)**

```yaml
version: '3.9'

services:
  postgres:
    # Same as production
    
  backend:
    build:
      context: .
      dockerfile: Dockerfile.backend
      target: development  # Use dev stage
    environment:
      NODE_ENV: development
    volumes:
      - ./backend:/app/backend:cached  # Hot reload
      - ./node_modules:/app/node_modules
    command: npm run dev:server

  frontend:
    build:
      context: .
      dockerfile: Dockerfile.frontend
      target: development  # Use dev stage
    volumes:
      - ./frontend/src:/app/src:cached  # Hot reload
    command: npm run dev
```

**Usage**:
```bash
# Development
docker-compose -f docker-compose.dev.yml up

# Production
docker-compose up -d
```

---

## 🔒 **Security Best Practices**

### **1. Non-Root User**
```dockerfile
# Create and use non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001
USER nodejs
```

### **2. Read-Only Root Filesystem**
```yaml
services:
  backend:
    read_only: true
    tmpfs:
      - /tmp
      - /app/logs
```

### **3. Resource Limits**
```yaml
services:
  backend:
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 2G
        reservations:
          cpus: '1.0'
          memory: 1G
```

### **4. Network Isolation**
```yaml
networks:
  frontend_network:
    driver: bridge
  backend_network:
    driver: bridge
    internal: true  # No external access
```

---

## 📦 **BuildKit Optimization**

### **Enable BuildKit**

```bash
# .env or environment
DOCKER_BUILDKIT=1
COMPOSE_DOCKER_CLI_BUILD=1
```

**Benefits**:
- Faster builds (parallel layer building)
- Better caching
- Secret management
- BuildKit-specific syntax

---

## 🔄 **Database Migration Strategy**

### **Option 1: Run Migrations on Container Start** (Recommended)

```dockerfile
# backend/Dockerfile
CMD ["sh", "-c", "npm run db:migrate && node backend/server.js"]
```

**Pros**:
- ✅ Automatic migrations on deployment
- ✅ Always up-to-date schema
- ✅ Simple workflow

**Cons**:
- ⚠️ Slight startup delay
- ⚠️ Migration failures prevent startup

### **Option 2: Separate Init Container**

```yaml
services:
  db_migrator:
    build: .
    command: npm run db:migrate
    depends_on:
      postgres:
        condition: service_healthy
    restart: on-failure
```

**Pros**:
- ✅ Explicit migration control
- ✅ Can retry failed migrations
- ✅ Backend starts independently

---

## 📊 **Performance Optimizations**

### **1. Layer Caching**

```dockerfile
# Copy package files first (changes less frequently)
COPY package*.json ./
RUN npm ci --only=production

# Then copy application code
COPY . .
```

### **2. Multi-Stage for Smaller Images**

```
Before multi-stage:  ~1.2GB
After multi-stage:   ~200MB
Reduction:          83%
```

### **3. Use .dockerignore**

```
node_modules
npm-debug.log
.git
.gitignore
*.md
.taskmaster/
test-results/
coverage/
logs/
*.log
```

---

## 🌐 **Reverse Proxy Configuration**

### **nginx/nginx.conf**

```nginx
events {
    worker_connections 1024;
}

http {
    upstream backend {
        server backend:5000;
    }

    upstream frontend {
        server frontend:3000;
    }

    server {
        listen 80;
        server_name localhost;

        # Frontend
        location / {
            proxy_pass http://frontend;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_cache_bypass $http_upgrade;
        }

        # Backend API
        location /api/ {
            proxy_pass http://backend;
            proxy_http_version 1.1;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header Host $host;
            
            # WebSocket support
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            
            # Timeouts for long-running operations
            proxy_connect_timeout 60s;
            proxy_send_timeout 60s;
            proxy_read_timeout 60s;
        }

        # File uploads - increased limits
        location /api/v1/import/upload {
            client_max_body_size 50M;
            proxy_pass http://backend;
        }
    }
}
```

---

## 🗄️ **Database Backup Strategy**

### **Automated Backups**

```yaml
services:
  db_backup:
    image: postgres:16-alpine
    depends_on:
      - postgres
    environment:
      PGHOST: postgres
      PGDATABASE: ${DB_NAME}
      PGUSER: ${DB_USER}
      PGPASSWORD: ${DB_PASSWORD}
    volumes:
      - ./backups:/backups
    entrypoint: /bin/sh -c
    command: |
      "while true; do
        pg_dump -Fc > /backups/backup_$(date +%Y%m%d_%H%M%S).dump
        find /backups -name '*.dump' -mtime +7 -delete
        sleep 86400
      done"
```

---

## 🚀 **Deployment Workflow**

### **Recommended Commands**

```bash
# Build images
docker-compose build

# Start services
docker-compose up -d

# View logs
docker-compose logs -f backend

# Stop services
docker-compose down

# Stop and remove volumes (CAREFUL!)
docker-compose down -v
```

### **Zero-Downtime Deployment**

```bash
# Build new image
docker-compose build backend

# Rolling update
docker-compose up -d --no-deps --build backend
```

---

## 📝 **Configuration Files Needed**

### **Files to Create**:

1. ✅ `Dockerfile.backend` - Backend container
2. ✅ `Dockerfile.frontend` - Frontend container
3. ✅ `docker-compose.yml` - Production orchestration
4. ✅ `docker-compose.dev.yml` - Development orchestration
5. ✅ `.dockerignore` - Exclude unnecessary files
6. ✅ `nginx/default.conf` - Frontend Nginx config
7. ✅ `nginx/nginx.conf` - Main Nginx config
8. ✅ `healthcheck.js` - Backend health check
9. ✅ `.env.docker` - Docker-specific env template
10. ✅ `docker-entrypoint.sh` - Custom startup script (optional)

---

## 🎯 **Task 24 Subtask Breakdown**

Based on research, here are recommended subtasks:

### **24.1: Backend Dockerfile with Multi-Stage Build**
- Create Dockerfile.backend
- Implement multi-stage build (deps → build → production)
- Configure non-root user
- Add health check
- Optimize for ES modules

### **24.2: Frontend Dockerfile with Nginx**
- Create Dockerfile.frontend
- Implement multi-stage build (build → nginx)
- Configure Nginx for PWA/SPA
- Enable Gzip compression
- Add health check

### **24.3: Docker Compose Configuration**
- Create docker-compose.yml (production)
- Create docker-compose.dev.yml (development)
- Configure service dependencies
- Set up health checks
- Configure networks and volumes

### **24.4: Environment Configuration**
- Create .env.docker template
- Update .dockerignore
- Configure environment variable handling
- Secure sensitive data

### **24.5: Nginx Reverse Proxy Setup**
- Create nginx.conf
- Create default.conf
- Configure WebSocket support
- Set up SSL/TLS (if needed)
- Configure file upload limits

### **24.6: Database Volume Management**
- Configure PostgreSQL data persistence
- Set up automated backups
- Configure backup retention
- Test restore procedures

### **24.7: Testing and Documentation**
- Test container builds
- Test docker-compose orchestration
- Validate health checks
- Create deployment documentation
- Create troubleshooting guide

---

## ⚠️ **Project-Specific Considerations**

### **1. PWA Service Workers**
- ✅ Ensure service workers are served with correct MIME types
- ✅ Configure Nginx to not cache sw.js
- ✅ Enable HTTPS for production (required for PWA)

### **2. File Uploads (Task 19)**
- ✅ Mount uploads directory as volume
- ✅ Configure Nginx client_max_body_size to 50MB
- ✅ Ensure proper permissions (user nodejs)

### **3. Offline SQLite Database**
- ✅ Mount offline-storage directory
- ✅ Ensure write permissions
- ✅ Consider backup strategy

### **4. WebSocket Connections**
- ✅ Configure Nginx for WebSocket proxy
- ✅ Set proper upgrade headers
- ✅ Adjust timeout values

### **5. Database Migrations**
- ✅ Run migrations on backend startup
- ✅ Handle migration failures gracefully
- ✅ Consider init container approach

---

## 📈 **Performance Benchmarks**

### **Expected Performance**

| Metric | Target | Notes |
|--------|--------|-------|
| Container startup | <40s | Backend (includes migrations) |
| Frontend build | <2min | Multi-stage build |
| Image size (backend) | <200MB | Alpine-based |
| Image size (frontend) | <50MB | Nginx + static files |
| Health check response | <3s | All services |
| Database backup | <5min | Full dump |

---

## ✅ **Recommended Implementation Order**

1. **Start with Backend Dockerfile** (24.1)
   - Most critical
   - Contains migration logic
   - Has most dependencies

2. **Add Docker Compose** (24.3)
   - Orchestrate backend + PostgreSQL
   - Test database connectivity
   - Validate migrations

3. **Add Frontend Dockerfile** (24.2)
   - Build static assets
   - Configure Nginx
   - Test PWA functionality

4. **Add Nginx Reverse Proxy** (24.5)
   - Consolidate frontend + backend
   - Configure WebSockets
   - Set up SSL

5. **Configure Environments** (24.4)
   - Production env
   - Development env
   - Staging env

6. **Set Up Backup System** (24.6)
   - Automated backups
   - Restore procedures
   - Monitoring

7. **Test & Document** (24.7)
   - Comprehensive testing
   - Deployment guide
   - Troubleshooting

---

*This research provides a comprehensive foundation for implementing production-grade Docker containerization for the Solar Panel Production Tracking System.*

