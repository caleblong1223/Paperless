import request from 'supertest';
import express from 'express';

var mockDbClient;
var mockGetClient;

jest.mock('../../middleware/auth.js', () => ({
  __esModule: true,
  authenticateToken: (req, _res, next) => {
    req.user = { id: 'test-user-id' };
    next();
  },
  authorizeRole: () => (_req, _res, next) => next()
}));

jest.mock('../../config/database.js', () => {
  mockGetClient = jest.fn(async () => mockDbClient);
  return {
    __esModule: true,
    databaseManager: {
      getClient: mockGetClient
    }
  };
});

import reworkRouter from '../rework.js';

describe('Rework Routes', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/rework', reworkRouter);

  beforeEach(() => {
    jest.clearAllMocks();
    mockDbClient = undefined;
  });

  test('POST /api/v1/rework/:panelId/complete sets current_station_id from re_entry_station_id when FIXED', async () => {
    const client = {
      query: jest.fn(async (queryText) => {
        if (queryText === 'BEGIN' || queryText === 'COMMIT' || queryText === 'ROLLBACK') return { rows: [] };

        if (queryText.includes('FROM rework_queue rq') && queryText.includes('JOIN panels p')) {
          return {
            rows: [{
              id: 'rq-1',
              panel_id: 'panel-1',
              re_entry_station_id: 33,
              failure_station_id: 22,
              panel_current_station_id: 11
            }]
          };
        }

        if (queryText.includes('SELECT station_number, name FROM stations')) {
          return { rows: [{ station_number: 3, name: 'Station 3 - Junction Box' }] };
        }

        return { rows: [] };
      }),
      release: jest.fn()
    };
    mockDbClient = client;

    const response = await request(app)
      .post('/api/v1/rework/panel-1/complete')
      .send({ outcome: 'FIXED', notes: 'fixed in test' })
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.outcome).toBe('FIXED');
    expect(response.body.data.reEntryStationId).toBe(33);
    expect(response.body.data.reEntryStationNumber).toBe(3);

    const updatePanelsCall = client.query.mock.calls.find(([sql]) =>
      typeof sql === 'string' && sql.includes('UPDATE panels')
    );
    expect(updatePanelsCall).toBeDefined();
    expect(updatePanelsCall[0]).toContain('current_station_id = COALESCE($2, current_station_id)');
    expect(updatePanelsCall[1]).toEqual(['panel-1', 33]);
    expect(client.release).toHaveBeenCalled();
  });

  test('POST /api/v1/rework/:panelId/complete falls back to failure_station_id when re_entry_station_id is missing', async () => {
    const client = {
      query: jest.fn(async (queryText) => {
        if (queryText === 'BEGIN' || queryText === 'COMMIT' || queryText === 'ROLLBACK') return { rows: [] };

        if (queryText.includes('FROM rework_queue rq') && queryText.includes('JOIN panels p')) {
          return {
            rows: [{
              id: 'rq-2',
              panel_id: 'panel-2',
              re_entry_station_id: null,
              failure_station_id: 44,
              panel_current_station_id: 11
            }]
          };
        }

        if (queryText.includes('SELECT station_number, name FROM stations')) {
          return { rows: [{ station_number: 4, name: 'Station 4 - Performance' }] };
        }

        return { rows: [] };
      }),
      release: jest.fn()
    };
    mockDbClient = client;

    const response = await request(app)
      .post('/api/v1/rework/panel-2/complete')
      .send({ outcome: 'FIXED', notes: 'fixed in test' })
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.reEntryStationId).toBe(44);
    expect(response.body.data.reEntryStationNumber).toBe(4);

    const updatePanelsCall = client.query.mock.calls.find(([sql]) =>
      typeof sql === 'string' && sql.includes('UPDATE panels')
    );
    expect(updatePanelsCall).toBeDefined();
    expect(updatePanelsCall[1]).toEqual(['panel-2', 44]);
    expect(client.release).toHaveBeenCalled();
  });
});
