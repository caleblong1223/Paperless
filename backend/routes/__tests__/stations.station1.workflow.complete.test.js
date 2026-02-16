const request = require('supertest');
const express = require('express');

let app;

beforeAll(async () => {
  jest.resetModules();
  process.env.TEST_STATION_WORKFLOW_MODE = 'in-memory';
  const stationConfigService = (await import('../../services/stationConfigService.js')).default;
  if (!stationConfigService.initialized) {
    await stationConfigService.initialize();
  }
  const stationCriteriaConfigService = (await import('../../services/stationCriteriaConfig.js')).default;
  if (!stationCriteriaConfigService.initialized) {
    await stationCriteriaConfigService.initialize();
  }
  const stationsModule = await import('../../routes/stations.js');
  stationsModule.setWorkflowMockMode(true);
  const stationsRouter = stationsModule.default;
  app = express();
  app.use(express.json());
  app.use('/api/v1/stations', stationsRouter);
});

afterAll(async () => {
  delete process.env.TEST_STATION_WORKFLOW_MODE;
  const stationsModule = await import('../../routes/stations.js');
  stationsModule.setWorkflowMockMode(false);
});

describe('Station 1 workflow end-to-end completion', () => {

  test('Complete all steps and reach completed state', async () => {
    const barcode = 'COMPLETE-FLOW-001';

    // Scan initializes workflow
    const scanRes = await request(app)
      .post('/api/v1/stations/1/scan')
      .send({ barcode });
    // Sanity check in case workflow mock isn't enabled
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


