import request from 'supertest';
import { createTestApp } from '../../test/utils/mockServer.js';

jest.mock('../../services/stationCriteriaConfig.js', () => ({
  __esModule: true,
  default: {
    getStationConfig: jest.fn()
  }
}));

let app;
let stationCriteriaConfigService;

beforeAll(async () => {
  app = await createTestApp();
  ({ default: stationCriteriaConfigService } = await import('../../services/stationCriteriaConfig.js'));
  const stationsRouter = (await import('../../routes/stations.js')).default;
  app.use('/api/v1/stations', stationsRouter);
});

describe('GET /api/v1/stations/:id/criteria', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns criteria for STATION_1 LINE_1', async () => {
    const line1Config = {
      name: 'Assembly & EL',
      description: 'Line 1 config',
      criteria: {
        pass: [{ id: 'mirror_examination', label: 'Mirror Examination' }],
        fail: [{ id: 'solder_issue', label: 'Solder Issue' }]
      },
      qualityThresholds: { minScore: 90 },
      requiresOperatorConfirmation: true
    };

    const line2Config = {
      name: 'Assembly & EL',
      description: 'Line 2 config',
      criteria: {
        pass: [{ id: 'line2_specific', label: 'Line 2 Specific' }],
        fail: []
      },
      qualityThresholds: { minScore: 85 },
      requiresOperatorConfirmation: false
    };

    stationCriteriaConfigService.getStationConfig
      .mockReturnValueOnce(line1Config)
      .mockReturnValueOnce(line2Config);

    const res = await request(app).get('/api/v1/stations/1/criteria?line=LINE_1');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.criteria.pass).toHaveLength(1);
    expect(res.body.data.criteria.fail).toHaveLength(1);
    expect(res.body.data.notApplicable.pass).toEqual([{ id: 'line2_specific', label: 'Line 2 Specific' }]);
  });

  it('includes notApplicable derived from opposite line', async () => {
    const line1Config = {
      name: 'Framing',
      description: 'Line 1 config',
      criteria: {
        pass: [{ id: 'trimmed', label: 'Trimmed' }],
        fail: []
      },
      qualityThresholds: {},
      requiresOperatorConfirmation: false
    };

    const line2Config = {
      name: 'Framing',
      description: 'Line 2 config',
      criteria: {
        pass: [{ id: 'alignment', label: 'Alignment' }],
        fail: [{ id: 'cosmetic', label: 'Cosmetic Issue' }]
      },
      qualityThresholds: {},
      requiresOperatorConfirmation: false
    };

    stationCriteriaConfigService.getStationConfig
      .mockReturnValueOnce(line1Config)
      .mockReturnValueOnce(line2Config);

    const res = await request(app).get('/api/v1/stations/2/criteria?line=LINE_1');
    expect(res.status).toBe(200);
    expect(res.body.data.notApplicable.pass).toEqual([{ id: 'alignment', label: 'Alignment' }]);
    expect(res.body.data.notApplicable.fail).toEqual([{ id: 'cosmetic', label: 'Cosmetic Issue' }]);
  });
});
