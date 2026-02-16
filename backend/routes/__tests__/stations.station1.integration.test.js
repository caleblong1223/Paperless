const request = require('supertest');
const express = require('express');

let app;

beforeAll(async () => {
  // Force stations router into in-memory workflow mode for tests
  process.env.TEST_STATION_WORKFLOW_MODE = 'in-memory';

  // Initialize station config service before importing routes
  const stationConfigService = (await import('../../services/stationConfigService.js')).default;
  if (!stationConfigService.initialized) {
    await stationConfigService.initialize();
  }
  
  // Initialize station criteria config service
  const stationCriteriaConfigService = (await import('../../services/stationCriteriaConfig.js')).default;
  if (!stationCriteriaConfigService.initialized) {
    await stationCriteriaConfigService.initialize();
  }
  
  const stationsModule = await import('../../routes/stations.js');
  const stationsRouter = stationsModule.default;
  app = express();
  app.use(express.json());
  app.use('/api/v1/stations', stationsRouter);
});

describe('Station 1 - Assembly & EL Integration', () => {

  test('GET /api/v1/stations/1 returns station info', async () => {
    const res = await request(app).get('/api/v1/stations/1');
    if (res.status !== 200) {
      console.error('GET /api/v1/stations/1 error:', res.status, res.body);
    }
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    // The API returns the station ID as a string like "STATION_1_LINE_1"
    expect(res.body.data).toMatchObject({ 
      id: expect.any(String), 
      name: expect.any(String), 
      type: 'ASSEMBLY_EL' 
    });
    expect(res.body.data.id).toContain('STATION_1');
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
      .send({ barcode: 'CRS24WT3600001' }); // Use a valid barcode format
    if (scanRes.status !== 200) {
      // Use process.stdout.write to bypass console mocking
      process.stdout.write(`\nPOST /api/v1/stations/1/scan error: ${scanRes.status}\n`);
      process.stdout.write(JSON.stringify(scanRes.body, null, 2) + '\n');
    }
    expect(scanRes.status).toBe(200);
    expect(scanRes.body.success).toBe(true);

    // Complete first step
    const panelId = scanRes.body.data?.id || scanRes.body.data?.barcode || 'CRS24WT3600001';
    const inspectRes = await request(app)
      .post('/api/v1/stations/1/inspect')
      .send({ panelId: panelId, result: 'PASS', criteria: {} });
    expect(inspectRes.status).toBe(200);
    expect(inspectRes.body.success).toBe(true);
    const { nextStep, workflowState } = inspectRes.body.data || {};
    expect(nextStep?.name).toBe('Barcode Application');
    expect(workflowState?.steps?.find((s) => s.name === 'Glass Placement')?.status).toBe('COMPLETED');
    expect(workflowState?.steps?.find((s) => s.name === 'Barcode Application')?.status).toBe('IN_PROGRESS');
  });
});


