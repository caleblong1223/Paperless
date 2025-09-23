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

describe('Station 1 workflow end-to-end completion', () => {

  test('Complete all steps and reach completed state', async () => {
    const barcode = 'COMPLETE-FLOW-001';

    // Scan initializes workflow
    const scanRes = await request(app)
      .post('/api/v1/stations/1/scan')
      .send({ barcode });
    expect(scanRes.status).toBe(200);

    // Step 1 -> Step 2
    const step1 = await request(app)
      .post('/api/v1/stations/1/inspect')
      .send({ panelId: barcode, result: 'PASS', criteria: {} });
    expect(step1.status).toBe(200);
    expect(step1.body.data?.nextStep?.name).toBe('Barcode Application');

    // Step 2 -> Step 3
    const step2 = await request(app)
      .post('/api/v1/stations/1/inspect')
      .send({ panelId: barcode, result: 'PASS', criteria: {} });
    expect(step2.status).toBe(200);
    expect(step2.body.data?.nextStep?.name).toBe('Initial Visual Inspection');

    // Step 3 -> Completed (no nextStep)
    const step3 = await request(app)
      .post('/api/v1/stations/1/inspect')
      .send({ panelId: barcode, result: 'PASS', criteria: {} });
    expect(step3.status).toBe(200);
    expect(step3.body.data?.nextStep).toBeFalsy();
    expect(step3.body.data?.workflowState?.isCompleted).toBe(true);
  });
});


