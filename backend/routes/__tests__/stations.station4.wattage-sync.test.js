import request from 'supertest';
import express from 'express';
import db from '../../config/database.js';

describe('Station 4 wattage synchronization', () => {
  let app;
  let stationsModule;
  let querySpy;
  const executedSql = [];

  beforeAll(async () => {
    delete process.env.TEST_STATION_WORKFLOW_MODE;

    const stationConfigService = (await import('../../services/stationConfigService.js')).default;
    if (!stationConfigService.initialized) {
      await stationConfigService.initialize();
    }

    const stationCriteriaConfigService = (await import('../../services/stationCriteriaConfig.js')).default;
    if (!stationCriteriaConfigService.initialized) {
      await stationCriteriaConfigService.initialize();
    }

    stationsModule = await import('../stations.js');
    stationsModule.setWorkflowMockMode(false);

    app = express();
    app.use(express.json());
    app.use('/api/v1/stations', stationsModule.default);
  });

  afterAll(() => {
    if (stationsModule?.setWorkflowMockMode) {
      stationsModule.setWorkflowMockMode(false);
    }
  });

  beforeEach(() => {
    executedSql.length = 0;
    querySpy = jest.spyOn(db, 'query').mockImplementation(async (sql, params = []) => {
      const normalized = String(sql).replace(/\s+/g, ' ').trim().toLowerCase();
      executedSql.push(normalized);

      if (normalized.includes('select id from stations where station_number = $1 and line = $2 limit 1')) {
        const stationNumber = Number(params[0]);
        return { rows: [{ id: 100 + stationNumber }] };
      }
      if (normalized.includes('select line_assignment from panels where id = $1')) {
        return { rows: [{ line_assignment: 'LINE_1' }] };
      }
      if (normalized.includes('select 1 from inspections where panel_id = $1 and station_id = $2 and overall_result = true limit 1')) {
        return { rows: [{ '?column?': 1 }] };
      }
      if (normalized.includes('select coalesce(max(station_number), 0) as max_num from stations where line = $1')) {
        return { rows: [{ max_num: 4 }] };
      }
      if (normalized.includes('select id, station_number from stations where line = $1 order by station_number')) {
        return {
          rows: [
            { id: 101, station_number: 1 },
            { id: 102, station_number: 2 },
            { id: 103, station_number: 3 },
            { id: 104, station_number: 4 }
          ]
        };
      }
      if (normalized.includes('select station_id from inspections where panel_id = $1 and overall_result = true and station_id = any')) {
        return { rows: [{ station_id: 101 }, { station_id: 102 }, { station_id: 103 }] };
      }
      if (normalized.includes('select id, status, current_station_id, panel_type from panels where id = $1')) {
        return { rows: [{ id: params[0], status: 'IN_PROGRESS', current_station_id: 104, panel_type: '220WT' }] };
      }
      if (normalized.includes('select id from users where username = $1 limit 1')) {
        return { rows: [{ id: 1 }] };
      }
      if (normalized.startsWith('insert into inspections')) {
        return { rows: [{ id: 999 }] };
      }
      if (normalized.includes('select barcode from panels where id = $1')) {
        return { rows: [{ barcode: 'CRS26WT7200019' }] };
      }
      if (normalized.includes('select barcode, mo_id from panels where id = $1')) {
        return { rows: [{ barcode: 'CRS26WT7200019', mo_id: 'MO-TEST' }] };
      }
      if (normalized.includes('select wattage_pmax from inspections where id = $1')) {
        return { rows: [{ wattage_pmax: 225 }] };
      }

      return { rows: [] };
    });
  });

  afterEach(() => {
    if (querySpy) {
      querySpy.mockRestore();
    }
  });

  test('uses station 4 inspection wattage as authoritative and syncs pallet snapshot', async () => {
    const response = await request(app)
      .post('/api/v1/stations/4/inspect')
      .send({
        panelId: 'PANEL-1',
        result: 'PASS',
        line: 'LINE_1',
        wattage: 225,
        criteria: {
          wattage_measured: true,
          vmp_measured: true,
          imp_measured: true
        }
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(
      executedSql.some(sql =>
        sql.includes('update panels set wattage_pmax = coalesce(i.wattage_pmax, panels.wattage_pmax)')
      )
    ).toBe(true);
    expect(
      executedSql.some(sql => sql.includes('update pallet_panels pp set panel_wattage = i.wattage_pmax'))
    ).toBe(true);
    expect(
      executedSql.some(sql =>
        sql.includes('update panels set status = $1, updated_at = current_timestamp, wattage_pmax = $2 where id = $3')
      )
    ).toBe(true);
    expect(
      executedSql.some(sql => sql.includes('update pallet_panels set panel_wattage = $1 where panel_id = $2'))
    ).toBe(true);
    expect(
      executedSql.some(sql =>
        sql.includes('update panels set status = $1, updated_at = current_timestamp, wattage_pmax = coalesce(wattage_pmax, $2) where id = $3')
      )
    ).toBe(false);
  });
});
