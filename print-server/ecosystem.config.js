/**
 * PM2 Ecosystem Configuration for Print Server
 * 
 * Usage:
 *   pm2 start ecosystem.config.js
 *   pm2 save
 *   pm2 startup
 */

module.exports = {
  apps: [{
    name: 'print-server',
    script: './server.js',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '500M',
    env: {
      NODE_ENV: 'production',
      PORT: 4177
    },
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    // Restart delay in milliseconds
    exp_backoff_restart_delay: 100,
    // Maximum number of restarts within the time window
    max_restarts: 10,
    // Time window for max_restarts (in milliseconds)
    min_uptime: '10s'
  }]
};

