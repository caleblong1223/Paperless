/**
 * Label Printing Routes
 * API endpoints for label printing management
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import labelPrintingController from '../controllers/label-printing/index.js';

const router = express.Router();

// Apply authentication to all label printing routes
router.use(authenticateToken);

/**
 * @route   GET /api/v1/label-printing/printers
 * @desc    Get all registered printers
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 */
router.get('/printers', 
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrinters)
);

/**
 * @route   GET /api/v1/label-printing/printers/:id
 * @desc    Get printer by ID
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer ID
 */
router.get('/printers/:id',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrinter)
);

/**
 * @route   POST /api/v1/label-printing/printers
 * @desc    Register new printer
 * @access  Private (SYSTEM_ADMIN only)
 * @body    { id, name, type, location, ipAddress, port, capabilities, settings }
 */
router.post('/printers',
  authorizeRole('SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.registerPrinter)
);

/**
 * @route   PUT /api/v1/label-printing/printers/:id/status
 * @desc    Update printer status
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer ID
 * @body    { status, error? }
 */
router.put('/printers/:id/status',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.updatePrinterStatus)
);

/**
 * @route   POST /api/v1/label-printing/printers/:id/check
 * @desc    Check printer connectivity
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer ID
 */
router.post('/printers/:id/check',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.checkPrinterConnectivity)
);

/**
 * @route   GET /api/v1/label-printing/queue
 * @desc    Get print queue status
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 */
router.get('/queue',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrintQueue)
);

/**
 * TODO: REMOVE AFTER TESTING - Direct print endpoint (Testing Feature)
 * @route   POST /api/v1/label-printing/direct-print
 * @desc    Send ZPL directly to printer without using print server or job queue
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @body    { printerId, panelId, templateId?, copies? }
 */
router.post('/direct-print',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.directPrint)
);

/**
 * @route   POST /api/v1/label-printing/jobs
 * @desc    Add print job to queue
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @body    { type, printerId, priority?, data, template?, settings? }
 */
router.post('/jobs',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.addPrintJob)
);

/**
 * @route   GET /api/v1/label-printing/jobs
 * @desc    List print jobs with optional filtering
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 */
router.get('/jobs',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.listPrintJobs)
);

/**
 * @route   GET /api/v1/label-printing/jobs/:id
 * @desc    Get print job by ID
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Print job ID
 */
router.get('/jobs/:id',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrintJob)
);

/**
 * @route   DELETE /api/v1/label-printing/jobs/:id
 * @desc    Cancel print job
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Print job ID
 */
router.delete('/jobs/:id',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.cancelPrintJob)
);

/**
 * @route   GET /api/v1/label-printing/statistics
 * @desc    Get printer statistics
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 */
router.get('/statistics',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrinterStatistics)
);

/**
 * @route   GET /api/v1/label-printing/templates
 * @desc    Get available label templates
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 */
router.get('/templates',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getTemplates)
);

/**
 * @route   POST /api/v1/label-printing/templates
 * @desc    Create custom label template
 * @access  Private (SYSTEM_ADMIN only)
 * @body    { id?, name, width, height, elements }
 */
router.post('/templates',
  authorizeRole('SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.createTemplate)
);

/**
 * @route   PUT /api/v1/label-printing/templates/:id
 * @desc    Update label template
 * @access  Private (SYSTEM_ADMIN only)
 * @param   id - Template ID
 * @body    { name?, width?, height?, elements? }
 */
router.put('/templates/:id',
  authorizeRole('SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.updateTemplate)
);

/**
 * @route   DELETE /api/v1/label-printing/templates/:id
 * @desc    Delete label template
 * @access  Private (SYSTEM_ADMIN only)
 * @param   id - Template ID
 */
router.delete('/templates/:id',
  authorizeRole('SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.deleteTemplate)
);

/**
 * @route   POST /api/v1/label-printing/preview
 * @desc    Generate ZPL preview for label
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @body    { type, data, template? }
 */
router.post('/preview',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.generateZPLPreview)
);

// Template Categories
/**
 * @route   GET /api/v1/label-printing/categories
 * @desc    Get all template categories
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 */
router.get('/categories',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getCategories)
);

/**
 * @route   POST /api/v1/label-printing/categories
 * @desc    Create new template category
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @body    { name, description }
 */
router.post('/categories',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.createCategory)
);

// Enhanced Template Management
// IMPORTANT: Specific routes must come BEFORE parameterized routes to avoid route conflicts
/**
 * @route   POST /api/v1/label-printing/templates/extract-variables
 * @desc    Extract variables from ZPL content
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @body    { zpl_content }
 */
router.post('/templates/extract-variables',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.extractVariables)
);

/**
 * @route   GET /api/v1/label-printing/templates/system-fields
 * @desc    Get available system data fields for mapping
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @query   labelType - Type of label (PANEL_LABEL, PALLET_SHEET, etc.)
 */
router.get('/templates/system-fields',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getSystemFields)
);

/**
 * @route   GET /api/v1/label-printing/templates/:id
 * @desc    Get template by ID with full details
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Template ID
 */
router.get('/templates/:id',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getTemplateById)
);

/**
 * @route   PUT /api/v1/label-printing/templates/:id
 * @desc    Update template
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Template ID
 * @body    { name?, description?, category_id?, template_type?, label_type?, width_mm?, height_mm?, is_active?, is_default? }
 */
router.put('/templates/:id',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.updateTemplate)
);

/**
 * @route   POST /api/v1/label-printing/templates/:id/versions
 * @desc    Create new template version
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Template ID
 * @body    { version_number, zpl_content?, pdf_content?, html_content?, custom_content?, variables? }
 */
router.post('/templates/:id/versions',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.createTemplateVersion)
);

/**
 * @route   GET /api/v1/label-printing/templates/:id/variables
 * @desc    Get template variables
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Template ID
 */
router.get('/templates/:id/variables',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getTemplateVariables)
);

/**
 * @route   PUT /api/v1/label-printing/templates/:id/variables
 * @desc    Update template variables
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Template ID
 * @body    { variables: [{ variable_name, variable_type, default_value?, is_required?, validation_rules?, display_order? }] }
 */
router.put('/templates/:id/variables',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.updateTemplateVariables)
);

// Template Validation
/**
 * @route   POST /api/v1/label-printing/validate-template
 * @desc    Validate template content
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @body    { template_type, content }
 */
router.post('/validate-template',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.validateTemplate)
);

// Printer Management
/**
 * @route   GET /api/v1/label-printing/printer-types
 * @desc    Get all supported printer types
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 */
router.get('/printer-types',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrinterTypes)
);

/**
 * @route   GET /api/v1/label-printing/printer-configurations
 * @desc    Get printer configurations with filtering
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @query   printer_type_id?, is_active?, status?, location?, department?
 */
router.get('/printer-configurations',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrinterConfigurations)
);

/**
 * @route   GET /api/v1/label-printing/printer-configurations/:id
 * @desc    Get printer configuration by ID with full details
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer configuration ID
 */
router.get('/printer-configurations/:id',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrinterConfigurationById)
);

/**
 * @route   POST /api/v1/label-printing/printer-configurations
 * @desc    Create new printer configuration
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @body    { name, description, printer_type_id, ip_address, port?, connection_string?, capabilities? }
 */
router.post('/printer-configurations',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.createPrinterConfiguration)
);

/**
 * @route   PUT /api/v1/label-printing/printer-configurations/:id
 * @desc    Update printer configuration
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer configuration ID
 * @body    { name?, description?, ip_address?, port?, is_active?, location?, department? }
 */
router.put('/printer-configurations/:id',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.updatePrinterConfiguration)
);

/**
 * @route   DELETE /api/v1/label-printing/printer-configurations/:id
 * @desc    Delete printer configuration
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer configuration ID
 */
router.delete('/printer-configurations/:id',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.deletePrinterConfiguration)
);

/**
 * @route   PUT /api/v1/label-printing/printer-configurations/:id/status
 * @desc    Update printer status
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer configuration ID
 * @body    { status, error_message?, jobs_in_queue?, total_jobs_printed?, uptime_seconds? }
 */
router.put('/printer-configurations/:id/status',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.updatePrinterStatus)
);

/**
 * @route   POST /api/v1/label-printing/printer-configurations/:id/test
 * @desc    Test printer connectivity
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer configuration ID
 */
router.post('/printer-configurations/:id/test',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.testPrinterConnectivity)
);

/**
 * @route   GET /api/v1/label-printing/printer-configurations/:id/usage-stats
 * @desc    Get printer usage statistics
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer configuration ID
 * @query   start_date?, end_date?
 */
router.get('/printer-configurations/:id/usage-stats',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPrinterUsageStats)
);

/**
 * @route   POST /api/v1/label-printing/printer-configurations/:id/alerts
 * @desc    Create printer alert
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Printer configuration ID
 * @body    { alert_type, severity, title, message }
 */
router.post('/printer-configurations/:id/alerts',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.createPrinterAlert)
);

/**
 * @route   PUT /api/v1/label-printing/alerts/:id/resolve
 * @desc    Resolve printer alert
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   id - Alert ID
 */
router.put('/alerts/:id/resolve',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.resolvePrinterAlert)
);

/**
 * @route   GET /api/v1/label-printing/settings
 * @desc    Get system-wide print settings
 * @access  Private (All authenticated users)
 */
router.get('/settings',
  asyncHandler(labelPrintingController.getPrintSettings)
);

/**
 * @route   PUT /api/v1/label-printing/settings
 * @desc    Update system-wide print settings
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @body    { primaryPrintServer?, fallbackPrintServer?, printTimeout?, maxRetries?, retryDelay?, defaultPrinterId? }
 */
router.put('/settings',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.updatePrintSettings)
);

/**
 * @route   GET /api/v1/label-printing/manufacturing-orders/:moId/panels
 * @desc    Get all panels for a manufacturing order (for batch printing)
 * @access  Private (QC_MANAGER, SYSTEM_ADMIN)
 * @param   moId - Manufacturing Order ID
 */
router.get('/manufacturing-orders/:moId/panels',
  authorizeRole('QC_MANAGER', 'SYSTEM_ADMIN'),
  asyncHandler(labelPrintingController.getPanelsByManufacturingOrder)
);

export default router;
