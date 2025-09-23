/**
 * Enhanced Offline Storage Service
 * Provides SQLite-like functionality with IndexedDB for Station 3 offline operations
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { promisify } from 'util';

const writeFile = promisify(fs.writeFile);
const readFile = promisify(fs.readFile);
const mkdir = promisify(fs.mkdir);

class OfflineStorageService {
  constructor() {
    this.db = null;
    this.dbPath = null;
    this.isInitialized = false;
    this.config = {
      dbPath: './offline-storage/solar-panel-offline.db',
      maxRetries: 3,
      retryDelay: 1000,
      vacuumInterval: 24 * 60 * 60 * 1000, // 24 hours
      maxRecordsPerTable: 10000
    };
  }

  /**
   * Initialize the offline storage service
   */
  async initialize() {
    try {
      console.log('🔧 Initializing Offline Storage Service...');
      
      // Ensure directory exists
      const dbDir = path.dirname(this.config.dbPath);
      await mkdir(dbDir, { recursive: true });
      
      // Initialize SQLite database
      this.dbPath = path.resolve(this.config.dbPath);
      this.db = new Database(this.dbPath);
      
      // Enable WAL mode for better concurrency
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = NORMAL');
      this.db.pragma('cache_size = 10000');
      this.db.pragma('temp_store = MEMORY');
      
      // Create tables
      await this.createTables();
      
      // Create indexes for performance
      await this.createIndexes();
      
      // Set up periodic maintenance
      this.setupMaintenance();
      
      this.isInitialized = true;
      console.log('✅ Offline Storage Service initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize Offline Storage Service:', error);
      throw error;
    }
  }

  /**
   * Create database tables matching PostgreSQL schema
   */
  async createTables() {
    const createTablesSQL = `
      -- Panels table
      CREATE TABLE IF NOT EXISTS panels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        barcode TEXT UNIQUE NOT NULL,
        panel_type TEXT NOT NULL,
        wattage DECIMAL(10,2),
        voltage DECIMAL(10,2),
        current DECIMAL(10,2),
        manufacturing_order_id INTEGER,
        line_number INTEGER,
        station_number INTEGER,
        status TEXT DEFAULT 'pending',
        quality_status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        synced_at DATETIME,
        sync_status TEXT DEFAULT 'pending'
      );

      -- Inspections table
      CREATE TABLE IF NOT EXISTS inspections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        panel_id INTEGER NOT NULL,
        station_id INTEGER NOT NULL,
        inspection_type TEXT NOT NULL,
        result TEXT NOT NULL,
        criteria_data TEXT, -- JSON string
        notes TEXT,
        operator_id TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        synced_at DATETIME,
        sync_status TEXT DEFAULT 'pending',
        FOREIGN KEY (panel_id) REFERENCES panels (id)
      );

      -- Manufacturing Orders table
      CREATE TABLE IF NOT EXISTS manufacturing_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_number TEXT UNIQUE NOT NULL,
        panel_type TEXT NOT NULL,
        target_quantity INTEGER NOT NULL,
        completed_quantity INTEGER DEFAULT 0,
        status TEXT DEFAULT 'active',
        due_date DATE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        synced_at DATETIME,
        sync_status TEXT DEFAULT 'pending'
      );

      -- Station 3 specific data
      CREATE TABLE IF NOT EXISTS station3_operations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        panel_id INTEGER NOT NULL,
        operation_type TEXT NOT NULL, -- 'potting_gel', 'soldering', 'capping', 'el_test', 'barcode_check', 'alignment'
        operation_data TEXT, -- JSON string with operation details
        result TEXT NOT NULL,
        operator_id TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        synced_at DATETIME,
        sync_status TEXT DEFAULT 'pending',
        FOREIGN KEY (panel_id) REFERENCES panels (id)
      );

      -- Sync queue for offline operations
      CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        operation_type TEXT NOT NULL, -- 'create', 'update', 'delete'
        table_name TEXT NOT NULL,
        record_id INTEGER,
        record_data TEXT, -- JSON string
        priority TEXT DEFAULT 'medium', -- 'low', 'medium', 'high'
        retry_count INTEGER DEFAULT 0,
        max_retries INTEGER DEFAULT 3,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_retry_at DATETIME,
        error_message TEXT,
        status TEXT DEFAULT 'pending' -- 'pending', 'processing', 'completed', 'failed'
      );

      -- Offline session tracking
      CREATE TABLE IF NOT EXISTS offline_sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT UNIQUE NOT NULL,
        start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
        end_time DATETIME,
        operations_count INTEGER DEFAULT 0,
        sync_operations_count INTEGER DEFAULT 0,
        status TEXT DEFAULT 'active' -- 'active', 'completed', 'failed'
      );
    `;

    this.db.exec(createTablesSQL);
    console.log('✅ Database tables created successfully');
  }

  /**
   * Create indexes for better query performance
   */
  async createIndexes() {
    const createIndexesSQL = `
      -- Panel indexes
      CREATE INDEX IF NOT EXISTS idx_panels_barcode ON panels(barcode);
      CREATE INDEX IF NOT EXISTS idx_panels_status ON panels(status);
      CREATE INDEX IF NOT EXISTS idx_panels_sync_status ON panels(sync_status);
      CREATE INDEX IF NOT EXISTS idx_panels_mo_id ON panels(manufacturing_order_id);
      CREATE INDEX IF NOT EXISTS idx_panels_created_at ON panels(created_at);

      -- Inspection indexes
      CREATE INDEX IF NOT EXISTS idx_inspections_panel_id ON inspections(panel_id);
      CREATE INDEX IF NOT EXISTS idx_inspections_station_id ON inspections(station_id);
      CREATE INDEX IF NOT EXISTS idx_inspections_timestamp ON inspections(timestamp);
      CREATE INDEX IF NOT EXISTS idx_inspections_sync_status ON inspections(sync_status);

      -- Station 3 operation indexes
      CREATE INDEX IF NOT EXISTS idx_station3_panel_id ON station3_operations(panel_id);
      CREATE INDEX IF NOT EXISTS idx_station3_operation_type ON station3_operations(operation_type);
      CREATE INDEX IF NOT EXISTS idx_station3_timestamp ON station3_operations(timestamp);
      CREATE INDEX IF NOT EXISTS idx_station3_sync_status ON station3_operations(sync_status);

      -- Sync queue indexes
      CREATE INDEX IF NOT EXISTS idx_sync_queue_priority ON sync_queue(priority);
      CREATE INDEX IF NOT EXISTS idx_sync_queue_status ON sync_queue(status);
      CREATE INDEX IF NOT EXISTS idx_sync_queue_created_at ON sync_queue(created_at);
      CREATE INDEX IF NOT EXISTS idx_sync_queue_table_name ON sync_queue(table_name);

      -- Manufacturing order indexes
      CREATE INDEX IF NOT EXISTS idx_mo_order_number ON manufacturing_orders(order_number);
      CREATE INDEX IF NOT EXISTS idx_mo_status ON manufacturing_orders(status);
      CREATE INDEX IF NOT EXISTS idx_mo_sync_status ON manufacturing_orders(sync_status);
    `;

    this.db.exec(createIndexesSQL);
    console.log('✅ Database indexes created successfully');
  }

  /**
   * Set up periodic maintenance tasks
   */
  setupMaintenance() {
    // Vacuum database every 24 hours
    setInterval(async () => {
      try {
        await this.vacuumDatabase();
      } catch (error) {
        console.error('❌ Database vacuum failed:', error);
      }
    }, this.config.vacuumInterval);

    // Clean up old sync queue items
    setInterval(async () => {
      try {
        await this.cleanupOldSyncItems();
      } catch (error) {
        console.error('❌ Sync queue cleanup failed:', error);
      }
    }, 6 * 60 * 60 * 1000); // Every 6 hours
  }

  /**
   * Store panel data offline
   */
  async storePanel(panelData) {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO panels (
        barcode, panel_type, wattage, voltage, current,
        manufacturing_order_id, line_number, station_number,
        status, quality_status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);

    const result = stmt.run(
      panelData.barcode,
      panelData.panel_type,
      panelData.wattage,
      panelData.voltage,
      panelData.current,
      panelData.manufacturing_order_id,
      panelData.line_number,
      panelData.station_number,
      panelData.status || 'pending',
      panelData.quality_status || 'pending'
    );

    // Queue for sync
    await this.queueForSync('create', 'panels', result.lastInsertRowid, panelData);

    return result.lastInsertRowid;
  }

  /**
   * Store Station 3 operation data
   */
  async storeStation3Operation(operationData) {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stmt = this.db.prepare(`
      INSERT INTO station3_operations (
        panel_id, operation_type, operation_data, result, operator_id
      ) VALUES (?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      operationData.panel_id,
      operationData.operation_type,
      JSON.stringify(operationData.operation_data),
      operationData.result,
      operationData.operator_id
    );

    // Queue for sync
    await this.queueForSync('create', 'station3_operations', result.lastInsertRowid, operationData);

    return result.lastInsertRowid;
  }

  /**
   * Store inspection data offline
   */
  async storeInspection(inspectionData) {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stmt = this.db.prepare(`
      INSERT INTO inspections (
        panel_id, station_id, inspection_type, result, criteria_data, notes, operator_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      inspectionData.panel_id,
      inspectionData.station_id,
      inspectionData.inspection_type,
      inspectionData.result,
      JSON.stringify(inspectionData.criteria_data),
      inspectionData.notes,
      inspectionData.operator_id
    );

    // Queue for sync
    await this.queueForSync('create', 'inspections', result.lastInsertRowid, inspectionData);

    return result.lastInsertRowid;
  }

  /**
   * Get panels pending sync
   */
  async getPendingSyncPanels() {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stmt = this.db.prepare(`
      SELECT * FROM panels WHERE sync_status = 'pending' ORDER BY created_at ASC
    `);

    return stmt.all();
  }

  /**
   * Get Station 3 operations pending sync
   */
  async getPendingSyncStation3Operations() {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stmt = this.db.prepare(`
      SELECT * FROM station3_operations WHERE sync_status = 'pending' ORDER BY created_at ASC
    `);

    return stmt.all();
  }

  /**
   * Queue operation for sync
   */
  async queueForSync(operationType, tableName, recordId, recordData, priority = 'medium') {
    const stmt = this.db.prepare(`
      INSERT INTO sync_queue (
        operation_type, table_name, record_id, record_data, priority
      ) VALUES (?, ?, ?, ?, ?)
    `);

    stmt.run(operationType, tableName, recordId, JSON.stringify(recordData), priority);
  }

  /**
   * Get sync queue items by priority
   */
  async getSyncQueue(priority = null, status = 'pending') {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    let sql = 'SELECT * FROM sync_queue WHERE status = ?';
    const params = [status];

    if (priority) {
      sql += ' AND priority = ?';
      params.push(priority);
    }

    sql += ' ORDER BY priority DESC, created_at ASC';

    const stmt = this.db.prepare(sql);
    return stmt.all(...params);
  }

  /**
   * Mark record as synced
   */
  async markAsSynced(tableName, recordId) {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stmt = this.db.prepare(`
      UPDATE ${tableName} 
      SET sync_status = 'synced', synced_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);

    stmt.run(recordId);
  }

  /**
   * Mark sync queue item as completed
   */
  async markSyncCompleted(syncQueueId) {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stmt = this.db.prepare(`
      UPDATE sync_queue SET status = 'completed' WHERE id = ?
    `);

    stmt.run(syncQueueId);
  }

  /**
   * Mark sync queue item as failed
   */
  async markSyncFailed(syncQueueId, errorMessage) {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stmt = this.db.prepare(`
      UPDATE sync_queue 
      SET status = 'failed', error_message = ?, last_retry_at = CURRENT_TIMESTAMP, retry_count = retry_count + 1
      WHERE id = ?
    `);

    stmt.run(errorMessage, syncQueueId);
  }

  /**
   * Get database statistics
   */
  async getStatistics() {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const stats = {
      panels: this.db.prepare('SELECT COUNT(*) as count FROM panels').get().count,
      inspections: this.db.prepare('SELECT COUNT(*) as count FROM inspections').get().count,
      station3Operations: this.db.prepare('SELECT COUNT(*) as count FROM station3_operations').get().count,
      syncQueue: this.db.prepare('SELECT COUNT(*) as count FROM sync_queue WHERE status = "pending"').get().count,
      pendingSync: this.db.prepare('SELECT COUNT(*) as count FROM panels WHERE sync_status = "pending"').get().count
    };

    return stats;
  }

  /**
   * Export offline data
   */
  async exportData(format = 'json') {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    const data = {
      panels: this.db.prepare('SELECT * FROM panels').all(),
      inspections: this.db.prepare('SELECT * FROM inspections').all(),
      station3Operations: this.db.prepare('SELECT * FROM station3_operations').all(),
      manufacturingOrders: this.db.prepare('SELECT * FROM manufacturing_orders').all(),
      exportedAt: new Date().toISOString()
    };

    if (format === 'csv') {
      return this.convertToCSV(data);
    }

    return data;
  }

  /**
   * Vacuum database to reclaim space
   */
  async vacuumDatabase() {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    this.db.exec('VACUUM');
    console.log('✅ Database vacuum completed');
  }

  /**
   * Clean up old sync queue items
   */
  async cleanupOldSyncItems() {
    if (!this.isInitialized) {
      throw new Error('Offline storage service not initialized');
    }

    // Remove completed sync items older than 7 days
    const stmt = this.db.prepare(`
      DELETE FROM sync_queue 
      WHERE status = 'completed' 
      AND created_at < datetime('now', '-7 days')
    `);

    const result = stmt.run();
    console.log(`🧹 Cleaned up ${result.changes} old sync queue items`);
  }

  /**
   * Convert data to CSV format
   */
  convertToCSV(data) {
    // Implementation for CSV conversion
    // This would convert the JSON data to CSV format
    return data;
  }

  /**
   * Close database connection
   */
  async close() {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.isInitialized = false;
      console.log('✅ Offline storage service closed');
    }
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      if (!this.isInitialized) {
        return { healthy: false, error: 'Service not initialized' };
      }

      // Test database connection
      this.db.prepare('SELECT 1').get();

      // Get statistics
      const stats = await this.getStatistics();

      return {
        healthy: true,
        statistics: stats,
        databasePath: this.dbPath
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
const offlineStorageService = new OfflineStorageService();

export default offlineStorageService;
