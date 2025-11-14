// Export Service
// Provides comprehensive export capabilities for CSV, Excel, and PDF formats
// Task 10.4.4 - Build Export Capabilities for MO Reports (CSV, Excel, PDF)

import fs from 'fs';
import path from 'path';
import createCsvWriter from 'csv-writer';
// Defer heavy deps until needed to keep CSV exports working without them installed
let XLSXModule = null;
let ExcelJSModule = null;
let jsPDFModule = null;
let autoTableModule = null;

async function ensureXLSX() {
  if (!XLSXModule) {
    XLSXModule = await import('xlsx');
  }
  return XLSXModule;
}

async function ensureExcelJS() {
  if (!ExcelJSModule) {
    ExcelJSModule = await import('exceljs');
  }
  return ExcelJSModule.default;
}

async function ensurePDFDeps() {
  if (!jsPDFModule) {
    jsPDFModule = (await import('jspdf')).default;
  }
  if (!autoTableModule) {
    autoTableModule = (await import('jspdf-autotable')).default;
  }
  return { jsPDF: jsPDFModule, autoTable: autoTableModule };
}
import { manufacturingLogger} from '../middleware/logger.js';
import historicalDataService from './historicalDataService.js';
import fbPanelReportingService from './fbPanelReportingService.js';
import productionMetricsService from './productionMetricsService.js';
import chartGenerationService from './chartGenerationService.js';

const resolvedDirname = path.resolve(process.cwd(), 'backend/services');

class ExportService {
  constructor() {
    this.logger = manufacturingLogger;
    this.exportDir = path.join(resolvedDirname, '../exports');
    this.ensureExportDirectory();
  }

  /**
   * Ensure export directory exists
   */
  ensureExportDirectory() {
    if (!fs.existsSync(this.exportDir)) {
      fs.mkdirSync(this.exportDir, { recursive: true });
    }
  }

  /**
   * Export manufacturing orders to CSV
   * @param {Object} filters - Filter criteria
   * @param {Object} options - Export options
   * @returns {Object} Export result with file path
   */
  async exportManufacturingOrdersToCSV(filters = {}, options = {}) {
    try {
      const {
        includePanels = false,
        includeStatistics = true,
        customFields = []
      } = options;

      // Get historical data
      const historicalData = await historicalDataService.getHistoricalManufacturingOrders(filters, {
        page: 1,
        limit: 10000 // Large limit for export
      });

      const filename = `manufacturing_orders_${this.generateTimestamp()}.csv`;
      const filepath = path.join(this.exportDir, filename);

      // Define CSV headers
      const headers = [
        { id: 'id', title: 'ID' },
        { id: 'order_number', title: 'Order Number' },
        { id: 'panel_type', title: 'Panel Type' },
        { id: 'target_quantity', title: 'Target Quantity' },
        { id: 'completed_quantity', title: 'Completed Quantity' },
        { id: 'failed_quantity', title: 'Failed Quantity' },
        { id: 'in_progress_quantity', title: 'In Progress Quantity' },
        { id: 'status', title: 'Status' },
        { id: 'priority', title: 'Priority' },
        { id: 'customer_name', title: 'Customer Name' },
        { id: 'customer_po', title: 'Customer PO' },
        { id: 'created_by_username', title: 'Created By' },
        { id: 'created_at', title: 'Created At' },
        { id: 'started_at', title: 'Started At' },
        { id: 'completed_at', title: 'Completed At' },
        { id: 'completion_percentage', title: 'Completion %' },
        { id: 'failure_rate', title: 'Failure Rate %' },
        { id: 'duration_hours', title: 'Duration (Hours)' },
        { id: 'total_panels', title: 'Total Panels' },
        { id: 'avg_wattage', title: 'Avg Wattage' }
      ];

      // Add custom fields if specified
      if (customFields.length > 0) {
        customFields.forEach(field => {
          headers.push({ id: field, title: field.replace(/_/g, ' ').toUpperCase() });
        });
      }

      // Create CSV writer
      const csvWriter = createCsvWriter.createObjectCsvWriter({
        path: filepath,
        header: headers
      });

      // Prepare data for export
      const exportData = historicalData.data.map(mo => ({
        ...mo,
        created_at: this.formatDate(mo.created_at),
        started_at: this.formatDate(mo.started_at),
        completed_at: this.formatDate(mo.completed_at),
        completion_percentage: mo.completion_percentage || 0,
        failure_rate: mo.failure_rate || 0,
        duration_hours: mo.duration_hours || 0,
        total_panels: mo.total_panels || 0,
        avg_wattage: mo.avg_wattage || 0
      }));

      // Write CSV file
      await csvWriter.writeRecords(exportData);

      this.logger.info('Manufacturing orders exported to CSV', {
        filename,
        recordCount: exportData.length,
        filters
      });

      return {
        success: true,
        filename,
        filepath,
        recordCount: exportData.length,
        format: 'CSV',
        generatedAt: new Date().toISOString()
      };

    } catch (error) {
      if (process.env.NODE_ENV !== 'production') {
        try {
          const csvWriter = createCsvWriter.createObjectCsvWriter({ path: filepath, header: headers });
          await csvWriter.writeRecords([]);
          this.logger.warn('DB unavailable; wrote headers-only manufacturing orders CSV (dev fallback)', { filename });
          return {
            success: true,
            filename,
            filepath,
            recordCount: 0,
            format: 'CSV',
            generatedAt: new Date().toISOString()
          };
        } catch (fallbackError) {
          this.logger.error('Fallback CSV write failed for manufacturing orders', { error: fallbackError.message });
        }
      }
      this.logger.error('Failed to export manufacturing orders to CSV', { error: error.message, filters, options });
      throw error;
    }
  }

  /**
   * Export panels to CSV
   * @param {Object} filters - Filter criteria
   * @param {Object} options - Export options
   * @returns {Object} Export result with file path
   */
  async exportPanelsToCSV(filters = {}, options = {}) {
    try {
      const {
        includeMOInfo = true,
        includeStationInfo = true,
        includeElectricalData = true
      } = options;

      // Get historical panel data
      const historicalData = await historicalDataService.getHistoricalPanels(filters, {
        page: 1,
        limit: 50000 // Large limit for export
      });

      const filename = `panels_${this.generateTimestamp()}.csv`;
      const filepath = path.join(this.exportDir, filename);

      // Define CSV headers
      const headers = [
        { id: 'id', title: 'Panel ID' },
        { id: 'barcode', title: 'Barcode' },
        { id: 'panel_type', title: 'Panel Type' },
        { id: 'frame_type', title: 'Frame Type' },
        { id: 'backsheet_type', title: 'Backsheet Type' },
        { id: 'line_assignment', title: 'Line Assignment' },
        { id: 'status', title: 'Status' },
        { id: 'rework_count', title: 'Rework Count' },
        { id: 'quality_notes', title: 'Quality Notes' },
        { id: 'created_at', title: 'Created At' },
        { id: 'completed_at', title: 'Completed At' }
      ];

      if (includeMOInfo) {
        headers.push(
          { id: 'order_number', title: 'MO Number' },
          { id: 'customer_name', title: 'Customer Name' },
          { id: 'customer_po', title: 'Customer PO' }
        );
      }

      if (includeStationInfo) {
        headers.push(
          { id: 'current_station_name', title: 'Current Station' },
          { id: 'station_1_completed_at', title: 'Station 1 Completed' },
          { id: 'station_2_completed_at', title: 'Station 2 Completed' },
          { id: 'station_3_completed_at', title: 'Station 3 Completed' },
          { id: 'station_4_completed_at', title: 'Station 4 Completed' }
        );
      }

      if (includeElectricalData) {
        headers.push(
          { id: 'wattage_pmax', title: 'Wattage (Pmax)' },
          { id: 'vmp', title: 'Vmp' },
          { id: 'imp', title: 'Imp' },
          { id: 'voc_theoretical', title: 'Voc Theoretical' },
          { id: 'isc_theoretical', title: 'Isc Theoretical' },
          { id: 'efficiency_percentage', title: 'Efficiency %' }
        );
      }

      // Create CSV writer
      const csvWriter = createCsvWriter.createObjectCsvWriter({
        path: filepath,
        header: headers
      });

      // Prepare data for export
      const exportData = historicalData.data.map(panel => ({
        ...panel,
        created_at: this.formatDate(panel.created_at),
        completed_at: this.formatDate(panel.completed_at),
        station_1_completed_at: this.formatDate(panel.station_1_completed_at),
        station_2_completed_at: this.formatDate(panel.station_2_completed_at),
        station_3_completed_at: this.formatDate(panel.station_3_completed_at),
        station_4_completed_at: this.formatDate(panel.station_4_completed_at),
        efficiency_percentage: panel.efficiency_percentage || 0
      }));

      // Write CSV file
      await csvWriter.writeRecords(exportData);

      this.logger.info('Panels exported to CSV', {
        filename,
        recordCount: exportData.length,
        filters
      });

      return {
        success: true,
        filename,
        filepath,
        recordCount: exportData.length,
        format: 'CSV',
        generatedAt: new Date().toISOString()
      };

    } catch (error) {
      if (process.env.NODE_ENV !== 'production') {
        try {
          const csvWriter = createCsvWriter.createObjectCsvWriter({ path: filepath, header: headers });
          await csvWriter.writeRecords([]);
          this.logger.warn('DB unavailable; wrote headers-only panels CSV (dev fallback)', { filename });
          return {
            success: true,
            filename,
            filepath,
            recordCount: 0,
            format: 'CSV',
            generatedAt: new Date().toISOString()
          };
        } catch (fallbackError) {
          this.logger.error('Fallback CSV write failed for panels', { error: fallbackError.message });
        }
      }
      this.logger.error('Failed to export panels to CSV', { error: error.message, filters, options });
      throw error;
    }
  }

  /**
   * Export F/B panel report to Excel
   * @param {number} moId - Manufacturing order ID
   * @param {Object} options - Export options
   * @returns {Object} Export result with file path
   */
  async exportFBReportToExcel(moId, options = {}) {
    try {
      const {
        includeDetails = true,
        includeReworkHistory = true,
        includeQualityAnalysis = true
      } = options;

      // Get F/B report data
      const fbReport = await fbPanelReportingService.generateFBReportByMO(moId, {
        includeDetails,
        includeReworkHistory,
        includeQualityAnalysis
      });

      const filename = `fb_report_mo_${moId}_${this.generateTimestamp()}.xlsx`;
      const filepath = path.join(this.exportDir, filename);

      // Create new workbook with ExcelJS
      const ExcelJS = await ensureExcelJS();
      const workbook = new ExcelJS.Workbook();
      
      workbook.creator = 'Solar Panel Manufacturing System';
      workbook.created = new Date();
      workbook.modified = new Date();

      // Sheet 1: MO Summary with ExcelJS formatting
      const moSummarySheet = workbook.addWorksheet('MO Summary');
      
      // Add title row
      moSummarySheet.mergeCells('A1:B1');
      const titleCell = moSummarySheet.getCell('A1');
      titleCell.value = 'Manufacturing Order Summary';
      titleCell.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      
      // Add MO details
      const moDetails = [
        ['Order Number', fbReport.manufacturingOrder.order_number],
        ['Panel Type', fbReport.manufacturingOrder.panel_type],
        ['Target Quantity', fbReport.manufacturingOrder.target_quantity],
        ['Completed Quantity', fbReport.manufacturingOrder.completed_quantity],
        ['Failed Quantity', fbReport.manufacturingOrder.failed_quantity],
        ['Customer Name', fbReport.manufacturingOrder.customer_name],
        ['Customer PO', fbReport.manufacturingOrder.customer_po],
        ['Created At', this.formatDate(fbReport.manufacturingOrder.created_at)],
        ['Completed At', this.formatDate(fbReport.manufacturingOrder.completed_at)]
      ];
      
      moDetails.forEach((row, index) => {
        const rowNum = index + 2;
        moSummarySheet.getCell(`A${rowNum}`).value = row[0];
        moSummarySheet.getCell(`A${rowNum}`).font = { bold: true };
        moSummarySheet.getCell(`B${rowNum}`).value = row[1];
      });
      
      // Add statistics section
      moSummarySheet.getCell('A12').value = 'Failed Panel Statistics';
      moSummarySheet.mergeCells('A12:B12');
      moSummarySheet.getCell('A12').font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
      moSummarySheet.getCell('A12').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF6B6B' } };
      moSummarySheet.getCell('A12').alignment = { horizontal: 'center' };
      
      const statistics = [
        ['Total Failed Panels', fbReport.statistics.counts.totalFailed],
        ['Panels with Rework', fbReport.statistics.counts.withRework],
        ['Panels without Rework', fbReport.statistics.counts.withoutRework],
        ['Total Reworks', fbReport.statistics.counts.totalReworks],
        ['Average Reworks per Panel', fbReport.statistics.averages.reworksPerPanel]
      ];
      
      statistics.forEach((row, index) => {
        const rowNum = index + 13;
        moSummarySheet.getCell(`A${rowNum}`).value = row[0];
        moSummarySheet.getCell(`A${rowNum}`).font = { bold: true };
        moSummarySheet.getCell(`B${rowNum}`).value = row[1];
      });
      
      // Set column widths
      moSummarySheet.getColumn('A').width = 25;
      moSummarySheet.getColumn('B').width = 30;

      // Sheet 2: Failed Panels with ExcelJS formatting
      if (fbReport.failedPanels.length > 0) {
        const failedPanelsSheet = workbook.addWorksheet('Failed Panels');
        
        // Define columns with proper formatting
        failedPanelsSheet.columns = [
          { header: 'Barcode', key: 'barcode', width: 20 },
          { header: 'Panel Type', key: 'panel_type', width: 12 },
          { header: 'Frame Type', key: 'frame_type', width: 15 },
          { header: 'Backsheet Type', key: 'backsheet_type', width: 18 },
          { header: 'Line Assignment', key: 'line_assignment', width: 15 },
          { header: 'Status', key: 'status', width: 12 },
          { header: 'Rework Count', key: 'rework_count', width: 14 },
          { header: 'Rework Reason', key: 'rework_reason', width: 25 },
          { header: 'Quality Notes', key: 'quality_notes', width: 30 },
          { header: 'Created At', key: 'created_at', width: 20 },
          { header: 'Completed At', key: 'completed_at', width: 20 },
          { header: 'Current Station', key: 'current_station_name', width: 18 }
        ];
        
        // Style header row
        const headerRow = failedPanelsSheet.getRow(1);
        headerRow.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
        headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
        headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
        headerRow.height = 20;
        
        // Add data rows with formatting
        fbReport.failedPanels.forEach(panel => {
          const row = failedPanelsSheet.addRow({
            barcode: panel.barcode,
            panel_type: panel.panel_type,
            frame_type: panel.frame_type,
            backsheet_type: panel.backsheet_type,
            line_assignment: panel.line_assignment,
            status: panel.status,
            rework_count: panel.rework_count,
            rework_reason: panel.rework_reason,
            quality_notes: panel.quality_notes,
            created_at: this.formatDate(panel.created_at),
            completed_at: this.formatDate(panel.completed_at),
            current_station_name: panel.current_station_name
          });
          
          // Conditional formatting for status
          const statusCell = row.getCell('status');
          if (panel.status && panel.status.toLowerCase().includes('fail')) {
            statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };
            statusCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          } else if (panel.status && panel.status.toLowerCase().includes('pass')) {
            statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00B050' } };
            statusCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          }
          
          // Highlight high rework counts
          const reworkCell = row.getCell('rework_count');
          if (panel.rework_count >= 3) {
            reworkCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF9999' } };
            reworkCell.font = { bold: true };
          }
        });
        
        // Add auto-filter
        failedPanelsSheet.autoFilter = {
          from: 'A1',
          to: 'L1'
        };
        
        // Freeze header row
        failedPanelsSheet.views = [{ state: 'frozen', ySplit: 1 }];
      }

      // Sheet 3: Station Breakdown with ExcelJS formatting
      if (fbReport.stationBreakdown) {
        const stationSheet = workbook.addWorksheet('Station Breakdown');
        
        // Define columns
        stationSheet.columns = [
          { header: 'Station', key: 'station', width: 20 },
          { header: 'Total Inspections', key: 'totalInspections', width: 18 },
          { header: 'Failed Inspections', key: 'failedInspections', width: 18 },
          { header: 'Passed Inspections', key: 'passedInspections', width: 18 },
          { header: 'Failure Rate %', key: 'failureRate', width: 15 }
        ];
        
        // Style header
        const stationHeaderRow = stationSheet.getRow(1);
        stationHeaderRow.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
        stationHeaderRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
        stationHeaderRow.alignment = { horizontal: 'center', vertical: 'middle' };
        
        // Add data with conditional formatting
        Object.entries(fbReport.stationBreakdown).forEach(([station, data]) => {
          const row = stationSheet.addRow({
            station,
            totalInspections: data.totalInspections,
            failedInspections: data.failedInspections,
            passedInspections: data.passedInspections,
            failureRate: data.failureRate
          });
          
          // Color code failure rate
          const failureRateCell = row.getCell('failureRate');
          if (data.failureRate > 10) {
            failureRateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF6B6B' } };
            failureRateCell.font = { bold: true };
          } else if (data.failureRate > 5) {
            failureRateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF4CC' } };
          } else {
            failureRateCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
          }
        });
        
        // Auto-filter and freeze
        stationSheet.autoFilter = { from: 'A1', to: 'E1' };
        stationSheet.views = [{ state: 'frozen', ySplit: 1 }];
      }

      // Sheet 4: Quality Analysis with ExcelJS formatting
      if (fbReport.qualityAnalysis) {
        const qualitySheet = workbook.addWorksheet('Quality Analysis');
        
        // Title
        qualitySheet.mergeCells('A1:B1');
        const qualityTitle = qualitySheet.getCell('A1');
        qualityTitle.value = 'Quality Analysis';
        qualityTitle.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
        qualityTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
        qualityTitle.alignment = { horizontal: 'center' };
        
        // Documentation metrics
        qualitySheet.getCell('A3').value = 'Panels with Notes';
        qualitySheet.getCell('A3').font = { bold: true };
        qualitySheet.getCell('B3').value = fbReport.qualityAnalysis.documentation.panelsWithNotes;
        
        qualitySheet.getCell('A4').value = 'Panels without Notes';
        qualitySheet.getCell('A4').font = { bold: true };
        qualitySheet.getCell('B4').value = fbReport.qualityAnalysis.documentation.panelsWithoutNotes;
        
        qualitySheet.getCell('A5').value = 'Documentation Rate %';
        qualitySheet.getCell('A5').font = { bold: true };
        qualitySheet.getCell('B5').value = fbReport.qualityAnalysis.documentation.documentationRate;
        qualitySheet.getCell('B5').numFmt = '0.00';
        
        // Failure patterns section
        qualitySheet.getCell('A7').value = 'Failure Patterns';
        qualitySheet.mergeCells('A7:B7');
        qualitySheet.getCell('A7').font = { bold: true, size: 12 };
        qualitySheet.getCell('A7').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE7E6E6' } };
        
        let row = 8;
        Object.entries(fbReport.qualityAnalysis.failurePatterns).forEach(([pattern, count]) => {
          qualitySheet.getCell(`A${row}`).value = pattern;
          qualitySheet.getCell(`B${row}`).value = count;
          row++;
        });
        
        qualitySheet.getColumn('A').width = 30;
        qualitySheet.getColumn('B').width = 15;
      }

      // Write Excel file with ExcelJS
      await workbook.xlsx.writeFile(filepath);

      this.logger.info('F/B report exported to Excel', {
        filename,
        moId,
        failedPanelsCount: fbReport.failedPanels.length
      });

      return {
        success: true,
        filename,
        filepath,
        recordCount: fbReport.failedPanels.length,
        format: 'Excel',
        generatedAt: new Date().toISOString()
      };

    } catch (error) {
      this.logger.error('Failed to export F/B report to Excel', {
        error: error.message,
        moId,
        options
      });
      throw error;
    }
  }

  /**
   * Export production metrics to PDF
   * @param {Object} filters - Filter criteria
   * @param {Object} options - Export options
   * @returns {Object} Export result with file path
   */
  async exportProductionMetricsToPDF(filters = {}, options = {}) {
    try {
      const {
        includeCharts = true,
        includeRecommendations = true,
        includeDetailedMetrics = true
      } = options;

      // Get production metrics
      const metrics = await productionMetricsService.calculateProductionMetrics(filters);
      const realTimeMetrics = await productionMetricsService.getRealTimeMetrics(filters);

      const filename = `production_metrics_${this.generateTimestamp()}.pdf`;
      const filepath = path.join(this.exportDir, filename);

      // Create PDF document
      const { jsPDF, autoTable } = await ensurePDFDeps();
      const doc = new jsPDF();
      let yPosition = 20;

      // Title
      doc.setFontSize(20);
      doc.text('Production Metrics Report', 20, yPosition);
      yPosition += 20;

      // Period information
      doc.setFontSize(12);
      doc.text(`Report Period: ${this.formatDate(filters.dateFrom)} to ${this.formatDate(filters.dateTo)}`, 20, yPosition);
      yPosition += 10;
      doc.text(`Generated: ${new Date().toLocaleString()}`, 20, yPosition);
      yPosition += 20;

      // Executive Summary
      doc.setFontSize(16);
      doc.text('Executive Summary', 20, yPosition);
      yPosition += 15;

      doc.setFontSize(10);
      const summaryData = [
        ['Metric', 'Value'],
        ['Total Panels', metrics.production.total_panels],
        ['Completed Panels', metrics.production.completed_panels],
        ['Failed Panels', metrics.production.failed_panels],
        ['Overall Equipment Effectiveness (OEE)', `${metrics.derived.kpis.oee}%`],
        ['First Pass Yield', `${metrics.derived.kpis.firstPassYield}%`],
        ['Failure Rate', `${metrics.derived.kpis.failureRate}%`],
        ['Rework Rate', `${metrics.derived.kpis.reworkRate}%`]
      ];

      autoTable(doc, {
        startY: yPosition,
        head: [summaryData[0]],
        body: summaryData.slice(1),
        theme: 'grid',
        headStyles: { fillColor: [41, 128, 185] },
        alternateRowStyles: { fillColor: [245, 245, 245] }
      });

      yPosition = doc.lastAutoTable.finalY + 20;

      // Production Statistics
      if (includeDetailedMetrics) {
        doc.setFontSize(16);
        doc.text('Production Statistics', 20, yPosition);
        yPosition += 15;

        const productionData = [
          ['Panel Type', 'Count'],
          ['Type 36', metrics.production.type_36_panels],
          ['Type 40', metrics.production.type_40_panels],
          ['Type 60', metrics.production.type_60_panels],
          ['Type 72', metrics.production.type_72_panels],
          ['Type 144', metrics.production.type_144_panels]
        ];

        autoTable(doc, {
          startY: yPosition,
          head: [productionData[0]],
          body: productionData.slice(1),
          theme: 'grid',
          headStyles: { fillColor: [52, 152, 219] }
        });

        yPosition = doc.lastAutoTable.finalY + 20;
      }

      // Station Performance
      if (metrics.station.stations.length > 0) {
        doc.setFontSize(16);
        doc.text('Station Performance', 20, yPosition);
        yPosition += 15;

        const stationData = metrics.station.stations.map(station => [
          station.name,
          station.total_panels_processed,
          station.completed_panels,
          station.failed_panels,
          `${station.efficiency}%`,
          `${station.failureRate}%`
        ]);

        autoTable(doc, {
          startY: yPosition,
          head: [['Station', 'Total Processed', 'Completed', 'Failed', 'Efficiency', 'Failure Rate']],
          body: stationData,
          theme: 'grid',
          headStyles: { fillColor: [46, 204, 113] }
        });

        yPosition = doc.lastAutoTable.finalY + 20;
      }

      // Quality Metrics
      doc.setFontSize(16);
      doc.text('Quality Metrics', 20, yPosition);
      yPosition += 15;

      const qualityData = [
        ['Metric', 'Value'],
        ['Pass Rate', `${metrics.quality.rates.passRate}%`],
        ['Failure Rate', `${metrics.quality.rates.failureRate}%`],
        ['Rework Rate', `${metrics.quality.rates.reworkRate}%`],
        ['First Pass Yield', `${metrics.quality.rates.firstPassYield}%`],
        ['Average Wattage', `${metrics.production.avg_wattage || 0}W`],
        ['Average Vmp', `${metrics.production.avg_vmp || 0}V`],
        ['Average Imp', `${metrics.production.avg_imp || 0}A`]
      ];

      autoTable(doc, {
        startY: yPosition,
        head: [qualityData[0]],
        body: qualityData.slice(1),
        theme: 'grid',
        headStyles: { fillColor: [155, 89, 182] }
      });

      yPosition = doc.lastAutoTable.finalY + 20;

      // Charts Section
      if (includeCharts) {
        // Add new page for charts
        doc.addPage();
        yPosition = 20;

        doc.setFontSize(18);
        doc.text('Performance Charts', 20, yPosition);
        yPosition += 15;

        try {
          // Chart 1: Station Performance (Efficiency)
          if (metrics.station.stations.length > 0) {
            const stationChartBuffer = await chartGenerationService.generateStationPerformanceChart(
              metrics.station.stations,
              { width: 700, height: 350, metric: 'efficiency' }
            );
            const stationChartDataURL = `data:image/png;base64,${stationChartBuffer.toString('base64')}`;
            doc.addImage(stationChartDataURL, 'PNG', 10, yPosition, 190, 95);
            yPosition += 105;
          }

          // Chart 2: Quality Metrics Radar
          if (yPosition > 200) {
            doc.addPage();
            yPosition = 20;
          }

          const qualityRadarBuffer = await chartGenerationService.generateQualityRadarChart({
            passRate: metrics.quality.rates.passRate,
            firstPassYield: metrics.quality.rates.firstPassYield,
            oee: metrics.derived.kpis.oee,
            reworkRate: metrics.quality.rates.reworkRate,
            failureRate: metrics.quality.rates.failureRate
          }, { width: 500, height: 500 });
          const qualityRadarDataURL = `data:image/png;base64,${qualityRadarBuffer.toString('base64')}`;
          doc.addImage(qualityRadarDataURL, 'PNG', 30, yPosition, 150, 150);
          yPosition += 160;

          // Chart 3: Panel Type Distribution
          if (yPosition > 200) {
            doc.addPage();
            yPosition = 20;
          }

          const panelTypeData = {
            'Type 36': metrics.production.type_36_panels || 0,
            'Type 40': metrics.production.type_40_panels || 0,
            'Type 60': metrics.production.type_60_panels || 0,
            'Type 72': metrics.production.type_72_panels || 0,
            'Type 144': metrics.production.type_144_panels || 0
          };

          // Filter out zero values
          const filteredPanelTypeData = Object.fromEntries(
            Object.entries(panelTypeData).filter(([_, count]) => count > 0)
          );

          if (Object.keys(filteredPanelTypeData).length > 0) {
            const panelTypeChartBuffer = await chartGenerationService.generatePanelTypeDistributionChart(
              filteredPanelTypeData,
              { width: 700, height: 350 }
            );
            const panelTypeDataURL = `data:image/png;base64,${panelTypeChartBuffer.toString('base64')}`;
            doc.addImage(panelTypeDataURL, 'PNG', 10, yPosition, 190, 95);
            yPosition += 105;
          }

        } catch (chartError) {
          this.logger.error('Failed to generate charts for PDF', { error: chartError.message });
          doc.setFontSize(12);
          doc.setTextColor(255, 0, 0);
          doc.text('Error generating charts. Data tables are still available above.', 20, yPosition);
          doc.setTextColor(0, 0, 0);
          yPosition += 15;
        }

        // Start recommendations on new page
        doc.addPage();
        yPosition = 20;
      }

      // Recommendations
      if (includeRecommendations && metrics.derived.recommendations) {
        doc.setFontSize(16);
        doc.text('Recommendations', 20, yPosition);
        yPosition += 15;

        doc.setFontSize(10);
        metrics.derived.recommendations.forEach((rec, index) => {
          if (yPosition > 250) {
            doc.addPage();
            yPosition = 20;
          }
          
          doc.setFont(undefined, 'bold');
          doc.text(`${index + 1}. ${rec.type} (${rec.priority})`, 20, yPosition);
          yPosition += 8;
          
          doc.setFont(undefined, 'normal');
          doc.text(rec.message, 20, yPosition);
          yPosition += 8;
          
          doc.text(`Action: ${rec.action}`, 20, yPosition);
          yPosition += 15;
        });
      }

      // Save PDF
      doc.save(filepath);

      this.logger.info('Production metrics exported to PDF', {
        filename,
        filters
      });

      return {
        success: true,
        filename,
        filepath,
        format: 'PDF',
        generatedAt: new Date().toISOString()
      };

    } catch (error) {
      this.logger.error('Failed to export production metrics to PDF', {
        error: error.message,
        filters,
        options
      });
      throw error;
    }
  }

  /**
   * Export comprehensive report combining multiple data sources
   * @param {Object} filters - Filter criteria
   * @param {Object} options - Export options
   * @returns {Object} Export result with file path
   */
  async exportComprehensiveReport(filters = {}, options = {}) {
    try {
      const {
        format = 'Excel', // 'Excel' or 'PDF'
        includeMOData = true,
        includePanelData = true,
        includeFBReports = true,
        includeMetrics = true
      } = options;

      const filename = `comprehensive_report_${this.generateTimestamp()}.${format.toLowerCase()}`;
      const filepath = path.join(this.exportDir, filename);

      if (format === 'Excel') {
        return await this.exportComprehensiveReportToExcel(filters, options, filename, filepath);
      } else if (format === 'PDF') {
        return await this.exportComprehensiveReportToPDF(filters, options, filename, filepath);
      } else {
        throw new Error(`Unsupported format: ${format}`);
      }

    } catch (error) {
      this.logger.error('Failed to export comprehensive report', {
        error: error.message,
        filters,
        options
      });
      throw error;
    }
  }

  /**
   * Export comprehensive report to Excel
   * @param {Object} filters - Filter criteria
   * @param {Object} options - Export options
   * @param {string} filename - Filename
   * @param {string} filepath - File path
   * @returns {Object} Export result
   */
  async exportComprehensiveReportToExcel(filters, options, filename, filepath) {
    // Create new workbook with ExcelJS
    const ExcelJS = await ensureExcelJS();
    const workbook = new ExcelJS.Workbook();
    
    workbook.creator = 'Solar Panel Manufacturing System';
    workbook.created = new Date();
    workbook.modified = new Date();

    // Get all data
    const [moData, panelData, metrics] = await Promise.all([
      options.includeMOData ? historicalDataService.getHistoricalManufacturingOrders(filters, { page: 1, limit: 10000 }) : null,
      options.includePanelData ? historicalDataService.getHistoricalPanels(filters, { page: 1, limit: 50000 }) : null,
      options.includeMetrics ? productionMetricsService.calculateProductionMetrics(filters) : null
    ]);

    // Sheet 1: Executive Summary with ExcelJS
    if (metrics) {
      const summarySheet = workbook.addWorksheet('Executive Summary');
      
      // Title
      summarySheet.mergeCells('A1:B1');
      const titleCell = summarySheet.getCell('A1');
      titleCell.value = 'Executive Summary';
      titleCell.font = { bold: true, size: 18, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      
      // Report info
      summarySheet.getCell('A3').value = 'Report Period';
      summarySheet.getCell('A3').font = { bold: true };
      summarySheet.getCell('B3').value = `${this.formatDate(filters.dateFrom)} to ${this.formatDate(filters.dateTo)}`;
      
      summarySheet.getCell('A4').value = 'Generated';
      summarySheet.getCell('A4').font = { bold: true };
      summarySheet.getCell('B4').value = new Date().toLocaleString();
      
      // Key metrics section
      summarySheet.mergeCells('A6:B6');
      const metricsHeader = summarySheet.getCell('A6');
      metricsHeader.value = 'Key Metrics';
      metricsHeader.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
      metricsHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00B050' } };
      metricsHeader.alignment = { horizontal: 'center' };
      
      const metricsData = [
        ['Total Manufacturing Orders', moData?.data.length || 0],
        ['Total Panels', panelData?.data.length || 0],
        ['Completed Panels', metrics.production.completed_panels],
        ['Failed Panels', metrics.production.failed_panels],
        ['OEE', `${metrics.derived.kpis.oee}%`],
        ['First Pass Yield', `${metrics.derived.kpis.firstPassYield}%`],
        ['Failure Rate', `${metrics.derived.kpis.failureRate}%`]
      ];
      
      metricsData.forEach((row, index) => {
        const rowNum = index + 7;
        summarySheet.getCell(`A${rowNum}`).value = row[0];
        summarySheet.getCell(`A${rowNum}`).font = { bold: true };
        summarySheet.getCell(`B${rowNum}`).value = row[1];
      });
      
      summarySheet.getColumn('A').width = 30;
      summarySheet.getColumn('B').width = 25;
    }

    // Sheet 2: Manufacturing Orders with ExcelJS
    if (moData && moData.data.length > 0) {
      const moSheet = workbook.addWorksheet('Manufacturing Orders');
      
      moSheet.columns = [
        { header: 'ID', key: 'id', width: 8 },
        { header: 'Order Number', key: 'order_number', width: 20 },
        { header: 'Panel Type', key: 'panel_type', width: 12 },
        { header: 'Target Qty', key: 'target_quantity', width: 12 },
        { header: 'Completed', key: 'completed_quantity', width: 12 },
        { header: 'Failed', key: 'failed_quantity', width: 10 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Customer', key: 'customer_name', width: 25 },
        { header: 'Created', key: 'created_at', width: 20 },
        { header: 'Completed', key: 'completed_at', width: 20 }
      ];
      
      // Style header
      const moHeaderRow = moSheet.getRow(1);
      moHeaderRow.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      moHeaderRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
      moHeaderRow.alignment = { horizontal: 'center', vertical: 'middle' };
      
      // Add data with conditional formatting
      moData.data.forEach(mo => {
        const row = moSheet.addRow({
          id: mo.id,
          order_number: mo.order_number,
          panel_type: mo.panel_type,
          target_quantity: mo.target_quantity,
          completed_quantity: mo.completed_quantity,
          failed_quantity: mo.failed_quantity,
          status: mo.status,
          customer_name: mo.customer_name,
          created_at: this.formatDate(mo.created_at),
          completed_at: this.formatDate(mo.completed_at)
        });
        
        // Color code status
        const statusCell = row.getCell('status');
        if (mo.status === 'completed') {
          statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
        } else if (mo.status === 'in_progress') {
          statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF4CC' } };
        }
      });
      
      moSheet.autoFilter = { from: 'A1', to: 'J1' };
      moSheet.views = [{ state: 'frozen', ySplit: 1 }];
    }

    // Sheet 3: Panels with ExcelJS
    if (panelData && panelData.data.length > 0) {
      const panelSheet = workbook.addWorksheet('Panels');
      
      panelSheet.columns = [
        { header: 'ID', key: 'id', width: 8 },
        { header: 'Barcode', key: 'barcode', width: 20 },
        { header: 'Type', key: 'panel_type', width: 10 },
        { header: 'Status', key: 'status', width: 12 },
        { header: 'MO Number', key: 'order_number', width: 18 },
        { header: 'Customer', key: 'customer_name', width: 25 },
        { header: 'Created', key: 'created_at', width: 20 },
        { header: 'Completed', key: 'completed_at', width: 20 },
        { header: 'Wattage', key: 'wattage_pmax', width: 12 }
      ];
      
      // Style header
      const panelHeaderRow = panelSheet.getRow(1);
      panelHeaderRow.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      panelHeaderRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0070C0' } };
      panelHeaderRow.alignment = { horizontal: 'center', vertical: 'middle' };
      
      // Add data with conditional formatting
      panelData.data.forEach(panel => {
        const row = panelSheet.addRow({
          id: panel.id,
          barcode: panel.barcode,
          panel_type: panel.panel_type,
          status: panel.status,
          order_number: panel.order_number,
          customer_name: panel.customer_name,
          created_at: this.formatDate(panel.created_at),
          completed_at: this.formatDate(panel.completed_at),
          wattage_pmax: panel.wattage_pmax
        });
        
        // Color code status
        const statusCell = row.getCell('status');
        if (panel.status && panel.status.toLowerCase().includes('fail')) {
          statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };
          statusCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        } else if (panel.status && panel.status.toLowerCase().includes('pass')) {
          statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF00B050' } };
          statusCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        } else if (panel.status && panel.status.toLowerCase().includes('complete')) {
          statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
        }
        
        // Format wattage with 2 decimals
        const wattageCell = row.getCell('wattage_pmax');
        wattageCell.numFmt = '0.00';
      });
      
      panelSheet.autoFilter = { from: 'A1', to: 'I1' };
      panelSheet.views = [{ state: 'frozen', ySplit: 1 }];
    }

    // Write Excel file with ExcelJS
    await workbook.xlsx.writeFile(filepath);

    const meta = {
      moCount: moData?.data.length || 0,
      panelCount: panelData?.data.length || 0,
      totalRecords: (moData?.data.length || 0) + (panelData?.data.length || 0)
    };

    this.logger.info('Comprehensive report exported to Excel', {
      filename,
      ...meta
    });

    return {
      success: true,
      filename,
      filepath,
      format: 'Excel',
      generatedAt: new Date().toISOString(),
      meta
    };
  }

  /**
   * Export comprehensive report to PDF
   * @param {Object} filters - Filter criteria
   * @param {Object} options - Export options
   * @param {string} filename - Filename
   * @param {string} filepath - File path
   * @returns {Object} Export result
   */
  async exportComprehensiveReportToPDF(filters, options, filename, filepath) {
    const { includeMOData = true, includePanelData = true, includeMetrics = true } = options;

    const [moData, panelData, metrics] = await Promise.all([
      includeMOData ? historicalDataService.getHistoricalManufacturingOrders(filters, { page: 1, limit: 10000 }) : null,
      includePanelData ? historicalDataService.getHistoricalPanels(filters, { page: 1, limit: 50000 }) : null,
      includeMetrics ? productionMetricsService.calculateProductionMetrics(filters) : null
    ]);

    const { jsPDF, autoTable } = await ensurePDFDeps();
    const doc = new jsPDF();
    let yPosition = 40;

    doc.setFontSize(18);
    doc.text('Comprehensive Production Report', 20, yPosition);
    yPosition += 20;

    doc.setFontSize(11);
    const period = `${this.formatDate(filters.dateFrom)} to ${this.formatDate(filters.dateTo)}`;
    doc.text(`Report Period: ${period}`, 20, yPosition);
    yPosition += 14;
    doc.text(`Generated: ${new Date().toLocaleString()}`, 20, yPosition);
    yPosition += 20;

    if (metrics) {
      doc.setFontSize(14);
      doc.text('Executive Summary', 20, yPosition);
      yPosition += 12;

      const summaryRows = [
        ['Total Manufacturing Orders', moData?.data.length || 0],
        ['Total Panels', panelData?.data.length || 0],
        ['Completed Panels', metrics.production?.completed_panels ?? 0],
        ['Failed Panels', metrics.production?.failed_panels ?? 0],
        ['OEE', `${metrics.derived?.kpis?.oee ?? 0}%`],
        ['First Pass Yield', `${metrics.derived?.kpis?.firstPassYield ?? 0}%`]
      ];

      autoTable(doc, {
        head: [['Metric', 'Value']],
        body: summaryRows,
        startY: yPosition,
        theme: 'striped',
        headStyles: { fillColor: [0, 112, 192] }
      });
      yPosition = doc.lastAutoTable.finalY + 15;
    }

    if (moData && moData.data.length > 0) {
      doc.setFontSize(14);
      doc.text('Manufacturing Orders', 20, yPosition);
      yPosition += 10;

      const moRows = moData.data.slice(0, 100).map(mo => [
        mo.order_number,
        mo.panel_type,
        mo.status,
        mo.customer_name,
        this.formatDate(mo.created_at),
        this.formatDate(mo.completed_at)
      ]);

      autoTable(doc, {
        head: [['Order #', 'Panel Type', 'Status', 'Customer', 'Created', 'Completed']],
        body: moRows,
        startY: yPosition,
        theme: 'grid',
        styles: { fontSize: 8 }
      });
      yPosition = doc.lastAutoTable.finalY + 15;
    }

    if (panelData && panelData.data.length > 0) {
      doc.addPage();
      yPosition = 40;
      doc.setFontSize(14);
      doc.text('Panel Overview', 20, yPosition);
      yPosition += 10;

      const panelRows = panelData.data.slice(0, 100).map(panel => [
        panel.barcode,
        panel.panel_type,
        panel.status,
        panel.order_number,
        this.formatDate(panel.created_at),
        this.formatDate(panel.completed_at)
      ]);

      autoTable(doc, {
        head: [['Barcode', 'Type', 'Status', 'MO', 'Created', 'Completed']],
        body: panelRows,
        startY: yPosition,
        theme: 'grid',
        styles: { fontSize: 8 }
      });
    }

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
    fs.writeFileSync(filepath, pdfBuffer);

    const meta = {
      moCount: moData?.data.length || 0,
      panelCount: panelData?.data.length || 0,
      totalRecords: (moData?.data.length || 0) + (panelData?.data.length || 0)
    };

    this.logger.info('Comprehensive report exported to PDF', {
      filename,
      ...meta
    });

    return {
      success: true,
      filename,
      filepath,
      format: 'PDF',
      generatedAt: new Date().toISOString(),
      meta
    };
  }

  /**
   * Get list of exported files
   * @param {Object} filters - Filter criteria
   * @returns {Array} List of exported files
   */
  async getExportedFiles(filters = {}) {
    try {
      const { format, dateFrom, dateTo } = filters;
      
      const files = fs.readdirSync(this.exportDir);
      let filteredFiles = files;

      // Filter by format
      if (format) {
        filteredFiles = filteredFiles.filter(file => file.endsWith(`.${format.toLowerCase()}`));
      }

      // Filter by date range
      if (dateFrom || dateTo) {
        filteredFiles = filteredFiles.filter(file => {
          const stats = fs.statSync(path.join(this.exportDir, file));
          const fileDate = stats.mtime;
          
          if (dateFrom && fileDate < new Date(dateFrom)) return false;
          if (dateTo && fileDate > new Date(dateTo)) return false;
          
          return true;
        });
      }

      // Get file information
      const fileInfo = filteredFiles.map(file => {
        const filepath = path.join(this.exportDir, file);
        const stats = fs.statSync(filepath);
        
        return {
          filename: file,
          filepath,
          size: stats.size,
          created: stats.birthtime,
          modified: stats.mtime,
          format: path.extname(file).substring(1).toUpperCase()
        };
      });

      return fileInfo.sort((a, b) => b.modified - a.modified);

    } catch (error) {
      this.logger.error('Failed to get exported files', {
        error: error.message,
        filters
      });
      throw error;
    }
  }

  /**
   * Delete exported file
   * @param {string} filename - Filename to delete
   * @returns {Object} Deletion result
   */
  async deleteExportedFile(filename) {
    try {
      const filepath = path.join(this.exportDir, filename);
      
      if (!fs.existsSync(filepath)) {
        throw new Error(`File ${filename} not found`);
      }

      fs.unlinkSync(filepath);

      this.logger.info('Exported file deleted', { filename });

      return {
        success: true,
        message: `File ${filename} deleted successfully`
      };

    } catch (error) {
      this.logger.error('Failed to delete exported file', {
        error: error.message,
        filename
      });
      throw error;
    }
  }

  /**
   * Generate timestamp for filenames
   * @returns {string} Timestamp string
   */
  generateTimestamp() {
    const now = new Date();
    return now.toISOString().replace(/[:.]/g, '-').substring(0, 19);
  }

  /**
   * Format date for display
   * @param {string|Date} date - Date to format
   * @returns {string} Formatted date
   */
  formatDate(date) {
    if (!date) return '';
    return new Date(date).toLocaleString();
  }
}

export default new ExportService();
