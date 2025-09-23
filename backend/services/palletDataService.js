/**
 * Pallet Data Service
 * Handles pallet data compilation, aggregation, and validation
 * Integrates with pallet generation and sheet generation services
 */

import db from '../config/database.js';
import { manufacturingLogger } from '../middleware/logger.js';

/**
 * Pallet Data Service Error
 */
export class PalletDataError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'PalletDataError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Pallet Data Service
 * Manages pallet data compilation and validation
 */
export class PalletDataService {
  constructor() {
    this.logger = manufacturingLogger;
    this.config = {
      // Data validation rules
      validation: {
        requireSerialNumbers: true,
        requireWattageData: true,
        requireTimestampData: true,
        maxDataAge: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
        minDataPoints: 1,
        maxDataPoints: 50
      },
      
      // Aggregation settings
      aggregation: {
        calculateStatistics: true,
        includeQualityMetrics: true,
        includePerformanceData: true,
        generateAuditTrail: true
      }
    };
  }

  /**
   * Initialize the service
   */
  async initialize() {
    try {
      this.logger.info('Initializing Pallet Data Service');
      this.logger.info('Pallet Data Service initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Pallet Data Service', { error: error.message });
      throw error;
    }
  }

  /**
   * Compile comprehensive pallet data
   * @param {number} palletId - Pallet ID
   * @returns {Promise<Object>} Compiled pallet data
   */
  async compilePalletData(palletId) {
    try {
      // Get pallet basic information
      const palletInfo = await this.getPalletBasicInfo(palletId);
      if (!palletInfo) {
        throw new PalletDataError('Pallet not found', 'PALLET_NOT_FOUND', { palletId });
      }

      // Get panel data
      const panelData = await this.getPalletPanelData(palletId);
      
      // Validate data integrity
      await this.validatePalletData(palletInfo, panelData);
      
      // Compile aggregated data
      const compiledData = await this.compileAggregatedData(palletInfo, panelData);
      
      // Generate audit trail
      const auditTrail = await this.generateAuditTrail(palletId, compiledData);
      
      // Combine all data
      const result = {
        palletInfo,
        panelData,
        aggregatedData: compiledData,
        auditTrail,
        compilationTimestamp: new Date().toISOString(),
        dataIntegrity: {
          status: 'VALID',
          checks: await this.performDataIntegrityChecks(palletInfo, panelData)
        }
      };

      this.logger.info('Pallet data compiled successfully', {
        palletId,
        panelCount: panelData.length,
        compilationTimestamp: result.compilationTimestamp
      });

      return result;

    } catch (error) {
      this.logger.error('Failed to compile pallet data', { 
        error: error.message, 
        palletId 
      });
      throw new PalletDataError(
        'Failed to compile pallet data',
        'COMPILATION_FAILED',
        { palletId, error: error.message }
      );
    }
  }

  /**
   * Get pallet basic information
   */
  async getPalletBasicInfo(palletId) {
    const query = `
      SELECT 
        p.id, p.pallet_number, p.mo_id, p.max_capacity, p.current_panel_count,
        p.status, p.panel_type, p.line_assignment, p.total_wattage, p.avg_wattage,
        p.min_wattage, p.max_wattage, p.first_panel_added_at, p.last_panel_added_at,
        p.target_completion_date, p.shipping_address, p.shipping_notes,
        p.tracking_number, p.shipped_at, p.created_at, p.updated_at, p.completed_at,
        p.created_by, p.completed_by, p.shipped_by,
        mo.order_number, mo.target_quantity, mo.completed_quantity, mo.failed_quantity
      FROM pallets p
      LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
      WHERE p.id = $1
    `;
    
    const result = await db.query(query, [palletId]);
    return result.rows[0] || null;
  }

  /**
   * Get pallet panel data
   */
  async getPalletPanelData(palletId) {
    const query = `
      SELECT 
        pp.id, pp.pallet_id, pp.panel_id, pp.position, pp.panel_barcode,
        pp.panel_wattage, pp.panel_vmp, pp.panel_imp, pp.assigned_at,
        pp.assigned_by, pp.assignment_notes,
        p.quality_status, p.current_station, p.completed_at, p.manufacturing_order_id
      FROM pallet_panels pp
      LEFT JOIN panels p ON pp.panel_id = p.id
      WHERE pp.pallet_id = $1
      ORDER BY pp.position ASC
    `;
    
    const result = await db.query(query, [palletId]);
    return result.rows;
  }

  /**
   * Validate pallet data integrity
   */
  async validatePalletData(palletInfo, panelData) {
    const errors = [];
    
    // Check required data
    if (!palletInfo) {
      errors.push('Pallet information is missing');
    }
    
    if (!panelData || panelData.length === 0) {
      errors.push('Panel data is missing or empty');
    }
    
    // Validate panel count consistency
    if (palletInfo && panelData) {
      if (palletInfo.current_panel_count !== panelData.length) {
        errors.push(`Panel count mismatch: pallet shows ${palletInfo.current_panel_count}, but found ${panelData.length} panels`);
      }
    }
    
    // Validate required fields
    if (panelData) {
      for (let i = 0; i < panelData.length; i++) {
        const panel = panelData[i];
        const position = i + 1;
        
        if (!panel.panel_barcode) {
          errors.push(`Panel at position ${position} is missing barcode`);
        }
        
        if (!panel.panel_wattage) {
          errors.push(`Panel at position ${position} is missing wattage data`);
        }
        
        if (!panel.assigned_at) {
          errors.push(`Panel at position ${position} is missing assignment timestamp`);
        }
      }
    }
    
    if (errors.length > 0) {
      throw new PalletDataError(
        'Pallet data validation failed',
        'VALIDATION_FAILED',
        { errors }
      );
    }
  }

  /**
   * Compile aggregated data
   */
  async compileAggregatedData(palletInfo, panelData) {
    const aggregated = {
      // Basic statistics
      totalPanels: panelData.length,
      palletCapacity: palletInfo.max_capacity,
      utilizationRate: (panelData.length / palletInfo.max_capacity) * 100,
      
      // Panel type consistency
      panelTypes: [...new Set(panelData.map(p => p.panel_type))],
      isConsistentPanelType: [...new Set(panelData.map(p => p.panel_type))].length === 1,
      
      // Wattage statistics
      wattageStats: this.calculateWattageStatistics(panelData),
      
      // Electrical characteristics
      electricalStats: this.calculateElectricalStatistics(panelData),
      
      // Quality metrics
      qualityMetrics: this.calculateQualityMetrics(panelData),
      
      // Timeline data
      timelineData: this.calculateTimelineData(panelData),
      
      // Manufacturing order data
      manufacturingOrderData: {
        moId: palletInfo.mo_id,
        orderNumber: palletInfo.order_number,
        targetQuantity: palletInfo.target_quantity,
        completedQuantity: palletInfo.completed_quantity,
        failedQuantity: palletInfo.failed_quantity
      },
      
      // Shipping information
      shippingInfo: {
        address: palletInfo.shipping_address,
        notes: palletInfo.shipping_notes,
        trackingNumber: palletInfo.tracking_number,
        shippedAt: palletInfo.shipped_at
      }
    };
    
    return aggregated;
  }

  /**
   * Calculate wattage statistics
   */
  calculateWattageStatistics(panelData) {
    const wattages = panelData
      .map(p => parseFloat(p.panel_wattage))
      .filter(w => !isNaN(w));
    
    if (wattages.length === 0) {
      return {
        total: 0,
        average: 0,
        minimum: 0,
        maximum: 0,
        standardDeviation: 0,
        range: 0
      };
    }
    
    const total = wattages.reduce((sum, w) => sum + w, 0);
    const average = total / wattages.length;
    const minimum = Math.min(...wattages);
    const maximum = Math.max(...wattages);
    const variance = wattages.reduce((sum, w) => sum + Math.pow(w - average, 2), 0) / wattages.length;
    const standardDeviation = Math.sqrt(variance);
    const range = maximum - minimum;
    
    return {
      total: Math.round(total * 1000) / 1000,
      average: Math.round(average * 1000) / 1000,
      minimum: Math.round(minimum * 1000) / 1000,
      maximum: Math.round(maximum * 1000) / 1000,
      standardDeviation: Math.round(standardDeviation * 1000) / 1000,
      range: Math.round(range * 1000) / 1000,
      dataPoints: wattages.length
    };
  }

  /**
   * Calculate electrical statistics
   */
  calculateElectricalStatistics(panelData) {
    const vmpValues = panelData
      .map(p => parseFloat(p.panel_vmp))
      .filter(v => !isNaN(v));
    
    const impValues = panelData
      .map(p => parseFloat(p.panel_imp))
      .filter(i => !isNaN(i));
    
    const vmpStats = this.calculateStatistics(vmpValues);
    const impStats = this.calculateStatistics(impValues);
    
    return {
      vmp: vmpStats,
      imp: impStats,
      dataCompleteness: {
        vmp: (vmpValues.length / panelData.length) * 100,
        imp: (impValues.length / panelData.length) * 100
      }
    };
  }

  /**
   * Calculate quality metrics
   */
  calculateQualityMetrics(panelData) {
    const qualityStatuses = panelData.map(p => p.quality_status);
    const statusCounts = qualityStatuses.reduce((acc, status) => {
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {});
    
    return {
      passCount: statusCounts.PASSED || 0,
      failCount: statusCounts.FAILED || 0,
      passRate: ((statusCounts.PASSED || 0) / panelData.length) * 100,
      qualityDistribution: statusCounts,
      qualityConsistency: Object.keys(statusCounts).length === 1 && statusCounts.PASSED === panelData.length
    };
  }

  /**
   * Calculate timeline data
   */
  calculateTimelineData(panelData) {
    const assignmentTimes = panelData
      .map(p => new Date(p.assigned_at))
      .filter(d => !isNaN(d.getTime()))
      .sort((a, b) => a - b);
    
    if (assignmentTimes.length === 0) {
      return {
        firstAssignment: null,
        lastAssignment: null,
        totalDuration: 0,
        averageInterval: 0
      };
    }
    
    const firstAssignment = assignmentTimes[0];
    const lastAssignment = assignmentTimes[assignmentTimes.length - 1];
    const totalDuration = lastAssignment - firstAssignment;
    const averageInterval = assignmentTimes.length > 1 ? totalDuration / (assignmentTimes.length - 1) : 0;
    
    return {
      firstAssignment: firstAssignment.toISOString(),
      lastAssignment: lastAssignment.toISOString(),
      totalDuration: Math.round(totalDuration),
      averageInterval: Math.round(averageInterval),
      assignmentCount: assignmentTimes.length
    };
  }

  /**
   * Calculate basic statistics for an array of numbers
   */
  calculateStatistics(values) {
    if (values.length === 0) {
      return {
        average: 0,
        minimum: 0,
        maximum: 0,
        standardDeviation: 0,
        range: 0,
        dataPoints: 0
      };
    }
    
    const total = values.reduce((sum, v) => sum + v, 0);
    const average = total / values.length;
    const minimum = Math.min(...values);
    const maximum = Math.max(...values);
    const variance = values.reduce((sum, v) => sum + Math.pow(v - average, 2), 0) / values.length;
    const standardDeviation = Math.sqrt(variance);
    const range = maximum - minimum;
    
    return {
      average: Math.round(average * 1000) / 1000,
      minimum: Math.round(minimum * 1000) / 1000,
      maximum: Math.round(maximum * 1000) / 1000,
      standardDeviation: Math.round(standardDeviation * 1000) / 1000,
      range: Math.round(range * 1000) / 1000,
      dataPoints: values.length
    };
  }

  /**
   * Generate audit trail
   */
  async generateAuditTrail(palletId, compiledData) {
    const auditTrail = {
      compilationTimestamp: new Date().toISOString(),
      palletId,
      dataSource: 'pallet_data_service',
      compilationVersion: '1.0.0',
      validationStatus: 'PASSED',
      dataPoints: {
        totalPanels: compiledData.totalPanels,
        dataIntegrityChecks: compiledData.dataIntegrity.checks.length,
        validationErrors: 0
      },
      processingMetadata: {
        wattageCalculationMethod: 'arithmetic_mean',
        qualityAssessmentMethod: 'pass_fail_count',
        timelineCalculationMethod: 'assignment_timestamps'
      }
    };
    
    return auditTrail;
  }

  /**
   * Perform data integrity checks
   */
  async performDataIntegrityChecks(palletInfo, panelData) {
    const checks = [];
    
    // Check 1: Panel count consistency
    checks.push({
      check: 'panel_count_consistency',
      status: palletInfo.current_panel_count === panelData.length ? 'PASS' : 'FAIL',
      message: `Panel count: pallet=${palletInfo.current_panel_count}, data=${panelData.length}`
    });
    
    // Check 2: Required fields present
    const missingFields = panelData.filter(p => !p.panel_barcode || !p.panel_wattage);
    checks.push({
      check: 'required_fields_present',
      status: missingFields.length === 0 ? 'PASS' : 'FAIL',
      message: `${missingFields.length} panels missing required fields`
    });
    
    // Check 3: Panel type consistency
    const panelTypes = [...new Set(panelData.map(p => p.panel_type))];
    checks.push({
      check: 'panel_type_consistency',
      status: panelTypes.length === 1 ? 'PASS' : 'FAIL',
      message: `Found ${panelTypes.length} different panel types: ${panelTypes.join(', ')}`
    });
    
    // Check 4: Data age validation
    const now = new Date();
    const oldData = panelData.filter(p => {
      const assignedDate = new Date(p.assigned_at);
      return (now - assignedDate) > this.config.validation.maxDataAge;
    });
    checks.push({
      check: 'data_age_validation',
      status: oldData.length === 0 ? 'PASS' : 'WARN',
      message: `${oldData.length} panels with data older than 24 hours`
    });
    
    return checks;
  }

  /**
   * Get pallet data summary for quick access
   */
  async getPalletDataSummary(palletId) {
    try {
      const palletInfo = await this.getPalletBasicInfo(palletId);
      if (!palletInfo) {
        return null;
      }
      
      const panelData = await this.getPalletPanelData(palletId);
      const aggregated = await this.compileAggregatedData(palletInfo, panelData);
      
      return {
        palletId,
        palletNumber: palletInfo.pallet_number,
        moId: palletInfo.mo_id,
        orderNumber: palletInfo.order_number,
        panelCount: panelData.length,
        totalWattage: aggregated.wattageStats.total,
        averageWattage: aggregated.wattageStats.average,
        qualityPassRate: aggregated.qualityMetrics.passRate,
        status: palletInfo.status,
        completedAt: palletInfo.completed_at
      };
      
    } catch (error) {
      this.logger.error('Failed to get pallet data summary', { 
        error: error.message, 
        palletId 
      });
      throw new PalletDataError(
        'Failed to get pallet data summary',
        'SUMMARY_FAILED',
        { palletId, error: error.message }
      );
    }
  }

  /**
   * Get service status
   */
  getStatus() {
    return {
      initialized: true,
      config: this.config,
      timestamp: new Date().toISOString()
    };
  }
}

// Create and export singleton instance
const palletDataService = new PalletDataService();
export default palletDataService;
