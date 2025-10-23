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
  printerService: {
    getPrinters: jest.fn(),
    registerPrinter: jest.fn(),
    addPrintJob: jest.fn(),
    getPrintJobs: jest.fn(),
    getPrintJobById: jest.fn(),
    cancelPrintJob: jest.fn(),
    getPrintQueue: jest.fn(),
    clearPrintQueue: jest.fn(),
    getPrinterStatus: jest.fn(),
    getPrinterStatistics: jest.fn()
  }
}));

jest.mock('../../services/zplGeneratorService.js', () => ({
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

// Mock the logger
jest.mock('../../middleware/logger.js', () => ({
  manufacturingLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  }
}));

// Mock authentication middleware
jest.mock('../../middleware/auth.js', () => ({
  authenticateToken: jest.fn((req, res, next) => {
    req.user = { id: 'test-user-id', role: 'QC_MANAGER' };
    next();
  }),
  authorizeRole: jest.fn(() => (req, res, next) => next())
}));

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

    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  describe('Template Categories', () => {
    test('GET /api/v1/label-printing/categories should return categories', async () => {
      const mockCategories = [
        { id: 1, name: 'Panel Labels', description: 'Templates for panel labels' }
      ];

      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.getCategories.mockResolvedValue({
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

      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.createCategory.mockResolvedValue({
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
        message: 'Template category created successfully'
      });
    });
  });

  describe('Template Management', () => {
    test('GET /api/v1/label-printing/templates should return templates with filters', async () => {
      const mockTemplates = [
        { id: 1, name: 'Panel Template', template_type: 'ZPL' }
      ];

      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.getTemplates.mockResolvedValue({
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

      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.createTemplate.mockResolvedValue({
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
        message: 'Template created successfully'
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

      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.getTemplateById.mockResolvedValue({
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

      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.updateTemplate.mockResolvedValue({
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

      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.validateTemplate.mockResolvedValue(mockResult);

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

      const { printerManagementService } = await import('../../services/printerManagementService.js');
      printerManagementService.getPrinterTypes.mockResolvedValue({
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

      const { printerManagementService } = await import('../../services/printerManagementService.js');
      printerManagementService.getPrinterConfigurations.mockResolvedValue({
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

      const { printerManagementService } = await import('../../services/printerManagementService.js');
      printerManagementService.createPrinterConfiguration.mockResolvedValue({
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

      const { printerManagementService } = await import('../../services/printerManagementService.js');
      printerManagementService.getPrinterConfigurationById.mockResolvedValue({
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

      const { printerManagementService } = await import('../../services/printerManagementService.js');
      printerManagementService.updatePrinterConfiguration.mockResolvedValue({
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

      const { printerManagementService } = await import('../../services/printerManagementService.js');
      printerManagementService.testPrinterConnectivity.mockResolvedValue({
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

      const { printerManagementService } = await import('../../services/printerManagementService.js');
      printerManagementService.getPrinterUsageStats.mockResolvedValue({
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
      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.getCategories.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/v1/label-printing/categories')
        .expect(500);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'GET_CATEGORIES_FAILED',
          message: 'Failed to retrieve template categories',
          details: 'Database error'
        }
      });
    });

    test('should handle not found errors', async () => {
      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.getTemplateById.mockResolvedValue({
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
      const { templateManagementService } = await import('../../services/templateManagementService.js');
      templateManagementService.createTemplate.mockResolvedValue({
        success: false,
        error: 'Template name is required'
      });

      const response = await request(app)
        .post('/api/v1/label-printing/templates')
        .send({})
        .expect(400);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'CREATE_TEMPLATE_FAILED',
          message: 'Template name is required'
        }
      });
    });
  });
});
