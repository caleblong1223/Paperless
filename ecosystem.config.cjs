/**
 * PM2 Ecosystem Configuration
 * Solar Panel Production Tracking System
 * 
 * Usage:
 *   pm2 start ecosystem.config.cjs
 *   pm2 save
 *   pm2 startup systemd
 * 
 * Note: This file uses .cjs extension because the project uses ES modules
 * (package.json has "type": "module"), so CommonJS files need .cjs extension
 */

module.exports = {
  apps: [
    {
      name: 'solar-panel-backend',
      script: './backend/server.js',
      instances: 1, // Use 2 instances for load balancing (adjust based on CPU cores)
      exec_mode: 'cluster',
      
      // Environment variables
      env: {
        NODE_ENV: 'production',
        PORT: 3000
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
