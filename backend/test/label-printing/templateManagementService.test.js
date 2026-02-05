/**
 * Unit Tests for Template Management Service
 * Tests CRUD operations, validation, and error handling
 */

import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals';
import { templateManagementService } from '../../services/templateManagementService.js';
import dbManager from '../../config/database.js';

// Mock the database manager
jest.mock('../../config/database.js', () => ({
  query: jest.fn(),
  initialize: jest.fn(),
  isConnected: true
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

describe('TemplateManagementService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset the query mock to ensure clean state
    dbManager.query.mockReset();
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  describe('getCategories', () => {
    test('should return all template categories successfully', async () => {
      const mockCategories = [
        { id: 1, name: 'Panel Labels', description: 'Templates for panel labels' },
        { id: 2, name: 'Pallet Sheets', description: 'Templates for pallet sheets' }
      ];

      dbManager.query.mockResolvedValue({ rows: mockCategories });

      const result = await templateManagementService.getCategories();

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockCategories);
      expect(dbManager.query).toHaveBeenCalledWith(expect.stringContaining('SELECT'));
    });

    test('should handle database errors gracefully', async () => {
      const error = new Error('Database connection failed');
      dbManager.query.mockRejectedValue(error);

      await expect(templateManagementService.getCategories()).rejects.toThrow(error);
    });
  });

  describe('createCategory', () => {
    test('should create a new category successfully', async () => {
      const categoryData = { name: 'Test Category', description: 'Test description' };
      const mockResult = { id: 3, ...categoryData, created_at: '2025-10-22T15:00:00Z' };

      dbManager.query.mockResolvedValue({ rows: [mockResult] });

      const result = await templateManagementService.createCategory(categoryData);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
      expect(dbManager.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO label_template_categories'),
        [categoryData.name, categoryData.description]
      );
    });

    test('should handle duplicate category names', async () => {
      const categoryData = { name: 'Existing Category', description: 'Test description' };
      const error = new Error('duplicate key value violates unique constraint');
      
      dbManager.query.mockRejectedValue(error);

      await expect(templateManagementService.createCategory(categoryData)).rejects.toThrow(error);
    });
  });

  describe('getTemplates', () => {
    test('should return templates with filters', async () => {
      const filters = { category_id: 1, template_type: 'ZPL' };
      const mockTemplates = [
        {
          id: 1,
          name: 'Panel Label Template',
          template_type: 'ZPL',
          category_name: 'Panel Labels'
        }
      ];

      dbManager.query.mockResolvedValue({ rows: mockTemplates });

      const result = await templateManagementService.getTemplates(filters);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockTemplates);
      expect(dbManager.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE 1=1'),
        [filters.category_id, filters.template_type]
      );
    });

    test('should return all templates when no filters provided', async () => {
      const mockTemplates = [
        { id: 1, name: 'Template 1' },
        { id: 2, name: 'Template 2' }
      ];

      dbManager.query.mockResolvedValue({ rows: mockTemplates });

      const result = await templateManagementService.getTemplates();

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockTemplates);
      expect(dbManager.query).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY t.name'),
        expect.any(Array) // params array (empty when no filters)
      );
    });
  });

  describe('getTemplateById', () => {
    test('should return template with full details', async () => {
      const templateId = 1;
      const mockTemplate = {
        id: 1,
        name: 'Test Template',
        template_type: 'ZPL'
      };
      const mockVersion = {
        id: 1,
        version_number: '1.0',
        zpl_content: '^XA^FDTest^FS^XZ'
      };
      const mockVariables = [
        { id: 1, variable_name: 'panel_barcode', variable_type: 'TEXT' }
      ];
      const mockVersions = [
        { id: 1, version_number: '1.0', is_current: true }
      ];

      dbManager.query
        .mockResolvedValueOnce({ rows: [mockTemplate] })
        .mockResolvedValueOnce({ rows: [mockVersion] })
        .mockResolvedValueOnce({ rows: mockVariables })
        .mockResolvedValueOnce({ rows: mockVersions });

      const result = await templateManagementService.getTemplateById(templateId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual({
        ...mockTemplate,
        current_version: mockVersion,
        variables: mockVariables,
        versions: mockVersions
      });
    });

    test('should return error when template not found', async () => {
      const templateId = 999;
      dbManager.query.mockResolvedValue({ rows: [] });

      const result = await templateManagementService.getTemplateById(templateId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Template not found');
    });
  });

  describe('createTemplate', () => {
    test('should create template with version and variables', async () => {
      const templateData = {
        name: 'New Template',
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
      const userId = 'user-123';
      const mockTemplate = { id: 1, name: templateData.name };
      const mockVersion = { id: 1, version_number: '1.0' };

      dbManager.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockTemplate] }) // INSERT template
        .mockResolvedValueOnce({ rows: [mockVersion] }) // INSERT version
        .mockResolvedValueOnce({}) // INSERT variables
        .mockResolvedValueOnce({}); // COMMIT

      const result = await templateManagementService.createTemplate(templateData, userId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual({
        ...mockTemplate,
        current_version: mockVersion,
        variables: templateData.variables
      });
    });

    test('should rollback on error during creation', async () => {
      const templateData = { name: 'Test Template' };
      const userId = 'user-123';
      const error = new Error('Database error');

      dbManager.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockRejectedValueOnce(error) // INSERT template fails
        .mockResolvedValueOnce({}); // ROLLBACK

      await expect(templateManagementService.createTemplate(templateData, userId)).rejects.toThrow(error);
    });
  });

  describe('validateTemplate', () => {
    test('should validate ZPL template successfully', async () => {
      const templateType = 'ZPL';
      const content = '^XA^FO50,50^A0N,30,30^FDTest^FS^XZ';

      const result = await templateManagementService.validateTemplate(templateType, content);

      expect(result.isValid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.warnings).toEqual(
      expect.arrayContaining(['Consider adding ZPL commands: ^BQ, ^BY'])
    );
    });

    test('should detect invalid ZPL template', async () => {
      const templateType = 'ZPL';
      const content = '^XA^FDTest^FS'; // Missing ^XZ

      const result = await templateManagementService.validateTemplate(templateType, content);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('ZPL template must start with ^XA and end with ^XZ');
    });

    test('should detect empty content', async () => {
      const templateType = 'ZPL';
      const content = '';

      const result = await templateManagementService.validateTemplate(templateType, content);

      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Template content cannot be empty');
    });

    test('should provide warnings for missing ZPL commands', async () => {
      const templateType = 'ZPL';
      const content = '^XA^FDTest^FS^XZ'; // Missing common commands

      const result = await templateManagementService.validateTemplate(templateType, content);

      expect(result.isValid).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(result.warnings[0]).toContain('Consider adding ZPL commands');
    });

    test('should handle HTML template validation', async () => {
      const templateType = 'HTML';
      const content = '<div>Test content</div>';

      const result = await templateManagementService.validateTemplate(templateType, content);

      expect(result.isValid).toBe(true);
      expect(result.warnings).toHaveLength(0);
    });

    test('should warn about HTML structure', async () => {
      const templateType = 'HTML';
      const content = 'Just plain text';

      const result = await templateManagementService.validateTemplate(templateType, content);

      expect(result.isValid).toBe(true);
      expect(result.warnings).toContain('HTML template should contain proper HTML structure');
    });

    test('should handle unknown template types', async () => {
      const templateType = 'UNKNOWN';
      const content = 'Some content';

      const result = await templateManagementService.validateTemplate(templateType, content);

      expect(result.isValid).toBe(true);
      expect(result.warnings).toContain('Template type UNKNOWN validation not implemented');
    });
  });

  describe('updateTemplate', () => {
    test('should update template successfully', async () => {
      const templateId = 1;
      const updateData = { name: 'Updated Template', is_active: false };
      const userId = 'user-123';
      const mockResult = { id: templateId, name: updateData.name, is_active: updateData.is_active };

      dbManager.query.mockResolvedValue({ rows: [mockResult] });

      const result = await templateManagementService.updateTemplate(templateId, updateData, userId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });

    test('should return error when template not found', async () => {
      const templateId = 999;
      const updateData = { name: 'Updated Template' };
      const userId = 'user-123';

      dbManager.query.mockResolvedValue({ rows: [] });

      const result = await templateManagementService.updateTemplate(templateId, updateData, userId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Template not found');
    });
  });

  describe('deleteTemplate', () => {
    test('should delete template successfully', async () => {
      const templateId = 1;
      const mockResult = { id: templateId, name: 'Deleted Template' };

      // Mock database queries - use a simple mock that handles all calls
      dbManager.query = jest.fn();

      // Set up default mock response for all queries
      dbManager.query.mockImplementation((query, params) => {
        if (query.includes('COUNT(*) as usage_count') && query.includes('status NOT IN')) {
          // Active MO usage check
          return Promise.resolve({ rows: [{ usage_count: '0', mo_order_numbers: null }] });
        } else if (query.includes('COUNT(*) as usage_count') && query.includes('status IN')) {
          // Historical MO usage check
          return Promise.resolve({ rows: [{ usage_count: '0' }] });
        } else if (query === 'BEGIN' || query === 'COMMIT') {
          // Transaction commands
          return Promise.resolve({});
        } else if (query.includes('DELETE FROM label_rules')) {
          // Delete label rules
          return Promise.resolve({ rows: [] });
        } else if (query.includes('SELECT id, name FROM label_templates')) {
          // Check template exists
          return Promise.resolve({ rows: [{ id: templateId, name: 'Deleted Template' }] });
        } else if (query.includes('DELETE FROM label_templates')) {
          // Delete template
          return Promise.resolve({ rows: [mockResult] });
        }
        // Default fallback
        return Promise.resolve({ rows: [] });
      });

      const result = await templateManagementService.deleteTemplate(templateId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });

    test('should prevent deletion of template in use', async () => {
      const templateId = 1;

      // Mock database queries
      dbManager.query = jest.fn();
      dbManager.query.mockImplementation((query, params) => {
        if (query.includes('COUNT(*) as usage_count') && query.includes('status NOT IN')) {
          // Active MO usage check - template is in use
          return Promise.resolve({ rows: [{ usage_count: '2', mo_order_numbers: ['MO-2025-001', 'MO-2025-002'] }] });
        }
        // Default fallback
        return Promise.resolve({ rows: [] });
      });

      const result = await templateManagementService.deleteTemplate(templateId);

      expect(result.success).toBe(false);
      expect(result.error).toContain('currently used by 2 active manufacturing order');
      expect(result.usageCount).toBe(2);
    });

    test('should return error when template not found', async () => {
      const templateId = 999;

      // Mock database queries
      dbManager.query = jest.fn();
      dbManager.query.mockImplementation((query, params) => {
        if (query.includes('COUNT(*) as usage_count') && query.includes('status NOT IN')) {
          // Active MO usage check
          return Promise.resolve({ rows: [{ usage_count: '0', mo_order_numbers: null }] });
        } else if (query.includes('COUNT(*) as usage_count') && query.includes('status IN')) {
          // Historical MO usage check
          return Promise.resolve({ rows: [{ usage_count: '0' }] });
        } else if (query === 'BEGIN') {
          // BEGIN transaction
          return Promise.resolve({});
        } else if (query.includes('DELETE FROM label_rules')) {
          // Delete label rules
          return Promise.resolve({ rows: [] });
        } else if (query.includes('SELECT id, name FROM label_templates')) {
          // Check template exists - not found
          return Promise.resolve({ rows: [] });
        }
        // Default fallback
        return Promise.resolve({ rows: [] });
      });

      const result = await templateManagementService.deleteTemplate(templateId);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Template not found');
    });
  });

  describe('createTemplateVersion', () => {
    test('should create new template version successfully', async () => {
      const templateId = 1;
      const versionData = {
        version_number: '2.0',
        zpl_content: '^XA^FDUpdated^FS^XZ'
      };
      const userId = 'user-123';
      const mockResult = { id: 2, version_number: '2.0', is_current: true };

      dbManager.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // Mark current as not current
        .mockResolvedValueOnce({ rows: [mockResult] }) // Create new version
        .mockResolvedValueOnce({}); // COMMIT

      const result = await templateManagementService.createTemplateVersion(templateId, versionData, userId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockResult);
    });

    test('should rollback on error during version creation', async () => {
      const templateId = 1;
      const versionData = { version_number: '2.0' };
      const userId = 'user-123';
      const error = new Error('Database error');

      dbManager.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockRejectedValueOnce(error) // Mark current as not current fails
        .mockResolvedValueOnce({}); // ROLLBACK

      await expect(templateManagementService.createTemplateVersion(templateId, versionData, userId)).rejects.toThrow(error);
    });
  });
});
