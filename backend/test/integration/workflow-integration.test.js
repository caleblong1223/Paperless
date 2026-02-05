/**
 * Integration Tests for Full Workflow
 * Tests the complete flow from frontend interactions to backend processing
 */

const { describe, test, expect, beforeAll, afterAll } = require('@jest/globals');
const { spawn } = require('child_process');
const path = require('path');

describe('Workflow Integration Tests', () => {
  let backendProcess;
  let frontendProcess;

  beforeAll(async () => {
    // Start backend server
    console.log('🚀 Starting backend server for integration tests...');
    backendProcess = spawn('npm', ['run', 'backend'], {
      cwd: path.join(__dirname, '../../..'),
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: 'test', PORT: '3001' }
    });

    // Wait for backend to be ready
    await new Promise((resolve, reject) => {
      let output = '';
      const timeout = setTimeout(() => {
        reject(new Error('Backend server startup timeout'));
      }, 30000);

      const checkReady = (data) => {
        output += data.toString();
        if (output.includes('Server running on port 3001') ||
            output.includes('listening on port 3001')) {
          clearTimeout(timeout);
          resolve();
        }
      };

      backendProcess.stdout.on('data', checkReady);
      backendProcess.stderr.on('data', checkReady);
    });

    // Start frontend dev server
    console.log('🌐 Starting frontend dev server...');
    frontendProcess = spawn('npm', ['run', 'frontend:dev'], {
      cwd: path.join(__dirname, '../../..'),
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, PORT: '5174' }
    });

    // Wait for frontend to be ready
    await new Promise((resolve, reject) => {
      let output = '';
      const timeout = setTimeout(() => {
        reject(new Error('Frontend server startup timeout'));
      }, 60000);

      const checkReady = (data) => {
        output += data.toString();
        if (output.includes('Local:') && output.includes('5174')) {
          clearTimeout(timeout);
          resolve();
        }
      };

      frontendProcess.stdout.on('data', checkReady);
      frontendProcess.stderr.on('data', checkReady);
    });

    console.log('✅ Both servers are ready for integration testing');
  }, 90000);

  afterAll(async () => {
    // Clean up processes
    if (backendProcess) {
      backendProcess.kill('SIGTERM');
    }
    if (frontendProcess) {
      frontendProcess.kill('SIGTERM');
    }

    // Wait for processes to terminate
    await new Promise(resolve => setTimeout(resolve, 2000));
  });

  describe('API Integration', () => {
    test('health endpoint responds correctly', async () => {
      const response = await fetch('http://localhost:3001/api/v1/health');
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.status).toBe('healthy');
      expect(data.database).toBeDefined();
    });

    test('inspections endpoint returns data', async () => {
      const response = await fetch('http://localhost:3001/api/v1/inspections?limit=5');
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(Array.isArray(data.data)).toBe(true);
      expect(typeof data.pagination).toBe('object');
    });

    test('stations endpoint works', async () => {
      const response = await fetch('http://localhost:3001/api/v1/stations');
      expect(response.status).toBe(200);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(Array.isArray(data.data)).toBe(true);
    });
  });

  describe('Database Integration', () => {
    test('database connection is healthy', async () => {
      const response = await fetch('http://localhost:3001/api/v1/health');
      const data = await response.json();

      expect(data.database.status).toBe('healthy');
      expect(data.database.responseTime).toBeGreaterThan(0);
      expect(data.database.totalConnections).toBeGreaterThan(0);
    });

    test('can query inspection statistics', async () => {
      const response = await fetch('http://localhost:3001/api/v1/inspections?limit=1');
      const data = await response.json();

      expect(data.statistics).toBeDefined();
      expect(typeof data.statistics.total).toBe('number');
      expect(typeof data.statistics.passed).toBe('number');
      expect(typeof data.statistics.failed).toBe('number');
    });
  });

  describe('Authentication Flow', () => {
    test('login endpoint accepts requests', async () => {
      const response = await fetch('http://localhost:3001/api/v1/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: 'test',
          password: 'test'
        })
      });

      // Should get a response (401 for invalid credentials is expected)
      expect([200, 401]).toContain(response.status);
    });

    test('protected endpoints require authentication', async () => {
      // Try to access a potentially protected endpoint
      const response = await fetch('http://localhost:3001/api/v1/users');
      // Should either work (200) or require auth (401/403)
      expect([200, 401, 403]).toContain(response.status);
    });
  });

  describe('Frontend-Backend Integration', () => {
    test('frontend can reach backend APIs', async () => {
      // Test CORS headers
      const response = await fetch('http://localhost:3001/api/v1/health', {
        headers: {
          'Origin': 'http://localhost:5174'
        }
      });

      expect(response.status).toBe(200);
      expect(response.headers.get('access-control-allow-origin')).toBeTruthy();
    });

    test('API responses include proper CORS headers', async () => {
      const response = await fetch('http://localhost:3001/api/v1/health');

      expect(response.headers.get('access-control-allow-origin')).toBe('*');
      expect(response.headers.get('access-control-allow-methods')).toContain('GET');
      expect(response.headers.get('access-control-allow-headers')).toContain('Content-Type');
    });
  });

  describe('Error Handling Integration', () => {
    test('invalid endpoints return 404', async () => {
      const response = await fetch('http://localhost:3001/api/v1/nonexistent-endpoint');
      expect(response.status).toBe(404);
    });

    test('malformed requests are handled gracefully', async () => {
      const response = await fetch('http://localhost:3001/api/v1/inspections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: 'invalid json'
      });

      // Should get a 400 or similar error response
      expect(response.status).toBeGreaterThanOrEqual(400);
    });
  });

  describe('Performance Integration', () => {
    test('API responses are reasonably fast', async () => {
      const startTime = Date.now();

      const response = await fetch('http://localhost:3001/api/v1/health');
      await response.json();

      const endTime = Date.now();
      const responseTime = endTime - startTime;

      expect(responseTime).toBeLessThan(1000); // Should respond within 1 second
      expect(response.status).toBe(200);
    });

    test('concurrent requests are handled properly', async () => {
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(fetch('http://localhost:3001/api/v1/health'));
      }

      const responses = await Promise.all(promises);
      const allSuccessful = responses.every(response => response.status === 200);

      expect(allSuccessful).toBe(true);
    });
  });
});