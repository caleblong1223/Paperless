/**
 * PM2 Ecosystem Configuration
 * Solar Panel Production Tracking System
 *
 * Features:
 * - Intelligent instance sizing based on CPU cores and DB limits
 * - Production-optimized environment variables
 * - Email alerting for monitoring
 *
 * Usage:
 *   pm2 start ecosystem.config.cjs
 *   pm2 save
 *   pm2 startup systemd
 */

const os = require('os');
const path = require('path');

// Intelligent instance calculation
// Formula: min(cpuCores, floor(dbMaxConnections / dbPoolMax))
function calculateOptimalInstances() {
  const cpuCores = os.cpus().length;
  const dbMaxConnections = parseInt(process.env.DB_MAX_CONNECTIONS) || 100;
  const dbPoolMax = parseInt(process.env.DB_POOL_MAX) || 10;

  // Reserve some connections for maintenance and other processes
  const availableDbConnections = Math.floor(dbMaxConnections * 0.8); // 80% of max
  const dbLimitedInstances = Math.floor(availableDbConnections / dbPoolMax);

  const optimalInstances = Math.min(cpuCores, dbLimitedInstances);

  // Ensure at least 1 instance, maximum reasonable limit
  return Math.max(1, Math.min(optimalInstances, 8));
}

const optimalInstances = calculateOptimalInstances();

console.log(`🚀 Starting ${optimalInstances} PM2 instances (${os.cpus().length} CPU cores, DB pool max: ${process.env.DB_POOL_MAX || 10})`);

module.exports = {
  apps: [
    {
      name: 'solar-panel-backend',
      script: './backend/server.js',
      instances: optimalInstances,
      exec_mode: optimalInstances > 1 ? 'cluster' : 'fork',
      
      // Environment variables
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        DB_POOL_MIN: 2,
        DB_POOL_MAX: 10,
        DB_MAX_CONNECTIONS: 100,
        TZ: 'America/New_York',

        // Email Alerting Configuration
        SMTP_HOST: 'smtp.gmail.com',
        SMTP_PORT: '587',
        SMTP_SECURE: 'false',
        SMTP_USER: 'caleblong1223@gmail.com',
        SMTP_PASS: 'wipg rxnc secw sndt',
        ALERT_FROM_EMAIL: 'alerts@solar-manufacturing.com',
        ALERT_TO_EMAIL: 'caleblong1223@gmail.com'
      },
      
      // Logging
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      
      // Process management
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 4000,
      
      // Ignore files/folders
      ignore_watch: [
        'node_modules',
        'logs',
        'frontend/dist',
        '.git',
        '*.log'
      ],
      
      // Advanced settings
      kill_timeout: 5000,
      listen_timeout: 3000,
      shutdown_with_message: true,
      
      // Health check (if implemented)
      // health_check_grace_period: 3000,
      // health_check_fatal_exceptions: true
    }
  ]
};
