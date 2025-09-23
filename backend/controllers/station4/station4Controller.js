/**
 * Station 4 Controller
 * Handles all Station 4 - Performance & Final Inspection operations
 */

import { validationResult } from 'express-validator';
import station4Service from '../../services/station4Service.js';
import workflowCompletionService from '../../services/workflowCompletionService.js';
import { manufacturingLogger } from '../../middleware/logger.js';
import { successResponse, errorResponse } from '../../utils/responseUtils.js';

class Station4Controller {
  /**
   * Get panel data for Station 4 processing
   */
  async getPanelData(req, res) {
    try {
      const { panelId } = req.params;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Getting panel data for panel ${panelId}`, {
        panelId,
        operatorId: user.id,
        stationId: 4
      });

      const panelData = await station4Service.getPanelData(panelId, user.id);

      return res.status(200).json(successResponse(panelData, 'Panel data retrieved successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error getting panel data', {
        error: error.message,
        panelId: req.params.panelId,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Save performance data entry
   */
  async savePerformanceData(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { panelId, wattage, vmp, imp, timestamp, notes } = req.body;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Saving performance data for panel ${panelId}`, {
        panelId,
        operatorId: user.id,
        wattage,
        vmp,
        imp,
        stationId: 4
      });

      const performanceData = await station4Service.savePerformanceData({
        panelId,
        wattage,
        vmp,
        imp,
        timestamp,
        notes,
        operatorId: user.id
      });

      return res.status(200).json(successResponse( performanceData, 'Performance data saved successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error saving performance data', {
        error: error.message,
        panelId: req.body.panelId,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Perform high pot test
   */
  async performHighPotTest(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { panelId, testVoltage, testDuration, result, notes, safetyChecks } = req.body;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Performing high pot test for panel ${panelId}`, {
        panelId,
        operatorId: user.id,
        testVoltage,
        result,
        stationId: 4
      });

      const testResult = await station4Service.performHighPotTest({
        panelId,
        testVoltage,
        testDuration,
        result,
        notes,
        safetyChecks,
        operatorId: user.id
      });

      return res.status(200).json(successResponse( testResult, 'High pot test completed successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error performing high pot test', {
        error: error.message,
        panelId: req.body.panelId,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Perform second EL test (Line 2 only)
   */
  async performELTest(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { panelId, imageData, analysisResults, result, notes } = req.body;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Performing EL test for panel ${panelId}`, {
        panelId,
        operatorId: user.id,
        result,
        stationId: 4
      });

      const testResult = await station4Service.performELTest({
        panelId,
        imageData,
        analysisResults,
        result,
        notes,
        operatorId: user.id
      });

      return res.status(200).json(successResponse( testResult, 'EL test completed successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error performing EL test', {
        error: error.message,
        panelId: req.body.panelId,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Save quality inspection results
   */
  async saveQualityInspection(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { panelId, inspectionResults, overallScore, notes, recommendations } = req.body;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Saving quality inspection for panel ${panelId}`, {
        panelId,
        operatorId: user.id,
        overallScore,
        stationId: 4
      });

      const inspectionData = await station4Service.saveQualityInspection({
        panelId,
        inspectionResults,
        overallScore,
        notes,
        recommendations,
        operatorId: user.id
      });

      return res.status(200).json(successResponse( inspectionData, 'Quality inspection saved successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error saving quality inspection', {
        error: error.message,
        panelId: req.body.panelId,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Print panel sticker
   */
  async printSticker(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { panelId, printerId, templateId, printData } = req.body;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Printing sticker for panel ${panelId}`, {
        panelId,
        operatorId: user.id,
        printerId,
        stationId: 4
      });

      const printResult = await station4Service.printSticker({
        panelId,
        printerId,
        templateId,
        printData,
        operatorId: user.id
      });

      return res.status(200).json(successResponse( printResult, 'Sticker printed successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error printing sticker', {
        error: error.message,
        panelId: req.body.panelId,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Complete Station 4 workflow with validation
   */
  async completeWorkflow(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { panelId, workflowData } = req.body;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Completing workflow for panel ${panelId}`, {
        panelId,
        operatorId: user.id,
        stationId: 4
      });

      const completionResult = await workflowCompletionService.completeWorkflow({
        panelId,
        workflowData,
        operatorId: user.id,
        stationId: 4
      });

      return res.status(200).json(successResponse( completionResult, 'Workflow completed successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error completing workflow', {
        error: error.message,
        panelId: req.body.panelId,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Get validation rules for Station 4
   */
  async getValidationRules(req, res) {
    try {
      const { user } = req;

      manufacturingLogger.info('Station 4: Getting validation rules', {
        operatorId: user.id,
        stationId: 4
      });

      const validationRules = await workflowCompletionService.getValidationRules();

      return res.status(200).json(successResponse( validationRules, 'Validation rules retrieved successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error getting validation rules', {
        error: error.message,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Validate panel data against Station 4 criteria
   */
  async validateData(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { panelData } = req.body;
      const { user } = req;

      manufacturingLogger.info('Station 4: Validating panel data', {
        operatorId: user.id,
        panelId: panelData.panelId,
        stationId: 4
      });

      const validationResults = await workflowCompletionService.validateData(panelData);

      return res.status(200).json(successResponse(validationResults, 'Data validation completed'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error validating data', {
        error: error.message,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Get workflow completion status for panel
   */
  async getWorkflowStatus(req, res) {
    try {
      const { panelId } = req.params;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Getting workflow status for panel ${panelId}`, {
        panelId,
        operatorId: user.id,
        stationId: 4
      });

      const workflowStatus = await station4Service.getWorkflowStatus(panelId);

      return res.status(200).json(successResponse( workflowStatus, 'Workflow status retrieved successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error getting workflow status', {
        error: error.message,
        panelId: req.params.panelId,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Get equipment status for Station 4
   */
  async getEquipmentStatus(req, res) {
    try {
      const { user } = req;

      manufacturingLogger.info('Station 4: Getting equipment status', {
        operatorId: user.id,
        stationId: 4
      });

      const equipmentStatus = await station4Service.getEquipmentStatus();

      return res.status(200).json(successResponse( equipmentStatus, 'Equipment status retrieved successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error getting equipment status', {
        error: error.message,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Calibrate Station 4 equipment
   */
  async calibrateEquipment(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { equipmentType, calibrationData } = req.body;
      const { user } = req;

      manufacturingLogger.info(`Station 4: Calibrating equipment ${equipmentType}`, {
        operatorId: user.id,
        equipmentType,
        stationId: 4
      });

      const calibrationResult = await station4Service.calibrateEquipment({
        equipmentType,
        calibrationData,
        operatorId: user.id
      });

      return res.status(200).json(successResponse( calibrationResult, 'Equipment calibrated successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error calibrating equipment', {
        error: error.message,
        operatorId: req.user?.id,
        equipmentType: req.body.equipmentType
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Get quality metrics for Station 4
   */
  async getQualityMetrics(req, res) {
    try {
      const { timeRange = '24h' } = req.query;
      const { user } = req;

      manufacturingLogger.info('Station 4: Getting quality metrics', {
        operatorId: user.id,
        timeRange,
        stationId: 4
      });

      const qualityMetrics = await station4Service.getQualityMetrics(timeRange);

      return res.status(200).json(successResponse( qualityMetrics, 'Quality metrics retrieved successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error getting quality metrics', {
        error: error.message,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Get performance analytics for Station 4
   */
  async getPerformanceAnalytics(req, res) {
    try {
      const { timeRange = '24h' } = req.query;
      const { user } = req;

      manufacturingLogger.info('Station 4: Getting performance analytics', {
        operatorId: user.id,
        timeRange,
        stationId: 4
      });

      const analytics = await station4Service.getPerformanceAnalytics(timeRange);

      return res.status(200).json(successResponse( analytics, 'Performance analytics retrieved successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error getting performance analytics', {
        error: error.message,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Export Station 4 data
   */
  async exportData(req, res) {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json(errorResponse('Validation failed', 400, { validationErrors: errors.array() }));
      }

      const { exportType, filters, format } = req.body;
      const { user } = req;

      manufacturingLogger.info('Station 4: Exporting data', {
        operatorId: user.id,
        exportType,
        format,
        stationId: 4
      });

      const exportResult = await station4Service.exportData({
        exportType,
        filters,
        format,
        operatorId: user.id
      });

      return res.status(200).json(successResponse( exportResult, 'Data exported successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error exporting data', {
        error: error.message,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }

  /**
   * Generate Station 4 reports
   */
  async generateReports(req, res) {
    try {
      const { reportType, filters } = req.query;
      const { user } = req;

      manufacturingLogger.info('Station 4: Generating reports', {
        operatorId: user.id,
        reportType,
        stationId: 4
      });

      const reports = await station4Service.generateReports({
        reportType,
        filters,
        operatorId: user.id
      });

      return res.status(200).json(successResponse( reports, 'Reports generated successfully'));
    } catch (error) {
      manufacturingLogger.error('Station 4: Error generating reports', {
        error: error.message,
        operatorId: req.user?.id
      });
      return res.status(500).json(errorResponse(error.message, 500));
    }
  }
}

export default new Station4Controller();
