# Ubuntu VPS Deployment Guide
## Solar Panel Production Tracking System

Complete step-by-step guide to deploy the Solar Panel Production Tracking System on an Ubuntu VPS server from scratch.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Initial Server Setup](#initial-server-setup)
3. [Install Node.js](#install-nodejs)
4. [Install PostgreSQL](#install-postgresql)
5. [Install Redis (Optional)](#install-redis-optional)
6. [Install Nginx](#install-nginx)
7. [Application Setup](#application-setup)
8. [Database Configuration](#database-configuration)
9. [Environment Configuration](#environment-configuration)
10. [Build Frontend](#build-frontend)
11. [Process Management with PM2](#process-management-with-pm2)
12. [Nginx Configuration](#nginx-configuration)
13. [SSL Certificate Setup](#ssl-certificate-setup)
14. [Firewall Configuration](#firewall-configuration)
15. [Monitoring and Maintenance](#monitoring-and-maintenance)
16. [Troubleshooting](#troubleshooting)

---

## Prerequisites

- Ubuntu 20.04 LTS or Ubuntu 22.04 LTS VPS
- Root or sudo access
- Domain name pointing to your server IP (for SSL)
- Minimum 2GB RAM, 2 CPU cores, 20GB storage (recommended: 4GB RAM, 4 CPU cores, 50GB storage)

---

## Initial Server Setup

### 1. Update System Packages

```bash
sudo apt update
sudo apt upgrade -y
```

### 2. Create Application User

```bash
# Create a non-root user for the application
sudo adduser solarapp --disabled-password --gecos ""
sudo usermod -aG sudo solarapp

# Switch to the new user
su - solarapp
```

### 3. Set Up SSH Keys (if not already done)

```bash
# On your local machine, generate SSH key if needed
ssh-keygen -t rsa -b 4096

# Copy public key to server
ssh-copy-id solarapp@your-server-ip
```

### 4. Configure Basic Firewall

```bash
# Allow SSH, HTTP, and HTTPS
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

---

## Install Node.js

### Option 1: Using NodeSource Repository (Recommended)

```bash
# Install Node.js 20.x LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Verify installation
node --version
npm --version
```

### Option 2: Using NVM (Node Version Manager)

```bash
# Install NVM
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash

# Reload shell configuration
source ~/.bashrc

# Install Node.js 20.x
nvm install 20
nvm use 20
nvm alias default 20

# Verify installation
node --version
npm --version
```

### Install PM2 Globally

```bash
sudo npm install -g pm2
```

---

## Install PostgreSQL

### 1. Install PostgreSQL

```bash
sudo apt install postgresql postgresql-contrib -y

# Start and enable PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Verify installation
sudo -u postgres psql -c "SELECT version();"
```

### 2. Configure PostgreSQL

```bash
# Switch to postgres user
sudo -u postgres psql

# In PostgreSQL prompt, create database and user
CREATE DATABASE solar_panel_tracking;
CREATE USER solarapp_user WITH ENCRYPTED PASSWORD 'CrossRoadSola@db1';
ALTER ROLE solarapp_user SET client_encoding TO 'utf8';
ALTER ROLE solarapp_user SET default_transaction_isolation TO 'read committed';
ALTER ROLE solarapp_user SET timezone TO 'UTC';
GRANT ALL PRIVILEGES ON DATABASE solar_panel_tracking TO solarapp_user;

# Grant permissions on public schema (required for PostgreSQL 15+)
\c solar_panel_tracking
GRANT ALL ON SCHEMA public TO solarapp_user;
GRANT CREATE ON SCHEMA public TO solarapp_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO solarapp_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO solarapp_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO solarapp_user;

\q
```

### 3. Configure PostgreSQL Access

```bash
# Edit PostgreSQL configuration
sudo nano /etc/postgresql/*/main/postgresql.conf

# Find and modify:
# listen_addresses = 'localhost'

# Edit pg_hba.conf
sudo nano /etc/postgresql/*/main/pg_hba.conf

# Add this line for local connections:
# local   all             all                                     md5
# host    all             all             127.0.0.1/32            md5

# Restart PostgreSQL
sudo systemctl restart postgresql
```

### 4. Test Connection

```bash
psql -h localhost -U solarapp_user -d solar_panel_tracking
# Enter password when prompted
```

---

## Install Redis (Optional)

Redis is optional but recommended for session management and caching. The application gracefully degrades if Redis is unavailable.

```bash
# Install Redis
sudo apt install redis-server -y

# Configure Redis
sudo nano /etc/redis/redis.conf

# Find and modify:
# supervised systemd
# maxmemory 256mb
# maxmemory-policy allkeys-lru

# Start and enable Redis
sudo systemctl start redis-server
sudo systemctl enable redis-server

# Test Redis
redis-cli ping
# Should return: PONG
```

---

## Install Nginx

```bash
# Install Nginx
sudo apt install nginx -y

# Start and enable Nginx
sudo systemctl start nginx
sudo systemctl enable nginx

# Verify installation
sudo systemctl status nginx
```

---

## Application Setup

### 1. Clone or Upload Application

```bash
# Option A: If using Git
cd /home/solarapp
git clone https://github.com/quality-dot/solar-panel-production-tracking.git solar-panel-production-tracking
cd solar-panel-production-tracking

# Option B: If uploading via SCP/SFTP
# Upload files to /home/solarapp/solar-panel-production-tracking
```

### 2. Install Dependencies

```bash
# Install root dependencies
npm install

# Install frontend dependencies
cd frontend
npm install
cd ..
```

### 3. Set Proper Permissions

```bash
# Set ownership
sudo chown -R solarapp:solarapp /home/solarapp/solar-panel-production-tracking

# Set directory permissions
chmod -R 755 /home/solarapp/solar-panel-production-tracking
```

---

## Database Configuration

### 1. Grant Schema Permissions (If Not Done Earlier)

If you're getting "permission denied for schema public" errors, run these commands:

```bash
# Connect as postgres superuser
sudo -u postgres psql

# Connect to the database
\c solar_panel_tracking

# Grant necessary permissions
GRANT ALL ON SCHEMA public TO solarapp_user;
GRANT CREATE ON SCHEMA public TO solarapp_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO solarapp_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO solarapp_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO solarapp_user;

# Exit
\q
```

### 2. Run Database Migrations

```bash
cd /home/solarapp/solar-panel-production-tracking

# Set database connection temporarily
export DB_HOST=localhost
export DB_PORT=5432
export DB_NAME=solar_panel_tracking
export DB_USER=solarapp_user
export DB_PASSWORD=CrossRoadSola@db1

# Run migrations
npm run db:migrate

# Verify migrations
npm run db:migrate:status
```

### 3. Create Initial Admin User (if needed)

```bash
# Connect to database
psql -h localhost -U solarapp_user -d solar_panel_tracking

node -e "const bcrypt = require('bcrypt'); bcrypt.hash('appSuperC0nTro11er', 12).then(hash => { console.log(hash); process.exit(0); });"
# Insert admin user (adjust as needed)
INSERT INTO users (username, email, password_hash, role, is_active, created_at)
VALUES (
  'controller',
  'admin@crossroadsolar.com',
  '$2b$12$2jkXGb60vnn.oKxmiqRgKOh1qGPxzpz/5e0fL05cOGxnieV.QZgde', -- Use bcrypt to hash password
  'SYSTEM_ADMIN',
  true,
  NOW()
);
\q
```

---

## Environment Configuration

### 1. Create Backend Environment File

```bash
cd /home/solarapp/solar-panel-production-tracking/backend
nano .env
```

### 2. Add Environment Variables

```env
# Server Configuration
NODE_ENV=production
PORT=3000

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=solar_panel_tracking
DB_USER=solarapp_user
DB_PASSWORD=CrossRoadSola@db1
DB_SSL=false

# JWT Configuration
JWT_SECRET=c94f78b156eaa2f69c1a0abede8efc5b
JWT_EXPIRES_IN=8h
BCRYPT_ROUNDS=12

# Redis Configuration (Optional)
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# CORS Configuration
CORS_ORIGIN=https://srv1235730.hstgr.cloud,https://www.srv1235730.hstgr.cloud

# Security
ENFORCE_HTTPS=true
TRUST_PROXY=true
LOG_LEVEL=info

# Application URLs
FRONTEND_URL=https://srv1235730.hstgr.cloud
BACKEND_URL=https://api.srv1235730.hstgr.cloud
```

### 3. Secure Environment File

```bash
chmod 600 /home/solarapp/solar-panel-production-tracking/backend/.env
```

---

## Build Frontend

```bash
cd /home/solarapp/solar-panel-production-tracking/frontend

# Build for production
npm run build

# Verify build output
ls -la dist/
```

### Set Proper File Permissions for Nginx

**Important:** Nginx runs as the `www-data` user and needs read access to the frontend files. Set proper permissions after building:

```bash
# Add www-data user to solarapp group (if not already added)
sudo usermod -a -G solarapp www-data

# Set group ownership of the dist directory
sudo chgrp -R solarapp /home/solarapp/solar-panel-production-tracking/frontend/dist

# Set directory permissions (read/execute for group)
sudo find /home/solarapp/solar-panel-production-tracking/frontend/dist -type d -exec chmod 755 {} \;

# Set file permissions (read for group)
sudo find /home/solarapp/solar-panel-production-tracking/frontend/dist -type f -exec chmod 644 {} \;

# Verify permissions
ls -la /home/solarapp/solar-panel-production-tracking/frontend/dist/
```

**Alternative approach (if group permissions don't work):**

```bash
# Make files readable by all (less secure, but simpler)
sudo chmod -R 755 /home/solarapp/solar-panel-production-tracking/frontend/dist
sudo find /home/solarapp/solar-panel-production-tracking/frontend/dist -type f -exec chmod 644 {} \;
```

**Note:** After rebuilding the frontend, you may need to reapply these permissions.

---

## Process Management with PM2

### 1. PM2 Ecosystem File

The project includes `ecosystem.config.cjs` (note the `.cjs` extension). This is required because the project uses ES modules (`"type": "module"` in package.json), so CommonJS configuration files must use the `.cjs` extension.

If you need to create or modify it:

```bash
cd /home/solarapp/solar-panel-production-tracking
nano ecosystem.config.cjs
```

The file should contain:

```javascript
module.exports = {
  apps: [{
    name: 'solar-panel-backend',
    script: './backend/server.js',
    instances: 2, // Use 2 instances for load balancing
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    autorestart: true,
    max_memory_restart: '1G',
    watch: false,
    ignore_watch: ['node_modules', 'logs']
  }]
};
```

### 2. Start Application with PM2

```bash
# Start application (note: use .cjs extension)
pm2 start ecosystem.config.cjs

# Save PM2 configuration
pm2 save

# Setup PM2 to start on system boot
pm2 startup systemd
# Follow the instructions provided by the command

# Check status
pm2 status
pm2 logs solar-panel-backend
```

---

## Nginx Configuration

### 1. Create Nginx Site Configuration

```bash
sudo nano /etc/nginx/sites-available/solar-panel-tracking
```

### 2. Add Nginx Configuration (HTTP Only - SSL will be added by Certbot)

**Important:** Create the HTTP-only configuration first. Certbot will automatically add SSL configuration later.

```nginx
# Upstream backend servers
upstream backend {
    least_conn;
    server 127.0.0.1:3000 max_fails=3 fail_timeout=30s;
    keepalive 64;
}

# HTTP Server (SSL will be added by Certbot)
server {
    listen 80;
    listen [::]:80;
    server_name srv1235730.hstgr.cloud;

    # Logging
    access_log /var/log/nginx/solar-panel-access.log;
    error_log /var/log/nginx/solar-panel-error.log;

    # Client body size (for file uploads)
    client_max_body_size 50M;

    # Frontend (React App)
    location / {
        root /home/solarapp/solar-panel-production-tracking/frontend/dist;
        index index.html;
        try_files $uri $uri/ /index.html;
        
        # Cache static assets
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }

    # Backend API
    location /api {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # WebSocket support (if needed)
    location /socket.io {
        proxy_pass http://backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 3. Set File Permissions (Required Before Testing)

**Critical:** Nginx must be able to read the frontend files. Run these commands before testing:

```bash
# Add www-data to solarapp group
sudo usermod -a -G solarapp www-data

# Set proper permissions on dist directory
sudo chgrp -R solarapp /home/solarapp/solar-panel-production-tracking/frontend/dist
sudo find /home/solarapp/solar-panel-production-tracking/frontend/dist -type d -exec chmod 755 {} \;
sudo find /home/solarapp/solar-panel-production-tracking/frontend/dist -type f -exec chmod 644 {} \;
```

### 4. Enable Site and Test Configuration

```bash
# Create symbolic link
sudo ln -s /etc/nginx/sites-available/solar-panel-tracking /etc/nginx/sites-enabled/

# Remove default site (optional)
sudo rm /etc/nginx/sites-enabled/default

# Test Nginx configuration
sudo nginx -t

# Reload Nginx
sudo systemctl reload nginx
```

---

## SSL Certificate Setup

### 1. Install Certbot

```bash
sudo apt install certbot python3-certbot-nginx -y
```

### 2. Obtain SSL Certificate

**Important:** Make sure your Nginx configuration is working with HTTP first (no SSL certificate paths), then run Certbot. Certbot will automatically modify your Nginx config to add SSL.

```bash
# Test Nginx configuration first (should pass without SSL)
sudo nginx -t

# If test passes, reload Nginx
sudo systemctl reload nginx

# Now run Certbot (it will automatically add SSL to your config)
sudo certbot --nginx -d srv1235730.hstgr.cloud

# If the above doesn't work, try the venv version:
sudo /opt/certbot-venv/bin/certbot --nginx -d srv1235730.hstgr.cloud

# Follow the prompts:
# - Enter your email address
# - Agree to terms of service
# - Choose whether to redirect HTTP to HTTPS (recommended: Yes)
```

**Note:** After Certbot runs successfully, it will automatically:
- Create SSL certificates
- Update your Nginx configuration with SSL settings
- Add HTTPS server block
- Configure HTTP to HTTPS redirect (if you chose Yes)

### 3. Auto-Renewal Setup

```bash
# Test renewal
sudo certbot renew --dry-run

# Certbot automatically sets up a cron job for renewal
# Verify it exists:
sudo systemctl status certbot.timer
```

---

## Firewall Configuration

```bash
# Ensure firewall is configured correctly
sudo ufw status

# If needed, allow specific ports:
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 22/tcp

# Verify
sudo ufw status verbose
```

---

## Monitoring and Maintenance

### 1. PM2 Monitoring

```bash
# View application status
pm2 status

# View logs
pm2 logs solar-panel-backend

# Monitor resources
pm2 monit

# Restart application
pm2 restart solar-panel-backend

# Stop application
pm2 stop solar-panel-backend
```

### 2. Database Backups

Create a backup script:

```bash
nano /home/solarapp/backup-db.sh
```

Add content:

```bash
#!/bin/bash
BACKUP_DIR="/home/solarapp/backups"
DATE=$(date +%Y%m%d_%H%M%S)
DB_NAME="solar_panel_tracking"
DB_USER="solarapp_user"

mkdir -p $BACKUP_DIR

# Create backup
PGPASSWORD='your_secure_password_here' pg_dump -h localhost -U $DB_USER -d $DB_NAME | gzip > $BACKUP_DIR/db_backup_$DATE.sql.gz

# Keep only last 7 days of backups
find $BACKUP_DIR -name "db_backup_*.sql.gz" -mtime +7 -delete

echo "Backup completed: db_backup_$DATE.sql.gz"
```

Make executable and schedule:

```bash
chmod +x /home/solarapp/backup-db.sh

# Add to crontab (daily at 2 AM)
crontab -e
# Add this line:
# 0 2 * * * /home/solarapp/backup-db.sh >> /home/solarapp/backup.log 2>&1
```

### 3. Log Rotation

```bash
# PM2 handles log rotation automatically
# For application logs, configure logrotate:

sudo nano /etc/logrotate.d/solar-panel-tracking
```

Add content:

```
/home/solarapp/solar-panel-production-tracking/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 0640 solarapp solarapp
    sharedscripts
    postrotate
        pm2 reloadLogs
    endscript
}
```

### 4. System Monitoring

```bash
# Install monitoring tools
sudo apt install htop iotop -y

# Monitor system resources
htop

# Check disk usage
df -h

# Check memory usage
free -h
```

---

## Troubleshooting

### Application Won't Start

```bash
# Check PM2 logs
pm2 logs solar-panel-backend --lines 100

# Check application logs
tail -f /home/solarapp/solar-panel-production-tracking/logs/combined.log

# Verify environment variables
cd /home/solarapp/solar-panel-production-tracking/backend
cat .env
```

### Database Connection Issues

```bash
# Test database connection
psql -h localhost -U solarapp_user -d solar_panel_tracking

# Check PostgreSQL status
sudo systemctl status postgresql

# View PostgreSQL logs
sudo tail -f /var/log/postgresql/postgresql-*-main.log
```

### Nginx Issues

```bash
# Test Nginx configuration
sudo nginx -t

# Check Nginx error logs
sudo tail -f /var/log/nginx/error.log

# Check Nginx access logs
sudo tail -f /var/log/nginx/solar-panel-access.log
```

#### Permission Denied Errors (13: Permission denied)

If you see errors like `stat() "/home/solarapp/.../frontend/dist/" failed (13: Permission denied)`:

```bash
# Fix file permissions for Nginx
sudo usermod -a -G solarapp www-data

# Set proper permissions on dist directory
sudo chgrp -R solarapp /home/solarapp/solar-panel-production-tracking/frontend/dist
sudo find /home/solarapp/solar-panel-production-tracking/frontend/dist -type d -exec chmod 755 {} \;
sudo find /home/solarapp/solar-panel-production-tracking/frontend/dist -type f -exec chmod 644 {} \;

# Verify Nginx user can access the directory
sudo -u www-data ls /home/solarapp/solar-panel-production-tracking/frontend/dist/

# Reload Nginx
sudo systemctl reload nginx
```

**Note:** You may need to log out and back in (or restart the system) for group membership changes to take effect. Alternatively, restart Nginx:

```bash
sudo systemctl restart nginx
```

### Port Already in Use

```bash
# Find process using port 3000
sudo lsof -i :3000

# Kill process if needed
sudo kill -9 <PID>
```

### SSL Certificate Issues

```bash
# Check certificate status
sudo certbot certificates

# Renew certificate manually
sudo certbot renew

# Test renewal
sudo certbot renew --dry-run
```

### Redis Connection Issues

```bash
# Check Redis status
sudo systemctl status redis-server

# Test Redis connection
redis-cli ping

# View Redis logs
sudo tail -f /var/log/redis/redis-server.log
```

### Authentication/Login Issues (401 Unauthorized)

If you're getting 401 Unauthorized errors when trying to log in:

#### 1. Check if User Exists in Database

```bash
# Connect to database
psql -h localhost -U solarapp_user -d solar_panel_tracking

# Check if user exists
SELECT id, username, email, role, is_active, is_locked FROM users WHERE username = 'controller';

# Check password hash (first 20 chars for verification)
SELECT username, LEFT(password_hash, 20) as hash_preview FROM users WHERE username = 'controller';
\q
```

#### 2. Verify Password Hash

The password hash must match the actual password. Generate a new hash if needed:

```bash
# Generate bcrypt hash for password 'appSuperC0nTro11er'
node -e "const bcrypt = require('bcrypt'); bcrypt.hash('appSuperC0nTro11er', 12).then(hash => { console.log(hash); process.exit(0); });"
```

#### 3. Create or Update Admin User

```bash
# Connect to database
psql -h localhost -U solarapp_user -d solar_panel_tracking

# Option A: Create new admin user (if doesn't exist)
INSERT INTO users (username, email, password_hash, role, is_active, created_at)
VALUES (
  'controller',
  'admin@crossroadsolar.com',
  '$2b$12$.ey0LYVUABg7DY7hDyB3d.i5REI/f3UuOqnhEPwmEooqYHv/eVY6m', -- Replace with your generated hash
  'SYSTEM_ADMIN',
  true,
  NOW()
);

# Option B: Update existing user's password hash
UPDATE users 
SET password_hash = '$2b$12$.ey0LYVUABg7DY7hDyB3d.i5REI/f3UuOqnhEPwmEooqYHv/eVY6m', -- Replace with your generated hash
    is_active = true,
    is_locked = false,
    failed_login_attempts = 0
WHERE username = 'controller';

# Verify the update
SELECT username, role, is_active, is_locked FROM users WHERE username = 'controller';
\q
```

#### 4. Check Backend Logs

```bash
# View PM2 logs for authentication errors
pm2 logs solar-panel-backend --lines 50

# Or check log files directly
tail -f /home/solarapp/solar-panel-production-tracking/logs/*.log | grep -i "auth\|login\|401"
```

#### 5. Test Password Verification

```bash
# Test if password hash works (replace with your actual hash)
node -e "const bcrypt = require('bcrypt'); bcrypt.compare('appSuperC0nTro11er', '\$2b\$12\$.ey0LYVUABg7DY7hDyB3d.i5REI/f3UuOqnhEPwmEooqYHv/eVY6m').then(result => { console.log('Password match:', result); process.exit(0); });"
```

#### 6. Common Issues

- **User doesn't exist**: Create the user using Option A above
- **Wrong password hash**: Generate new hash and update using Option B
- **Account locked**: Set `is_locked = false` and `failed_login_attempts = 0`
- **User inactive**: Set `is_active = true`
- **Database connection issue**: Check PostgreSQL is running and connection string is correct

---

## Quick Reference Commands

```bash
# Application Management
pm2 restart solar-panel-backend    # Restart application
pm2 stop solar-panel-backend       # Stop application
pm2 logs solar-panel-backend       # View logs
pm2 monit                          # Monitor resources

# Database Management
npm run db:migrate                 # Run migrations
npm run db:migrate:status          # Check migration status
psql -h localhost -U solarapp_user -d solar_panel_tracking  # Connect to DB

# Nginx Management
sudo nginx -t                      # Test configuration
sudo systemctl reload nginx        # Reload Nginx
sudo systemctl restart nginx       # Restart Nginx

# System Management
sudo systemctl status postgresql   # Check PostgreSQL
sudo systemctl status redis-server # Check Redis
sudo systemctl status nginx        # Check Nginx
```

---

## Security Checklist

- [ ] Changed all default passwords
- [ ] Configured firewall (UFW)
- [ ] Set up SSL certificates
- [ ] Secured environment files (chmod 600)
- [ ] Configured database user with limited privileges
- [ ] Set up regular database backups
- [ ] Configured log rotation
- [ ] Enabled automatic security updates
- [ ] Set up monitoring and alerts
- [ ] Restricted SSH access (key-based authentication)
- [ ] Configured fail2ban (optional but recommended)

---

## Additional Resources

- [PM2 Documentation](https://pm2.keymetrics.io/docs/usage/quick-start/)
- [Nginx Documentation](https://nginx.org/en/docs/)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Let's Encrypt Documentation](https://letsencrypt.org/docs/)
- [Ubuntu Server Guide](https://ubuntu.com/server/docs)

---

## Support

For issues or questions:
1. Check application logs: `pm2 logs solar-panel-backend`
2. Check system logs: `journalctl -xe`
3. Review this guide's troubleshooting section
4. Check application documentation in the repository

---

**Last Updated**: January 2026
**Version**: 1.0.0
