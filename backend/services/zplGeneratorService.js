/**
 * ZPL Generator Service
 * Generates ZPL (Zebra Programming Language) commands for Zebra printers
 * Handles panel labels, pallet sheets, and custom label generation
 */

import { manufacturingLogger } from '../middleware/logger.js';
import { PrinterServiceError } from './printerService.js';

/**
 * ZPL Generator Service Error
 */
export class ZPLGeneratorError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'ZPLGeneratorError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * ZPL Generator Service
 * Generates ZPL commands for various label types
 */
export class ZPLGeneratorService {
  constructor() {
    this.logger = manufacturingLogger;
    
    // ZPL configuration
    this.config = {
      // Default label dimensions (4x6 inches)
      defaultLabelWidth: 4,
      defaultLabelHeight: 6,
      
      // Font configurations
      fonts: {
        small: { name: '0', size: '20,20' },
        medium: { name: '0', size: '30,30' },
        large: { name: '0', size: '40,40' },
        title: { name: '0', size: '50,50' }
      },
      
      // Color settings (for thermal printers)
      colors: {
        black: 'B',
        white: 'W'
      },
      
      // Barcode configurations
      barcodeTypes: {
        qr: 'BQ',
        code128: 'BC',
        code39: 'B3'
      }
    };
    
    // Label templates
    this.templates = {
      panel: {
        name: 'Standard Panel Label',
        width: 4,
        height: 2,
        elements: [
          { type: 'text', x: 50, y: 50, content: 'SOLAR PANEL', font: 'title' },
          { type: 'text', x: 50, y: 100, content: 'Barcode:', font: 'medium' },
          { type: 'barcode', x: 200, y: 100, type: 'qr', data: '{{barcode}}', size: 100 },
          { type: 'text', x: 50, y: 250, content: 'MO: {{moNumber}}', font: 'small' },
          { type: 'text', x: 50, y: 300, content: 'Date: {{date}}', font: 'small' },
          { type: 'text', x: 50, y: 350, content: 'Line: {{line}}', font: 'small' }
        ]
      },
      pallet: {
        name: 'Pallet Sheet',
        width: 4,
        height: 6,
        elements: [
          { type: 'text', x: 50, y: 50, content: 'PALLET INFORMATION', font: 'title' },
          { type: 'text', x: 50, y: 120, content: 'Pallet ID: {{palletId}}', font: 'large' },
          { type: 'barcode', x: 200, y: 120, type: 'qr', data: '{{palletBarcode}}', size: 150 },
          { type: 'text', x: 50, y: 300, content: 'MO: {{moNumber}}', font: 'medium' },
          { type: 'text', x: 50, y: 350, content: 'Panel Count: {{panelCount}}', font: 'medium' },
          { type: 'text', x: 50, y: 400, content: 'Created: {{createdDate}}', font: 'small' },
          { type: 'text', x: 50, y: 450, content: 'Status: {{status}}', font: 'small' },
          { type: 'text', x: 50, y: 500, content: 'Location: {{location}}', font: 'small' }
        ]
      },
      custom: {
        name: 'Custom Label',
        width: 4,
        height: 2,
        elements: [
          { type: 'text', x: 50, y: 50, content: '{{title}}', font: 'title' },
          { type: 'text', x: 50, y: 120, content: '{{content}}', font: 'medium' },
          { type: 'barcode', x: 200, y: 120, type: 'qr', data: '{{barcode}}', size: 100 }
        ]
      }
    };
  }

  /**
   * Generate ZPL for panel label
   */
  generatePanelLabel(panelData, template = 'panel') {
    try {
      this.logger.info('Generating panel label ZPL', { panelId: panelData.id, template });
      
      const labelTemplate = this.templates[template];
      if (!labelTemplate) {
        throw new ZPLGeneratorError(`Template not found: ${template}`, 'TEMPLATE_NOT_FOUND');
      }
      
      // Prepare data for template
      const templateData = {
        barcode: panelData.barcode || panelData.id,
        moNumber: panelData.manufacturingOrderId || 'N/A',
        date: new Date().toLocaleDateString(),
        line: panelData.line || 'N/A',
        panelId: panelData.id,
        status: panelData.status || 'N/A'
      };
      
      // Generate ZPL
      const zpl = this.generateZPL(labelTemplate, templateData);
      
      this.logger.info('Panel label ZPL generated successfully', { panelId: panelData.id });
      return zpl;
      
    } catch (error) {
      this.logger.error('Failed to generate panel label ZPL', { error: error.message, panelData });
      throw new ZPLGeneratorError('Failed to generate panel label ZPL', 'GENERATION_FAILED', error.message);
    }
  }

  /**
   * Generate ZPL for pallet sheet
   */
  generatePalletSheet(palletData, template = 'pallet') {
    try {
      this.logger.info('Generating pallet sheet ZPL', { palletId: palletData.id, template });
      
      const labelTemplate = this.templates[template];
      if (!labelTemplate) {
        throw new ZPLGeneratorError(`Template not found: ${template}`, 'TEMPLATE_NOT_FOUND');
      }
      
      // Prepare data for template
      const templateData = {
        palletId: palletData.id,
        palletBarcode: palletData.barcode || palletData.id,
        moNumber: palletData.manufacturingOrderId || 'N/A',
        panelCount: palletData.panelCount || 0,
        createdDate: new Date(palletData.createdAt).toLocaleDateString(),
        status: palletData.status || 'N/A',
        location: palletData.location || 'Production Floor'
      };
      
      // Generate ZPL
      const zpl = this.generateZPL(labelTemplate, templateData);
      
      this.logger.info('Pallet sheet ZPL generated successfully', { palletId: palletData.id });
      return zpl;
      
    } catch (error) {
      this.logger.error('Failed to generate pallet sheet ZPL', { error: error.message, palletData });
      throw new ZPLGeneratorError('Failed to generate pallet sheet ZPL', 'GENERATION_FAILED', error.message);
    }
  }

  /**
   * Generate ZPL for custom label
   */
  generateCustomLabel(customData, template = 'custom') {
    try {
      this.logger.info('Generating custom label ZPL', { template });
      
      const labelTemplate = this.templates[template];
      if (!labelTemplate) {
        throw new ZPLGeneratorError(`Template not found: ${template}`, 'TEMPLATE_NOT_FOUND');
      }
      
      // Prepare data for template
      const templateData = {
        title: customData.title || 'CUSTOM LABEL',
        content: customData.content || 'Custom content',
        barcode: customData.barcode || 'CUSTOM_' + Date.now()
      };
      
      // Generate ZPL
      const zpl = this.generateZPL(labelTemplate, templateData);
      
      this.logger.info('Custom label ZPL generated successfully');
      return zpl;
      
    } catch (error) {
      this.logger.error('Failed to generate custom label ZPL', { error: error.message, customData });
      throw new ZPLGeneratorError('Failed to generate custom label ZPL', 'GENERATION_FAILED', error.message);
    }
  }

  /**
   * Generate ZPL from template and data
   */
  generateZPL(template, data) {
    try {
      let zpl = '';
      
      // ZPL header
      zpl += '^XA'; // Start of label
      zpl += `^PW${template.width * 203}`; // Print width (203 dots per inch)
      zpl += `^LL${template.height * 203}`; // Label length
      zpl += '^LH0,0'; // Label home position
      zpl += '^PR6'; // Print speed
      zpl += '^MD30'; // Print darkness
      
      // Process each element in the template
      template.elements.forEach((element, index) => {
        zpl += this.generateElement(element, data, index);
      });
      
      // ZPL footer
      zpl += '^XZ'; // End of label
      
      return zpl;
      
    } catch (error) {
      this.logger.error('Failed to generate ZPL from template', { error: error.message, template, data });
      throw new ZPLGeneratorError('Failed to generate ZPL from template', 'ZPL_GENERATION_FAILED', error.message);
    }
  }

  /**
   * Generate ZPL element
   */
  generateElement(element, data, index) {
    let zpl = '';
    
    // Replace template variables with actual data
    const content = this.replaceTemplateVariables(element.content || '', data);
    const barcodeData = this.replaceTemplateVariables(element.data || '', data);
    
    switch (element.type) {
      case 'text':
        zpl += this.generateTextElement(element, content);
        break;
      case 'barcode':
        zpl += this.generateBarcodeElement(element, barcodeData);
        break;
      default:
        this.logger.warn(`Unknown element type: ${element.type}`);
    }
    
    return zpl;
  }

  /**
   * Generate text element ZPL
   */
  generateTextElement(element, content) {
    const font = this.config.fonts[element.font] || this.config.fonts.medium;
    const x = element.x || 0;
    const y = element.y || 0;
    
    return `^FO${x},${y}^A${font.name}N,${font.size}^FD${content}^FS`;
  }

  /**
   * Generate barcode element ZPL
   */
  generateBarcodeElement(element, data) {
    const x = element.x || 0;
    const y = element.y || 0;
    const size = element.size || 100;
    
    switch (element.type) {
      case 'qr':
        return `^FO${x},${y}^BQN,2,${size}^FDQA,${data}^FS`;
      case 'code128':
        return `^FO${x},${y}^BCN,${size},Y,N,N^FD${data}^FS`;
      case 'code39':
        return `^FO${x},${y}^B3N,${size},Y,N,N^FD${data}^FS`;
      default:
        this.logger.warn(`Unknown barcode type: ${element.type}`);
        return '';
    }
  }

  /**
   * Replace template variables with actual data
   */
  replaceTemplateVariables(template, data) {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return data[key] || match;
    });
  }

  /**
   * Get available templates
   */
  getAvailableTemplates() {
    return Object.keys(this.templates).map(key => ({
      id: key,
      name: this.templates[key].name,
      width: this.templates[key].width,
      height: this.templates[key].height,
      elementCount: this.templates[key].elements.length
    }));
  }

  /**
   * Create custom template
   */
  createCustomTemplate(templateData) {
    try {
      const templateId = templateData.id || `custom_${Date.now()}`;
      
      const template = {
        name: templateData.name || 'Custom Template',
        width: templateData.width || this.config.defaultLabelWidth,
        height: templateData.height || this.config.defaultLabelHeight,
        elements: templateData.elements || []
      };
      
      this.templates[templateId] = template;
      
      this.logger.info('Custom template created', { templateId, templateName: template.name });
      return { id: templateId, ...template };
      
    } catch (error) {
      this.logger.error('Failed to create custom template', { error: error.message, templateData });
      throw new ZPLGeneratorError('Failed to create custom template', 'TEMPLATE_CREATION_FAILED', error.message);
    }
  }

  /**
   * Update template
   */
  updateTemplate(templateId, templateData) {
    try {
      if (!this.templates[templateId]) {
        throw new ZPLGeneratorError(`Template not found: ${templateId}`, 'TEMPLATE_NOT_FOUND');
      }
      
      const template = this.templates[templateId];
      
      // Update template properties
      if (templateData.name) template.name = templateData.name;
      if (templateData.width) template.width = templateData.width;
      if (templateData.height) template.height = templateData.height;
      if (templateData.elements) template.elements = templateData.elements;
      
      this.templates[templateId] = template;
      
      this.logger.info('Template updated', { templateId, templateName: template.name });
      return { id: templateId, ...template };
      
    } catch (error) {
      this.logger.error('Failed to update template', { error: error.message, templateId, templateData });
      throw new ZPLGeneratorError('Failed to update template', 'TEMPLATE_UPDATE_FAILED', error.message);
    }
  }

  /**
   * Delete template
   */
  deleteTemplate(templateId) {
    try {
      if (!this.templates[templateId]) {
        throw new ZPLGeneratorError(`Template not found: ${templateId}`, 'TEMPLATE_NOT_FOUND');
      }
      
      // Don't allow deletion of default templates
      if (['panel', 'pallet', 'custom'].includes(templateId)) {
        throw new ZPLGeneratorError('Cannot delete default template', 'DEFAULT_TEMPLATE_PROTECTED');
      }
      
      delete this.templates[templateId];
      
      this.logger.info('Template deleted', { templateId });
      return true;
      
    } catch (error) {
      this.logger.error('Failed to delete template', { error: error.message, templateId });
      throw new ZPLGeneratorError('Failed to delete template', 'TEMPLATE_DELETION_FAILED', error.message);
    }
  }

  /**
   * Validate ZPL command
   */
  validateZPL(zpl) {
    try {
      // Basic ZPL validation
      if (!zpl.startsWith('^XA')) {
        throw new ZPLGeneratorError('ZPL must start with ^XA', 'INVALID_ZPL_START');
      }
      
      if (!zpl.endsWith('^XZ')) {
        throw new ZPLGeneratorError('ZPL must end with ^XZ', 'INVALID_ZPL_END');
      }
      
      // Check for balanced commands
      const openCommands = (zpl.match(/\^XA/g) || []).length;
      const closeCommands = (zpl.match(/\^XZ/g) || []).length;
      
      if (openCommands !== closeCommands) {
        throw new ZPLGeneratorError('Unbalanced ZPL commands', 'UNBALANCED_COMMANDS');
      }
      
      return true;
      
    } catch (error) {
      this.logger.error('ZPL validation failed', { error: error.message, zpl });
      throw new ZPLGeneratorError('ZPL validation failed', 'VALIDATION_FAILED', error.message);
    }
  }

  /**
   * Get ZPL preview (simplified version for debugging)
   */
  getZPLPreview(zpl) {
    try {
      const lines = zpl.split('\n');
      const preview = lines.map((line, index) => ({
        lineNumber: index + 1,
        content: line.trim(),
        type: this.getZPLCommandType(line.trim())
      }));
      
      return preview;
      
    } catch (error) {
      this.logger.error('Failed to generate ZPL preview', { error: error.message, zpl });
      throw new ZPLGeneratorError('Failed to generate ZPL preview', 'PREVIEW_FAILED', error.message);
    }
  }

  /**
   * Get ZPL command type
   */
  getZPLCommandType(command) {
    if (command.startsWith('^XA')) return 'start';
    if (command.startsWith('^XZ')) return 'end';
    if (command.startsWith('^FO')) return 'position';
    if (command.startsWith('^A')) return 'font';
    if (command.startsWith('^FD')) return 'data';
    if (command.startsWith('^FS')) return 'end_field';
    if (command.startsWith('^B')) return 'barcode';
    if (command.startsWith('^PW')) return 'width';
    if (command.startsWith('^LL')) return 'length';
    return 'other';
  }
}

// Export singleton instance
export const zplGeneratorService = new ZPLGeneratorService();
export default zplGeneratorService;
