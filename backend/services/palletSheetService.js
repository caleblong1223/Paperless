/**
 * Pallet Sheet Generation Service
 * Generates professional PDF pallet sheets with QR codes and comprehensive panel information
 * Integrates with pallet data service for accurate information
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import palletDataService from './palletDataService.js';
import { manufacturingLogger } from '../middleware/logger.js';

const __filename = fileURLToPath(import.meta.url);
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
        size: 150,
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
        name: 'Solar Panel Manufacturing Co.',
        address: '123 Manufacturing St, Industrial City, IC 12345',
        phone: '(555) 123-4567',
        email: 'info@solarpanel.com',
        website: 'www.solarpanel.com'
      }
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
    
    // Header
    await this.addHeader(doc, palletInfo);
    
    // QR Code and Summary
    await this.addQRCodeAndSummary(doc, palletInfo, aggregatedData, qrCodeDataURL);
    
    // Panel Details Table
    await this.addPanelDetailsTable(doc, panelData);
    
    // Quality and Performance Metrics
    await this.addQualityMetrics(doc, aggregatedData);
    
    // Manufacturing Information
    await this.addManufacturingInfo(doc, palletInfo, aggregatedData);
    
    // Footer
    await this.addFooter(doc);
  }

  /**
   * Add header section
   */
  async addHeader(doc, palletInfo) {
    // Company header
    doc.fontSize(this.config.pdf.fontSize.title)
       .fillColor(this.config.pdf.colors.primary)
       .text(this.config.company.name, 0, 0, { align: 'center' });
    
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.secondary)
       .text(this.config.company.address, 0, 25, { align: 'center' });
    
    doc.text(`${this.config.company.phone} | ${this.config.company.email}`, 0, 40, { align: 'center' });
    
    // Document title
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.primary)
       .text('PALLET SHIPPING SHEET', 0, 80, { align: 'center' });
    
    // Pallet information box
    doc.rect(50, 120, 500, 80)
       .stroke(this.config.pdf.colors.accent);
    
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.accent)
       .text('PALLET INFORMATION', 60, 130);
    
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.primary)
       .text(`Pallet Number: ${palletInfo.pallet_number}`, 60, 150)
       .text(`Manufacturing Order: ${palletInfo.order_number}`, 60, 165)
       .text(`Panel Type: ${palletInfo.panel_type}`, 60, 180)
       .text(`Status: ${palletInfo.status}`, 300, 150)
       .text(`Line: ${palletInfo.line_assignment}`, 300, 165)
       .text(`Generated: ${new Date().toLocaleDateString()}`, 300, 180);
  }

  /**
   * Add QR code and summary section
   */
  async addQRCodeAndSummary(doc, palletInfo, aggregatedData, qrCodeDataURL) {
    let yPosition = 220;
    
    // QR Code
    doc.image(qrCodeDataURL, 50, yPosition, { width: 120, height: 120 });
    
    // Summary information
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.primary)
       .text('SUMMARY', 200, yPosition);
    
    // Helper function to safely convert to number and format
    const safeToFixed = (value, decimals) => {
      if (value == null || isNaN(value)) return 'N/A';
      const num = typeof value === 'number' ? value : parseFloat(value);
      return isNaN(num) ? 'N/A' : num.toFixed(decimals);
    };
    
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.primary)
       .text(`Total Panels: ${aggregatedData.totalPanels}`, 200, yPosition + 25)
       .text(`Total Wattage: ${safeToFixed(aggregatedData.wattageStats.total, 3)} W`, 200, yPosition + 40)
       .text(`Average Wattage: ${safeToFixed(aggregatedData.wattageStats.average, 3)} W`, 200, yPosition + 55)
       .text(`Quality Pass Rate: ${safeToFixed(aggregatedData.qualityMetrics.passRate, 1)}%`, 200, yPosition + 70)
       .text(`Utilization: ${safeToFixed(aggregatedData.utilizationRate, 1)}%`, 200, yPosition + 85);
    
    // Wattage range
    doc.text(`Wattage Range: ${safeToFixed(aggregatedData.wattageStats.minimum, 3)} - ${safeToFixed(aggregatedData.wattageStats.maximum, 3)} W`, 200, yPosition + 100);
  }

  /**
   * Add panel details table
   */
  async addPanelDetailsTable(doc, panelData) {
    let yPosition = 360;
    
    // Table header
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.primary)
       .text('PANEL DETAILS', 50, yPosition);
    
    yPosition += 30;
    
    // Table headers
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.accent)
       .text('Position', 50, yPosition)
       .text('Barcode', 100, yPosition)
       .text('Wattage (W)', 250, yPosition)
       .text('Vmp (V)', 320, yPosition)
       .text('Imp (A)', 380, yPosition)
       .text('Quality', 440, yPosition);
    
    yPosition += 20;
    
    // Table rows (limit to fit on page)
    const maxRows = Math.min(panelData.length, 15);
    for (let i = 0; i < maxRows; i++) {
      const panel = panelData[i];
      
      doc.fontSize(this.config.pdf.fontSize.small)
         .fillColor(this.config.pdf.colors.primary)
        .text(panel.position.toString(), 50, yPosition)
        .text(panel.panel_barcode, 100, yPosition)
        .text(panel.panel_wattage ? (typeof panel.panel_wattage === 'number' ? panel.panel_wattage : parseFloat(panel.panel_wattage)).toFixed(3) : 'N/A', 250, yPosition)
        .text(panel.panel_vmp ? (typeof panel.panel_vmp === 'number' ? panel.panel_vmp : parseFloat(panel.panel_vmp)).toFixed(2) : 'N/A', 320, yPosition)
        .text(panel.panel_imp ? (typeof panel.panel_imp === 'number' ? panel.panel_imp : parseFloat(panel.panel_imp)).toFixed(2) : 'N/A', 380, yPosition)
        .text(panel.quality_status || 'N/A', 440, yPosition);
      
      yPosition += 15;
    }
    
    // Show remaining panels count if truncated
    if (panelData.length > maxRows) {
      yPosition += 10;
      doc.fontSize(this.config.pdf.fontSize.small)
         .fillColor(this.config.pdf.colors.secondary)
         .text(`... and ${panelData.length - maxRows} more panels`, 50, yPosition);
    }
  }

  /**
   * Add quality metrics section
   */
  async addQualityMetrics(doc, aggregatedData) {
    let yPosition = 650;
    
    // Quality metrics box
    doc.rect(50, yPosition, 500, 60)
       .stroke(this.config.pdf.colors.success);
    
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.success)
       .text('QUALITY METRICS', 60, yPosition + 10);
    
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.primary)
       .text(`Passed Panels: ${aggregatedData.qualityMetrics.passCount}`, 60, yPosition + 30)
       .text(`Failed Panels: ${aggregatedData.qualityMetrics.failCount}`, 60, yPosition + 45)
       .text(`Pass Rate: ${aggregatedData.qualityMetrics.passRate.toFixed(1)}%`, 300, yPosition + 30)
       .text(`Consistent Quality: ${aggregatedData.qualityMetrics.qualityConsistency ? 'Yes' : 'No'}`, 300, yPosition + 45);
  }

  /**
   * Add manufacturing information
   */
  async addManufacturingInfo(doc, palletInfo, aggregatedData) {
    let yPosition = 730;
    
    // Manufacturing info box
    doc.rect(50, yPosition, 500, 80)
       .stroke(this.config.pdf.colors.warning);
    
    doc.fontSize(this.config.pdf.fontSize.header)
       .fillColor(this.config.pdf.colors.warning)
       .text('MANUFACTURING INFORMATION', 60, yPosition + 10);
    
    doc.fontSize(this.config.pdf.fontSize.body)
       .fillColor(this.config.pdf.colors.primary)
       .text(`Created: ${new Date(palletInfo.created_at).toLocaleString()}`, 60, yPosition + 30)
       .text(`Completed: ${palletInfo.completed_at ? new Date(palletInfo.completed_at).toLocaleString() : 'N/A'}`, 60, yPosition + 45)
       .text(`Created By: ${palletInfo.created_by}`, 60, yPosition + 60)
       .text(`First Panel: ${aggregatedData.timelineData.firstAssignment ? new Date(aggregatedData.timelineData.firstAssignment).toLocaleString() : 'N/A'}`, 300, yPosition + 30)
       .text(`Last Panel: ${aggregatedData.timelineData.lastAssignment ? new Date(aggregatedData.timelineData.lastAssignment).toLocaleString() : 'N/A'}`, 300, yPosition + 45)
       .text(`Duration: ${aggregatedData.timelineData.totalDuration ? Math.round(aggregatedData.timelineData.totalDuration / 1000 / 60) + ' min' : 'N/A'}`, 300, yPosition + 60);
  }

  /**
   * Add footer
   */
  async addFooter(doc) {
    const yPosition = 820;
    
    doc.fontSize(this.config.pdf.fontSize.small)
       .fillColor(this.config.pdf.colors.secondary)
       .text('This document is generated automatically by the Solar Panel Manufacturing System.', 50, yPosition, { align: 'center' })
       .text('For questions or support, contact: ' + this.config.company.email, 50, yPosition + 15, { align: 'center' })
       .text(`Generated on ${new Date().toLocaleString()}`, 50, yPosition + 30, { align: 'center' });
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
        const stats = await fs.stat(filePath);
        
        if (stats.mtime < cutoffDate) {
          await fs.unlink(filePath);
          this.logger.info('Cleaned up old pallet sheet', { file });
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
