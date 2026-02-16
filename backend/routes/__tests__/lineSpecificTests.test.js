/**
 * Line-Specific Tests API Tests
 * Tests for line-specific test API endpoints
 */

import request from 'supertest';
import express from 'express';
import lineSpecificTestsRouter from '../lineSpecificTests.js';
import lineSpecificTestService from '../../services/lineSpecificTestService.js';

const app = express();
app.use(express.json());
app.use('/api/v1/line-specific-tests', lineSpecificTestsRouter);

describe('Line-Specific Tests API', () => {
  beforeAll(async () => {
    await lineSpecificTestService.initialize();
  });

  describe('GET /api/v1/line-specific-tests/:line', () => {
    test('should get test configuration for LINE_1', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/LINE_1')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.line).toBe('LINE_1');
      expect(response.body.data.applicableTests).toHaveLength(1);
      expect(response.body.data.applicableTests[0].id).toBe('mirror_examination');
      expect(response.body.data.naTests).toHaveLength(1);
      expect(response.body.data.naTests[0].id).toBe('second_el_test');
    });

    test('should get test configuration for LINE_2', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/LINE_2')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.line).toBe('LINE_2');
      expect(response.body.data.applicableTests).toHaveLength(1);
      expect(response.body.data.applicableTests[0].id).toBe('second_el_test');
      expect(response.body.data.naTests).toHaveLength(1);
      expect(response.body.data.naTests[0].id).toBe('mirror_examination');
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/INVALID_LINE')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
      expect(response.body.validValues).toEqual(['LINE_1', 'LINE_2']);
    });
  });

  describe('POST /api/v1/line-specific-tests/:line/validate', () => {
    test('should validate test results for LINE_1 with valid data', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_1/validate')
        .send({
          testResults: {
            mirror_examination: true
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isValid).toBe(true);
      expect(response.body.data.errors).toHaveLength(0);
      expect(response.body.data.applicableTests).toHaveLength(1);
      expect(response.body.data.naTests).toHaveLength(1);
    });

    test('should validate test results for LINE_2 with valid data', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_2/validate')
        .send({
          testResults: {
            second_el_test: true
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isValid).toBe(true);
      expect(response.body.data.errors).toHaveLength(0);
    });

    test('should return validation errors for missing required tests', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_1/validate')
        .send({
          testResults: {}
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isValid).toBe(false);
      expect(response.body.data.errors).toContain('Mirror Examination is required for LINE_1');
    });

    test('should return validation errors for N/A required tests', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_1/validate')
        .send({
          testResults: {
            mirror_examination: null
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.isValid).toBe(false);
      expect(response.body.data.errors).toContain('Mirror Examination is required for LINE_1');
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/INVALID_LINE/validate')
        .send({
          testResults: {}
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
    });
  });

  describe('POST /api/v1/line-specific-tests/:line/process-criteria', () => {
    test('should process criteria data for LINE_1', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_1/process-criteria')
        .send({
          criteriaData: {
            mirror_examination: true,
            second_el_test: true,
            other_criteria: 'value'
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.line).toBe('LINE_1');
      expect(response.body.data.processed.mirror_examination).toBe(true);
      expect(response.body.data.processed.second_el_test).toBe(null); // N/A for LINE_1
      expect(response.body.data.processed.other_criteria).toBe('value');
    });

    test('should process criteria data for LINE_2', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_2/process-criteria')
        .send({
          criteriaData: {
            mirror_examination: true,
            second_el_test: true,
            other_criteria: 'value'
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.line).toBe('LINE_2');
      expect(response.body.data.processed.mirror_examination).toBe(null); // N/A for LINE_2
      expect(response.body.data.processed.second_el_test).toBe(true);
      expect(response.body.data.processed.other_criteria).toBe('value');
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/INVALID_LINE/process-criteria')
        .send({
          criteriaData: {}
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
    });
  });

  describe('POST /api/v1/line-specific-tests/:line/completion', () => {
    test('should calculate completion for LINE_1', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_1/completion')
        .send({
          testResults: {
            mirror_examination: true
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(1);
      expect(response.body.data.completed).toBe(1);
      expect(response.body.data.percentage).toBe(100);
      expect(response.body.data.required).toBe(1);
      expect(response.body.data.completedRequired).toBe(1);
    });

    test('should calculate completion for LINE_2', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_2/completion')
        .send({
          testResults: {
            second_el_test: true
          }
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(1);
      expect(response.body.data.completed).toBe(1);
      expect(response.body.data.percentage).toBe(100);
    });

    test('should calculate partial completion', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/LINE_1/completion')
        .send({
          testResults: {}
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(1);
      expect(response.body.data.completed).toBe(0);
      expect(response.body.data.percentage).toBe(0);
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .post('/api/v1/line-specific-tests/INVALID_LINE/completion')
        .send({
          testResults: {}
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
    });
  });

  describe('GET /api/v1/line-specific-tests/:line/applicable', () => {
    test('should get applicable tests for LINE_1', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/LINE_1/applicable')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].id).toBe('mirror_examination');
      expect(response.body.data[0].applicableLines).toContain('LINE_1');
    });

    test('should get applicable tests for LINE_2', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/LINE_2/applicable')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].id).toBe('second_el_test');
      expect(response.body.data[0].applicableLines).toContain('LINE_2');
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/INVALID_LINE/applicable')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
    });
  });

  describe('GET /api/v1/line-specific-tests/:line/na', () => {
    test('should get N/A tests for LINE_1', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/LINE_1/na')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].id).toBe('second_el_test');
    });

    test('should get N/A tests for LINE_2', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/LINE_2/na')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].id).toBe('mirror_examination');
    });

    test('should return 400 for invalid line', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/INVALID_LINE/na')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid line identifier');
      expect(response.body.code).toBe('INVALID_LINE');
    });
  });

  describe('GET /api/v1/line-specific-tests/status', () => {
    test('should get service status', async () => {
      const response = await request(app)
        .get('/api/v1/line-specific-tests/status')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.initialized).toBe(true);
      expect(response.body.data.testCount).toBe(2);
      expect(response.body.data.timestamp).toBeDefined();
    });
  });
});
