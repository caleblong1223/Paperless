# Docker Troubleshooting Guide
## Solar Panel Production Tracking System

**Version**: 1.0.0  
**Last Updated**: 2025-10-16  
**Task**: 24.7 - Deployment Documentation

---

## 🔍 **Common Issues and Solutions**

### **Issue 1: Backend Container Won't Start**

**Symptoms**:
- Container exits immediately
- Status shows "Exited (1)"

**Diagnosis**:
```bash
docker-compose logs backend
```

**Common Causes & Solutions**:

1. **Database not ready**:
   ```bash
   # Check postgres health
   docker-compose ps postgres
   
   # Should show "healthy" - if not, wait or restart
   docker-compose restart postgres
   ```

2. **Migration failures**:
   ```bash
   # View migration errors
   docker-compose logs backend | grep migration
   
   # Run migrations manually
   docker-compose exec backend npm run db:migrate
   ```

3. **Missing environment variables**:
   ```bash
   # Check required vars
   docker-compose config | grep -A 5 "environment:"
   
   # Ensure .env exists and is complete
   cat .env
   ```

---

### **Issue 2: Frontend Build Fails**

**Symptoms**:
- `docker-compose build frontend` fails
- TypeScript compilation errors

**Solutions**:

1. **Clear npm cache**:
   ```bash
   docker-compose build --no-cache frontend
   ```

2. **Check Vite configuration**:
   ```bash
   # Verify vite.config.ts exists
   ls frontend/vite.config.ts
   
   # Check for syntax errors
   docker-compose run --rm frontend npm run build
   ```

3. **Missing dependencies**:
   ```bash
   cd frontend
   npm install
   cd ..
   docker-compose build frontend
   ```

---

### **Issue 3: Cannot Connect to Database**

**Symptoms**:
- Backend logs show "Connection refused"
- ECONNREFUSED errors

**Solutions**:

1. **Check postgres is running**:
   ```bash
   docker-compose ps postgres
   # Should show "Up" and "healthy"
   ```

2. **Verify network connectivity**:
   ```bash
   docker-compose exec backend ping postgres
   # Should respond (Ctrl+C to stop)
   ```

3. **Check credentials**:
   ```bash
   # Test connection
   docker-compose exec postgres psql -U solaruser -d solar_panel_production -c "SELECT 1;"
   ```

4. **Reset database**:
   ```bash
   docker-compose down
   docker volume rm solar-panel-production-tracking-c-development_postgres_data
   docker-compose up -d
   ```

---

### **Issue 4: Service Worker Not Working (PWA)**

**Symptoms**:
- PWA install prompt doesn't appear
- Offline mode doesn't work
- Console shows SW registration failed

**Solutions**:

1. **Check service worker file**:
   ```bash
   # Verify sw.js exists in build
   docker-compose exec frontend ls -la /usr/share/nginx/html/sw.js
   ```

2. **Check Nginx headers**:
   ```bash
   curl -I http://localhost:3000/sw.js
   # Should have: Cache-Control: no-cache
   ```

3. **Clear browser cache**:
   - Open DevTools → Application → Clear Storage
   - Unregister existing service workers
   - Hard reload (Cmd+Shift+R or Ctrl+Shift+R)

---

### **Issue 5: File Uploads Fail (413 Entity Too Large)**

**Symptoms**:
- File upload returns 413 error
- Large files can't be uploaded

**Solutions**:

1. **Check Nginx configuration**:
   ```bash
   docker-compose exec nginx grep client_max_body_size /etc/nginx/conf.d/default.conf
   # Should show: client_max_body_size 50M;
   ```

2. **Update and restart**:
   ```nginx
   # In nginx/proxy.conf
   client_max_body_size 50M;
   ```
   ```bash
   docker-compose restart nginx
   ```

---

### **Issue 6: WebSocket Connection Fails**

**Symptoms**:
- Real-time features don't work
- WebSocket shows "Connection failed"

**Solutions**:

1. **Check Nginx WebSocket config**:
   ```bash
   docker-compose exec nginx grep -A 2 "Upgrade" /etc/nginx/conf.d/default.conf
   ```

2. **Verify headers**:
   ```nginx
   proxy_set_header Upgrade $http_upgrade;
   proxy_set_header Connection "upgrade";
   ```

3. **Check backend WebSocket server**:
   ```bash
   docker-compose logs backend | grep socket
   ```

---

### **Issue 7: Out of Disk Space**

**Symptoms**:
- "No space left on device" errors
- Containers fail to start

**Solutions**:

1. **Check disk usage**:
   ```bash
   docker system df
   df -h
   ```

2. **Clean up Docker**:
   ```bash
   # Remove unused images
   docker image prune -a
   
   # Remove unused volumes
   docker volume prune
   
   # Remove everything unused
   docker system prune -a --volumes
   ```

3. **Clean up application data**:
   ```bash
   # Remove old logs
   find logs/ -name "*.log" -mtime +30 -delete
   
   # Remove old backups
   find backups/ -name "*.dump" -mtime +7 -delete
   
   # Clean exports
   rm -rf exports/*
   ```

---

### **Issue 8: Container Keeps Restarting**

**Symptoms**:
- Container status shows "Restarting"
- Service never becomes healthy

**Solutions**:

1. **Check logs for crash loop**:
   ```bash
   docker-compose logs --tail=50 backend
   ```

2. **Disable restart to debug**:
   ```yaml
   # In docker-compose.yml
   backend:
     restart: "no"  # Temporarily disable
   ```

3. **Run container interactively**:
   ```bash
   docker-compose run --rm backend sh
   # Debug inside container
   node backend/server.js
   ```

---

### **Issue 9: Migration "Already Exists" Errors**

**Symptoms**:
- Migration fails with "relation already exists"
- Duplicate key errors

**Solutions**:

1. **Check migration status**:
   ```bash
   docker-compose exec backend npm run db:migrate:status
   ```

2. **Skip to latest migration**:
   ```bash
   # Mark all as run without executing
   docker-compose exec postgres psql -U solaruser -d solar_panel_production -c "
   INSERT INTO schema_migrations (version) VALUES ('021') 
   ON CONFLICT DO NOTHING;"
   ```

3. **Reset and rerun** (⚠️ DELETES DATA):
   ```bash
   docker-compose down -v
   docker volume rm <postgres_volume>
   docker-compose up -d
   ```

---

### **Issue 10: Performance is Slow**

**Solutions**:

1. **Check resource usage**:
   ```bash
   docker stats
   ```

2. **Increase resource limits**:
   ```yaml
   # In docker-compose.yml
   backend:
     deploy:
       resources:
         limits:
           cpus: '2.0'
           memory: 2G
   ```

3. **Optimize database**:
   ```bash
   docker-compose exec postgres psql -U solaruser -d solar_panel_production -c "VACUUM ANALYZE;"
   ```

---

## 🆘 **Emergency Procedures**

### **Complete System Reset** (⚠️ DESTROYS ALL DATA)

```bash
# 1. Stop all containers
docker-compose down -v

# 2. Remove all volumes
docker volume prune -f

# 3. Remove all images
docker image prune -a -f

# 4. Clean build cache
docker builder prune -a -f

# 5. Rebuild from scratch
docker-compose build --no-cache

# 6. Start fresh
docker-compose up -d
```

### **Restore from Backup**

```bash
# 1. Stop backend
docker-compose stop backend

# 2. Restore database
cat backups/backup_<latest>.dump | docker-compose exec -T postgres pg_restore -U solaruser -d solar_panel_production --clean --if-exists

# 3. Restart all
docker-compose restart
```

---

## 📞 **Getting Help**

### **Diagnostic Information to Collect**

```bash
# System info
docker version
docker-compose version

# Service status
docker-compose ps

# Recent logs (last 100 lines)
docker-compose logs --tail=100 > docker-logs.txt

# Container details
docker inspect solar_panel_backend > backend-inspect.txt

# Disk usage
docker system df > disk-usage.txt
```

---

*This troubleshooting guide covers the most common Docker deployment issues for the Solar Panel Production Tracking System.*

