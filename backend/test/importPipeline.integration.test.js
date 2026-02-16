import express from 'express';
import path from 'path';
import fs from 'fs/promises';
import request from 'supertest';

import importRoutes from '../routes/import.js';
import { UPLOAD_CONFIG } from '../middleware/fileUpload.js';
import dataImportService, { DataImportError } from '../services/dataImportService.js';
import { performanceCache } from '../utils/performanceCache.js';

// Mock elImportService to avoid ESM import.meta issues
jest.mock('../services/elImportService.js', () => ({
  __esModule: true,
  default: {
    importELData: jest.fn(),
    getImportStatus: jest.fn(),
    cancelImport: jest.fn(),
    getImportHistory: jest.fn()
  },
  ELImportError: class ELImportError extends Error {
    constructor(message, code, context = {}) {
      super(message);
      this.name = 'ELImportError';
      this.code = code;
      this.context = context;
    }
  }
}));

const fixturesDir = path.join(process.cwd(), 'backend/test/fixtures');
const validCsvPath = path.join(fixturesDir, 'import-valid.csv');
const invalidCsvPath = path.join(fixturesDir, 'import-invalid.csv');

describe('Import pipeline integration', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/api/v1/import', importRoutes);
  });

  afterEach(async () => {
    jest.restoreAllMocks();

    // Clear performance cache timers to avoid leaking handles
    Object.values(performanceCache.caches).forEach(cache => cache.clear());

    // Clean any lingering temp files created during tests
    const tempFiles = await fs.readdir(UPLOAD_CONFIG.TEMP_DIR);
    await Promise.all(
      tempFiles.map(async (filename) => {
        const filePath = path.join(UPLOAD_CONFIG.TEMP_DIR, filename);
        try {
          await fs.unlink(filePath);
        } catch {
          // ignore
        }
      })
    );

    // Clean archived files created during tests
    const archiveRoot = path.join(process.cwd(), 'backend/uploads/archive');
    try {
      const archiveDirs = await fs.readdir(archiveRoot);
      await Promise.all(
        archiveDirs.map(async (dir) => {
          const dirPath = path.join(archiveRoot, dir);
          await fs.rm(dirPath, { recursive: true, force: true });
        })
      );
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  });

  it('uploads a CSV file and returns preview data', async () => {
    const response = await request(app)
      .post('/api/v1/import/upload')
      .attach('file', validCsvPath);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.file).toMatchObject({
      originalName: 'import-valid.csv',
      format: 'csv'
    });
    expect(response.body.preview.totalRecords).toBe(3);
    expect(response.body.preview.records.length).toBeGreaterThan(0);
  });

  it('validates uploaded data and returns mapping suggestions', async () => {
    const uploadRes = await request(app)
      .post('/api/v1/import/upload')
      .attach('file', validCsvPath);

    const response = await request(app)
      .post('/api/v1/import/validate')
      .send({
        filename: uploadRes.body.file.filename,
        mappingTemplate: 'GENERIC',
        requiredHeaders: ['Barcode', 'Wattage']
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.validation.fileValid).toBe(true);
    expect(response.body.validation.mappingSuggestions).toBeDefined();
  });

  it('processes an import and returns summary details', async () => {
    const uploadRes = await request(app)
      .post('/api/v1/import/upload')
      .attach('file', validCsvPath);

    const mockResult = {
      success: true,
      importId: 'IMP-TEST-123456',
      summary: {
        totalRecords: 3,
        parsedRecords: 3,
        mappedRecords: 3,
        validatedRecords: 3,
        processedRecords: 3,
        errorRecords: 0
      },
      details: {
        parseResult: { format: 'csv', metadata: { recordCount: 3 } },
        mappingResult: { duplicates: [] },
        validationResult: { errors: 0, warnings: 0 },
        processResult: { processedCount: 3, errorCount: 0, errors: [] }
      }
    };

    const spy = jest
      .spyOn(dataImportService, 'processImportWithTransaction')
      .mockResolvedValue(mockResult);

    const processRes = await request(app)
      .post('/api/v1/import/process')
      .send({
        filename: uploadRes.body.file.filename,
        mappingTemplate: 'GENERIC',
        options: { strictMode: false }
      });

    expect(spy).toHaveBeenCalled();
    expect(processRes.status).toBe(200);
    expect(processRes.body.success).toBe(true);
    expect(processRes.body.importId).toBe(mockResult.importId);
    expect(processRes.body.sessionId).toBeNull();
    expect(processRes.body.summary.processedRecords).toBe(3);

    // Ensure temp file has been cleaned up
    const uploadedPath = path.join(UPLOAD_CONFIG.TEMP_DIR, uploadRes.body.file.filename);
    await expect(fs.access(uploadedPath)).rejects.toBeDefined();
  });

  it('returns validation errors when DataImportService throws DataImportError', async () => {
    const uploadRes = await request(app)
      .post('/api/v1/import/upload')
      .attach('file', invalidCsvPath);

    jest
      .spyOn(dataImportService, 'processImportWithTransaction')
      .mockRejectedValue(
        new DataImportError('Validation failed', 'VALIDATION_ERROR', { invalidRows: [2] })
      );

    const response = await request(app)
      .post('/api/v1/import/process')
      .send({
        filename: uploadRes.body.file.filename,
        mappingTemplate: 'GENERIC',
        options: { strictMode: true }
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error).toBe('VALIDATION_ERROR');
    expect(response.body.context.invalidRows).toEqual([2]);
  });

  it('responds with 404 when processing a missing temp file', async () => {
    const response = await request(app)
      .post('/api/v1/import/process')
      .send({
        filename: 'non-existent-file.csv',
        mappingTemplate: 'GENERIC'
      });

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('FILE_NOT_FOUND');
  });
});

