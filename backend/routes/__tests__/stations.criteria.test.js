/**
 * Station Criteria API Tests
 * Tests for station criteria validation endpoints
 */

import request from 'supertest';
import express from 'express';

jest.mock('../../services/stationCriteriaValidation.js', () => {
  const validateStationCriteria = jest.fn();
  const getStationCriteriaConfig = jest.fn();
  const getAllStationCriteriaConfigs = jest.fn();
  const validateBatchCriteria = jest.fn();
  const getValidationStatistics = jest.fn();

  return {
    __esModule: true,
    default: {
      validateStationCriteria,
      getStationCriteriaConfig,
      getAllStationCriteriaConfigs,
      validateBatchCriteria,
      getValidationStatistics
    }
  };
});

import stationsRouter from '../stations.js';
import stationCriteriaValidationEngine from '../../services/stationCriteriaValidation.js';

const app = express();
app.use(express.json());
app.use('/api/v1/stations', stationsRouter);

describe('Station Criteria API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/stations/:id/validate-criteria', () => {
    test('should validate Station 1 criteria for LINE_1', async () => {
      stationCriteriaValidationEngine.validateStationCriteria.mockReturnValue({
        stationId: 'STATION_1',
        line: 'LINE_1',
        overallResult: 'PASS',
        percentageScore: 100
      });

      const response = await request(app)
        .post('/api/v1/stations/STATION_1/validate-criteria')
        .send({
          line: 'LINE_1',
          criteriaData: {
            solderJoints: true,
            stringSpacing: true,
            polarity: true,
            nubsTrimmed: true,
            insulation: true,
            elTest: true,
            mirrorExamination: true
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual({
        stationId: 'STATION_1',
        line: 'LINE_1',
        overallResult: 'PASS',
        percentageScore: 100
      });
      expect(stationCriteriaValidationEngine.validateStationCriteria).toHaveBeenCalledWith(
        'STATION_1',
        'LINE_1',
        expect.any(Object)
      );
    });

    test('should validate Station 1 criteria for LINE_2 without mirror examination', async () => {
      stationCriteriaValidationEngine.validateStationCriteria.mockReturnValue({
        stationId: 'STATION_1',
        line: 'LINE_2',
        overallResult: 'PASS',
        percentageScore: 100
      });

      const response = await request(app)
        .post('/api/v1/stations/STATION_1/validate-criteria')
        .send({
          line: 'LINE_2',
          criteriaData: {
            solderJoints: true,
            stringSpacing: true,
            polarity: true,
            nubsTrimmed: true,
            insulation: true,
            elTest: true
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual({
        stationId: 'STATION_1',
        line: 'LINE_2',
        overallResult: 'PASS',
        percentageScore: 100
      });
    });

    test('should validate Station 3 criteria for LINE_2 with second EL test', async () => {
      stationCriteriaValidationEngine.validateStationCriteria.mockReturnValue({
        stationId: 'STATION_3',
        line: 'LINE_2',
        overallResult: 'PASS',
        percentageScore: 100
      });

      const response = await request(app)
        .post('/api/v1/stations/STATION_3/validate-criteria')
        .send({
          line: 'LINE_2',
          criteriaData: {
            pottingGel: true,
            jboxSoldered: true,
            elTested: true,
            barcodeVerified: true,
            evaAlignment: true,
            secondElTest: true
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.overallResult).toBe('PASS');
      expect(response.body.data.percentageScore).toBe(100);
    });

    test('should validate Station 4 criteria with numeric wattage', async () => {
      stationCriteriaValidationEngine.validateStationCriteria.mockReturnValue({
        stationId: 'STATION_4',
        line: 'LINE_1',
        overallResult: 'PASS',
        percentageScore: 100
      });

      const response = await request(app)
        .post('/api/v1/stations/STATION_4/validate-criteria')
        .send({
          line: 'LINE_1',
          criteriaData: {
            wattageVerification: 350,
            highPotTest: true,
            stickerApplied: true,
            labeling: true,
            cellIntegrity: true,
            frameInspection: true,
            continuity: true,
            glassClean: true,
            spacing: true,
            insulation: true,
            lamination: true
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.overallResult).toBe('PASS');
      expect(response.body.data.percentageScore).toBe(100);
    });

    test('should fail validation with missing criteria', async () => {
      stationCriteriaValidationEngine.validateStationCriteria.mockReturnValue({
        stationId: 'STATION_1',
        line: 'LINE_1',
        overallResult: 'FAIL',
        percentageScore: 75,
        errors: ['stringSpacing failed', 'missing criteria']
      });

      const response = await request(app)
        .post('/api/v1/stations/STATION_1/validate-criteria')
        .send({
          line: 'LINE_1',
          criteriaData: {
            solderJoints: true,
            stringSpacing: false // Failed
            // Missing other required criteria
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.overallResult).toBe('FAIL');
      expect(response.body.data.errors).toContain('stringSpacing failed');
      expect(response.body.data.percentageScore).toBeLessThan(100);
    });

    test('should return 400 for missing line', async () => {
      const response = await request(app)
        .post('/api/v1/stations/STATION_1/validate-criteria')
        .send({
          criteriaData: {
            solderJoints: true,
            stringSpacing: true
          }
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required field: line');
      expect(response.body.code).toBe('MISSING_LINE');
    });

    test('should return 400 for missing criteria data', async () => {
      const response = await request(app)
        .post('/api/v1/stations/STATION_1/validate-criteria')
        .send({
          line: 'LINE_1'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing required field: criteriaData');
      expect(response.body.code).toBe('MISSING_CRITERIA_DATA');
    });
  });

  describe('GET /api/v1/stations/:id/criteria-config', () => {
    test('should get Station 1 criteria configuration for LINE_1', async () => {
      stationCriteriaValidationEngine.getStationCriteriaConfig.mockReturnValue({
        stationId: 'STATION_1',
        line: 'LINE_1',
        stationName: 'Assembly & EL',
        criteria: [],
        lineSpecificCriteria: []
      });

      const response = await request(app)
        .get('/api/v1/stations/STATION_1/criteria-config?line=LINE_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual({
        stationId: 'STATION_1',
        line: 'LINE_1',
        stationName: 'Assembly & EL',
        criteria: [],
        lineSpecificCriteria: []
      });
    });

    test('should get Station 3 criteria configuration for LINE_2', async () => {
      stationCriteriaValidationEngine.getStationCriteriaConfig.mockReturnValue({
        stationId: 'STATION_3',
        line: 'LINE_2',
        stationName: 'Junction Box',
        criteria: [],
        lineSpecificCriteria: []
      });

      const response = await request(app)
        .get('/api/v1/stations/STATION_3/criteria-config?line=LINE_2')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.stationId).toBe('STATION_3');
      expect(response.body.data.line).toBe('LINE_2');
      expect(response.body.data.stationName).toBe('Junction Box');
    });

    test('should default to LINE_1 when no line specified', async () => {
      stationCriteriaValidationEngine.getStationCriteriaConfig.mockReturnValue({
        stationId: 'STATION_1',
        line: 'LINE_1',
        stationName: 'Assembly & EL',
        criteria: [],
        lineSpecificCriteria: []
      });

      const response = await request(app)
        .get('/api/v1/stations/STATION_1/criteria-config')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.line).toBe('LINE_1');
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .get('/api/v1/stations/STATION_1/criteria-config?line=INVALID_LINE')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
      expect(response.body.validValues).toEqual(['LINE_1', 'LINE_2']);
    });
  });

  describe('GET /api/v1/stations/criteria-configs', () => {
    test('should get all station criteria configurations', async () => {
      stationCriteriaValidationEngine.getAllStationCriteriaConfigs.mockReturnValue({
        STATION_1: { stationName: 'Assembly & EL' },
        STATION_2: { stationName: 'Framing' },
        STATION_3: { stationName: 'Junction Box' },
        STATION_4: { stationName: 'Performance & Final' }
      });

      const response = await request(app)
        .get('/api/v1/stations/criteria-configs')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data).toHaveProperty('STATION_1');
      expect(response.body.data).toHaveProperty('STATION_2');
      expect(response.body.data).toHaveProperty('STATION_3');
      expect(response.body.data).toHaveProperty('STATION_4');
      
      expect(response.body.data.STATION_1.stationName).toBe('Assembly & EL');
      expect(response.body.data.STATION_2.stationName).toBe('Framing');
      expect(response.body.data.STATION_3.stationName).toBe('Junction Box');
      expect(response.body.data.STATION_4.stationName).toBe('Performance & Final');
    });
  });

  describe('POST /api/v1/stations/validate-batch', () => {
    test('should validate multiple criteria at once', async () => {
      const batchResults = [
        { stationId: 'STATION_1', overallResult: 'PASS' },
        { stationId: 'STATION_2', overallResult: 'FAIL' }
      ];
      const statistics = { passRate: 50 };

      stationCriteriaValidationEngine.validateBatchCriteria.mockReturnValue(batchResults);
      stationCriteriaValidationEngine.getValidationStatistics.mockReturnValue(statistics);

      const validationRequests = [
        {
          stationId: 'STATION_1',
          line: 'LINE_1',
          criteriaData: {
            solderJoints: true,
            stringSpacing: true,
            polarity: true,
            nubsTrimmed: true,
            insulation: true,
            elTest: true,
            mirrorExamination: true
          }
        },
        {
          stationId: 'STATION_2',
          line: 'LINE_1',
          criteriaData: {
            panelTrimmed: true,
            panelCleaned: true,
            barcodeVerified: true,
            noVisibleFlaws: false // This one should fail
          }
        }
      ];

      const response = await request(app)
        .post('/api/v1/stations/validate-batch')
        .send({ validationRequests })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.results).toHaveLength(2);
      expect(response.body.data.statistics).toBeDefined();
      expect(response.body.data.results[0].overallResult).toBe('PASS');
      expect(response.body.data.results[1].overallResult).toBe('FAIL');
    });

    test('should return 400 for missing validation requests', async () => {
      const response = await request(app)
        .post('/api/v1/stations/validate-batch')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing or invalid validationRequests array');
      expect(response.body.code).toBe('MISSING_VALIDATION_REQUESTS');
    });

    test('should return 400 for empty validation requests array', async () => {
      const response = await request(app)
        .post('/api/v1/stations/validate-batch')
        .send({ validationRequests: [] })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Missing or invalid validationRequests array');
      expect(response.body.code).toBe('MISSING_VALIDATION_REQUESTS');
    });
  });
});
