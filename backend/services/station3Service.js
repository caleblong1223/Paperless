/**
 * Station 3 - Junction Box Service
 * Handles business logic for Station 3 operations and workflow management
 */

import stationCriteriaValidationEngine from './stationCriteriaValidation.js';
import offlineOperationsService from './offlineOperationsService.js';
import syncEngineService from './syncEngineService.js';

class Station3Service {
  constructor() {
    this.isInitialized = false;
    this.workflowSteps = [
      { id: 3001, name: 'potting_gel', label: 'Potting Gel Application', required: true },
      { id: 3002, name: 'soldering', label: 'Junction Box Soldering', required: true },
      { id: 3003, name: 'capping', label: 'Junction Box Capping', required: true },
      { id: 3004, name: 'el_test', label: 'EL Testing', required: true },
      { id: 3005, name: 'barcode_check', label: 'Barcode Verification', required: true },
      { id: 3006, name: 'alignment', label: 'EVA and Backsheet Alignment', required: true }
    ];
    this.operationStats = new Map();
    this.qualityThresholds = {
      passRate: 95.0,
      averageProcessingTime: 20 * 60 * 1000, // 20 minutes in milliseconds
      maxQueueSize: 10
    };
  }

  /**
   * Initialize the Station 3 service
   */
  async initialize() {
    try {
      console.log('🔧 Initializing Station 3 Service...');
      
      // Ensure required services are initialized
      if (!offlineOperationsService.isInitialized) {
        await offlineOperationsService.initialize();
      }
      
      if (!syncEngineService.isInitialized) {
        await syncEngineService.initialize();
      }

      if (!stationCriteriaValidationEngine.initialized) {
        await stationCriteriaValidationEngine.initialize();
      }
      
      // Initialize operation statistics
      this.initializeOperationStats();
      
      this.isInitialized = true;
      console.log('✅ Station 3 Service initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize Station 3 Service:', error);
      throw error;
    }
  }

  /**
   * Initialize operation statistics tracking
   */
  initializeOperationStats() {
    this.workflowSteps.forEach(step => {
      this.operationStats.set(step.name, {
        completed: 0,
        passed: 0,
        failed: 0,
        averageTime: 0,
        lastUpdated: new Date()
      });
    });
  }

  /**
   * Validate barcode format and extract panel information
   */
  validateBarcode(barcode) {
    const barcodePattern = /^CRS(\d{2})([WB])([TWB])(36|40|60|72|144)(M)?([A-Z0-9]{4,6})$/;
    const match = barcode.match(barcodePattern);

    if (!match) {
      throw new Error('Invalid barcode format. Expected CRSYYFBPP[M]##### format (YY=year, PP=panel type, [M]=optional modifier, #####=4-6 alphanumeric sequence)');
    }

    const [, year, frameType, backsheetType, panelType, modifier, sequence] = match;
    
    return {
      barcode,
      year: parseInt(year),
      frameType: frameType === 'W' ? 'silver' : 'black',
      backsheetType: backsheetType === 'T' ? 'transparent' : backsheetType === 'W' ? 'white' : 'black',
      panelType: parseInt(panelType),
      sequence: parseInt(sequence),
      line: parseInt(panelType) === 144 ? 2 : 1
    };
  }

  /**
   * Process barcode scan and initialize Station 3 workflow
   */
  async processBarcodeScan(barcode, operatorId, line = null) {
    if (!this.isInitialized) {
      throw new Error('Station 3 service not initialized');
    }

    try {
      // Validate barcode
      const barcodeInfo = this.validateBarcode(barcode);
      const actualLine = line || barcodeInfo.line;

      // Create panel data
      const panelData = {
        barcode: barcodeInfo.barcode,
        panel_type: barcodeInfo.panelType.toString(),
        wattage: this.calculateWattage(barcodeInfo.panelType),
        voltage: this.calculateVoltage(barcodeInfo.panelType),
        current: this.calculateCurrent(barcodeInfo.panelType),
        line_number: actualLine,
        station_number: 3,
        status: 'at_station_3',
        frame_type: barcodeInfo.frameType,
        backsheet_type: barcodeInfo.backsheetType,
        created_at: new Date().toISOString()
      };

      // Store panel offline
      const panelId = await offlineOperationsService.createPanel(panelData);

      // Create workflow state
      const workflowState = {
        panelId,
        barcode: barcodeInfo.barcode,
        stationId: 3,
        lineNumber: actualLine,
        operatorId,
        startedAt: new Date().toISOString(),
        currentStep: 0,
        totalSteps: this.workflowSteps.length,
        steps: this.workflowSteps.map((step, index) => ({
          id: step.id,
          name: step.name,
          label: step.label,
          status: index === 0 ? 'pending' : 'pending',
          required: step.required,
          startedAt: null,
          completedAt: null,
          result: null,
          notes: null
        })),
        isCompleted: false,
        canProceed: true,
        estimatedCompletion: this.calculateEstimatedCompletion()
      };

      return {
        panel: { id: panelId, ...panelData },
        workflow: workflowState,
        barcodeInfo
      };

    } catch (error) {
      console.error('❌ Failed to process barcode scan:', error);
      throw error;
    }
  }

  /**
   * Record Station 3 operation
   */
  async recordOperation(panelId, operationType, result, data, operatorId) {
    if (!this.isInitialized) {
      throw new Error('Station 3 service not initialized');
    }

    try {
      // Validate operation type
      const validOperation = this.workflowSteps.find(step => step.name === operationType);
      if (!validOperation) {
        throw new Error(`Invalid operation type: ${operationType}`);
      }

      // Create operation data
      const operationData = {
        panel_id: panelId,
        operation_type: operationType,
        result: result,
        operation_data: {
          ...data,
          stepId: validOperation.id,
          stepLabel: validOperation.label
        },
        operator_id: operatorId,
        timestamp: new Date().toISOString()
      };

      // Store operation offline
      const operationId = await offlineOperationsService.createStation3Operation(operationData);

      // Update operation statistics
      this.updateOperationStats(operationType, result);

      // Determine next step
      const nextStep = this.getNextStep(operationType, result);

      return {
        operationId,
        panelId,
        operationType,
        result,
        nextStep,
        statistics: this.getOperationStatistics(operationType)
      };

    } catch (error) {
      console.error('❌ Failed to record operation:', error);
      throw error;
    }
  }

  /**
   * Submit complete Station 3 inspection
   */
  async submitInspection(panelId, criteria, result, notes, operatorId, line = 1) {
    if (!this.isInitialized) {
      throw new Error('Station 3 service not initialized');
    }

    try {
      // Validate criteria using station criteria validation engine
      const validationResult = stationCriteriaValidationEngine.validateStationCriteria(
        'STATION_3',
        line === 2 ? 'LINE_2' : 'LINE_1',
        criteria
      );
      const validationPassed = validationResult.overallResult === 'PASS';
      if (!validationPassed && result === 'pass') {
        const errorMessages = (validationResult.errors || []).join(', ') || 'Unknown validation error';
        throw new Error(`Criteria validation failed: ${errorMessages}`);
      }

      // Create inspection data
      const inspectionData = {
        panel_id: panelId,
        station_id: 3,
        inspection_type: 'station_3_junction_box',
        result: result,
        criteria_data: {
          ...criteria,
          validationScore: validationResult.score,
          validationDetails: validationResult.details
        },
        notes: notes || '',
        operator_id: operatorId,
        timestamp: new Date().toISOString()
      };

      // Store inspection offline
      const inspectionId = await offlineOperationsService.createInspection(inspectionData);

      // Update panel status
      const newStatus = result === 'pass' ? 'station_3_complete' : 'station_3_failed';
      await offlineOperationsService.updatePanel(panelId, {
        status: newStatus,
        quality_status: result,
        station_3_inspection_id: inspectionId,
        completed_at: new Date().toISOString()
      });

      // Trigger sync if online
      const syncStatus = syncEngineService.getSyncStatus();
      let syncTriggered = false;
      if (syncStatus.networkMonitor.isOnline && !syncStatus.isSyncing) {
        setTimeout(async () => {
          try {
            await syncEngineService.syncWhenOnline();
            syncTriggered = true;
          } catch (error) {
            console.warn('⚠️ Failed to trigger sync after inspection:', error.message);
          }
        }, 1000);
      }

      return {
        inspectionId,
        panelId,
        result,
        validationScore: validationResult.percentageScore ?? validationResult.score ?? 0,
        nextStation: result === 'pass' ? 'Station 4 - Performance & Final' : 'Rework',
        syncTriggered,
        qualityMetrics: this.getQualityMetrics()
      };

    } catch (error) {
      console.error('❌ Failed to submit inspection:', error);
      throw error;
    }
  }

  /**
   * Get panel workflow status
   */
  async getPanelWorkflowStatus(panelId) {
    if (!this.isInitialized) {
      throw new Error('Station 3 service not initialized');
    }

    try {
      // This would typically query the offline database
      // For now, return a placeholder response
      const workflowStatus = {
        panelId: panelId,
        stationId: 3,
        currentStep: 3,
        totalSteps: this.workflowSteps.length,
        progress: 50,
        steps: this.workflowSteps.map((step, index) => ({
          id: step.id,
          name: step.name,
          label: step.label,
          status: index < 3 ? 'completed' : index === 3 ? 'in_progress' : 'pending',
          result: index < 3 ? 'pass' : null,
          startedAt: index < 3 ? new Date(Date.now() - (3 - index) * 5 * 60 * 1000).toISOString() : null,
          completedAt: index < 3 ? new Date(Date.now() - (3 - index) * 3 * 60 * 1000).toISOString() : null
        })),
        isCompleted: false,
        estimatedCompletion: this.calculateEstimatedCompletion()
      };

      return workflowStatus;

    } catch (error) {
      console.error('❌ Failed to get panel workflow status:', error);
      throw error;
    }
  }

  /**
   * Get Station 3 performance statistics
   */
  getPerformanceStatistics(period = 'today', line = 1) {
    if (!this.isInitialized) {
      throw new Error('Station 3 service not initialized');
    }

    const stats = Array.from(this.operationStats.entries()).map(([operation, data]) => ({
      operation,
      ...data,
      passRate: data.completed > 0 ? (data.passed / data.completed) * 100 : 0
    }));

    const overallStats = {
      period,
      line,
      summary: {
        totalOperations: stats.reduce((sum, stat) => sum + stat.completed, 0),
        overallPassRate: stats.length > 0 ? stats.reduce((sum, stat) => sum + stat.passRate, 0) / stats.length : 0,
        averageProcessingTime: this.calculateAverageProcessingTime(),
        efficiency: this.calculateEfficiency()
      },
      operations: stats,
      qualityMetrics: this.getQualityMetrics(),
      thresholds: this.qualityThresholds
    };

    return overallStats;
  }

  /**
   * Get next step based on current operation and result
   */
  getNextStep(operationType, result) {
    const currentIndex = this.workflowSteps.findIndex(step => step.name === operationType);
    
    if (result === 'fail') {
      return {
        action: 'rework',
        step: 'rework_required',
        message: 'Operation failed, rework required'
      };
    }

    if (currentIndex === -1 || currentIndex >= this.workflowSteps.length - 1) {
      return {
        action: 'complete',
        step: 'station_3_complete',
        message: 'All Station 3 operations completed'
      };
    }

    const nextStep = this.workflowSteps[currentIndex + 1];
    return {
      action: 'continue',
      step: nextStep.name,
      stepId: nextStep.id,
      label: nextStep.label,
      message: `Proceed to ${nextStep.label}`
    };
  }

  /**
   * Update operation statistics
   */
  updateOperationStats(operationType, result) {
    const stats = this.operationStats.get(operationType);
    if (stats) {
      stats.completed++;
      if (result === 'pass') {
        stats.passed++;
      } else {
        stats.failed++;
      }
      stats.lastUpdated = new Date();
    }
  }

  /**
   * Get operation statistics
   */
  getOperationStatistics(operationType) {
    const stats = this.operationStats.get(operationType);
    if (!stats) return null;

    return {
      ...stats,
      passRate: stats.completed > 0 ? (stats.passed / stats.completed) * 100 : 0,
      failRate: stats.completed > 0 ? (stats.failed / stats.completed) * 100 : 0
    };
  }

  /**
   * Get quality metrics
   */
  getQualityMetrics() {
    const allStats = Array.from(this.operationStats.values());
    const totalCompleted = allStats.reduce((sum, stat) => sum + stat.completed, 0);
    const totalPassed = allStats.reduce((sum, stat) => sum + stat.passed, 0);

    return {
      overallPassRate: totalCompleted > 0 ? (totalPassed / totalCompleted) * 100 : 0,
      totalOperations: totalCompleted,
      qualityScore: this.calculateQualityScore(),
      meetsThreshold: totalCompleted > 0 ? (totalPassed / totalCompleted) * 100 >= this.qualityThresholds.passRate : false
    };
  }

  /**
   * Calculate theoretical wattage based on panel type
   */
  calculateWattage(panelType) {
    const wattageMap = {
      36: 150,
      40: 180,
      60: 250,
      72: 300,
      144: 500
    };
    return wattageMap[panelType] || 250;
  }

  /**
   * Calculate theoretical voltage based on panel type
   */
  calculateVoltage(panelType) {
    const voltageMap = {
      36: 18,
      40: 20,
      60: 30,
      72: 36,
      144: 72
    };
    return voltageMap[panelType] || 30;
  }

  /**
   * Calculate theoretical current based on panel type
   */
  calculateCurrent(panelType) {
    const currentMap = {
      36: 8.3,
      40: 9.0,
      60: 8.3,
      72: 8.3,
      144: 6.9
    };
    return currentMap[panelType] || 8.3;
  }

  /**
   * Calculate estimated completion time
   */
  calculateEstimatedCompletion() {
    const now = new Date();
    const estimatedMinutes = this.workflowSteps.length * 3; // 3 minutes per step average
    return new Date(now.getTime() + estimatedMinutes * 60 * 1000).toISOString();
  }

  /**
   * Calculate average processing time
   */
  calculateAverageProcessingTime() {
    return this.qualityThresholds.averageProcessingTime / (1000 * 60); // Convert to minutes
  }

  /**
   * Calculate efficiency score
   */
  calculateEfficiency() {
    const qualityMetrics = this.getQualityMetrics();
    const passRate = qualityMetrics.overallPassRate;
    const efficiency = Math.min(100, (passRate / this.qualityThresholds.passRate) * 100);
    return Math.round(efficiency * 10) / 10;
  }

  /**
   * Calculate quality score
   */
  calculateQualityScore() {
    const allStats = Array.from(this.operationStats.values());
    const totalCompleted = allStats.reduce((sum, stat) => sum + stat.completed, 0);
    const totalPassed = allStats.reduce((sum, stat) => sum + stat.passed, 0);
    const passRate = totalCompleted > 0 ? (totalPassed / totalCompleted) * 100 : 0;
    return Math.round(passRate * 10) / 10;
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      if (!this.isInitialized) {
        return { healthy: false, error: 'Service not initialized' };
      }

      const qualityMetrics = this.getQualityMetrics();
      const performanceStats = this.getPerformanceStatistics();

      return {
        healthy: true,
        serviceStatus: 'operational',
        qualityMetrics,
        performanceStats: performanceStats.summary,
        workflowSteps: this.workflowSteps.length,
        thresholds: this.qualityThresholds
      };
    } catch (error) {
      return {
        healthy: false,
        error: error.message,
        serviceStatus: 'degraded'
      };
    }
  }
}

// Create singleton instance
const station3Service = new Station3Service();

export default station3Service;
