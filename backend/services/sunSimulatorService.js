// Sun Simulator Service
// Handles retrieval of sun simulator test history and data
// Task: Sun Simulator History and Data Management

import { ManufacturingLogger } from '../middleware/logger.js';
import { databaseManager } from '../config/index.js';
import { PANEL_SPECIFICATION_CONFIG } from '../utils/panelSpecificationOverride.js';

const logger = new ManufacturingLogger('SunSimulatorService');

/**
 * Sun Simulator Service Class
 * Handles sun simulator data retrieval and history
 */
export class SunSimulatorService {
  constructor() {
    this.logger = logger;
  }

  /**
   * Get all sun simulator measurements for a panel
   * @param {string} barcode - Panel barcode
   * @returns {Promise<Object>} Sun simulator history with selected measurement
   */
  async getSunSimulatorHistory(barcode) {
    try {
      // Get all measurements for this barcode
      // NOTE: Only use columns that exist in the current schema to avoid query errors
      const query = `
        SELECT 
          id,
          barcode,
          panel_type,
          wattage_pmax,
          vmp,
          imp,
          voc_measured,
          isc_measured,
          test_date,
          within_spec,
          notes,
          created_at,
          tester_name
        FROM sun_simulator_measurements
        WHERE barcode = $1
        ORDER BY test_date DESC
      `;

      const result = await databaseManager.query(query, [barcode.toUpperCase()]);

      if (result.rows.length === 0) {
        return {
          selectedMeasurementId: null,
          measurements: []
        };
      }

      // Get panel type to determine spec range
      const panelQuery = await databaseManager.query(
        'SELECT panel_type FROM panels WHERE barcode = $1 LIMIT 1',
        [barcode.toUpperCase()]
      );

      const panelType = panelQuery.rows[0]?.panel_type;
      const wattageSpec = panelType 
        ? PANEL_SPECIFICATION_CONFIG.WATTAGE_RANGES[panelType]
        : null;

      // Find the selected measurement (in-spec or most recent)
      let selectedMeasurementId = null;
      const measurements = result.rows.map(row => {
        const measurement = {
          id: String(row.id),
          barcode: row.barcode,
          panelType: row.panel_type,
          pm: parseFloat(row.wattage_pmax),
          isc: parseFloat(row.isc_measured || 0),
          voc: parseFloat(row.voc_measured || 0),
          imp: parseFloat(row.imp || 0),
          vmp: parseFloat(row.vmp || 0),
          withinSpec: row.within_spec || false,
          testDate: row.test_date ? new Date(row.test_date).toISOString() : null,
          source: row.tester_name || 'sun_simulator',
          notes: row.notes,
          createdAt: row.created_at ? new Date(row.created_at).toISOString() : null
        };

        // Determine if this is the selected measurement
        if (!selectedMeasurementId) {
          if (wattageSpec) {
            // Prefer in-spec measurements
            if (measurement.withinSpec && 
                measurement.pm >= wattageSpec.min && 
                measurement.pm <= wattageSpec.max) {
              selectedMeasurementId = measurement.id;
            }
          }
          // If no in-spec found yet, use the first (most recent)
          if (!selectedMeasurementId && result.rows.indexOf(row) === 0) {
            selectedMeasurementId = measurement.id;
          }
        }

        return measurement;
      });

      // If we didn't find an in-spec measurement, select the most recent
      if (!selectedMeasurementId && measurements.length > 0) {
        selectedMeasurementId = measurements[0].id;
      }

      return {
        selectedMeasurementId,
        measurements
      };

    } catch (error) {
      this.logger.error('Failed to get sun simulator history', {
        barcode,
        error: error.message
      });

      throw new Error(`Failed to get sun simulator history: ${error.message}`);
    }
  }

  /**
   * Get sun simulator summary (selected measurement only)
   * @param {string} barcode - Panel barcode
   * @returns {Promise<Object|null>} Selected sun simulator measurement or null
   */
  async getSunSimulatorSummary(barcode) {
    try {
      const history = await this.getSunSimulatorHistory(barcode);
      
      if (history.measurements.length === 0) {
        return null;
      }

      const selected = history.measurements.find(m => m.id === history.selectedMeasurementId);
      return selected || history.measurements[0]; // Fallback to most recent

    } catch (error) {
      this.logger.error('Failed to get sun simulator summary', {
        barcode,
        error: error.message
      });
      return null;
    }
  }
}

/**
 * Create sun simulator service instance
 * @returns {SunSimulatorService} Service instance
 */
export function createSunSimulatorService() {
  return new SunSimulatorService();
}

// Export default instance
export default new SunSimulatorService();

