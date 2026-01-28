/**
 * Pallet Sheet Generation Service
 * Generates professional PDF pallet sheets with QR codes and comprehensive panel information
 * Integrates with pallet data service for accurate information
 */

import fs from 'fs/promises';
import path from 'path';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import palletDataService from './palletDataService.js';
import { manufacturingLogger } from '../middleware/logger.js';

const __filename = path.resolve(process.cwd(), 'backend/services/palletSheetService.js');
const __dirname = path.dirname(__filename);

/**
 * Pallet Sheet Service Error
 */
export class PalletSheetError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'PalletSheetError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Pallet Sheet Service
 * Manages PDF generation for pallet sheets
 */
export class PalletSheetService {
  constructor() {
    this.logger = manufacturingLogger;
    this.config = {
      // PDF generation settings
      pdf: {
        pageSize: 'A4',
        margin: 50,
        fontSize: {
          title: 18,
          header: 14,
          body: 10,
          small: 8
        },
        colors: {
          primary: '#1f2937',
          secondary: '#6b7280',
          accent: '#3b82f6',
          success: '#10b981',
          warning: '#f59e0b',
          danger: '#ef4444'
        }
      },
      
      // QR Code settings
      qrCode: {
        size: 50,
        margin: 2,
        errorCorrectionLevel: 'M'
      },
      
      // Output settings
      output: {
        directory: path.join(__dirname, '../exports/pallet-sheets'),
        filenameTemplate: 'pallet-sheet-{palletNumber}-{timestamp}.pdf',
        retentionDays: 30
      },
      
      // Company information
      company: {
        name: 'Crossroads Solar',
        address: '1901 N Bendix Dr, South Bend, IN 46628',
        phone: '(574) 399-5155',
        email: 'info@crossroads-solar.com',
        website: 'www.crossroads-solar.com'
      },
    };
    
    this.generatedSheets = new Map(); // Track generated sheets
  }

  /**
   * Initialize the service
   */
  async initialize() {
    try {
      this.logger.info('Initializing Pallet Sheet Service');
      
      // Ensure output directory exists
      await this.ensureOutputDirectory();
      
      // Clean up old files
      await this.cleanupOldFiles();
      
      this.logger.info('Pallet Sheet Service initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Pallet Sheet Service', { error: error.message });
      throw error;
    }
  }

  /**
   * Ensure output directory exists
   */
  async ensureOutputDirectory() {
    try {
      await fs.mkdir(this.config.output.directory, { recursive: true });
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
    }
  }

  /**
   * Generate pallet sheet PDF
   * @param {number} palletId - Pallet ID
   * @param {Object} options - Generation options
   * @returns {Promise<Object>} Generation result with file path
   */
  async generatePalletSheet(palletId, options = {}) {
    try {
      this.logger.info('Generating pallet sheet', { palletId });
      
      // Get comprehensive pallet data
      const palletData = await palletDataService.compilePalletData(palletId);
      
      // Generate QR code
      const qrCodeDataURL = await this.generateQRCode(palletData);
      
      // Create PDF document
      const pdfPath = await this.createPDFDocument(palletData, qrCodeDataURL, options);
      
      // Track generation
      this.trackGeneratedSheet(palletId, pdfPath, palletData);
      
      this.logger.info('Pallet sheet generated successfully', {
        palletId,
        pdfPath,
        palletNumber: palletData.palletInfo.pallet_number
      });
      
      return {
        success: true,
        palletId,
        palletNumber: palletData.palletInfo.pallet_number,
        pdfPath,
        fileSize: (await fs.stat(pdfPath)).size,
        generatedAt: new Date().toISOString(),
        downloadUrl: `/api/v1/pallets/${palletId}/sheet/download`
      };
      
    } catch (error) {
      this.logger.error('Failed to generate pallet sheet', { 
        error: error.message, 
        palletId 
      });
      throw new PalletSheetError(
        'Failed to generate pallet sheet',
        'GENERATION_FAILED',
        { palletId, error: error.message }
      );
    }
  }

  /**
   * Generate QR code for pallet
   */
  async generateQRCode(palletData) {
    try {
      const qrData = {
        palletId: palletData.palletInfo.id,
        palletNumber: palletData.palletInfo.pallet_number,
        moId: palletData.palletInfo.mo_id,
        orderNumber: palletData.palletInfo.order_number,
        panelCount: palletData.aggregatedData.totalPanels,
        totalWattage: palletData.aggregatedData.wattageStats.total,
        generatedAt: new Date().toISOString(),
        trackingUrl: `${process.env.APP_URL || 'http://localhost:3000'}/tracking/pallet/${palletData.palletInfo.pallet_number}`
      };
      
      const qrCodeDataURL = await QRCode.toDataURL(
        JSON.stringify(qrData),
        {
          width: this.config.qrCode.size,
          margin: this.config.qrCode.margin,
          errorCorrectionLevel: this.config.qrCode.errorCorrectionLevel,
          color: {
            dark: this.config.pdf.colors.primary,
            light: '#FFFFFF'
          }
        }
      );
      
      return qrCodeDataURL;
      
    } catch (error) {
      throw new PalletSheetError(
        'Failed to generate QR code',
        'QR_CODE_GENERATION_FAILED',
        { error: error.message }
      );
    }
  }

  /**
   * Create PDF document
   */
  async createPDFDocument(palletData, qrCodeDataURL, options = {}) {
    return new Promise(async (resolve, reject) => {
      try {
        // Generate filename
        const timestamp = new Date().toISOString().slice(0, 10);
        const filename = this.config.output.filenameTemplate
          .replace('{palletNumber}', palletData.palletInfo.pallet_number)
          .replace('{timestamp}', timestamp);
        const pdfPath = path.join(this.config.output.directory, filename);
        
        // Create PDF document
        const doc = new PDFDocument({
          size: this.config.pdf.pageSize,
          margin: this.config.pdf.margin,
          info: {
            Title: `Pallet Sheet - ${palletData.palletInfo.pallet_number}`,
            Author: this.config.company.name,
            Subject: 'Solar Panel Pallet Documentation',
            Keywords: 'solar, panel, pallet, manufacturing, quality',
            Creator: 'Solar Panel Manufacturing System'
          }
        });
        
        // Create write stream and pipe PDF to file
        const writeStream = (await import('fs')).createWriteStream(pdfPath);
        
        doc.pipe(writeStream);
        
        // Generate PDF content
        await this.generatePDFContent(doc, palletData, qrCodeDataURL, options);
        
        // Finalize PDF
        doc.end();
        
        // Wait for PDF to be written
        writeStream.on('finish', () => {
          resolve(pdfPath);
        });
        
        writeStream.on('error', (error) => {
          reject(new PalletSheetError(
            'PDF file write failed',
            'PDF_WRITE_FAILED',
            { error: error.message }
          ));
        });
        
        doc.on('error', (error) => {
          reject(new PalletSheetError(
            'PDF generation failed',
            'PDF_GENERATION_FAILED',
            { error: error.message }
          ));
        });
        
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Generate PDF content
   */
  async generatePDFContent(doc, palletData, qrCodeDataURL, options = {}) {
    const { palletInfo, aggregatedData, panelData } = palletData;
    const generatedAt = new Date();
    
    const sortedPanels = [...panelData].sort((a, b) => {
      const posA = typeof a.position === 'number' ? a.position : parseInt(a.position ?? '0', 10) || 0;
      const posB = typeof b.position === 'number' ? b.position : parseInt(b.position ?? '0', 10) || 0;
      return posA - posB;
    });
    
    const totalPanels = sortedPanels.length;
    const uniquePanelTypes = [...new Set(sortedPanels
      .map(panel => panel.panel_type || panel.panelType || null)
      .filter(Boolean))];
    const panelTypeDisplay = uniquePanelTypes.length === 0
      ? (palletInfo.panelType || 'N/A')
      : uniquePanelTypes.join(', ');
    
    const uniqueOrders = [...new Set(sortedPanels
      .map(panel =>
        panel.manufacturing_order_number ||
        panel.order_number ||
        panel.mo_number ||
        null)
      .filter(Boolean))];
    const manufacturingOrderDisplay = uniqueOrders.length === 0
      ? (palletInfo.orderNumber || 'N/A')
      : uniqueOrders.join(', ');
    
    const derivedInfo = {
      totalPanels,
      panelType: panelTypeDisplay,
      manufacturingOrder: manufacturingOrderDisplay
    };
    
    // Header with QR code
    await this.addHeader(doc, palletInfo, qrCodeDataURL, derivedInfo, generatedAt);
    
    // Panel Details Table
    await this.addPanelDetailsTable(doc, sortedPanels);
    
    // Footer
    await this.addFooter(doc, generatedAt);
  }

  /**
   * Add header section
   */
  async addHeader(doc, palletInfo, qrCodeDataURL, derivedInfo, generatedAt) {
    const headerStartY = 30;
    
    // Company header
    doc.fontSize(this.config.pdf.fontSize.title)
       .fillColor(this.config.pdf.colors.primary)
       .text(this.config.company.name, 0, headerStartY, { align: 'center' });
    
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.secondary)
       .text(this.config.company.address, 0, headerStartY + 20, { align: 'center' });
    
    doc.text(`${this.config.company.phone} | ${this.config.company.email}`, 0, headerStartY + 35, { align: 'center' });
    
    // Document title
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.primary)
       .text('PALLET SHIPPING SHEET', 0, headerStartY + 70, { align: 'center' });
    
    // Pallet information box
    const infoBoxTop = headerStartY + 110;
    const infoBoxHeight = 110; // Increased height to accommodate customer info
    const infoBoxLeft = 50;
    const infoBoxWidth = 500;
    doc.rect(infoBoxLeft, infoBoxTop, infoBoxWidth, infoBoxHeight)
       .stroke(this.config.pdf.colors.accent);
    
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.accent)
       .text('PALLET INFORMATION', 60, infoBoxTop + 10);
    
    // QR code at top right (smaller size)
    const qrSize = this.config.qrCode.size;
    const qrX = infoBoxLeft + infoBoxWidth - qrSize - 20;
    const qrY = infoBoxTop + (infoBoxHeight - qrSize) / 2;
    if (qrCodeDataURL) {
      doc.image(qrCodeDataURL, qrX, qrY, {
        width: qrSize,
        height: qrSize
      });
    }
    
    const infoTextX = infoBoxLeft + 10;
    const infoTextY = infoBoxTop + 28;
    
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.primary)
       .text(`Pallet Number: ${palletInfo.palletNumber || 'N/A'}`, infoTextX, infoTextY)
       .text(`Manufacturing Order: ${derivedInfo.manufacturingOrder}`, infoTextX, infoTextY + 15)
       .text(`Panel Type: ${derivedInfo.panelType}`, infoTextX, infoTextY + 30)
       .text(`Total Panels: ${derivedInfo.totalPanels}`, infoTextX + 240, infoTextY)
       .text(`Generated: ${generatedAt.toLocaleDateString()}`, infoTextX + 240, infoTextY + 15);

    // Add customer information if available
    if (palletInfo.customerName) {
      doc.text(`Customer: ${palletInfo.customerName}`, infoTextX, infoTextY + 45);
    }
    if (palletInfo.customerPO) {
      doc.text(`PO Number: ${palletInfo.customerPO}`, infoTextX + 240, infoTextY + 30);
    }
    
    const lineText = palletInfo.lineAssignment
      ? `Line Assignment: ${palletInfo.lineAssignment}`
      : '';
    if (lineText) {
      doc.text(lineText, infoTextX + 240, infoTextY + 30);
    }
  }

  /**
   * Add panel details table
   */
  async addPanelDetailsTable(doc, panelData) {
    let yPosition = 235;
    
    // Table header
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.primary)
       .text('PANEL DETAILS', 50, yPosition);
    
    yPosition += 30;
    
    // Table headers - adjusted column positions for 6 columns, all centered
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.accent);
    
    // Define column positions and widths for centering
    const colPositions = [
      { x: 50, width: 45, text: 'Position' },
      { x: 100, width: 100, text: 'Barcode' },
      { x: 205, width: 40, text: 'Grade' },
      { x: 250, width: 75, text: 'Wattage (Pmax)' },
      { x: 330, width: 65, text: 'Vmp (V)' },
      { x: 400, width: 65, text: 'Imp (A)' }
    ];
    
    colPositions.forEach(col => {
      doc.text(col.text, col.x, yPosition, { width: col.width, align: 'center' });
    });
    
    yPosition += 20;
    
    // Table rows
    const maxRows = panelData.length;
    const rowHeight = 11;
    const pageBottomLimit = 790;
    let rowsRendered = 0;
    
    for (let i = 0; i < maxRows; i++) {
      const panel = panelData[i];
      const wattage =
        panel.panel_wattage != null
          ? (typeof panel.panel_wattage === 'number'
              ? panel.panel_wattage
              : parseFloat(panel.panel_wattage))
          : null;
      const formattedWattage =
        typeof wattage === 'number' && !Number.isNaN(wattage)
          ? Math.round(wattage).toString()
          : 'N/A';
      
      const vmp =
        panel.panel_vmp != null
          ? (typeof panel.panel_vmp === 'number'
              ? panel.panel_vmp
              : parseFloat(panel.panel_vmp))
          : null;
      const formattedVmp =
        typeof vmp === 'number' && !Number.isNaN(vmp)
          ? vmp.toFixed(2)
          : 'N/A';
      
      const imp =
        panel.panel_imp != null
          ? (typeof panel.panel_imp === 'number'
              ? panel.panel_imp
              : parseFloat(panel.panel_imp))
          : null;
      const formattedImp =
        typeof imp === 'number' && !Number.isNaN(imp)
          ? imp.toFixed(2)
          : 'N/A';
      
      const grade =
        panel.final_grade ||
        panel.quality_status ||
        (panel.grade ? panel.grade : 'N/A');
      
      doc.fontSize(this.config.pdf.fontSize.small)
         .fillColor(this.config.pdf.colors.primary)
         .text(panel.position?.toString() ?? String(i + 1), 50, yPosition, { width: 45, align: 'center' })
         .text(panel.panel_barcode || 'N/A', 100, yPosition, { width: 100, align: 'center' })
         .text(grade, 205, yPosition, { width: 40, align: 'center' })
         .text(formattedWattage, 250, yPosition, { width: 75, align: 'center' })
         .text(formattedVmp, 330, yPosition, { width: 65, align: 'center' })
         .text(formattedImp, 400, yPosition, { width: 65, align: 'center' });
      
      rowsRendered += 1;
      yPosition += rowHeight;
      
      if (yPosition + rowHeight > pageBottomLimit) {
        break;
      }
    }
    
    if (rowsRendered < maxRows) {
      doc.fontSize(this.config.pdf.fontSize.small)
         .fillColor(this.config.pdf.colors.secondary)
         .text(
           `...and ${maxRows - rowsRendered} additional panels not shown`,
           50,
           yPosition + 10
         );
    }
  }

  /**
   * Add footer
   */
  async addFooter(doc, generatedAt) {
    const yPosition = 820;
    
    doc.fontSize(this.config.pdf.fontSize.small)
       .fillColor(this.config.pdf.colors.secondary)
       .text(
         `For questions or support: ${this.config.company.email} • Generated ${generatedAt.toLocaleString()}`,
         50,
         yPosition,
         { align: 'center' }
       );
  }

  /**
   * Track generated sheet
   */
  trackGeneratedSheet(palletId, pdfPath, palletData) {
    const trackingInfo = {
      palletId,
      palletNumber: palletData.palletInfo.pallet_number,
      pdfPath,
      generatedAt: new Date().toISOString(),
      fileSize: 0, // Will be updated when file is written
      palletData: {
        panelCount: palletData.aggregatedData.totalPanels,
        totalWattage: palletData.aggregatedData.wattageStats.total,
        qualityPassRate: palletData.aggregatedData.qualityMetrics.passRate
      }
    };
    
    this.generatedSheets.set(palletId, trackingInfo);
    
    // Keep only last 100 generated sheets
    if (this.generatedSheets.size > 100) {
      const firstKey = this.generatedSheets.keys().next().value;
      this.generatedSheets.delete(firstKey);
    }
  }

  /**
   * Clean up old files
   */
  async cleanupOldFiles() {
    try {
      const files = await fs.readdir(this.config.output.directory);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - this.config.output.retentionDays);
      
      for (const file of files) {
        const filePath = path.join(this.config.output.directory, file);
        
        try {
          const stats = await fs.stat(filePath);
          
          // Skip directories - only clean up files
          if (stats.isDirectory()) {
            this.logger.debug('Skipping directory in cleanup', { file });
            continue;
          }
          
          // Only delete files older than retention period
          if (stats.isFile() && stats.mtime < cutoffDate) {
            await fs.unlink(filePath);
            this.logger.info('Cleaned up old pallet sheet', { file });
          }
        } catch (statError) {
          // If we can't stat the file (permissions, doesn't exist, etc.), skip it
          this.logger.warn('Skipping file in cleanup (cannot access)', { 
            file, 
            error: statError.message 
          });
          continue;
        }
      }
    } catch (error) {
      this.logger.error('Failed to cleanup old files', { error: error.message });
    }
  }

  /**
   * Get generated sheet information
   */
  getGeneratedSheetInfo(palletId) {
    return this.generatedSheets.get(palletId) || null;
  }

  /**
   * Get service status
   */
  getStatus() {
    return {
      initialized: true,
      config: this.config,
      generatedSheetsCount: this.generatedSheets.size,
      outputDirectory: this.config.output.directory,
      timestamp: new Date().toISOString()
    };
  }
}

// Create and export singleton instance
const palletSheetService = new PalletSheetService();
export default palletSheetService;
