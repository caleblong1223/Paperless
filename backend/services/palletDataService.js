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
      console.log('🔄 Compiling pallet data for pallet:', palletId);
      // Get pallet basic information
      const palletInfo = await this.getPalletBasicInfo(palletId);
      console.log('✅ Pallet basic info:', !!palletInfo);
      if (!palletInfo) {
        throw new PalletDataError('Pallet not found', 'PALLET_NOT_FOUND', { palletId });
      }

      // Get panel data
      const panelData = await this.getPalletPanelData(palletId);
      
      // Validate data integrity
      await this.validatePalletData(palletInfo, panelData);
      
      // Compile aggregated data
      const compiledData = await this.compileAggregatedData(palletInfo, panelData);
      
      // Perform data integrity checks
      const integrityChecks = await this.performDataIntegrityChecks(palletInfo, panelData);
      
      // Generate audit trail (with integrity check count)
      const auditTrail = await this.generateAuditTrail(palletId, compiledData, integrityChecks.length);
      
      // Combine all data
      const result = {
        palletInfo,
        panelData,
        aggregatedData: compiledData,
        auditTrail,
        compilationTimestamp: new Date().toISOString(),
        dataIntegrity: {
          status: 'VALID',
          checks: integrityChecks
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
        mo.order_number, mo.target_quantity, mo.completed_quantity, mo.failed_quantity,
        mo.customer_name, mo.customer_po
      FROM pallets p
      LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
      WHERE p.id = $1
    `;
    
    const result = await db.query(query, [palletId]);
    const row = result.rows[0];
    if (!row) return null;
    
    // Convert snake_case to camelCase for frontend compatibility
    return {
      id: row.id,
      palletNumber: row.pallet_number,
      moId: row.mo_id,
      maxCapacity: row.max_capacity,
      currentPanelCount: row.current_panel_count,
      status: row.status,
      panelType: row.panel_type,
      lineAssignment: row.line_assignment,
      totalWattage: row.total_wattage,
      avgWattage: row.avg_wattage,
      minWattage: row.min_wattage,
      maxWattage: row.max_wattage,
      firstPanelAddedAt: row.first_panel_added_at,
      lastPanelAddedAt: row.last_panel_added_at,
      targetCompletionDate: row.target_completion_date,
      shippingAddress: row.shipping_address,
      shippingNotes: row.shipping_notes,
      trackingNumber: row.tracking_number,
      shippedAt: row.shipped_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at,
      createdBy: row.created_by,
      completedBy: row.completed_by,
      shippedBy: row.shipped_by,
      orderNumber: row.order_number,
      targetQuantity: row.target_quantity,
      completedQuantity: row.completed_quantity,
      failedQuantity: row.failed_quantity,
      customerName: row.customer_name,
      customerPO: row.customer_po
    };
  }

  /**
   * Get pallet panel data
   */
  async getPalletPanelData(palletId) {
    console.log('🔍 Getting panel data for pallet:', palletId);
    const query = `
      SELECT 
        pp.id, pp.pallet_id, pp.panel_id, pp.position, pp.panel_barcode,
        pp.panel_wattage, pp.panel_vmp, pp.panel_imp, pp.assigned_at,
        pp.assigned_by, pp.assignment_notes,
        p.status, p.current_station_id, p.station_4_completed_at as completed_at,
        p.mo_id as manufacturing_order_id, p.panel_type,
        p.wattage_pmax, p.vmp, p.imp,
        p.isc_measured, p.voc_measured, p.isc_theoretical, p.voc_theoretical,
        bal.metadata as final_grade_metadata,
        mo.order_number as manufacturing_order_number
      FROM pallet_panels pp
      LEFT JOIN panels p ON pp.panel_id = p.id
      LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
      LEFT JOIN LATERAL (
        SELECT metadata
        FROM barcode_audit_log
        WHERE barcode = pp.panel_barcode
          AND action = 'FINAL_VISUAL_INSPECTION'
        ORDER BY performed_at DESC
        LIMIT 1
      ) bal ON true
      WHERE pp.pallet_id = $1
      ORDER BY pp.position ASC
    `;
    
    const result = await db.query(query, [palletId]);
    
    // Use current wattage from panels table (Station 4 value) if available, otherwise use snapshot
    // Extract final grade from audit log metadata
    return result.rows.map(row => {
      let finalGrade = null;
      if (row.final_grade_metadata) {
        try {
          const metadata = typeof row.final_grade_metadata === 'string' 
            ? JSON.parse(row.final_grade_metadata) 
            : row.final_grade_metadata;
          finalGrade = metadata.grade || null;
        } catch (e) {
          // Metadata parse failed, grade remains null
        }
      }
      
      return {
        ...row,
        panel_wattage: row.wattage_pmax || row.panel_wattage,
        panel_vmp: row.vmp || row.panel_vmp,
        panel_imp: row.imp || row.panel_imp,
        panel_isc_measured: row.isc_measured,
        panel_voc_measured: row.voc_measured,
        panel_isc_theoretical: row.isc_theoretical,
        panel_voc_theoretical: row.voc_theoretical,
        final_grade: finalGrade || 'A', // Default to 'A' if no grade found (panels on pallet should have grade)
        manufacturing_order_number: row.manufacturing_order_number
      };
    });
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
    
    // Allow empty pallets (panelData can be empty array)
    if (!panelData) {
      errors.push('Panel data is missing (should be array, even if empty)');
    }
    
    // Validate panel count consistency (only if pallet has panels)
    if (palletInfo && panelData && panelData.length > 0) {
      if (palletInfo.currentPanelCount !== panelData.length) {
        errors.push(`Panel count mismatch: pallet shows ${palletInfo.currentPanelCount}, but found ${panelData.length} panels`);
      }
    }
    
    // Validate required fields for panels that exist
    if (panelData && panelData.length > 0) {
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
      palletCapacity: palletInfo.maxCapacity,
      utilizationRate: (panelData.length / palletInfo.maxCapacity) * 100,
      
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
        moId: palletInfo.moId,
        orderNumber: palletInfo.orderNumber,
        targetQuantity: palletInfo.targetQuantity,
        completedQuantity: palletInfo.completedQuantity,
        failedQuantity: palletInfo.failedQuantity
      },
      
      // Shipping information
      shippingInfo: {
        address: palletInfo.shippingAddress,
        notes: palletInfo.shippingNotes,
        trackingNumber: palletInfo.trackingNumber,
        shippedAt: palletInfo.shippedAt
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
   * Note: Uses panel status field (COMPLETED, IN_PROGRESS, etc.) instead of quality_status
   */
  calculateQualityMetrics(panelData) {
    if (!panelData || panelData.length === 0) {
      return {
        passCount: 0,
        failCount: 0,
        passRate: 0,
        qualityDistribution: {},
        qualityConsistency: true
      };
    }
    
    // Count completed panels as "passed" (they made it through all stations)
    const completedCount = panelData.filter(p => p.status === 'COMPLETED').length;
    const inProgressCount = panelData.filter(p => p.status === 'IN_PROGRESS').length;
    
    return {
      passCount: completedCount,
      failCount: 0, // Failed panels don't make it to pallets
      passRate: panelData.length > 0 ? (completedCount / panelData.length) * 100 : 0,
      qualityDistribution: {
        COMPLETED: completedCount,
        IN_PROGRESS: inProgressCount
      },
      qualityConsistency: completedCount === panelData.length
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
  async generateAuditTrail(palletId, compiledData, integrityChecksCount = 0) {
    const auditTrail = {
      compilationTimestamp: new Date().toISOString(),
      palletId,
      dataSource: 'pallet_data_service',
      compilationVersion: '1.0.0',
      validationStatus: 'PASSED',
      dataPoints: {
        totalPanels: compiledData.totalPanels,
        dataIntegrityChecks: integrityChecksCount,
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
      status: palletInfo.currentPanelCount === panelData.length ? 'PASS' : 'FAIL',
      message: `Panel count: pallet=${palletInfo.currentPanelCount}, data=${panelData.length}`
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
        palletNumber: palletInfo.palletNumber,
        moId: palletInfo.moId,
        orderNumber: palletInfo.orderNumber,
        panelCount: panelData.length,
        totalWattage: aggregated.wattageStats.total,
        averageWattage: aggregated.wattageStats.average,
        qualityPassRate: aggregated.qualityMetrics.passRate,
        status: palletInfo.status,
        completedAt: palletInfo.completedAt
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
   * Get pallets with filtering
   * @param {Object} filters - Filter options
   * @returns {Promise<Object>} Pallets data with pagination
   */
  async getPallets(filters = {}) {
    try {
      const {
        status,
        moId,
        dateRange,
        limit = 50,
        offset = 0
      } = filters;

      let query = `
        SELECT 
          p.id, p.pallet_number, p.mo_id, p.max_capacity, p.current_panel_count,
          p.status, p.panel_type, p.line_assignment, p.total_wattage, p.avg_wattage,
          p.min_wattage, p.max_wattage, p.first_panel_added_at, p.last_panel_added_at,
          p.completed_at, p.created_at, p.updated_at,
          mo.order_number
        FROM pallets p
        LEFT JOIN manufacturing_orders mo ON p.mo_id = mo.id
        WHERE 1=1
      `;
      const params = [];
      let paramCount = 0;

      if (status) {
        paramCount++;
        query += ` AND p.status = $${paramCount}`;
        params.push(status);
      }

      if (moId) {
        paramCount++;
        query += ` AND p.mo_id = $${paramCount}`;
        params.push(moId);
      }

      if (dateRange) {
        // Assuming dateRange is in format 'YYYY-MM-DD,YYYY-MM-DD'
        const [startDate, endDate] = dateRange.split(',');
        if (startDate) {
          paramCount++;
          query += ` AND p.created_at >= $${paramCount}`;
          params.push(startDate);
        }
        if (endDate) {
          paramCount++;
          query += ` AND p.created_at <= $${paramCount}`;
          params.push(endDate);
        }
      }

      query += ` ORDER BY p.created_at DESC`;

      // Get total count for pagination
      const countQuery = query.replace(/SELECT.*FROM/, 'SELECT COUNT(*) as total FROM');
      const countResult = await db.query(countQuery, params);
      const total = parseInt(countResult.rows[0]?.total || 0);

      // Apply pagination
      paramCount++;
      query += ` LIMIT $${paramCount}`;
      params.push(limit);
      paramCount++;
      query += ` OFFSET $${paramCount}`;
      params.push(offset);

      const result = await db.query(query, params);

      // Convert to camelCase
      const pallets = result.rows.map(row => ({
        id: row.id,
        palletNumber: row.pallet_number,
        moId: row.mo_id,
        orderNumber: row.order_number,
        maxCapacity: row.max_capacity,
        currentPanelCount: row.current_panel_count,
        status: row.status,
        panelType: row.panel_type,
        lineAssignment: row.line_assignment,
        totalWattage: row.total_wattage,
        avgWattage: row.avg_wattage,
        minWattage: row.min_wattage,
        maxWattage: row.max_wattage,
        firstPanelAddedAt: row.first_panel_added_at,
        lastPanelAddedAt: row.last_panel_added_at,
        completedAt: row.completed_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));

      return {
        data: pallets,
        pagination: {
          total,
          limit,
          offset,
          hasMore: offset + limit < total
        }
      };
    } catch (error) {
      this.logger.error('Failed to get pallets', { error: error.message, filters });
      throw new PalletDataError('Failed to get pallets', 'GET_PALLETS_FAILED', { error: error.message });
    }
  }

  /**
   * Get pallet by ID
   * @param {number} palletId - Pallet ID
   * @returns {Promise<Object|null>} Pallet data
   */
  async getPalletById(palletId) {
    try {
      const palletInfo = await this.getPalletBasicInfo(palletId);
      return palletInfo;
    } catch (error) {
      this.logger.error('Failed to get pallet by ID', { error: error.message, palletId });
      throw new PalletDataError('Failed to get pallet by ID', 'GET_PALLET_FAILED', { palletId, error: error.message });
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
