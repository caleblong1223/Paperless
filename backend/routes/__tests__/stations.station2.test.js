/**
 * Integration Tests for Station 2 Framing Workflow
 * Tests Station 2 specific endpoints and criteria validation
 */

import { jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import stationRoutes from '../stations.js';

// Mock station criteria validation engine
jest.mock('../../services/stationCriteriaValidation.js', () => ({
  __esModule: true,
  default: {
    getStationCriteriaConfig: jest.fn(),
    validateStationCriteria: jest.fn(),
    getAllStationCriteriaConfigs: jest.fn()
  }
}));

import stationCriteriaValidationEngine from '../../services/stationCriteriaValidation.js';

// Mock authentication middleware
const mockAuth = (req, res, next) => {
  req.user = { id: 'test-inspector', role: 'INSPECTOR' };
  next();
};

// Create test app
const app = express();
app.use(express.json());
app.use('/api/v1/stations', mockAuth, stationRoutes);

describe('Station 2 Framing Workflow Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Default mock implementations
    stationCriteriaValidationEngine.getStationCriteriaConfig.mockReturnValue({
      id: 'STATION_2',
      name: 'Framing',
      line: 'LINE_1',
      criteria: []
    });
    
    stationCriteriaValidationEngine.validateStationCriteria.mockReturnValue({
      stationId: 'STATION_2',
      line: 'LINE_1',
      overallResult: 'PASS',
      percentageScore: 100
    });
  });

  describe('GET /api/v1/stations/workflow/FRAMING/steps', () => {
    test('should return Station 2 workflow steps', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/FRAMING/steps')
        .expect(200);
      
      expect(response.body).toEqual({
        success: true,
        data: [
          {
            id: 2001,
            name: 'Panel Trimming',
            description: 'Trim panel edges to exact specifications',
            status: 'PENDING',
            isRequired: true
          },
          {
            id: 2002,
            name: 'Panel Cleaning',
            description: 'Clean panel surfaces thoroughly',
            status: 'PENDING',
            isRequired: true
          },
          {
            id: 2003,
            name: 'Barcode Verification',
            description: 'Verify barcode readability and positioning',
            status: 'PENDING',
            isRequired: true
          },
          {
            id: 2004,
            name: 'Visual Inspection',
            description: 'Check for visible flaws and defects',
            status: 'PENDING',
            isRequired: true
          },
          {
            id: 2005,
            name: 'Frame Assembly',
            description: 'Assemble frame components securely',
            status: 'PENDING',
            isRequired: true
          },
          {
            id: 2006,
            name: 'Quality Validation',
            description: 'Final quality check and validation',
            status: 'PENDING',
            isRequired: true
          }
        ]
      });
    });

    test('should handle case-insensitive station type', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/framing/steps')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(6);
    });

    test('should return 404 for unknown station type', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/UNKNOWN/steps')
        .expect(404);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Workflow steps not found for station type',
        code: 'WORKFLOW_STEPS_NOT_FOUND',
        stationType: 'UNKNOWN'
      });
    });
  });

  describe('GET /api/v1/stations/workflow/steps/:stepId/criteria', () => {
    test('should return criteria for Panel Trimming step (2001)', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/steps/2001/criteria')
        .expect(200);
      
      expect(response.body).toEqual({
        success: true,
        data: [
          {
            id: 'panel_trimmed',
            name: 'Panel Trimmed',
            type: 'VISUAL',
            description: 'Panel edges trimmed to specifications',
            isRequired: true,
            passCondition: 'Within tolerance limits'
          },
          {
            id: 'trim_quality',
            name: 'Trim Quality',
            type: 'VISUAL',
            description: 'Clean, smooth trim edges',
            isRequired: true,
            passCondition: 'No burrs or rough edges'
          },
          {
            id: 'dimension_check',
            name: 'Dimension Check',
            type: 'MEASUREMENT',
            description: 'Dimensions within specification',
            isRequired: true,
            passCondition: 'Within +/- 2mm tolerance'
          }
        ]
      });
    });

    test('should return criteria for Panel Cleaning step (2002)', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/steps/2002/criteria')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      
      const criteria = response.body.data;
      expect(criteria[0].id).toBe('panel_cleaned');
      expect(criteria[1].id).toBe('cleaning_quality');
      expect(criteria[2].id).toBe('drying_complete');
    });

    test('should return criteria for Barcode Verification step (2003)', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/steps/2003/criteria')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      
      const criteria = response.body.data;
      expect(criteria[0].id).toBe('barcode_verified');
      expect(criteria[1].id).toBe('barcode_position');
      expect(criteria[2].id).toBe('barcode_condition');
    });

    test('should return criteria for Visual Inspection step (2004)', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/steps/2004/criteria')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      
      const criteria = response.body.data;
      expect(criteria[0].id).toBe('no_visible_flaws');
      expect(criteria[1].id).toBe('surface_integrity');
      expect(criteria[2].id).toBe('overall_quality');
    });

    test('should return criteria for Frame Assembly step (2005) with line-specific criteria', async () => {
      // Test Line 1 (default)
      const responseLine1 = await request(app)
        .get('/api/v1/stations/workflow/steps/2005/criteria?line=LINE_1')
        .expect(200);
      
      expect(responseLine1.body.success).toBe(true);
      expect(responseLine1.body.data).toHaveLength(5);
      
      const criteriaLine1 = responseLine1.body.data;
      expect(criteriaLine1[0].id).toBe('frame_properly_assembled');
      expect(criteriaLine1[4].id).toBe('mirror_examination_passed');
      
      // Test Line 2
      const responseLine2 = await request(app)
        .get('/api/v1/stations/workflow/steps/2005/criteria?line=LINE_2')
        .expect(200);
      
      expect(responseLine2.body.success).toBe(true);
      expect(responseLine2.body.data).toHaveLength(5);
      
      const criteriaLine2 = responseLine2.body.data;
      expect(criteriaLine2[4].id).toBe('large_panel_handling_verified');
    });

    test('should return criteria for Quality Validation step (2006)', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/steps/2006/criteria')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      
      const criteria = response.body.data;
      expect(criteria[0].id).toBe('final_quality_check');
      expect(criteria[1].id).toBe('documentation_complete');
      expect(criteria[2].id).toBe('ready_for_next_station');
    });

    test('should return 404 for unknown step ID', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/steps/9999/criteria')
        .expect(404);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Criteria not found for step',
        code: 'CRITERIA_NOT_FOUND',
        stepId: 9999
      });
    });

    test('should handle invalid step ID', async () => {
      const response = await request(app)
        .get('/api/v1/stations/workflow/steps/invalid/criteria')
        .expect(400);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Invalid stepId',
        code: 'INVALID_STEP_ID'
      });
    });
  });

  describe('GET /api/v1/stations/2/criteria-config', () => {
    test('should return Station 2 criteria configuration for Line 1', async () => {
      stationCriteriaValidationEngine.getStationCriteriaConfig.mockReturnValue({
        id: 'STATION_2',
        name: 'Framing',
        line: 'LINE_1',
        criteria: []
      });

      const response = await request(app)
        .get('/api/v1/stations/2/criteria-config?line=LINE_1')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.id).toBe('STATION_2');
      expect(response.body.data.name).toBe('Framing');
    });

    test('should return Station 2 criteria configuration for Line 2', async () => {
      stationCriteriaValidationEngine.getStationCriteriaConfig.mockReturnValue({
        id: 'STATION_2',
        name: 'Framing',
        line: 'LINE_2',
        criteria: []
      });

      const response = await request(app)
        .get('/api/v1/stations/2/criteria-config?line=LINE_2')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.id).toBe('STATION_2');
    });

    test('should default to LINE_1 when no line specified', async () => {
      stationCriteriaValidationEngine.getStationCriteriaConfig.mockReturnValue({
        id: 'STATION_2',
        name: 'Framing',
        line: 'LINE_1',
        criteria: []
      });

      const response = await request(app)
        .get('/api/v1/stations/2/criteria-config')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    test('should handle invalid line identifier', async () => {
      const response = await request(app)
        .get('/api/v1/stations/2/criteria-config?line=INVALID')
        .expect(400);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Invalid line identifier',
        code: 'INVALID_LINE',
        validValues: ['LINE_1', 'LINE_2']
      });
    });

    test('should handle case-insensitive line identifiers', async () => {
      stationCriteriaValidationEngine.getStationCriteriaConfig.mockReturnValue({
        id: 'STATION_2',
        name: 'Framing',
        line: 'LINE_2',
        criteria: []
      });

      const response = await request(app)
        .get('/api/v1/stations/2/criteria-config?line=line_2')
        .expect(200);
      
      expect(response.body.success).toBe(true);
    });
  });

  describe('POST /api/v1/stations/2/validate-criteria', () => {
    test('should validate Station 2 criteria successfully', async () => {
      const criteriaData = {
        panel_trimmed: true,
        panel_cleaned: true,
        barcode_verified: true,
        no_visible_flaws: true,
        frame_properly_assembled: true,
        no_frame_damage: true,
        corner_joints_secure: true,
        frame_alignment_correct: true
      };
      
      const response = await request(app)
        .post('/api/v1/stations/2/validate-criteria')
        .send({
          line: 'LINE_1',
          criteriaData
        })
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    test('should validate with line-specific criteria for Line 1', async () => {
      const criteriaData = {
        panel_trimmed: true,
        panel_cleaned: true,
        barcode_verified: true,
        no_visible_flaws: true,
        frame_properly_assembled: true,
        no_frame_damage: true,
        corner_joints_secure: true,
        frame_alignment_correct: true,
        mirror_examination_passed: true
      };
      
      const response = await request(app)
        .post('/api/v1/stations/2/validate-criteria')
        .send({
          line: 'LINE_1',
          criteriaData
        })
        .expect(200);
      
      expect(response.body.success).toBe(true);
    });

    test('should validate with line-specific criteria for Line 2', async () => {
      const criteriaData = {
        panel_trimmed: true,
        panel_cleaned: true,
        barcode_verified: true,
        no_visible_flaws: true,
        frame_properly_assembled: true,
        no_frame_damage: true,
        corner_joints_secure: true,
        frame_alignment_correct: true,
        large_panel_handling_verified: true
      };
      
      const response = await request(app)
        .post('/api/v1/stations/2/validate-criteria')
        .send({
          line: 'LINE_2',
          criteriaData
        })
        .expect(200);
      
      expect(response.body.success).toBe(true);
    });

    test('should return 400 for missing line', async () => {
      const response = await request(app)
        .post('/api/v1/stations/2/validate-criteria')
        .send({
          criteriaData: {}
        })
        .expect(400);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Missing required field: line',
        code: 'MISSING_LINE'
      });
    });

    test('should return 400 for missing criteria data', async () => {
      const response = await request(app)
        .post('/api/v1/stations/2/validate-criteria')
        .send({
          line: 'LINE_1'
        })
        .expect(400);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Missing required field: criteriaData',
        code: 'MISSING_CRITERIA_DATA'
      });
    });

    test('should return 400 for empty criteria data', async () => {
      const response = await request(app)
        .post('/api/v1/stations/2/validate-criteria')
        .send({
          line: 'LINE_1',
          criteriaData: {}
        })
        .expect(400);
      
      expect(response.body).toEqual({
        success: false,
        error: 'Missing required field: criteriaData',
        code: 'MISSING_CRITERIA_DATA'
      });
    });
  });

  describe('Station ID Mapping', () => {
    test('should handle numeric station ID (2)', async () => {
      const response = await request(app)
        .get('/api/v1/stations/2/criteria-config')
        .expect(200);
      
      expect(response.body.success).toBe(true);
    });

    test('should handle string station ID (STATION_2)', async () => {
      const response = await request(app)
        .get('/api/v1/stations/STATION_2/criteria-config')
        .expect(200);
      
      expect(response.body.success).toBe(true);
    });

    test('should handle framing alias', async () => {
      const response = await request(app)
        .get('/api/v1/stations/framing/criteria-config')
        .expect(200);
      
      expect(response.body.success).toBe(true);
    });

    test('should handle FRAMING alias', async () => {
      const response = await request(app)
        .get('/api/v1/stations/FRAMING/criteria-config')
        .expect(200);
      
      expect(response.body.success).toBe(true);
    });
  });

  describe('End-to-End Station 2 Workflow', () => {
    test('should complete full Station 2 workflow', async () => {
      // Step 1: Get workflow steps
      const stepsResponse = await request(app)
        .get('/api/v1/stations/workflow/FRAMING/steps')
        .expect(200);
      
      expect(stepsResponse.body.success).toBe(true);
      expect(stepsResponse.body.data).toHaveLength(6);
      
      // Step 2: Get criteria for each step
      const stepIds = [2001, 2002, 2003, 2004, 2005, 2006];
      
      for (const stepId of stepIds) {
        const criteriaResponse = await request(app)
          .get(`/api/v1/stations/workflow/steps/${stepId}/criteria`)
          .expect(200);
        
        expect(criteriaResponse.body.success).toBe(true);
        expect(criteriaResponse.body.data.length).toBeGreaterThan(0);
      }
      
      // Step 3: Get station configuration
      const configResponse = await request(app)
        .get('/api/v1/stations/2/criteria-config?line=LINE_1')
        .expect(200);
      
      expect(configResponse.body.success).toBe(true);
      
      // Step 4: Validate criteria
      const criteriaData = {
        panel_trimmed: true,
        panel_cleaned: true,
        barcode_verified: true,
        no_visible_flaws: true,
        frame_properly_assembled: true,
        no_frame_damage: true,
        corner_joints_secure: true,
        frame_alignment_correct: true,
        mirror_examination_passed: true
      };
      
      const validateResponse = await request(app)
        .post('/api/v1/stations/2/validate-criteria')
        .send({
          line: 'LINE_1',
          criteriaData
        })
        .expect(200);
      
      expect(validateResponse.body.success).toBe(true);
    });

    test('should handle workflow with fail criteria', async () => {
      const failCriteriaData = {
        panel_trimmed: false,
        panel_cleaned: true,
        barcode_verified: true,
        no_visible_flaws: false,
        frame_properly_assembled: true,
        no_frame_damage: true,
        corner_joints_secure: true,
        frame_alignment_correct: true
      };
      
      const response = await request(app)
        .post('/api/v1/stations/2/validate-criteria')
        .send({
          line: 'LINE_1',
          criteriaData: failCriteriaData
        })
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });
  });
});
