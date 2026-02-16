/**
 * Integration Tests for Label Printing Controller
 * Tests API endpoints with authentication and authorization
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import request from 'supertest';
import express from 'express';
import labelPrintingController from '../../controllers/label-printing/index.js';
import { authenticateToken, authorizeRole } from '../../middleware/auth.js';

// Mock the services
jest.mock('../../services/templateManagementService.js', () => ({
  __esModule: true,
  templateManagementService: {
    getCategories: jest.fn(),
    createCategory: jest.fn(),
    getTemplates: jest.fn(),
    createTemplate: jest.fn(),
    getTemplateById: jest.fn(),
    updateTemplate: jest.fn(),
    deleteTemplate: jest.fn(),
    createTemplateVersion: jest.fn(),
    getTemplateVariables: jest.fn(),
    updateTemplateVariables: jest.fn(),
    validateTemplate: jest.fn()
  }
}));

jest.mock('../../services/printerManagementService.js', () => ({
  __esModule: true,
  printerManagementService: {
    getPrinterTypes: jest.fn(),
    getPrinterConfigurations: jest.fn(),
    getPrinterConfigurationById: jest.fn(),
    createPrinterConfiguration: jest.fn(),
    updatePrinterConfiguration: jest.fn(),
    updatePrinterStatus: jest.fn(),
    testPrinterConnectivity: jest.fn(),
    getPrinterUsageStats: jest.fn(),
    createPrinterAlert: jest.fn(),
    resolvePrinterAlert: jest.fn()
  }
}));

jest.mock('../../services/printerService.js', () => ({
  __esModule: true,
  printerService: {
    initialize: jest.fn(),
    getAllPrinters: jest.fn(),
    getPrinter: jest.fn(),
    registerPrinter: jest.fn(),
    updatePrinterStatus: jest.fn(),
    checkPrinterConnectivity: jest.fn(),
    getPrintQueueStatus: jest.fn(),
    addPrintJob: jest.fn(),
    getPrintJob: jest.fn(),
    getPrintJobs: jest.fn(),
    cancelPrintJob: jest.fn(),
    getPrinterStatistics: jest.fn()
  }
}));

jest.mock('../../services/zplGeneratorService.js', () => ({
  __esModule: true,
  zplGeneratorService: {
    generatePanelLabelZPL: jest.fn(),
    generatePalletSheetZPL: jest.fn(),
    generateCustomLabelZPL: jest.fn(),
    previewZPL: jest.fn(),
    addTemplate: jest.fn(),
    getTemplates: jest.fn(),
    removeTemplate: jest.fn()
  }
}));

const { templateManagementService: mockTemplateManagementService } = jest.requireMock('../../services/templateManagementService.js');
const { printerManagementService: mockPrinterManagementService } = jest.requireMock('../../services/printerManagementService.js');
const { printerService: mockPrinterService } = jest.requireMock('../../services/printerService.js');
const { zplGeneratorService: mockZplGeneratorService } = jest.requireMock('../../services/zplGeneratorService.js');

// Mock the logger
jest.mock('../../middleware/logger.js', () => ({
  ManufacturingLogger: class ManufacturingLogger {
    constructor(name = 'manufacturing') {
      this.name = name;
    }
    debug() {}
    info() {}
    error() {}
    warn() {}
  },
  manufacturingLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  }
}));

// Mock authentication middleware
jest.mock('../../middleware/auth.js', () => {
  const authenticateToken = (req, res, next) => {
    req.user = { id: 'test-user-id', role: 'QC_MANAGER' };
    next();
  };
  
  const authorizeRole = (...allowedRoles) => {
    return (req, res, next) => next();
  };
  
  return {
    __esModule: true,
    authenticateToken,
    authorizeRole
  };
});

describe('Label Printing Controller Integration Tests', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    
    // Mock routes
    app.get('/api/v1/label-printing/categories', 
      authenticateToken, 
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getCategories(req, res)
    );
    
    app.post('/api/v1/label-printing/categories',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.createCategory(req, res)
    );
    
    app.get('/api/v1/label-printing/templates',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getTemplates(req, res)
    );
    
    app.post('/api/v1/label-printing/templates',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.createTemplate(req, res)
    );
    
    app.get('/api/v1/label-printing/templates/:id',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getTemplateById(req, res)
    );
    
    app.put('/api/v1/label-printing/templates/:id',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.updateTemplate(req, res)
    );
    
    app.post('/api/v1/label-printing/templates/:id/versions',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.createTemplateVersion(req, res)
    );
    
    app.get('/api/v1/label-printing/templates/:id/variables',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getTemplateVariables(req, res)
    );
    
    app.put('/api/v1/label-printing/templates/:id/variables',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.updateTemplateVariables(req, res)
    );
    
    app.post('/api/v1/label-printing/validate-template',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.validateTemplate(req, res)
    );
    
    app.get('/api/v1/label-printing/printer-types',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getPrinterTypes(req, res)
    );
    
    app.get('/api/v1/label-printing/printer-configurations',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getPrinterConfigurations(req, res)
    );
    
    app.get('/api/v1/label-printing/printer-configurations/:id',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getPrinterConfigurationById(req, res)
    );
    
    app.post('/api/v1/label-printing/printer-configurations',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.createPrinterConfiguration(req, res)
    );
    
    app.put('/api/v1/label-printing/printer-configurations/:id',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.updatePrinterConfiguration(req, res)
    );
    
    app.put('/api/v1/label-printing/printer-configurations/:id/status',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.updatePrinterStatus(req, res)
    );
    
    app.post('/api/v1/label-printing/printer-configurations/:id/test',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.testPrinterConnectivity(req, res)
    );
    
    app.get('/api/v1/label-printing/printer-configurations/:id/usage-stats',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getPrinterUsageStats(req, res)
    );
    
    app.post('/api/v1/label-printing/printer-configurations/:id/alerts',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.createPrinterAlert(req, res)
    );
    
    app.put('/api/v1/label-printing/alerts/:id/resolve',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.resolvePrinterAlert(req, res)
    );

    app.get('/api/v1/label-printing/queue',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getPrintQueue(req, res)
    );

    app.get('/api/v1/label-printing/jobs',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.listPrintJobs(req, res)
    );

    app.post('/api/v1/label-printing/jobs',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.addPrintJob(req, res)
    );

    app.get('/api/v1/label-printing/jobs/:id',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getPrintJob(req, res)
    );

    app.delete('/api/v1/label-printing/jobs/:id',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.cancelPrintJob(req, res)
    );

    app.get('/api/v1/label-printing/statistics',
      authenticateToken,
      authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
      (req, res) => labelPrintingController.getPrinterStatistics(req, res)
    );

    jest.clearAllMocks();
  });

  describe('Print Jobs', () => {
    test('GET /api/v1/label-printing/queue should return queue status', async () => {
      const queueStatus = {
        totalJobs: 3,
        pendingJobs: 1,
        printingJobs: 1,
        failedJobs: 1,
        isProcessing: true
      };
      mockPrinterService.getPrintQueueStatus.mockResolvedValue(queueStatus);

      const response = await request(app)
        .get('/api/v1/label-printing/queue')
        .expect(200);

      expect(mockPrinterService.getPrintQueueStatus).toHaveBeenCalledTimes(1);
      expect(response.body).toEqual({
        success: true,
        data: queueStatus
      });
    });

    test('GET /api/v1/label-printing/jobs should return list with pagination', async () => {
      const mockJobs = [
        {
          id: 'job_1',
          type: 'panel',
          printerId: 'zebra-1',
          priority: 'high',
          status: 'completed',
          data: { description: 'Panel labels' },
          metadata: {},
          createdAt: new Date().toISOString(),
          events: []
        }
      ];
      const pagination = { total: 1, limit: 25, offset: 0 };

      mockPrinterService.getPrintJobs.mockResolvedValue({
        jobs: mockJobs,
        pagination
      });

      const response = await request(app)
        .get('/api/v1/label-printing/jobs?status=completed&limit=25')
        .expect(200);

      expect(mockPrinterService.getPrintJobs).toHaveBeenCalledWith({
        status: 'completed',
        printerId: undefined,
        type: undefined,
        limit: '25',
        offset: undefined,
        order: undefined,
        startDate: undefined,
        endDate: undefined
      });
      expect(response.body.success).toBe(true);
      expect(response.body.pagination).toEqual(pagination);
      expect(response.body.data[0].id).toBe('job_1');
    });

    test('GET /api/v1/label-printing/jobs/:id should return job with events', async () => {
      const job = {
        id: 'job_123',
        type: 'pallet',
        printerId: 'hp-laser',
        priority: 'medium',
        status: 'printing',
        data: { description: 'Pallet sheet' },
        events: [
          { type: 'queued', payload: {}, error: null, createdAt: new Date().toISOString() },
          { type: 'printing', payload: {}, error: null, createdAt: new Date().toISOString() }
        ],
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        completedAt: null,
        retryCount: 0
      };
      mockPrinterService.getPrintJob.mockResolvedValue(job);

      const response = await request(app)
        .get('/api/v1/label-printing/jobs/job_123')
        .expect(200);

      expect(mockPrinterService.getPrintJob).toHaveBeenCalledWith('job_123');
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe('job_123');
      expect(response.body.data.events?.length).toBe(2);
    });

    test('POST /api/v1/label-printing/jobs should create job and return persisted data', async () => {
      const newJob = {
        id: 'job_new',
        type: 'panel',
        printerId: 'zebra-1',
        priority: 'high',
        status: 'queued',
        data: { description: 'Panel labels' },
        createdAt: new Date().toISOString()
      };

      mockPrinterService.addPrintJob.mockResolvedValue(newJob);
      mockPrinterService.getPrintJob.mockResolvedValue({
        ...newJob,
        events: [{ type: 'created', payload: {}, error: null, createdAt: new Date().toISOString() }]
      });

      const requestBody = {
        type: 'panel',
        printerId: 'zebra-1',
        priority: 'high',
        data: { description: 'Panel labels' }
      };

      const response = await request(app)
        .post('/api/v1/label-printing/jobs')
        .send(requestBody)
        .expect(201);

      expect(mockPrinterService.addPrintJob).toHaveBeenCalledTimes(1);
      expect(mockPrinterService.getPrintJob).toHaveBeenCalledWith('job_new');
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe('job_new');
      expect(response.body.data.events?.length).toBe(1);
    });

    test('DELETE /api/v1/label-printing/jobs/:id should cancel job', async () => {
      const cancelledJob = {
        id: 'job_cancel',
        type: 'panel',
        printerId: 'zebra-1',
        status: 'cancelled',
        data: {},
        events: [],
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString()
      };
      mockPrinterService.cancelPrintJob.mockResolvedValue(cancelledJob);

      const response = await request(app)
        .delete('/api/v1/label-printing/jobs/job_cancel')
        .expect(200);

      expect(mockPrinterService.cancelPrintJob).toHaveBeenCalledWith('job_cancel');
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Print job cancelled successfully');
    });

    test('GET /api/v1/label-printing/statistics should return printer statistics', async () => {
      const stats = {
        totalPrinters: 3,
        onlinePrinters: 2,
        offlinePrinters: 1,
        errorPrinters: 0,
        totalJobs: 120,
        successfulJobs: 115,
        queueStatus: {
          totalJobs: 4,
          pendingJobs: 2,
          printingJobs: 1,
          failedJobs: 1,
          isProcessing: true
        }
      };
      mockPrinterService.getPrinterStatistics.mockResolvedValue(stats);

      const response = await request(app)
        .get('/api/v1/label-printing/statistics')
        .expect(200);

      expect(mockPrinterService.getPrinterStatistics).toHaveBeenCalledTimes(1);
      expect(response.body).toEqual({
        success: true,
        data: stats
      });
    });
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  describe('Template Categories', () => {
    test('GET /api/v1/label-printing/categories should return categories', async () => {
      const mockCategories = [
        { id: 1, name: 'Panel Labels', description: 'Templates for panel labels' }
      ];

      mockTemplateManagementService.getCategories.mockResolvedValue({
        success: true,
        data: mockCategories
      });

      const response = await request(app)
        .get('/api/v1/label-printing/categories')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockCategories
      });
    });

    test('POST /api/v1/label-printing/categories should create category', async () => {
      const categoryData = {
        name: 'Test Category',
        description: 'Test description'
      };
      const mockResult = { id: 1, ...categoryData };

      mockTemplateManagementService.createCategory.mockResolvedValue({
        success: true,
        data: mockResult
      });

      const response = await request(app)
        .post('/api/v1/label-printing/categories')
        .send(categoryData)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: mockResult,
      message: 'Category created successfully'
      });
    });
  });

  describe('Template Management', () => {
    test('GET /api/v1/label-printing/templates should return templates with filters', async () => {
      const mockTemplates = [
        { id: 1, name: 'Panel Template', template_type: 'ZPL' }
      ];

      mockTemplateManagementService.getTemplates.mockResolvedValue({
        success: true,
        data: mockTemplates
      });

      const response = await request(app)
        .get('/api/v1/label-printing/templates?category_id=1&template_type=ZPL')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockTemplates
      });
    });

    test('POST /api/v1/label-printing/templates should create template', async () => {
      const templateData = {
        name: 'Test Template',
        description: 'Test template',
        category_id: 1,
        template_type: 'ZPL',
        label_type: 'PANEL_LABEL',
        width_mm: 50.8,
        height_mm: 25.4,
        zpl_content: '^XA^FDTest^FS^XZ',
        variables: [
          { variable_name: 'test_var', variable_type: 'TEXT', is_required: true }
        ]
      };
      const mockResult = { id: 1, name: templateData.name };

    mockTemplateManagementService.validateTemplate.mockResolvedValue({
      isValid: true,
      errors: [],
      warnings: []
    });

      mockTemplateManagementService.createTemplate.mockResolvedValue({
        success: true,
        data: mockResult
      });

      const response = await request(app)
        .post('/api/v1/label-printing/templates')
        .send(templateData)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: mockResult,
      message: 'Template created successfully',
      warnings: []
      });
    });

    test('GET /api/v1/label-printing/templates/:id should return template details', async () => {
      const templateId = 1;
      const mockTemplate = {
        id: templateId,
        name: 'Test Template',
        current_version: { id: 1, version_number: '1.0' },
        variables: [],
        versions: []
      };

      mockTemplateManagementService.getTemplateById.mockResolvedValue({
        success: true,
        data: mockTemplate
      });

      const response = await request(app)
        .get(`/api/v1/label-printing/templates/${templateId}`)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockTemplate
      });
    });

    test('PUT /api/v1/label-printing/templates/:id should update template', async () => {
      const templateId = 1;
      const updateData = { name: 'Updated Template', is_active: false };
      const mockResult = { id: templateId, ...updateData };

      mockTemplateManagementService.updateTemplate.mockResolvedValue({
        success: true,
        data: mockResult
      });

      const response = await request(app)
        .put(`/api/v1/label-printing/templates/${templateId}`)
        .send(updateData)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockResult,
        message: 'Template updated successfully'
      });
    });

    test('POST /api/v1/label-printing/validate-template should validate template', async () => {
      const validationData = {
        template_type: 'ZPL',
        content: '^XA^FDTest^FS^XZ'
      };
      const mockResult = {
        isValid: true,
        errors: [],
        warnings: []
      };

      mockTemplateManagementService.validateTemplate.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/label-printing/validate-template')
        .send(validationData)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockResult
      });
    });
  });

  describe('Printer Management', () => {
    test('GET /api/v1/label-printing/printer-types should return printer types', async () => {
      const mockTypes = [
        { id: 1, name: 'Zebra ZT410', connection_type: 'NETWORK' }
      ];

      mockPrinterManagementService.getPrinterTypes.mockResolvedValue({
        success: true,
        data: mockTypes
      });

      const response = await request(app)
        .get('/api/v1/label-printing/printer-types')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockTypes
      });
    });

    test('GET /api/v1/label-printing/printer-configurations should return configurations', async () => {
      const mockConfigs = [
        {
          id: 1,
          name: 'Zebra Line 1',
          ip_address: '192.168.1.101',
          status: 'ONLINE'
        }
      ];

      mockPrinterManagementService.getPrinterConfigurations.mockResolvedValue({
        success: true,
        data: mockConfigs
      });

      const response = await request(app)
        .get('/api/v1/label-printing/printer-configurations?is_active=true')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockConfigs
      });
    });

    test('POST /api/v1/label-printing/printer-configurations should create configuration', async () => {
      const configData = {
        name: 'New Printer',
        description: 'Test printer',
        printer_type_id: 1,
        ip_address: '192.168.1.200',
        port: 9100,
        location: 'Test Location'
      };
      const mockResult = { id: 1, name: configData.name };

      mockPrinterManagementService.createPrinterConfiguration.mockResolvedValue({
        success: true,
        data: mockResult
      });

      const response = await request(app)
        .post('/api/v1/label-printing/printer-configurations')
        .send(configData)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: mockResult,
        message: 'Printer configuration created successfully'
      });
    });

    test('GET /api/v1/label-printing/printer-configurations/:id should return configuration details', async () => {
      const configId = 1;
      const mockConfig = {
        id: configId,
        name: 'Test Printer',
        current_status: { status: 'ONLINE' },
        capabilities: { max_width_mm: 104 },
        recent_alerts: [],
        recent_maintenance: []
      };

      mockPrinterManagementService.getPrinterConfigurationById.mockResolvedValue({
        success: true,
        data: mockConfig
      });

      const response = await request(app)
        .get(`/api/v1/label-printing/printer-configurations/${configId}`)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockConfig
      });
    });

    test('PUT /api/v1/label-printing/printer-configurations/:id should update configuration', async () => {
      const configId = 1;
      const updateData = { name: 'Updated Printer', is_active: false };
      const mockResult = { id: configId, ...updateData };

      mockPrinterManagementService.updatePrinterConfiguration.mockResolvedValue({
        success: true,
        data: mockResult
      });

      const response = await request(app)
        .put(`/api/v1/label-printing/printer-configurations/${configId}`)
        .send(updateData)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockResult,
        message: 'Printer configuration updated successfully'
      });
    });

    test('POST /api/v1/label-printing/printer-configurations/:id/test should test connectivity', async () => {
      const configId = 1;
      const mockResult = {
        configId,
        ipAddress: '192.168.1.100',
        isReachable: true,
        responseTime: 50
      };

      mockPrinterManagementService.testPrinterConnectivity.mockResolvedValue({
        success: true,
        data: mockResult
      });

      const response = await request(app)
        .post(`/api/v1/label-printing/printer-configurations/${configId}/test`)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockResult,
        message: 'Printer connectivity test completed'
      });
    });

    test('GET /api/v1/label-printing/printer-configurations/:id/usage-stats should return usage statistics', async () => {
      const configId = 1;
      const mockStats = [
        {
          date: '2025-10-22',
          total_jobs: 50,
          successful_jobs: 48,
          failed_jobs: 2
        }
      ];

      mockPrinterManagementService.getPrinterUsageStats.mockResolvedValue({
        success: true,
        data: mockStats
      });

      const response = await request(app)
        .get(`/api/v1/label-printing/printer-configurations/${configId}/usage-stats?start_date=2025-10-01&end_date=2025-10-31`)
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: mockStats
      });
    });
  });

  describe('Error Handling', () => {
    test('should handle service errors gracefully', async () => {
      mockTemplateManagementService.getCategories.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/v1/label-printing/categories')
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'GET_CATEGORIES_FAILED',
        message: 'Failed to retrieve categories',
          details: 'Database error'
        }
      });
    });

    test('should handle not found errors', async () => {
      mockTemplateManagementService.getTemplateById.mockResolvedValue({
        success: false,
        error: 'Template not found'
      });

      const response = await request(app)
        .get('/api/v1/label-printing/templates/999')
        .expect(404);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'TEMPLATE_NOT_FOUND',
          message: 'Template not found'
        }
      });
    });

    test('should handle validation errors', async () => {
    mockTemplateManagementService.validateTemplate.mockResolvedValue({
      isValid: false,
      errors: ['Template name is required'],
      warnings: []
      });

      const response = await request(app)
        .post('/api/v1/label-printing/templates')
        .send({})
        .expect(400);

      expect(response.body).toEqual({
        success: false,
        error: {
        code: 'TEMPLATE_VALIDATION_FAILED',
        message: 'Template validation failed',
        details: ['Template name is required']
        }
      });
    });
  });
});
