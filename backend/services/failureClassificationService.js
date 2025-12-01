/**
 * Failure Classification Service
 * Handles failure reason classification, categorization, and mapping
 * from inspection criteria to structured failure codes for rework routing
 */

import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('FailureClassificationService');

/**
 * Custom error class for failure classification operations
 */
export class FailureClassificationError extends Error {
  constructor(message, code, details = null) {
    super(message);
    this.name = 'FailureClassificationError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

/**
 * Failure severity levels
 */
export const FAILURE_SEVERITY = {
  CRITICAL: 'CRITICAL',   // Production-blocking, safety issues
  MAJOR: 'MAJOR',         // Significant quality issues
  MINOR: 'MINOR'          // Cosmetic or minor issues
};

/**
 * Failure categories
 */
export const FAILURE_CATEGORY = {
  COSMETIC: 'COSMETIC',       // Surface defects, scratches, discoloration
  FUNCTIONAL: 'FUNCTIONAL',   // Performance issues, output below spec
  ELECTRICAL: 'ELECTRICAL',   // Connection issues, voltage problems
  STRUCTURAL: 'STRUCTURAL'    // Frame damage, broken cells, delamination
};

/**
 * Failure Classification Service Class
 * Provides intelligent mapping from inspection criteria to failure codes
 */
export class FailureClassificationService {
  constructor() {
    this.db = databaseManager;
    this.failureReasonsCache = null;
    this.cacheTimestamp = null;
    this.cacheExpiryMs = 5 * 60 * 1000; // 5 minutes
  }

  /**
   * Safe database query wrapper with null check
   * @private
   */
  async _safeQuery(query, params = []) {
    if (!this.db || !this.db.isConnected) {
      logger.warn('Database not connected - query skipped', { query: query.substring(0, 50) });
      throw new FailureClassificationError(
        'Database connection not available',
        'DB_NOT_CONNECTED'
      );
    }
    return await this.db.query(query, params);
  }

  /**
   * Initialize the service by loading failure reasons into cache
   * @returns {Promise<void>}
   */
  async initialize() {
    logger.info('Initializing Failure Classification Service...');
    try {
      // Pre-load failure reasons into cache
      await this.getFailureReasons();
      logger.info('Failure Classification Service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Failure Classification Service', error);
      throw new FailureClassificationError(
        'Service initialization failed',
        'INIT_FAILED',
        { originalError: error.message }
      );
    }
  }

  /**
   * Classify a failure based on inspection data
   * @param {Object} inspectionData - Inspection criteria results and context
   * @returns {Object} {code, category, severity, estimatedTime, requiresSpecialist}
   */
  async classifyFailure(inspectionData) {
    try {
      logger.info('Classifying failure', { 
        stationId: inspectionData.stationId,
        hasFailedCriteria: !!inspectionData.failedCriteria
      });

      // Extract failure information from inspection data
      const {
        stationId,
        criteriaResults = {},
        failedCriteria = [],
        measurements = {},
        notes = '',
        overallResult = false
      } = inspectionData;

      // If no specific failures, return general failure
      if (!failedCriteria || failedCriteria.length === 0) {
        const generalFailure = await this.getGeneralFailureForStation(stationId);
        if (!generalFailure) {
          throw new FailureClassificationError(
            `No general failure code found for station ${stationId} and no failed criteria provided`,
            'NO_FAILURE_CODE',
            { stationId }
          );
        }
        // Transform database row format to expected return format
        return {
          code: generalFailure.code,
          category: generalFailure.category,
          severity: generalFailure.severity,
          description: generalFailure.description,
          estimatedTime: generalFailure.typical_rework_time_minutes,
          requiresSpecialist: generalFailure.requires_specialist,
          specialistCertification: generalFailure.specialist_certification_required,
          restartFromStation1: generalFailure.restart_from_station_1,
          canSkipToNext: generalFailure.can_skip_to_next_station
        };
      }

      // Analyze failed criteria to determine failure type
      const failureAnalysis = this.analyzeFailedCriteria(
        stationId,
        failedCriteria,
        criteriaResults,
        measurements,
        notes
      );

      // Map to specific failure code
      const failureCode = await this.mapToFailureCode(failureAnalysis);

      // Get full failure details from database
      let failureDetails = await this.getFailureReasonByCode(failureCode);

      if (!failureDetails) {
        logger.warn('Failure code not found, using general fallback', { failureCode, stationId });
        failureDetails = await this.getGeneralFailureForStation(stationId);
      }

      if (!failureDetails) {
        throw new FailureClassificationError(
          `Failure code not found: ${failureCode}`,
          'FAILURE_CODE_NOT_FOUND',
          { code: failureCode }
        );
      }

      const severityRanking = {
        [FAILURE_SEVERITY.MINOR]: 1,
        [FAILURE_SEVERITY.MAJOR]: 2,
        [FAILURE_SEVERITY.CRITICAL]: 3
      };

      const computedSeverity = failureAnalysis.severity;
      const baselineSeverity = failureDetails.severity;
      const resolvedSeverity = severityRanking[computedSeverity] > severityRanking[baselineSeverity]
        ? computedSeverity
        : baselineSeverity;

      logger.info('Failure classified successfully', {
        code: failureCode,
        category: failureDetails.category,
        severity: resolvedSeverity
      });

      return {
        code: failureDetails.code,
        category: failureDetails.category,
        severity: resolvedSeverity,
        description: failureDetails.description,
        estimatedTime: failureDetails.typical_rework_time_minutes,
        requiresSpecialist: failureDetails.requires_specialist,
        specialistCertification: failureDetails.specialist_certification_required,
        restartFromStation1: failureDetails.restart_from_station_1,
        canSkipToNext: failureDetails.can_skip_to_next_station
      };

    } catch (error) {
      logger.error('Failure classification failed', { error: error.message });
      
      if (error instanceof FailureClassificationError) {
        throw error;
      }
      
      throw new FailureClassificationError(
        'Failed to classify failure',
        'CLASSIFICATION_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Analyze failed criteria to determine failure characteristics
   * @private
   */
  analyzeFailedCriteria(stationId, failedCriteria, criteriaResults, measurements, notes) {
    const analysis = {
      stationId,
      failureType: null,
      severity: FAILURE_SEVERITY.MINOR,
      indicators: []
    };

    // Station-specific failure analysis
    switch (stationId) {
      case 1: // Station 1 - Visual Inspection
        analysis.failureType = this.analyzeStation1Failures(failedCriteria, notes);
        break;
      
      case 2: // Station 2 - Assembly
        analysis.failureType = this.analyzeStation2Failures(failedCriteria, notes);
        break;
      
      case 3: // Station 3 - Junction Box
        analysis.failureType = this.analyzeStation3Failures(failedCriteria, notes);
        break;
      
      case 4: // Station 4 - Performance Testing
        analysis.failureType = this.analyzeStation4Failures(
          failedCriteria, 
          measurements, 
          notes
        );
        break;
      
      default:
        analysis.failureType = 'GENERAL_FAILURE';
    }

    // Determine severity based on failure type and failed criteria count
    analysis.severity = this.determineSeverity(
      analysis.failureType,
      failedCriteria.length,
      measurements
    );

    // Extract indicators for detailed analysis
    analysis.indicators = failedCriteria.map(criterion => ({
      id: criterion.id || criterion,
      result: criteriaResults[criterion.id || criterion]
    }));

    return analysis;
  }

  /**
   * Analyze Station 1 (Visual Inspection) failures
   * @private
   */
  analyzeStation1Failures(failedCriteria, notes) {
    const notesLower = (notes || '').toLowerCase();
    
    // Check for cosmetic issues
    if (failedCriteria.some(c => 
      ['scratch', 'mark', 'surface', 'visual', 'appearance'].some(keyword => 
        (c.id || c).toLowerCase().includes(keyword)
      )
    )) {
      if (notesLower.includes('scratch')) return 'COSMETIC_SCRATCH';
      if (notesLower.includes('discolor') || notesLower.includes('stain')) {
        return 'COSMETIC_DISCOLOR';
      }
      return 'COSMETIC_SCRATCH'; // Default cosmetic
    }

    // Check for structural issues
    if (failedCriteria.some(c =>
      ['frame', 'cell', 'crack', 'damage'].some(keyword =>
        (c.id || c).toLowerCase().includes(keyword)
      )
    )) {
      if (notesLower.includes('crack')) return 'STRUCT_CELL_CRACK';
      if (notesLower.includes('frame')) return 'STRUCT_FRAME_DAMAGE';
      if (notesLower.includes('delamination') || notesLower.includes('delaminate')) {
        return 'STRUCT_DELAMINATION';
      }
      return 'STRUCT_FRAME_DAMAGE'; // Default structural
    }

    return 'COSMETIC_SCRATCH'; // Default to minor cosmetic
  }

  /**
   * Analyze Station 2 (Assembly) failures
   * @private
   */
  analyzeStation2Failures(failedCriteria, notes) {
    const notesLower = (notes || '').toLowerCase();
    
    // Check for structural assembly issues
    if (failedCriteria.some(c =>
      ['frame', 'assembly', 'alignment'].some(keyword =>
        (c.id || c).toLowerCase().includes(keyword)
      )
    )) {
      return 'STRUCT_FRAME_DAMAGE';
    }

    // Check for backsheet issues
    if (failedCriteria.some(c =>
      ['backsheet', 'back_sheet'].some(keyword =>
        (c.id || c).toLowerCase().includes(keyword)
      )
    )) {
      return 'STRUCT_BACKSHEET_ISSUE';
    }

    return 'STRUCT_FRAME_DAMAGE'; // Default structural for assembly
  }

  /**
   * Analyze Station 3 (Junction Box) failures
   * @private
   */
  analyzeStation3Failures(failedCriteria, notes) {
    const notesLower = (notes || '').toLowerCase();
    
    // Check for electrical connection issues
    if (failedCriteria.some(c =>
      ['connection', 'wire', 'solder'].some(keyword =>
        (c.id || c).toLowerCase().includes(keyword)
      )
    )) {
      if (notesLower.includes('poor') || notesLower.includes('loose')) {
        return 'ELEC_POOR_CONNECTION';
      }
      return 'ELEC_POOR_CONNECTION';
    }

    // Check for junction box specific issues
    if (failedCriteria.some(c =>
      ['jbox', 'junction', 'box'].some(keyword =>
        (c.id || c).toLowerCase().includes(keyword)
      )
    )) {
      return 'ELEC_JBOX_FAULT';
    }

    return 'ELEC_JBOX_FAULT'; // Default electrical for junction box
  }

  /**
   * Analyze Station 4 (Performance Testing) failures
   * @private
   */
  analyzeStation4Failures(failedCriteria, measurements, notes) {
    const notesLower = (notes || '').toLowerCase();
    
    // Check for high pot test failures
    if (failedCriteria.some(c =>
      ['highpot', 'high_pot', 'hipot'].some(keyword =>
        (c.id || c).toLowerCase().includes(keyword)
      )
    )) {
      return 'ELEC_HIGHPOT_FAIL';
    }

    // Check for short circuit
    if (notesLower.includes('short') || notesLower.includes('circuit')) {
      return 'ELEC_SHORT_CIRCUIT';
    }

    // Check power output issues
    const powerOutput = measurements?.wattage_pmax || measurements?.power || 0;
    
    if (powerOutput === 0) {
      return 'FUNC_NO_OUTPUT';
    }

    // Check if output is below specification
    if (failedCriteria.some(c =>
      ['power', 'output', 'wattage', 'performance'].some(keyword =>
        (c.id || c).toLowerCase().includes(keyword)
      )
    )) {
      if (notesLower.includes('inconsistent') || notesLower.includes('fluctuat')) {
        return 'FUNC_INCONSISTENT';
      }
      return 'FUNC_LOW_OUTPUT';
    }

    return 'FUNC_LOW_OUTPUT'; // Default functional for performance issues
  }

  /**
   * Determine failure severity based on type and context
   * @private
   */
  determineSeverity(failureType, failedCount, measurements) {
    // Critical failures
    const criticalFailures = [
      'FUNC_NO_OUTPUT',
      'ELEC_SHORT_CIRCUIT',
      'ELEC_HIGHPOT_FAIL',
      'STRUCT_FRAME_DAMAGE',
      'STRUCT_CELL_CRACK',
      'STRUCT_DELAMINATION'
    ];

    if (criticalFailures.includes(failureType)) {
      return FAILURE_SEVERITY.CRITICAL;
    }

    // Major failures
    const majorFailures = [
      'FUNC_LOW_OUTPUT',
      'FUNC_INCONSISTENT',
      'ELEC_POOR_CONNECTION',
      'ELEC_JBOX_FAULT',
      'STRUCT_BACKSHEET_ISSUE'
    ];

    if (majorFailures.includes(failureType)) {
      return FAILURE_SEVERITY.MAJOR;
    }

    // Multiple minor failures can escalate to major
    if (failedCount >= 3) {
      return FAILURE_SEVERITY.MAJOR;
    }

    return FAILURE_SEVERITY.MINOR;
  }

  /**
   * Map failure analysis to specific failure code
   * @private
   */
  async mapToFailureCode(analysis) {
    // Direct mapping from failure type
    return analysis.failureType;
  }

  /**
   * Get general failure code for a station (fallback)
   * @private
   */
  async getGeneralFailureForStation(stationId) {
    const defaultCodes = {
      1: 'COSMETIC_SCRATCH',
      2: 'STRUCT_FRAME_DAMAGE',
      3: 'ELEC_JBOX_FAULT',
      4: 'FUNC_LOW_OUTPUT'
    };

    const code = defaultCodes[stationId] || 'COSMETIC_SCRATCH';
    return await this.getFailureReasonByCode(code);
  }

  /**
   * Get all failure reasons from database
   * @returns {Array} Array of failure reason objects
   */
  async getFailureReasons() {
    try {
      // Check cache
      if (this.isCacheValid()) {
        logger.debug('Returning cached failure reasons');
        return this.failureReasonsCache;
      }

      logger.debug('Fetching failure reasons from database');

      const query = `
        SELECT 
          code,
          category,
          severity,
          description,
          root_cause_category,
          typical_rework_time_minutes,
          requires_specialist,
          specialist_certification_required,
          restart_from_station_1,
          can_skip_to_next_station,
          common_parts_needed,
          estimated_parts_cost,
          occurrence_count,
          is_active,
          resolution_instructions,
          prevention_notes
        FROM failure_reasons
        WHERE is_active = TRUE
        ORDER BY category, severity DESC, code
      `;

      const result = await this._safeQuery(query);

      // Update cache
      this.failureReasonsCache = result.rows;
      this.cacheTimestamp = Date.now();

      logger.info('Fetched failure reasons', { count: result.rows.length });

      return result.rows;

    } catch (error) {
      logger.error('Failed to get failure reasons', { error: error.message });
      throw new FailureClassificationError(
        'Failed to retrieve failure reasons',
        'DATABASE_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Get failure reasons filtered by category
   * @param {string} category - Failure category (COSMETIC, FUNCTIONAL, ELECTRICAL, STRUCTURAL)
   * @returns {Array} Filtered failure reasons
   */
  async getFailuresByCategory(category) {
    try {
      // Validate category
      if (!Object.values(FAILURE_CATEGORY).includes(category)) {
        throw new FailureClassificationError(
          `Invalid failure category: ${category}`,
          'INVALID_CATEGORY',
          { category, validCategories: Object.keys(FAILURE_CATEGORY) }
        );
      }

      logger.debug('Fetching failures by category', { category });

      const query = `
        SELECT 
          code,
          category,
          severity,
          description,
          typical_rework_time_minutes,
          requires_specialist,
          occurrence_count
        FROM failure_reasons
        WHERE category = $1 AND is_active = TRUE
        ORDER BY severity DESC, code
      `;

      const result = await this._safeQuery(query, [category]);

      logger.info('Fetched failures by category', { 
        category, 
        count: result.rows.length 
      });

      return result.rows;

    } catch (error) {
      if (error instanceof FailureClassificationError) {
        throw error;
      }

      logger.error('Failed to get failures by category', { 
        category,
        error: error.message 
      });

      throw new FailureClassificationError(
        'Failed to retrieve failures by category',
        'DATABASE_ERROR',
        { category, originalError: error.message }
      );
    }
  }

  /**
   * Get a specific failure reason by code
   * @param {string} code - Failure reason code
   * @returns {Object|null} Failure reason details or null
   */
  async getFailureReasonByCode(code) {
    try {
      logger.debug('Fetching failure reason by code', { code });

      const query = `
        SELECT 
          code,
          category,
          severity,
          description,
          root_cause_category,
          typical_rework_time_minutes,
          requires_specialist,
          specialist_certification_required,
          restart_from_station_1,
          can_skip_to_next_station,
          common_parts_needed,
          estimated_parts_cost,
          occurrence_count,
          resolution_instructions,
          prevention_notes
        FROM failure_reasons
        WHERE code = $1 AND is_active = TRUE
      `;

      const result = await this._safeQuery(query, [code]);

      if (result.rows.length === 0) {
        logger.warn('Failure reason not found', { code });
        return null;
      }

      return result.rows[0];

    } catch (error) {
      logger.error('Failed to get failure reason by code', { 
        code,
        error: error.message 
      });

      throw new FailureClassificationError(
        'Failed to retrieve failure reason',
        'DATABASE_ERROR',
        { code, originalError: error.message }
      );
    }
  }

  /**
   * Update a failure reason (admin function)
   * @param {string} code - Failure reason code
   * @param {Object} updates - Fields to update
   * @returns {Object} Updated failure reason
   */
  async updateFailureReason(code, updates) {
    try {
      logger.info('Updating failure reason', { code, updates });

      // Build update query dynamically
      const allowedFields = [
        'description',
        'typical_rework_time_minutes',
        'requires_specialist',
        'specialist_certification_required',
        'common_parts_needed',
        'estimated_parts_cost',
        'is_active',
        'resolution_instructions',
        'prevention_notes'
      ];

      const updateFields = [];
      const values = [code];
      let paramIndex = 2;

      for (const [field, value] of Object.entries(updates)) {
        if (allowedFields.includes(field)) {
          updateFields.push(`${field} = $${paramIndex}`);
          values.push(value);
          paramIndex++;
        }
      }

      if (updateFields.length === 0) {
        throw new FailureClassificationError(
          'No valid fields to update',
          'INVALID_UPDATE',
          { updates }
        );
      }

      const query = `
        UPDATE failure_reasons
        SET ${updateFields.join(', ')},
            updated_at = CURRENT_TIMESTAMP
        WHERE code = $1
        RETURNING *
      `;

      const result = await this._safeQuery(query, values);

      if (result.rows.length === 0) {
        throw new FailureClassificationError(
          `Failure reason not found: ${code}`,
          'NOT_FOUND',
          { code }
        );
      }

      // Invalidate cache
      this.invalidateCache();

      logger.info('Failure reason updated successfully', { 
        code,
        updatedFields: updateFields.length 
      });

      return result.rows[0];

    } catch (error) {
      if (error instanceof FailureClassificationError) {
        throw error;
      }

      logger.error('Failed to update failure reason', { 
        code,
        error: error.message 
      });

      throw new FailureClassificationError(
        'Failed to update failure reason',
        'DATABASE_ERROR',
        { code, originalError: error.message }
      );
    }
  }

  /**
   * Get failure statistics
   * @returns {Object} Statistics about failures
   */
  async getFailureStatistics() {
    try {
      logger.debug('Fetching failure statistics');

      const query = `
        SELECT 
          category,
          COUNT(*) as count,
          SUM(occurrence_count) as total_occurrences,
          AVG(typical_rework_time_minutes) as avg_rework_time,
          COUNT(CASE WHEN severity = 'CRITICAL' THEN 1 END) as critical_count,
          COUNT(CASE WHEN severity = 'MAJOR' THEN 1 END) as major_count,
          COUNT(CASE WHEN severity = 'MINOR' THEN 1 END) as minor_count
        FROM failure_reasons
        WHERE is_active = TRUE
        GROUP BY category
        ORDER BY category
      `;

      const result = await this._safeQuery(query);

      return result.rows;

    } catch (error) {
      logger.error('Failed to get failure statistics', { error: error.message });
      throw new FailureClassificationError(
        'Failed to retrieve failure statistics',
        'DATABASE_ERROR',
        { originalError: error.message }
      );
    }
  }

  /**
   * Check if cache is valid
   * @private
   */
  isCacheValid() {
    if (!this.failureReasonsCache || !this.cacheTimestamp) {
      return false;
    }

    const age = Date.now() - this.cacheTimestamp;
    return age < this.cacheExpiryMs;
  }

  /**
   * Invalidate the cache
   * @private
   */
  invalidateCache() {
    this.failureReasonsCache = null;
    this.cacheTimestamp = null;
    logger.debug('Failure reasons cache invalidated');
  }
}

// Create and export singleton instance
const failureClassificationService = new FailureClassificationService();

export default failureClassificationService;
export { failureClassificationService };

