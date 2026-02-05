# Redis Management Guide

Redis is now configured to start automatically on system boot using Homebrew services.

## Current Status
✅ Redis is running as a service and will start automatically on boot

## Service Management Commands

```bash
# Check service status
brew services list | grep redis

# Stop Redis service
brew services stop redis

# Start Redis service (if stopped)
brew services start redis

# Restart Redis service
brew services restart redis

# Remove Redis from auto-start (but keep installed)
brew services stop redis

# Re-enable auto-start
brew services start redis
```

## Manual Redis Management (if needed)

```bash
# Start Redis manually (daemon mode)
redis-server --daemonize yes --port 6379

# Start Redis manually (foreground)
redis-server

# Check if Redis is running
redis-cli ping

# Stop Redis (if running manually)
redis-cli shutdown
```

## Troubleshooting

If Redis fails to start automatically:
1. Check system logs: `log show --predicate 'process == "redis-server"' --last 1h`
2. Verify Homebrew services: `brew services list`
3. Restart the service: `brew services restart redis`

## Configuration
Redis configuration file: `/opt/homebrew/etc/redis.conf`
Service plist: `~/Library/LaunchAgents/homebrew.mxcl.redis.plist`