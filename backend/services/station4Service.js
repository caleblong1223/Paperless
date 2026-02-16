/**
 * Station 4 Service
 * Business logic for Station 4 - Performance & Final Inspection operations
 */

import databaseManager from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';
import printerService from './printerService.js';
import equipmentService from './equipmentService.js';
import performanceMonitoringService from './performanceMonitoringService.js';
import { ManufacturingError } from '../utils/errorHandling.js';
import { PANEL_SPECIFICATION_CONFIG } from '../utils/panelSpecificationOverride.js';
import { normalizePanelTypeToFamily, getSpecKeyForPanelType } from '../utils/panelTypeRules.js';

const unwrapRows = (response) => {
  if (Array.isArray(response)) {
    return response[0] || [];
  }
  return response?.rows || [];
};

const unwrapResult = (response) => {
  if (Array.isArray(response)) {
    return response[0] || {};
  }
  return response || {};
};

class Station4Service {
  /**
   * Get panel data for Station 4 processing
   */
  async getPanelData(panelId, operatorId) {
    try {
      manufacturingLogger.info(`Getting panel data for Station 4: ${panelId}`);

      // Get panel information
      const panelQuery = `
        SELECT 
          p.id,
          p.barcode,
          p.panel_type,
          p.line_number,
          p.manufacturing_order_id,
          p.status,
          p.created_at,
          mo.order_number,
          mo.priority
        FROM panels p
        LEFT JOIN manufacturing_orders mo ON p.manufacturing_order_id = mo.id
        WHERE p.barcode = ? AND p.status IN ('in_production', 'pending_inspection')
      `;

      const panelRows = unwrapRows(await databaseManager.execute(panelQuery, [panelId]));
      
      if (panelRows.length === 0) {
        throw new ManufacturingError(`Panel ${panelId} not found or not available for Station 4 processing`);
      }

      const panel = panelRows[0];

      // Get existing performance data
      const performanceQuery = `
        SELECT 
          wattage,
          vmp,
          imp,
          timestamp,
          notes,
          operator_id
        FROM performance_data
        WHERE panel_id = ?
        ORDER BY timestamp DESC
        LIMIT 1
      `;

      const performanceRows = unwrapRows(await databaseManager.execute(performanceQuery, [panel.id]));
      const performanceData = performanceRows[0] || null;

      // Get test results
      const testResultsQuery = `
        SELECT 
          test_name,
          result,
          test_parameters,
          timestamp,
          operator_id,
          notes
        FROM test_results
        WHERE panel_id = ? AND station_id = 4
        ORDER BY timestamp DESC
      `;

      const testRows = unwrapRows(await databaseManager.execute(testResultsQuery, [panel.id]));

      // Get quality inspection results
      const qualityQuery = `
        SELECT 
          inspection_type,
          score,
          details,
          timestamp,
          operator_id
        FROM quality_inspections
        WHERE panel_id = ? AND station_id = 4
        ORDER BY timestamp DESC
      `;

      const qualityRows = unwrapRows(await databaseManager.execute(qualityQuery, [panel.id]));

      // Get print jobs
      const printQuery = `
        SELECT 
          id,
          status,
          printer_id,
          template_id,
          created_at,
          completed_at
        FROM print_jobs
        WHERE panel_id = ? AND station_id = 4
        ORDER BY created_at DESC
        LIMIT 1
      `;

      const printRows = unwrapRows(await databaseManager.execute(printQuery, [panel.id]));
      const printJob = printRows[0] || null;

      // Calculate workflow completion status
      const workflowStatus = this.calculateWorkflowStatus({
        panel,
        performanceData,
        testResults: testRows,
        qualityInspections: qualityRows,
        printJob
      });

      return {
        panel,
        performanceData,
        testResults: testRows,
        qualityInspections: qualityRows,
        printJob,
        workflowStatus,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      manufacturingLogger.error('Error getting panel data for Station 4', {
        error: error.message,
        panelId,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Save performance data entry
   */
  async savePerformanceData(data) {
    const { panelId, wattage, vmp, imp, timestamp, notes, operatorId } = data;

    try {
      manufacturingLogger.info(`Saving performance data for panel ${panelId}`, {
        wattage,
        vmp,
        imp,
        operatorId
      });

      // Validate performance data
      this.validatePerformanceData({ wattage, vmp, imp });

      // Get panel information to validate against panel type
      const panelQuery = 'SELECT panel_type, line_number FROM panels WHERE barcode = ?';
      const panelRows = unwrapRows(await databaseManager.execute(panelQuery, [panelId]));
      
      if (panelRows.length === 0) {
        throw new ManufacturingError(`Panel ${panelId} not found`);
      }

      const { panel_type, line_number } = panelRows[0];

      // Validate against expected ranges for panel type
      this.validatePerformanceAgainstPanelType({ wattage, vmp, imp, panel_type });

      // Save performance data
      const insertQuery = `
        INSERT INTO performance_data (
          panel_id,
          wattage,
          vmp,
          imp,
          timestamp,
          notes,
          operator_id,
          station_id
        ) VALUES (
          (SELECT id FROM panels WHERE barcode = ?),
          ?, ?, ?, ?, ?, ?, 4
        )
      `;

      const result = unwrapResult(await databaseManager.execute(insertQuery, [
        panelId,
        wattage,
        vmp,
        imp,
        timestamp || new Date().toISOString(),
        notes,
        operatorId
      ]));

      // Log activity
      await this.logActivity({
        panelId,
        operatorId,
        action: 'PERFORMANCE_DATA_SAVED',
        details: { wattage, vmp, imp },
        stationId: 4
      });

      return {
        id: result.insertId,
        panelId,
        wattage,
        vmp,
        imp,
        timestamp,
        notes,
        operatorId,
        stationId: 4
      };

    } catch (error) {
      manufacturingLogger.error('Error saving performance data', {
        error: error.message,
        panelId,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Perform high pot test
   */
  async performHighPotTest(data) {
    const { panelId, testVoltage, testDuration, result, notes, safetyChecks, operatorId } = data;

    try {
      manufacturingLogger.info(`Performing high pot test for panel ${panelId}`, {
        testVoltage,
        result,
        operatorId
      });

      // Validate test parameters
      this.validateHighPotTestParameters({ testVoltage, testDuration, safetyChecks });

      // Get panel information
      const panelQuery = 'SELECT id, panel_type FROM panels WHERE barcode = ?';
      const panelRows = unwrapRows(await databaseManager.execute(panelQuery, [panelId]));
      
      if (panelRows.length === 0) {
        throw new ManufacturingError(`Panel ${panelId} not found`);
      }

      const { id: panelDbId, panel_type } = panelRows[0];

      // Save test result
      const insertQuery = `
        INSERT INTO test_results (
          panel_id,
          station_id,
          test_name,
          result,
          test_parameters,
          timestamp,
          operator_id,
          notes
        ) VALUES (?, 4, 'high_pot', ?, ?, ?, ?, ?)
      `;

      const testParameters = JSON.stringify({
        voltage: testVoltage,
        duration: testDuration,
        safetyChecks: safetyChecks
      });

      const insertResult = unwrapResult(await databaseManager.execute(insertQuery, [
        panelDbId,
        result,
        testParameters,
        new Date().toISOString(),
        operatorId,
        notes
      ]));

      // Log activity
      await this.logActivity({
        panelId,
        operatorId,
        action: 'HIGH_POT_TEST_COMPLETED',
        details: { testVoltage, result },
        stationId: 4
      });

      // Update panel status if test failed
      if (result === 'fail') {
        await this.updatePanelStatus(panelDbId, 'failed_test', operatorId);
      }

      return {
        id: insertResult.insertId,
        panelId,
        testName: 'high_pot',
        result,
        testParameters: JSON.parse(testParameters),
        timestamp: new Date().toISOString(),
        operatorId
      };

    } catch (error) {
      manufacturingLogger.error('Error performing high pot test', {
        error: error.message,
        panelId,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Perform second EL test (Line 2 only)
   */
  async performELTest(data) {
    const { panelId, imageData, analysisResults, result, notes, operatorId } = data;

    try {
      manufacturingLogger.info(`Performing EL test for panel ${panelId}`, {
        result,
        operatorId
      });

      // Get panel information to check line number
      const panelQuery = 'SELECT id, line_number FROM panels WHERE barcode = ?';
      const panelRows = unwrapRows(await databaseManager.execute(panelQuery, [panelId]));
      
      if (panelRows.length === 0) {
        throw new ManufacturingError(`Panel ${panelId} not found`);
      }

      const { id: panelDbId, line_number } = panelRows[0];

      // Validate that this is a Line 2 panel
      if (line_number !== 2) {
        throw new ManufacturingError('EL test is only applicable to Line 2 panels');
      }

      // Save test result
      const insertQuery = `
        INSERT INTO test_results (
          panel_id,
          station_id,
          test_name,
          result,
          test_parameters,
          timestamp,
          operator_id,
          notes
        ) VALUES (?, 4, 'el_test', ?, ?, ?, ?, ?)
      `;

      const testParameters = JSON.stringify({
        imageData: imageData ? 'captured' : null,
        analysisResults,
        lineNumber: line_number
      });

      const insertResult = unwrapResult(await databaseManager.execute(insertQuery, [
        panelDbId,
        result,
        testParameters,
        new Date().toISOString(),
        operatorId,
        notes
      ]));

      // Log activity
      await this.logActivity({
        panelId,
        operatorId,
        action: 'EL_TEST_COMPLETED',
        details: { result, lineNumber: line_number },
        stationId: 4
      });

      return {
        id: insertResult.insertId,
        panelId,
        testName: 'el_test',
        result,
        testParameters: JSON.parse(testParameters),
        timestamp: new Date().toISOString(),
        operatorId
      };

    } catch (error) {
      manufacturingLogger.error('Error performing EL test', {
        error: error.message,
        panelId,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Save quality inspection results
   */
  async saveQualityInspection(data) {
    const { panelId, inspectionResults, overallScore, notes, recommendations, operatorId } = data;

    try {
      manufacturingLogger.info(`Saving quality inspection for panel ${panelId}`, {
        overallScore,
        operatorId
      });

      // Validate inspection data
      this.validateQualityInspection({ inspectionResults, overallScore });

      // Get panel information
      const panelQuery = 'SELECT id FROM panels WHERE barcode = ?';
      const panelRows = unwrapRows(await databaseManager.execute(panelQuery, [panelId]));
      
      if (panelRows.length === 0) {
        throw new ManufacturingError(`Panel ${panelId} not found`);
      }

      const { id: panelDbId } = panelRows[0];

      // Save quality inspection
      const insertQuery = `
        INSERT INTO quality_inspections (
          panel_id,
          station_id,
          inspection_type,
          score,
          details,
          timestamp,
          operator_id,
          notes
        ) VALUES (?, 4, 'comprehensive', ?, ?, ?, ?, ?)
      `;

      const details = JSON.stringify({
        inspectionResults,
        recommendations,
        overallScore
      });

      const result = unwrapResult(await databaseManager.execute(insertQuery, [
        panelDbId,
        overallScore,
        details,
        new Date().toISOString(),
        operatorId,
        notes
      ]));

      // Log activity
      await this.logActivity({
        panelId,
        operatorId,
        action: 'QUALITY_INSPECTION_COMPLETED',
        details: { overallScore },
        stationId: 4
      });

      return {
        id: result.insertId,
        panelId,
        inspectionType: 'comprehensive',
        score: overallScore,
        details: JSON.parse(details),
        timestamp: new Date().toISOString(),
        operatorId
      };

    } catch (error) {
      manufacturingLogger.error('Error saving quality inspection', {
        error: error.message,
        panelId,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Print panel sticker
   */
  async printSticker(data) {
    const { panelId, printerId, templateId, printData, operatorId } = data;

    try {
      manufacturingLogger.info(`Printing sticker for panel ${panelId}`, {
        printerId,
        templateId,
        operatorId
      });

      // Get panel information
      const panelQuery = `
        SELECT 
          id,
          barcode,
          panel_type,
          line_number
        FROM panels 
        WHERE barcode = ?
      `;
      const panelRows = unwrapRows(await databaseManager.execute(panelQuery, [panelId]));
      
      if (panelRows.length === 0) {
        throw new ManufacturingError(`Panel ${panelId} not found`);
      }

      const panel = panelRows[0];

      // Create print job
      const insertQuery = `
        INSERT INTO print_jobs (
          panel_id,
          station_id,
          printer_id,
          template_id,
          print_data,
          status,
          created_at,
          operator_id
        ) VALUES (?, 4, ?, ?, ?, 'pending', ?, ?)
      `;

      const insertResult = unwrapResult(await databaseManager.execute(insertQuery, [
        panel.id,
        printerId,
        templateId,
        JSON.stringify(printData),
        new Date().toISOString(),
        operatorId
      ]));

      const printJobId = insertResult.insertId;

      // Send to printer service
      const printResult = await printerService.printSticker({
        printJobId,
        panelData: panel,
        printData,
        printerId,
        templateId
      });

      // Update print job status
      const updateQuery = `
        UPDATE print_jobs 
        SET status = ?, completed_at = ?
        WHERE id = ?
      `;

      await databaseManager.execute(updateQuery, [
        printResult.success ? 'completed' : 'failed',
        printResult.success ? new Date().toISOString() : null,
        printJobId
      ]);

      // Log activity
      await this.logActivity({
        panelId,
        operatorId,
        action: 'STICKER_PRINTED',
        details: { printerId, success: printResult.success },
        stationId: 4
      });

      return {
        printJobId,
        status: printResult.success ? 'completed' : 'failed',
        printerId,
        templateId,
        timestamp: new Date().toISOString(),
        operatorId,
        details: printResult
      };

    } catch (error) {
      manufacturingLogger.error('Error printing sticker', {
        error: error.message,
        panelId,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Get workflow completion status for panel
   */
  async getWorkflowStatus(panelId) {
    try {
      const panelData = await this.getPanelData(panelId, 'system');
      return panelData.workflowStatus;
    } catch (error) {
      manufacturingLogger.error('Error getting workflow status', {
        error: error.message,
        panelId
      });
      throw error;
    }
  }

  /**
   * Get equipment status for Station 4
   */
  async getEquipmentStatus() {
    try {
      return await equipmentService.getStationEquipmentStatus(4);
    } catch (error) {
      manufacturingLogger.error('Error getting Station 4 equipment status', {
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Calibrate Station 4 equipment
   */
  async calibrateEquipment(data) {
    const { equipmentType, calibrationData, operatorId } = data;

    try {
      manufacturingLogger.info(`Calibrating Station 4 equipment: ${equipmentType}`, {
        equipmentType,
        operatorId
      });

      const result = await equipmentService.calibrateEquipment({
        stationId: 4,
        equipmentType,
        calibrationData,
        operatorId
      });

      // Log activity
      await this.logActivity({
        panelId: 'system',
        operatorId,
        action: 'EQUIPMENT_CALIBRATED',
        details: { equipmentType },
        stationId: 4
      });

      return result;

    } catch (error) {
      manufacturingLogger.error('Error calibrating Station 4 equipment', {
        error: error.message,
        equipmentType,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Get quality metrics for Station 4
   */
  async getQualityMetrics(timeRange) {
    try {
      const query = `
        SELECT 
          COUNT(*) as total_inspections,
          AVG(score) as average_score,
          MIN(score) as min_score,
          MAX(score) as max_score,
          COUNT(CASE WHEN score >= 85 THEN 1 END) as high_quality_count,
          COUNT(CASE WHEN score < 70 THEN 1 END) as low_quality_count
        FROM quality_inspections
        WHERE station_id = 4
        AND timestamp >= DATE_SUB(NOW(), INTERVAL ?)
      `;

      const timeRangeHours = this.parseTimeRange(timeRange);
      const rows = unwrapRows(await databaseManager.execute(query, [timeRangeHours]));

      const metrics = rows[0];
      const highQualityRate = metrics.total_inspections > 0 ? 
        (metrics.high_quality_count / metrics.total_inspections) * 100 : 0;
      const lowQualityRate = metrics.total_inspections > 0 ? 
        (metrics.low_quality_count / metrics.total_inspections) * 100 : 0;

      return {
        totalInspections: metrics.total_inspections,
        averageScore: parseFloat(metrics.average_score || 0),
        minScore: metrics.min_score,
        maxScore: metrics.max_score,
        highQualityRate: parseFloat(highQualityRate.toFixed(2)),
        lowQualityRate: parseFloat(lowQualityRate.toFixed(2)),
        timeRange,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      manufacturingLogger.error('Error getting quality metrics', {
        error: error.message,
        timeRange
      });
      throw error;
    }
  }

  /**
   * Get performance analytics for Station 4
   */
  async getPerformanceAnalytics(timeRange) {
    try {
      const timeRangeHours = this.parseTimeRange(timeRange);

      // Get workflow completion rates
      const completionQuery = `
        SELECT 
          COUNT(*) as total_panels,
          COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_panels,
          AVG(TIMESTAMPDIFF(MINUTE, created_at, updated_at)) as avg_processing_time
        FROM panels
        WHERE status IN ('completed', 'failed_test', 'pending_inspection')
        AND updated_at >= DATE_SUB(NOW(), INTERVAL ?)
        AND id IN (
          SELECT DISTINCT panel_id FROM performance_data WHERE station_id = 4
        )
      `;

      const completionRows = unwrapRows(await databaseManager.execute(completionQuery, [timeRangeHours]));

      // Get test pass/fail rates
      const testQuery = `
        SELECT 
          test_name,
          COUNT(*) as total_tests,
          COUNT(CASE WHEN result = 'pass' THEN 1 END) as passed_tests
        FROM test_results
        WHERE station_id = 4
        AND timestamp >= DATE_SUB(NOW(), INTERVAL ?)
        GROUP BY test_name
      `;

      const testRows = unwrapRows(await databaseManager.execute(testQuery, [timeRangeHours]));

      const completionData = completionRows[0];
      const completionRate = completionData.total_panels > 0 ? 
        (completionData.completed_panels / completionData.total_panels) * 100 : 0;

      const testRates = testRows.map(row => ({
        testName: row.test_name,
        totalTests: row.total_tests,
        passedTests: row.passed_tests,
        passRate: row.total_tests > 0 ? (row.passed_tests / row.total_tests) * 100 : 0
      }));

      return {
        completionRate: parseFloat(completionRate.toFixed(2)),
        averageProcessingTime: parseFloat(completionData.avg_processing_time || 0),
        totalPanels: completionData.total_panels,
        completedPanels: completionData.completed_panels,
        testRates,
        timeRange,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      manufacturingLogger.error('Error getting performance analytics', {
        error: error.message,
        timeRange
      });
      throw error;
    }
  }

  /**
   * Export Station 4 data
   */
  async exportData(data) {
    const { exportType, filters, format, operatorId } = data;

    try {
      manufacturingLogger.info(`Exporting Station 4 data: ${exportType}`, {
        exportType,
        format,
        operatorId
      });

      // This would integrate with the existing export service
      // For now, return a placeholder response
      return {
        exportId: `export_${Date.now()}`,
        exportType,
        format,
        status: 'completed',
        downloadUrl: `/api/v1/exports/download/${exportType}_${Date.now()}.${format}`,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      manufacturingLogger.error('Error exporting Station 4 data', {
        error: error.message,
        exportType,
        operatorId
      });
      throw error;
    }
  }

  /**
   * Generate Station 4 reports
   */
  async generateReports(data) {
    const { reportType, filters, operatorId } = data;

    try {
      manufacturingLogger.info(`Generating Station 4 reports: ${reportType}`, {
        reportType,
        operatorId
      });

      // This would integrate with the existing reporting service
      // For now, return a placeholder response
      return {
        reportId: `report_${Date.now()}`,
        reportType,
        status: 'completed',
        downloadUrl: `/api/v1/reports/download/${reportType}_${Date.now()}.pdf`,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      manufacturingLogger.error('Error generating Station 4 reports', {
        error: error.message,
        reportType,
        operatorId
      });
      throw error;
    }
  }

  // Helper methods

  /**
   * Calculate workflow completion status
   */
  calculateWorkflowStatus(data) {
    const { panel, performanceData, testResults, qualityInspections, printJob } = data;
    
    const steps = {
      performanceData: !!performanceData,
      highPotTest: testResults.some(t => t.test_name === 'high_pot' && t.result === 'pass'),
      elTest: panel.line_number !== 2 || testResults.some(t => t.test_name === 'el_test' && t.result === 'pass'),
      qualityInspection: qualityInspections.length > 0,
      stickerPrint: printJob && printJob.status === 'completed'
    };

    const completedSteps = Object.values(steps).filter(Boolean).length;
    const totalSteps = Object.keys(steps).length;
    const completionPercentage = (completedSteps / totalSteps) * 100;

    const canComplete = steps.performanceData && steps.highPotTest && steps.elTest && 
                       steps.qualityInspection && steps.stickerPrint;

    return {
      steps,
      completedSteps,
      totalSteps,
      completionPercentage: parseFloat(completionPercentage.toFixed(2)),
      canComplete,
      status: canComplete ? 'ready_to_complete' : 'in_progress'
    };
  }

  /**
   * Validate performance data
   */
  validatePerformanceData(data) {
    const { wattage, vmp, imp } = data;

    if (!wattage || !vmp || !imp) {
      throw new ManufacturingError('Wattage, Vmp, and Imp are required');
    }

    if (wattage <= 0 || vmp <= 0 || imp <= 0) {
      throw new ManufacturingError('Performance values must be positive');
    }

    // Basic range validation
    if (wattage < 10 || wattage > 1000) {
      throw new ManufacturingError('Wattage must be between 10W and 1000W');
    }

    if (vmp < 5 || vmp > 100) {
      throw new ManufacturingError('Vmp must be between 5V and 100V');
    }

    if (imp < 0.1 || imp > 20) {
      throw new ManufacturingError('Imp must be between 0.1A and 20A');
    }
  }

  /**
   * Validate performance against panel type
   */
  validatePerformanceAgainstPanelType(data) {
    const { wattage, panel_type } = data;

    const panelFamily = normalizePanelTypeToFamily(panel_type);
    const specKey = getSpecKeyForPanelType(panel_type);
    const wattageRange = specKey
      ? PANEL_SPECIFICATION_CONFIG.WATTAGE_RANGES[specKey]
      : null;

    if (!wattageRange) {
      throw new ManufacturingError(
        `Invalid panel type: ${panel_type}. Expected one of: 200W, 220W, 220M6, 330W, 450W`
      );
    }

    if (wattage < wattageRange.min || wattage > wattageRange.max) {
      throw new ManufacturingError(
        `Wattage ${wattage}W is outside acceptable range (${wattageRange.min}-${wattageRange.max}W) for ${panelFamily || panel_type} panel. Please verify the measurement.`
      );
    }
  }

  /**
   * Validate high pot test parameters
   */
  validateHighPotTestParameters(data) {
    const { testVoltage, testDuration, safetyChecks } = data;

    if (!testVoltage || testVoltage <= 0) {
      throw new ManufacturingError('Test voltage must be positive');
    }

    if (testVoltage < 500 || testVoltage > 2000) {
      throw new ManufacturingError('Test voltage must be between 500V and 2000V');
    }

    if (!testDuration || testDuration <= 0) {
      throw new ManufacturingError('Test duration must be positive');
    }

    if (!safetyChecks || !safetyChecks.equipmentCalibrated || !safetyChecks.operatorTrained) {
      throw new ManufacturingError('All safety checks must be completed');
    }
  }

  /**
   * Validate quality inspection data
   */
  validateQualityInspection(data) {
    const { inspectionResults, overallScore } = data;

    if (!inspectionResults || Object.keys(inspectionResults).length === 0) {
      throw new ManufacturingError('Inspection results are required');
    }

    if (!overallScore || overallScore < 0 || overallScore > 100) {
      throw new ManufacturingError('Overall score must be between 0 and 100');
    }
  }

  /**
   * Parse time range to hours
   */
  parseTimeRange(timeRange) {
    const ranges = {
      '1h': 1,
      '24h': 24,
      '7d': 168,
      '30d': 720
    };
    return ranges[timeRange] || 24;
  }

  /**
   * Update panel status
   */
  async updatePanelStatus(panelId, status, operatorId) {
    const query = 'UPDATE panels SET status = ?, updated_at = NOW() WHERE id = ?';
    await databaseManager.execute(query, [status, panelId]);
    
    await this.logActivity({
      panelId: 'system',
      operatorId,
      action: 'PANEL_STATUS_UPDATED',
      details: { panelId, status },
      stationId: 4
    });
  }

  /**
   * Log activity
   */
  async logActivity(data) {
    const { panelId, operatorId, action, details, stationId } = data;
    
    const query = `
      INSERT INTO activity_logs (
        panel_id,
        operator_id,
        action,
        details,
        station_id,
        timestamp
      ) VALUES (?, ?, ?, ?, ?, NOW())
    `;

    await databaseManager.execute(query, [
      panelId,
      operatorId,
      action,
      JSON.stringify(details),
      stationId
    ]);
  }

  /**
   * Track performance metrics for Station 4 operations
   */
  async trackPerformanceMetrics(operation, startTime, endTime, success = true, additionalData = {}) {
    try {
      const duration = endTime - startTime;
      
      // Update response time metric
      await performanceMonitoringService.updateMetrics('response_time', duration, {
        operation,
        station: 'station4',
        ...additionalData
      });

      // Update throughput metric (panels per hour)
      const throughput = 3600000 / duration; // Convert ms to panels per hour
      await performanceMonitoringService.updateMetrics('throughput', throughput, {
        operation,
        station: 'station4',
        ...additionalData
      });

      // Update error rate metric
      const errorRate = success ? 0 : 1;
      await performanceMonitoringService.updateMetrics('error_rate', errorRate, {
        operation,
        station: 'station4',
        ...additionalData
      });

      // Track equipment utilization
      await this.trackEquipmentUtilization(operation, duration, success);

      manufacturingLogger.info('Performance metrics tracked', {
        operation,
        duration,
        success,
        throughput
      });

    } catch (error) {
      manufacturingLogger.error('Error tracking performance metrics', {
        error: error.message,
        operation,
        duration: endTime - startTime
      });
    }
  }

  /**
   * Track equipment utilization for Station 4
   */
  async trackEquipmentUtilization(operation, duration, success) {
    try {
      const equipmentName = this.getEquipmentNameForOperation(operation);
      if (!equipmentName) return;

      // Calculate utilization percentage (simplified - in real implementation, 
      // this would track actual equipment usage time)
      const utilizationPercentage = Math.min((duration / 30000) * 100, 100); // 30s = 100% utilization

      await databaseManager.execute(`
        INSERT INTO equipment_utilization (
          equipment_name,
          utilization_percentage,
          active_time_seconds,
          total_time_seconds,
          station_id,
          timestamp
        ) VALUES (?, ?, ?, ?, ?, NOW())
      `, [
        equipmentName,
        utilizationPercentage,
        Math.floor(duration / 1000),
        Math.floor(duration / 1000),
        4
      ]);

    } catch (error) {
      manufacturingLogger.error('Error tracking equipment utilization', {
        error: error.message,
        operation,
        duration
      });
    }
  }

  /**
   * Get equipment name for operation
   */
  getEquipmentNameForOperation(operation) {
    const equipmentMap = {
      'high_pot_test': 'high_pot_tester',
      'el_test': 'el_test_equipment',
      'sticker_printing': 'sticker_printer',
      'performance_data_entry': 'data_entry_system',
      'quality_inspection': 'quality_inspection_system'
    };
    return equipmentMap[operation] || null;
  }

  /**
   * Generate performance recommendations based on Station 4 data
   */
  async generatePerformanceRecommendations() {
    try {
      const recommendations = [];

      // Check response time trends
      const responseTimeTrends = await performanceMonitoringService.getPerformanceTrends('7d', 'response_time');
      if (responseTimeTrends.length > 0) {
        const avgResponseTime = responseTimeTrends.reduce((sum, trend) => sum + trend.avgValue, 0) / responseTimeTrends.length;
        if (avgResponseTime > 2000) { // 2 seconds
          recommendations.push({
            recommendationId: 'station4_response_time_optimization',
            title: 'Station 4 Response Time Optimization',
            description: 'Average response time is above 2 seconds. Consider optimizing database queries and reducing processing overhead.',
            priority: 'high',
            estimatedImpact: '30-50% improvement in response times'
          });
        }
      }

      // Check error rates
      const errorRateTrends = await performanceMonitoringService.getPerformanceTrends('7d', 'error_rate');
      if (errorRateTrends.length > 0) {
        const avgErrorRate = errorRateTrends.reduce((sum, trend) => sum + trend.avgValue, 0) / errorRateTrends.length;
        if (avgErrorRate > 0.05) { // 5%
          recommendations.push({
            recommendationId: 'station4_error_reduction',
            title: 'Station 4 Error Rate Reduction',
            description: 'Error rate is above 5%. Investigate common failure points and improve error handling.',
            priority: 'critical',
            estimatedImpact: '50-70% reduction in error rates'
          });
        }
      }

      // Check equipment utilization
      const equipmentUtilization = await performanceMonitoringService.getEquipmentUtilization({ stationId: 4, timeRange: '24h' });
      const overutilizedEquipment = equipmentUtilization.filter(eq => eq.avgUtilization > 90);
      
      if (overutilizedEquipment.length > 0) {
        recommendations.push({
          recommendationId: 'station4_equipment_balancing',
          title: 'Station 4 Equipment Load Balancing',
          description: `Equipment utilization is above 90% for: ${overutilizedEquipment.map(eq => eq.equipmentName).join(', ')}. Consider load balancing or additional equipment.`,
          priority: 'medium',
          estimatedImpact: '20-30% improvement in throughput'
        });
      }

      // Store recommendations in database
      for (const recommendation of recommendations) {
        await databaseManager.execute(`
          INSERT INTO performance_recommendations (
            recommendation_id,
            title,
            description,
            priority,
            estimated_impact,
            status,
            created_at
          ) VALUES (?, ?, ?, ?, ?, 'pending', NOW())
          ON CONFLICT (recommendation_id) DO NOTHING
        `, [
          recommendation.recommendationId,
          recommendation.title,
          recommendation.description,
          recommendation.priority,
          recommendation.estimatedImpact
        ]);
      }

      manufacturingLogger.info('Performance recommendations generated', {
        count: recommendations.length,
        recommendations: recommendations.map(r => r.recommendationId)
      });

      return recommendations;

    } catch (error) {
      manufacturingLogger.error('Error generating performance recommendations', {
        error: error.message
      });
      return [];
    }
  }

  /**
   * Get Station 4 performance summary
   */
  async getPerformanceSummary(timeRange = '24h') {
    try {
      const [metrics, trends, alerts, recommendations] = await Promise.all([
        performanceMonitoringService.getAllMetrics(timeRange),
        performanceMonitoringService.getPerformanceTrends(timeRange),
        performanceMonitoringService.getAlerts({ status: 'active', limit: 5 }),
        performanceMonitoringService.getOptimizationRecommendations({ status: 'pending' })
      ]);

      const healthScore = await performanceMonitoringService.getHealthScore();

      return {
        healthScore,
        metrics: this.transformMetricsData(metrics),
        trends,
        alerts,
        recommendations,
        summary: {
          totalOperations: metrics.reduce((sum, m) => sum + m.count, 0),
          averageResponseTime: metrics.find(m => m.metricName === 'response_time')?.averageValue || 0,
          errorRate: metrics.find(m => m.metricName === 'error_rate')?.currentValue || 0,
          throughput: metrics.find(m => m.metricName === 'throughput')?.currentValue || 0
        }
      };

    } catch (error) {
      manufacturingLogger.error('Error getting performance summary', {
        error: error.message,
        timeRange
      });
      throw error;
    }
  }

  /**
   * Transform metrics data for frontend consumption
   */
  transformMetricsData(metrics) {
    const metricsMap = new Map();
    
    metrics.forEach(metric => {
      metricsMap.set(metric.metricName, {
        current: metric.currentValue,
        average: metric.averageValue,
        max: metric.maxValue,
        min: metric.minValue,
        threshold: metric.threshold
      });
    });

    return {
      responseTime: metricsMap.get('response_time') || { current: 0, average: 0, max: 0, min: 0, threshold: 500 },
      throughput: metricsMap.get('throughput') || { current: 0, average: 0, threshold: 100 },
      errorRate: metricsMap.get('error_rate') || { current: 0, average: 0, threshold: 0.05 },
      equipmentUtilization: {
        highPotTester: metricsMap.get('equipment_utilization')?.high_pot_tester || 0,
        elTestEquipment: metricsMap.get('equipment_utilization')?.el_test_equipment || 0,
        stickerPrinter: metricsMap.get('equipment_utilization')?.sticker_printer || 0
      }
    };
  }
}

export default new Station4Service();
