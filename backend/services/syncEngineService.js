/**
 * Advanced Data Synchronization Engine
 * Provides intelligent sync with conflict resolution, incremental sync, and network interruption handling
 */

import offlineStorageService from './offlineStorageService.js';
import offlineOperationsService from './offlineOperationsService.js';

class SyncEngineService {
  constructor() {
    this.isInitialized = false;
    this.isSyncing = false;
    this.syncConfig = {
      batchSize: 50,
      maxRetries: 3,
      retryDelay: 2000,
      conflictResolution: 'timestamp', // 'timestamp', 'server', 'client', 'manual'
      incrementalSync: true,
      compressionEnabled: true,
      encryptionEnabled: false // For sensitive data
    };
    this.syncStats = {
      totalSyncs: 0,
      successfulSyncs: 0,
      failedSyncs: 0,
      conflictsResolved: 0,
      lastSyncTime: null,
      averageSyncTime: 0
    };
    this.networkMonitor = {
      isOnline: true,
      lastOnlineCheck: null,
      connectionQuality: 'good' // 'excellent', 'good', 'poor', 'offline'
    };
  }

  /**
   * Initialize the sync engine service
   */
  async initialize() {
    try {
      console.log('🔧 Initializing Sync Engine Service...');
      
      // Ensure offline services are initialized
      if (!offlineStorageService.isInitialized) {
        await offlineStorageService.initialize();
      }
      
      if (!offlineOperationsService.isInitialized) {
        await offlineOperationsService.initialize();
      }
      
      // Set up network monitoring
      this.setupNetworkMonitoring();
      
      // Set up periodic sync
      this.setupPeriodicSync();
      
      this.isInitialized = true;
      console.log('✅ Sync Engine Service initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize Sync Engine Service:', error);
      throw error;
    }
  }

  /**
   * Set up network monitoring
   */
  setupNetworkMonitoring() {
    // Monitor network connectivity
    setInterval(async () => {
      await this.checkNetworkConnectivity();
    }, 30000); // Check every 30 seconds

    // Listen for online/offline events
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.handleNetworkOnline();
      });
      
      window.addEventListener('offline', () => {
        this.handleNetworkOffline();
      });
    }
  }

  /**
   * Set up periodic sync
   */
  setupPeriodicSync() {
    // Periodic sync every 5 minutes when online
    setInterval(async () => {
      if (this.networkMonitor.isOnline && !this.isSyncing) {
        await this.syncWhenOnline();
      }
    }, 5 * 60 * 1000);
  }

  /**
   * Get base URL for API requests
   * NOTE: Node's global fetch requires an absolute URL (Node 18+ / undici)
   */
  getBaseUrl() {
    return (
      process.env.SYNC_API_URL ||
      process.env.API_BASE_URL ||
      process.env.SYNC_HEALTH_URL ||
      `http://localhost:${process.env.PORT || 3000}`
    );
  }

  /**
   * Check network connectivity
   */
  async checkNetworkConnectivity() {
    try {
      // Simple connectivity check
      // NOTE: Node's global fetch requires an absolute URL (Node 18+ / undici)
      const baseUrl = this.getBaseUrl();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const startTime = Date.now();
      let response;
      try {
        response = await fetch(`${baseUrl}/api/v1/health`, {
          method: 'GET',
          // Internal health checks can hit local HTTP in deployments where TLS is
          // terminated at Nginx and backend enforces HTTPS via x-forwarded-proto.
          headers: {
            'x-forwarded-proto': 'https'
          },
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeoutId);
      }
      const responseTime = Date.now() - startTime;
      
      this.networkMonitor.isOnline = response.ok;
      this.networkMonitor.lastOnlineCheck = new Date();
      
      // Determine connection quality based on response time
      if (responseTime < 500) {
        this.networkMonitor.connectionQuality = 'excellent';
      } else if (responseTime < 2000) {
        this.networkMonitor.connectionQuality = 'good';
      } else {
        this.networkMonitor.connectionQuality = 'poor';
      }
      
    } catch (error) {
      this.networkMonitor.isOnline = false;
      this.networkMonitor.connectionQuality = 'offline';
      console.warn('⚠️ Network connectivity check failed:', error.message);
    }
  }

  /**
   * Handle network online event
   */
  async handleNetworkOnline() {
    console.log('🌐 Network connection restored');
    this.networkMonitor.isOnline = true;
    this.networkMonitor.connectionQuality = 'good';
    
    // Trigger immediate sync
    if (!this.isSyncing) {
      setTimeout(async () => {
        await this.syncWhenOnline();
      }, 1000); // Small delay to ensure stable connection
    }
  }

  /**
   * Handle network offline event
   */
  handleNetworkOffline() {
    console.log('📵 Network connection lost');
    this.networkMonitor.isOnline = false;
    this.networkMonitor.connectionQuality = 'offline';
    
    // Cancel any ongoing sync operations
    if (this.isSyncing) {
      this.cancelSync();
    }
  }

  /**
   * Main sync method - processes queued operations when network is restored
   */
  async syncWhenOnline() {
    if (this.isSyncing) {
      console.log('⚠️ Sync already in progress, skipping...');
      return { status: 'already_syncing' };
    }

    if (!this.networkMonitor.isOnline) {
      console.log('⚠️ Network offline, cannot sync');
      return { status: 'network_offline' };
    }

    this.isSyncing = true;
    const syncStartTime = Date.now();
    
    try {
      console.log('🔄 Starting synchronization...');
      
      // Get all pending sync operations
      const pendingOps = await this.getPendingSyncOperations();
      
      if (pendingOps.totalPending === 0) {
        console.log('✅ No pending operations to sync');
        return { status: 'no_pending_operations' };
      }

      console.log(`📊 Found ${pendingOps.totalPending} pending operations to sync`);
      
      // Process sync in batches
      const syncResults = await this.processSyncBatches(pendingOps);
      
      // Calculate sync statistics
      const syncDuration = Date.now() - syncStartTime;
      this.updateSyncStats(syncResults, syncDuration);
      
      console.log(`✅ Synchronization completed in ${syncDuration}ms`);
      console.log(`📈 Results: ${syncResults.successful} successful, ${syncResults.failed} failed, ${syncResults.conflicts} conflicts resolved`);
      
      return {
        status: 'completed',
        results: syncResults,
        duration: syncDuration,
        timestamp: new Date().toISOString()
      };
      
    } catch (error) {
      console.error('❌ Synchronization failed:', error);
      this.syncStats.failedSyncs++;
      
      return {
        status: 'failed',
        error: error.message,
        timestamp: new Date().toISOString()
      };
      
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Get all pending sync operations
   */
  async getPendingSyncOperations() {
    return await offlineOperationsService.getPendingSyncOperations();
  }

  /**
   * Process sync operations in batches
   */
  async processSyncBatches(pendingOps) {
    const results = {
      successful: 0,
      failed: 0,
      conflicts: 0,
      details: []
    };

    // Process panels
    if (pendingOps.panels.length > 0) {
      const panelResults = await this.syncBatch(pendingOps.panels, 'panels');
      results.successful += panelResults.successful;
      results.failed += panelResults.failed;
      results.conflicts += panelResults.conflicts;
      results.details.push(...panelResults.details);
    }

    // Process Station 3 operations
    if (pendingOps.station3Operations.length > 0) {
      const station3Results = await this.syncBatch(pendingOps.station3Operations, 'station3_operations');
      results.successful += station3Results.successful;
      results.failed += station3Results.failed;
      results.conflicts += station3Results.conflicts;
      results.details.push(...station3Results.details);
    }

    // Process sync queue items
    if (pendingOps.syncQueue.length > 0) {
      const queueResults = await this.syncBatch(pendingOps.syncQueue, 'sync_queue');
      results.successful += queueResults.successful;
      results.failed += queueResults.failed;
      results.conflicts += queueResults.conflicts;
      results.details.push(...queueResults.details);
    }

    return results;
  }

  /**
   * Sync a batch of operations
   */
  async syncBatch(operations, tableName) {
    const results = {
      successful: 0,
      failed: 0,
      conflicts: 0,
      details: []
    };

    // Process in smaller batches to avoid overwhelming the server
    for (let i = 0; i < operations.length; i += this.syncConfig.batchSize) {
      const batch = operations.slice(i, i + this.syncConfig.batchSize);
      
      for (const operation of batch) {
        try {
          const syncResult = await this.syncSingleOperation(operation, tableName);
          
          if (syncResult.status === 'success') {
            results.successful++;
          } else if (syncResult.status === 'conflict') {
            results.conflicts++;
          } else {
            results.failed++;
          }
          
          results.details.push(syncResult);
          
        } catch (error) {
          results.failed++;
          results.details.push({
            id: operation.id,
            status: 'error',
            error: error.message
          });
        }
      }
      
      // Small delay between batches to avoid overwhelming the server
      if (i + this.syncConfig.batchSize < operations.length) {
        await this.sleep(100);
      }
    }

    return results;
  }

  /**
   * Sync a single operation
   */
  async syncSingleOperation(operation, tableName) {
    try {
      // Check for conflicts
      const conflict = await this.checkForConflicts(operation, tableName);
      
      if (conflict.hasConflict) {
        const resolution = await this.resolveConflict(conflict);
        if (resolution.resolved) {
          operation = resolution.resolvedOperation;
        } else {
          return {
            id: operation.id,
            status: 'conflict',
            conflict: conflict,
            resolution: resolution
          };
        }
      }

      // Send to server
      const serverResult = await this.sendToServer(operation, tableName);
      
      if (serverResult.success) {
        // Mark as synced
        await offlineStorageService.markAsSynced(tableName, operation.id);
        
        return {
          id: operation.id,
          status: 'success',
          serverResponse: serverResult
        };
      } else {
        // Mark as failed
        await offlineStorageService.markSyncFailed(operation.id, serverResult.error);
        
        return {
          id: operation.id,
          status: 'failed',
          error: serverResult.error
        };
      }
      
    } catch (error) {
      await offlineStorageService.markSyncFailed(operation.id, error.message);
      throw error;
    }
  }

  /**
   * Check for conflicts with server data
   */
  async checkForConflicts(operation, tableName) {
    try {
      // Fetch current server data
      const serverData = await this.fetchServerData(tableName, operation.id);
      
      if (!serverData) {
        return { hasConflict: false };
      }

      // Compare timestamps
      const localTimestamp = new Date(operation.updated_at || operation.created_at);
      const serverTimestamp = new Date(serverData.updated_at || serverData.created_at);
      
      if (localTimestamp <= serverTimestamp) {
        return {
          hasConflict: true,
          type: 'timestamp',
          localData: operation,
          serverData: serverData,
          conflictReason: 'Server data is newer than local data'
        };
      }

      // Compare data content
      const contentConflict = this.compareDataContent(operation, serverData);
      if (contentConflict) {
        return {
          hasConflict: true,
          type: 'content',
          localData: operation,
          serverData: serverData,
          conflictReason: 'Data content differs between local and server'
        };
      }

      return { hasConflict: false };
      
    } catch (error) {
      console.warn('⚠️ Conflict check failed:', error.message);
      return { hasConflict: false };
    }
  }

  /**
   * Compare data content for conflicts
   */
  compareDataContent(localData, serverData) {
    // Simple content comparison - can be enhanced
    const localJson = JSON.stringify(localData, null, 0);
    const serverJson = JSON.stringify(serverData, null, 0);
    
    return localJson !== serverJson;
  }

  /**
   * Resolve conflicts based on configured strategy
   */
  async resolveConflict(conflict) {
    switch (this.syncConfig.conflictResolution) {
      case 'timestamp':
        // Use server data if it's newer
        if (conflict.serverData.updated_at > conflict.localData.updated_at) {
          return {
            resolved: true,
            resolvedOperation: conflict.serverData,
            strategy: 'server_wins'
          };
        } else {
          return {
            resolved: true,
            resolvedOperation: conflict.localData,
            strategy: 'client_wins'
          };
        }
        
      case 'server':
        return {
          resolved: true,
          resolvedOperation: conflict.serverData,
          strategy: 'server_wins'
        };
        
      case 'client':
        return {
          resolved: true,
          resolvedOperation: conflict.localData,
          strategy: 'client_wins'
        };
        
      case 'manual':
        // For manual resolution, we would typically show a UI
        // For now, default to server wins
        return {
          resolved: false,
          strategy: 'manual_resolution_required'
        };
        
      default:
        return {
          resolved: false,
          strategy: 'unknown_resolution_strategy'
        };
    }
  }

  /**
   * Send operation to server
   */
  async sendToServer(operation, tableName) {
    try {
      let endpoint;
      let method;
      
      // Determine endpoint and method based on table and operation
      switch (tableName) {
        case 'panels':
          endpoint = operation.barcode ? `/api/v1/panels/${operation.barcode}` : '/api/v1/panels';
          method = operation.id ? 'PATCH' : 'POST';
          break;
        case 'station3_operations':
          endpoint = '/api/v1/stations/3/operations';
          method = 'POST';
          break;
        case 'inspections':
          endpoint = '/api/v1/inspections';
          method = 'POST';
          break;
        default:
          throw new Error(`Unknown table: ${tableName}`);
      }

      // NOTE: Node's global fetch requires an absolute URL
      const baseUrl = this.getBaseUrl();
      const absoluteUrl = `${baseUrl}${endpoint}`;

      const response = await fetch(absoluteUrl, {
        method: method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.getAuthToken()}`
        },
        body: JSON.stringify(operation)
      });

      if (response.ok) {
        const result = await response.json();
        return { success: true, data: result };
      } else {
        const error = await response.text();
        return { success: false, error: error };
      }
      
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Fetch server data for conflict checking
   */
  async fetchServerData(tableName, recordId) {
    try {
      let endpoint;
      
      switch (tableName) {
        case 'panels':
          // recordId could be panel ID or barcode, try to determine which
          // If it looks like a barcode (CRS format), use it directly
          // Otherwise assume it's a panel ID and we need to fetch the barcode
          if (recordId && recordId.match(/^CRS\d{2}[WB][TWB](36|40|60|72|144)(M)?[A-Z0-9]{4,6}$/)) {
            endpoint = `/api/v1/panels/${recordId}`;
          } else {
            // For panel IDs, we need to get the barcode first
            // This is a limitation - we'll use a different approach
            endpoint = `/api/v1/panels/${recordId}`;
          }
          break;
        case 'station3_operations':
          endpoint = `/api/v1/stations/3/operations/${recordId}`;
          break;
        case 'inspections':
          endpoint = `/api/v1/inspections/${recordId}`;
          break;
        default:
          return null;
      }

      // NOTE: Node's global fetch requires an absolute URL
      const baseUrl = this.getBaseUrl();
      const absoluteUrl = `${baseUrl}${endpoint}`;

      const response = await fetch(absoluteUrl, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.getAuthToken()}`
        }
      });

      if (response.ok) {
        const result = await response.json();
        return result.data;
      } else {
        return null;
      }
      
    } catch (error) {
      console.warn('⚠️ Failed to fetch server data:', error.message);
      return null;
    }
  }

  /**
   * Get authentication token
   */
  getAuthToken() {
    // This would typically get the token from storage or context
    return 'dummy-token'; // Placeholder
  }

  /**
   * Update sync statistics
   */
  updateSyncStats(results, duration) {
    this.syncStats.totalSyncs++;
    this.syncStats.successfulSyncs += results.successful;
    this.syncStats.failedSyncs += results.failed;
    this.syncStats.conflictsResolved += results.conflicts;
    this.syncStats.lastSyncTime = new Date();
    
    // Update average sync time
    const totalTime = this.syncStats.averageSyncTime * (this.syncStats.totalSyncs - 1) + duration;
    this.syncStats.averageSyncTime = totalTime / this.syncStats.totalSyncs;
  }

  /**
   * Cancel ongoing sync operation
   */
  cancelSync() {
    if (this.isSyncing) {
      console.log('🛑 Canceling sync operation...');
      this.isSyncing = false;
    }
  }

  /**
   * Get sync status and statistics
   */
  getSyncStatus() {
    return {
      isInitialized: this.isInitialized,
      isSyncing: this.isSyncing,
      networkMonitor: this.networkMonitor,
      syncStats: this.syncStats,
      config: this.syncConfig
    };
  }

  /**
   * Get pending sync count
   */
  async getPendingSyncCount() {
    if (!this.isInitialized) {
      return 0;
    }
    
    const pendingOps = await this.getPendingSyncOperations();
    return pendingOps.totalPending;
  }

  /**
   * Force sync (manual trigger)
   */
  async forceSync() {
    if (this.isSyncing) {
      throw new Error('Sync already in progress');
    }
    
    return await this.syncWhenOnline();
  }

  /**
   * Sleep utility
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const status = this.getSyncStatus();
      const pendingCount = await this.getPendingSyncCount();
      
      return {
        healthy: true,
        status: status,
        pendingOperations: pendingCount,
        networkStatus: this.networkMonitor,
        lastSync: this.syncStats.lastSyncTime
      };
    } catch (error) {
      return {
        healthy: false,
        error: error.message
      };
    }
  }
}

// Create singleton instance
const syncEngineService = new SyncEngineService();

export default syncEngineService;
