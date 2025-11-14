import request from 'supertest';
import { createTestApp } from '../../test/utils/mockServer.js';

const app = createTestApp();

describe.skip('GET /api/v1/stations/:id/criteria', () => {
  // TODO(legacy-tests): API contract changed with PRD station criteria overhaul; add new integration tests once finalized.
  it('returns criteria for STATION_1 LINE_1', async () => {
    const res = await request(app).get('/api/v1/stations/1/criteria?line=LINE_1');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('criteria');
    expect(Array.isArray(res.body.data.criteria.pass)).toBe(true);
    expect(Array.isArray(res.body.data.criteria.fail)).toBe(true);
  });

  it('includes notApplicable derived from opposite line', async () => {
    const res = await request(app).get('/api/v1/stations/2/criteria?line=LINE_1');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('notApplicable');
    expect(res.body.data.notApplicable).toHaveProperty('pass');
    expect(res.body.data.notApplicable).toHaveProperty('fail');
  });
});


