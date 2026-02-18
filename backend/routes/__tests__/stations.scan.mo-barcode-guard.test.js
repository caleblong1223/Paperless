import request from 'supertest';
import express from 'express';

const mockDbQuery = jest.fn();
const mockCreatePanelFromBarcode = jest.fn();
const mockGetStationById = jest.fn();
const mockInitializeWorkflow = jest.fn();
const mockRouteToStation = jest.fn();

jest.mock('../../middleware/auth.js', () => ({
  authenticateToken: (req, _res, next) => {
    req.user = { id: 'test-user', role: 'SYSTEM_ADMIN' };
    next();
  }
}));

jest.mock('../../middleware/logger.js', () => ({
  ManufacturingLogger: jest.fn().mockImplementation(() => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn()
  }))
}));

jest.mock('../../services/stationConfigService.js', () => ({
  __esModule: true,
  default: {
    getStationById: (...args) => mockGetStationById(...args)
  }
}));

jest.mock('../../services/workflowRoutingService.js', () => ({
  __esModule: true,
  default: {
    initializeWorkflow: (...args) => mockInitializeWorkflow(...args),
    routeToStation: (...args) => mockRouteToStation(...args)
  }
}));

jest.mock('../../services/simplePanelService.js', () => ({
  __esModule: true,
  default: {
    createPanelFromBarcode: (...args) => mockCreatePanelFromBarcode(...args)
  }
}));

jest.mock('../../config/database.js', () => ({
  __esModule: true,
  default: {
    query: (...args) => mockDbQuery(...args)
  }
}));

import stationsRouter from '../stations.js';

describe('Stations scan barcode/MO guard', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/stations', stationsRouter);

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.TEST_STATION_WORKFLOW_MODE = '0';
    mockGetStationById.mockReturnValue({
      id: 'STATION_1_LINE_1',
      stationType: 'ASSEMBLY_EL'
    });
  });

  test('rejects format-valid barcode not present in mo_barcodes', async () => {
    mockDbQuery.mockImplementation(async (sql) => {
      if (typeof sql === 'string' && sql.includes('FROM mo_barcodes mb')) {
        return { rows: [] };
      }
      return { rows: [] };
    });

    const response = await request(app)
      .post('/api/v1/stations/1/scan')
      .send({ barcode: 'CRS26WT72M00025', line: 'LINE_1' })
      .expect(404);

    expect(response.body.success).toBe(false);
    expect(response.body.code).toBe('BARCODE_NOT_IN_MO');
    expect(mockCreatePanelFromBarcode).not.toHaveBeenCalled();
  });

  test('uses exact mo_barcodes association and does not query panel-type MO fallback', async () => {
    mockCreatePanelFromBarcode.mockResolvedValue({
      success: true,
      panel: {
        id: 'panel-1',
        barcode: 'CRS26WT72M00025',
        panel_type: 'TYPE_72',
        wattage_pmax: 500,
        line_assignment: 'LINE_1',
        created_at: new Date().toISOString()
      }
    });

    mockDbQuery.mockImplementation(async (sql) => {
      if (typeof sql !== 'string') return { rows: [] };

      if (sql.includes('FROM mo_barcodes mb') && sql.includes('LEFT JOIN manufacturing_orders')) {
        return { rows: [{ barcode: 'CRS26WT72M00025', mo_id: 999, order_number: 'MO-999' }] };
      }
      if (sql.includes('FROM panels p') && sql.includes('LEFT JOIN pallet_panels')) {
        return { rows: [] };
      }
      if (sql.includes('SELECT id FROM stations WHERE station_number = $1 AND line = $2 LIMIT 1')) {
        return { rows: [{ id: 123 }] };
      }
      return { rows: [] };
    });

    const response = await request(app)
      .post('/api/v1/stations/1/scan')
      .send({ barcode: 'CRS26WT72M00025', line: 'LINE_1' })
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(mockCreatePanelFromBarcode).toHaveBeenCalledTimes(1);

    const moSetCall = mockDbQuery.mock.calls.find(([sql]) =>
      typeof sql === 'string' && sql.includes('UPDATE panels SET mo_id = $1 WHERE id = $2')
    );
    expect(moSetCall).toBeDefined();
    expect(moSetCall[1]).toEqual([999, 'panel-1']);

    const fallbackMoQueryCall = mockDbQuery.mock.calls.find(([sql]) =>
      typeof sql === 'string' && sql.includes("AND status IN ('DRAFT', 'ACTIVE')")
    );
    expect(fallbackMoQueryCall).toBeUndefined();
  });
});
