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

describe('Station 1 - Assembly & EL Integration', () => {

  test('GET /api/v1/stations/1 returns station info', async () => {
    const res = await request(app).get('/api/v1/stations/1');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ id: 1, name: expect.any(String), type: 'ASSEMBLY_EL' });
  });

  test('GET workflow steps for ASSEMBLY_EL returns expected steps', async () => {
    const res = await request(app).get('/api/v1/stations/workflow/ASSEMBLY_EL/steps');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    const names = res.body.data.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(['Glass Placement', 'Barcode Application', 'Initial Visual Inspection']))
  });

  test('GET criteria for step 1003 includes mirror exam on LINE_1 only', async () => {
    const resLine1 = await request(app).get('/api/v1/stations/workflow/steps/1003/criteria?line=LINE_1');
    expect(resLine1.status).toBe(200);
    const names1 = resLine1.body.data.map((c) => c.id);
    expect(names1).toContain('mirror_examination');

    const resLine2 = await request(app).get('/api/v1/stations/workflow/steps/1003/criteria?line=LINE_2');
    expect(resLine2.status).toBe(200);
    const names2 = resLine2.body.data.map((c) => c.id);
    expect(names2).not.toContain('mirror_examination');
  });

  test('Scan -> Inspect advances workflow to next step', async () => {
    // Scan to initialize workflow
    const scanRes = await request(app)
      .post('/api/v1/stations/1/scan')
      .send({ barcode: 'TESTBARCODE123' });
    expect(scanRes.status).toBe(200);
    expect(scanRes.body.success).toBe(true);

    // Complete first step
    const inspectRes = await request(app)
      .post('/api/v1/stations/1/inspect')
      .send({ panelId: 'TESTBARCODE123', result: 'PASS', criteria: {} });
    expect(inspectRes.status).toBe(200);
    expect(inspectRes.body.success).toBe(true);
    const { nextStep, workflowState } = inspectRes.body.data || {};
    expect(nextStep?.name).toBe('Barcode Application');
    expect(workflowState?.steps?.find((s) => s.name === 'Glass Placement')?.status).toBe('COMPLETED');
    expect(workflowState?.steps?.find((s) => s.name === 'Barcode Application')?.status).toBe('IN_PROGRESS');
  });
});


