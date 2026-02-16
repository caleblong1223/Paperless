/**
 * Offline-First Data Operations Service
 * Provides comprehensive CRUD operations with data validation and error recovery
 */

import offlineStorageService from './offlineStorageService.js';

class OfflineOperationsService {
  constructor() {
    this.isInitialized = false;
    this.retryConfig = {
      maxRetries: 3,
      baseDelay: 1000,
      maxDelay: 10000,
      backoffMultiplier: 2
    };
    this.validationRules = this.initializeValidationRules();
  }

  /**
   * Initialize the offline operations service
   */
  async initialize() {
    try {
      console.log('🔧 Initializing Offline Operations Service...');
      
      // Ensure offline storage service is initialized
      if (!offlineStorageService.isInitialized) {
        await offlineStorageService.initialize();
      }
      
      this.isInitialized = true;
      console.log('✅ Offline Operations Service initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize Offline Operations Service:', error);
      throw error;
    }
  }

  /**
   * Initialize validation rules for different data types
   */
  initializeValidationRules() {
    return {
      panel: {
        barcode: {
          required: true,
          pattern: /^CRS\d{2}[WB][TWB](36|40|60|72|144)(M)?[A-Z0-9]{4,6}$/,
          message: 'Barcode must match CRSYYFBPP##### format'
        },
        panel_type: {
          required: true,
          enum: ['36', '40', '60', '72', '144'],
          message: 'Panel type must be one of: 36, 40, 60, 72, 144'
        },
        wattage: {
          type: 'number',
          min: 0,
          max: 1000,
          message: 'Wattage must be between 0 and 1000'
        },
        voltage: {
          type: 'number',
          min: 0,
          max: 100,
          message: 'Voltage must be between 0 and 100'
        },
        current: {
          type: 'number',
          min: 0,
          max: 20,
          message: 'Current must be between 0 and 20'
        }
      },
      station3Operation: {
        panel_id: {
          required: true,
          type: 'number',
          message: 'Panel ID is required and must be a number'
        },
        operation_type: {
          required: true,
          enum: ['potting_gel', 'soldering', 'capping', 'el_test', 'barcode_check', 'alignment'],
          message: 'Operation type must be one of the valid Station 3 operations'
        },
        result: {
          required: true,
          enum: ['pass', 'fail', 'pending'],
          message: 'Result must be pass, fail, or pending'
        },
        operator_id: {
          required: true,
          type: 'string',
          minLength: 1,
          message: 'Operator ID is required'
        }
      },
      inspection: {
        panel_id: {
          required: true,
          type: 'number',
          message: 'Panel ID is required and must be a number'
        },
        station_id: {
          required: true,
          type: 'number',
          min: 1,
          max: 4,
          message: 'Station ID must be between 1 and 4'
        },
        inspection_type: {
          required: true,
          type: 'string',
          message: 'Inspection type is required'
        },
        result: {
          required: true,
          enum: ['pass', 'fail', 'pending'],
          message: 'Result must be pass, fail, or pending'
        }
      }
    };
  }

  /**
   * Validate data against rules
   */
  validateData(data, dataType) {
    const rules = this.validationRules[dataType];
    if (!rules) {
      throw new Error(`Unknown data type: ${dataType}`);
    }

    const errors = [];

    for (const [field, rule] of Object.entries(rules)) {
      const value = data[field];

      // Check required fields
      if (rule.required && (value === undefined || value === null || value === '')) {
        errors.push(`${field}: ${rule.message}`);
        continue;
      }

      // Skip validation if field is not provided and not required
      if (value === undefined || value === null) {
        continue;
      }

      // Type validation
      if (rule.type && typeof value !== rule.type) {
        errors.push(`${field}: Expected ${rule.type}, got ${typeof value}`);
        continue;
      }

      // Pattern validation
      if (rule.pattern && !rule.pattern.test(value)) {
        errors.push(`${field}: ${rule.message}`);
        continue;
      }

      // Enum validation
      if (rule.enum && !rule.enum.includes(value)) {
        errors.push(`${field}: ${rule.message}`);
        continue;
      }

      // Min/Max validation for numbers
      if (rule.type === 'number') {
        if (rule.min !== undefined && value < rule.min) {
          errors.push(`${field}: ${rule.message}`);
        }
        if (rule.max !== undefined && value > rule.max) {
          errors.push(`${field}: ${rule.message}`);
        }
      }

      // String length validation
      if (rule.type === 'string') {
        if (rule.minLength && value.length < rule.minLength) {
          errors.push(`${field}: Minimum length is ${rule.minLength}`);
        }
        if (rule.maxLength && value.length > rule.maxLength) {
          errors.push(`${field}: Maximum length is ${rule.maxLength}`);
        }
      }
    }

    if (errors.length > 0) {
      throw new Error(`Validation failed: ${errors.join(', ')}`);
    }

    return true;
  }

  /**
   * Execute operation with retry logic
   */
  async executeWithRetry(operation, operationName) {
    let lastError;
    
    for (let attempt = 1; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        console.warn(`⚠️ ${operationName} attempt ${attempt} failed:`, error.message);
        
        if (attempt < this.retryConfig.maxRetries) {
          const delay = Math.min(
            this.retryConfig.baseDelay * Math.pow(this.retryConfig.backoffMultiplier, attempt - 1),
            this.retryConfig.maxDelay
          );
          await this.sleep(delay);
        }
      }
    }
    
    throw new Error(`${operationName} failed after ${this.retryConfig.maxRetries} attempts: ${lastError.message}`);
  }

  /**
   * Sleep utility
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Create panel record offline
   */
  async createPanel(panelData) {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      // Validate data
      this.validateData(panelData, 'panel');

      // Add metadata
      const enrichedData = {
        ...panelData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        sync_status: 'pending'
      };

      // Store in offline database
      const panelId = await offlineStorageService.storePanel(enrichedData);

      console.log(`✅ Panel created offline: ${panelData.barcode} (ID: ${panelId})`);
      return { id: panelId, ...enrichedData };
    }, 'Create Panel');
  }

  /**
   * Update panel record offline
   */
  async updatePanel(panelId, updateData) {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      // Validate update data (partial validation)
      if (updateData.barcode) {
        this.validateData({ barcode: updateData.barcode }, 'panel');
      }

      // Add metadata
      const enrichedData = {
        ...updateData,
        updated_at: new Date().toISOString(),
        sync_status: 'pending'
      };

      // Update in offline database
      await offlineStorageService.storePanel({ id: panelId, ...enrichedData });

      console.log(`✅ Panel updated offline: ID ${panelId}`);
      return { id: panelId, ...enrichedData };
    }, 'Update Panel');
  }

  /**
   * Get panel record offline
   */
  async getPanel(panelId) {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      // This would query the offline database
      // For now, return a placeholder
      return { id: panelId, status: 'offline' };
    }, 'Get Panel');
  }

  /**
   * Delete panel record offline
   */
  async deletePanel(panelId) {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      // Queue for deletion (soft delete)
      await offlineStorageService.queueForSync('delete', 'panels', panelId, { id: panelId }, 'high');

      console.log(`✅ Panel queued for deletion offline: ID ${panelId}`);
      return { id: panelId, status: 'queued_for_deletion' };
    }, 'Delete Panel');
  }

  /**
   * Create Station 3 operation record offline
   */
  async createStation3Operation(operationData) {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      // Validate data
      this.validateData(operationData, 'station3Operation');

      // Add metadata
      const enrichedData = {
        ...operationData,
        timestamp: new Date().toISOString(),
        created_at: new Date().toISOString(),
        sync_status: 'pending'
      };

      // Store in offline database
      const operationId = await offlineStorageService.storeStation3Operation(enrichedData);

      console.log(`✅ Station 3 operation created offline: ${operationData.operation_type} for panel ${operationData.panel_id} (ID: ${operationId})`);
      return { id: operationId, ...enrichedData };
    }, 'Create Station 3 Operation');
  }

  /**
   * Create inspection record offline
   */
  async createInspection(inspectionData) {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      // Validate data
      this.validateData(inspectionData, 'inspection');

      // Add metadata
      const enrichedData = {
        ...inspectionData,
        timestamp: new Date().toISOString(),
        created_at: new Date().toISOString(),
        sync_status: 'pending'
      };

      // Store in offline database
      const inspectionId = await offlineStorageService.storeInspection(enrichedData);

      console.log(`✅ Inspection created offline: ${inspectionData.inspection_type} for panel ${inspectionData.panel_id} (ID: ${inspectionId})`);
      return { id: inspectionId, ...enrichedData };
    }, 'Create Inspection');
  }

  /**
   * Batch create operations for efficiency
   */
  async batchCreate(operations) {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      const results = [];
      
      for (const operation of operations) {
        try {
          let result;
          
          switch (operation.type) {
            case 'panel':
              result = await this.createPanel(operation.data);
              break;
            case 'station3Operation':
              result = await this.createStation3Operation(operation.data);
              break;
            case 'inspection':
              result = await this.createInspection(operation.data);
              break;
            default:
              throw new Error(`Unknown operation type: ${operation.type}`);
          }
          
          results.push({ success: true, result });
        } catch (error) {
          results.push({ success: false, error: error.message, operation });
        }
      }
      
      const successCount = results.filter(r => r.success).length;
      const failureCount = results.length - successCount;
      
      console.log(`✅ Batch operation completed: ${successCount} successful, ${failureCount} failed`);
      return { results, successCount, failureCount };
    }, 'Batch Create');
  }

  /**
   * Get all pending sync operations
   */
  async getPendingSyncOperations() {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      const pendingPanels = await offlineStorageService.getPendingSyncPanels();
      const pendingStation3Ops = await offlineStorageService.getPendingSyncStation3Operations();
      const syncQueue = await offlineStorageService.getSyncQueue();

      return {
        panels: pendingPanels,
        station3Operations: pendingStation3Ops,
        syncQueue: syncQueue,
        totalPending: pendingPanels.length + pendingStation3Ops.length + syncQueue.length
      };
    }, 'Get Pending Sync Operations');
  }

  /**
   * Mark operations as synced
   */
  async markOperationsAsSynced(syncedOperations) {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      let syncedCount = 0;
      
      for (const operation of syncedOperations) {
        await offlineStorageService.markAsSynced(operation.tableName, operation.recordId);
        syncedCount++;
      }
      
      console.log(`✅ Marked ${syncedCount} operations as synced`);
      return { syncedCount };
    }, 'Mark Operations as Synced');
  }

  /**
   * Get offline statistics
   */
  async getOfflineStatistics() {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      const stats = await offlineStorageService.getStatistics();
      
      return {
        ...stats,
        offlineCapability: 'active',
        lastSyncAttempt: new Date().toISOString(),
        syncQueueHealth: stats.syncQueue < 100 ? 'healthy' : 'warning'
      };
    }, 'Get Offline Statistics');
  }

  /**
   * Perform data integrity check
   */
  async performDataIntegrityCheck() {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      const issues = [];
      const stats = await offlineStorageService.getStatistics();
      
      // Check for orphaned records
      if (stats.syncQueue > 1000) {
        issues.push('Sync queue has excessive pending items');
      }
      
      // Check for data consistency
      if (stats.panels > 0 && stats.inspections === 0) {
        issues.push('Panels exist but no inspections found');
      }
      
      const integrityStatus = issues.length === 0 ? 'healthy' : 'issues_detected';
      
      return {
        status: integrityStatus,
        issues: issues,
        statistics: stats,
        checkedAt: new Date().toISOString()
      };
    }, 'Data Integrity Check');
  }

  /**
   * Export offline data for backup
   */
  async exportOfflineData(format = 'json') {
    if (!this.isInitialized) {
      throw new Error('Offline operations service not initialized');
    }

    return await this.executeWithRetry(async () => {
      const data = await offlineStorageService.exportData(format);
      
      console.log(`✅ Offline data exported in ${format} format`);
      return data;
    }, 'Export Offline Data');
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      if (!this.isInitialized) {
        return { healthy: false, error: 'Service not initialized' };
      }

      const stats = await this.getOfflineStatistics();
      const integrity = await this.performDataIntegrityCheck();

      return {
        healthy: true,
        statistics: stats,
        integrity: integrity,
        serviceStatus: 'operational'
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
const offlineOperationsService = new OfflineOperationsService();

export default offlineOperationsService;
