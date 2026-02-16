const request = require('supertest');
const express = require('express');

let app;

beforeAll(async () => {
  const stationsModule = await import('../../routes/stations.js');
  const stationsRouter = stationsModule.default;
  app = express();
  app.use(express.json());
  app.use('/api/v1/stations', stationsRouter);
});

describe('Station 1 negative-path cases', () => {

  test('GET criteria invalid stepId returns 400', async () => {
    const res = await request(app).get('/api/v1/stations/workflow/steps/not-a-number/criteria');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('INVALID_STEP_ID');
  });

  test('POST inspect missing panelId returns 400', async () => {
    const res = await request(app).post('/api/v1/stations/1/inspect').send({ result: 'PASS' });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('MISSING_FIELDS');
  });

  test('POST next-panel with empty queue returns 404', async () => {
    const res = await request(app).post('/api/v1/stations/1/next-panel');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('QUEUE_EMPTY');
  });
});


