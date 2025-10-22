/**
 * Backend Health Check Script
 * Used by Docker to monitor container health
 * Task 24.1 - Backend Dockerfile
 */

import http from 'http';

const options = {
  host: process.env.HEALTHCHECK_HOST || 'localhost',
  port: process.env.PORT || 5000,
  timeout: 3000,
  path: '/api/health',
  method: 'GET'
};

const request = http.request(options, (res) => {
  console.log(`Health check status: ${res.statusCode}`);
  
  if (res.statusCode === 200) {
    process.exit(0); // Healthy
  } else {
    console.error(`Health check failed with status ${res.statusCode}`);
    process.exit(1); // Unhealthy
  }
});

request.on('error', (err) => {
  console.error(`Health check error: ${err.message}`);
  process.exit(1); // Unhealthy
});

request.on('timeout', () => {
  console.error('Health check timeout');
  request.destroy();
  process.exit(1); // Unhealthy
});

request.end();

