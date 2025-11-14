import crypto from 'crypto';
import path from 'path';
import fs from 'fs/promises';

import { databaseManager } from '../config/index.js';
import { ManufacturingLogger } from '../middleware/logger.js';
import { encryptField } from '../utils/encryption.js';

const DEFAULT_RETENTION_YEARS = parseInt(process.env.AUDIT_RETENTION_YEARS || '7', 10);
const ARCHIVE_ROOT = path.join(process.cwd(), 'backend/archives/security');
const BATCH_SIZE = parseInt(process.env.AUDIT_RETENTION_BATCH || '1000', 10);

const TABLE_CONFIG = {
  audit_logs: {
    type: 'audit_logs',
    timestampColumn: 'created_at'
  },
  security_events: {
    type: 'security_events',
    timestampColumn: 'event_timestamp'
  }
};

class AuditRetentionService {
  constructor() {
    this.logger = new ManufacturingLogger('AuditRetentionService');
    this.retentionYears = DEFAULT_RETENTION_YEARS;
    this.initialized = false;
  }

  async ensureInitialized() {
    if (this.initialized) return;

    try {
      await fs.mkdir(ARCHIVE_ROOT, { recursive: true });
      this.initialized = true;
    } catch (error) {
      this.logger.error('Failed to initialize archive directory', {
        directory: ARCHIVE_ROOT,
        error: error.message
      });
    }
  }

  isDatabaseReady() {
    return Boolean(databaseManager?.pool && databaseManager?.isConnected);
  }

  getCutoffDate() {
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - this.retentionYears);
    return cutoff;
  }

  async fetchBatch(tableName, timestampColumn, cutoffDate, offset = 0) {
    return databaseManager.query(
      `SELECT * FROM ${tableName}
       WHERE ${timestampColumn} < $1
       ORDER BY ${timestampColumn}
       LIMIT $2 OFFSET $3`,
      [cutoffDate, BATCH_SIZE, offset]
    );
  }

  async archiveTable(tableName, options = {}) {
    await this.ensureInitialized();

    const config = TABLE_CONFIG[tableName];
    if (!config) {
      throw new Error(`Unsupported table for archival: ${tableName}`);
    }

    if (!this.isDatabaseReady()) {
      this.logger.warn('Database not connected - skipping retention execution');
      return {
        table: tableName,
        archived: 0,
        deleted: 0,
        archivePath: null,
        status: 'skipped',
        reason: 'database_not_connected'
      };
    }

    const cutoffDate = options.cutoffDate || this.getCutoffDate();
    const rows = [];
    let offset = 0;

    while (true) {
      const batch = await this.fetchBatch(tableName, config.timestampColumn, cutoffDate, offset);
      if (batch.rowCount === 0) {
        break;
      }

      rows.push(...batch.rows);
      if (batch.rowCount < BATCH_SIZE) {
        break;
      }
      offset += batch.rowCount;
    }

    if (rows.length === 0) {
      this.logger.info('No rows eligible for archival', {
        table: tableName,
        cutoff: cutoffDate.toISOString()
      });

      return {
        table: tableName,
        archived: 0,
        deleted: 0,
        archivePath: null,
        status: 'noop',
        reason: 'no_records'
      };
    }

    const rangeStart = rows[0][config.timestampColumn];
    const rangeEnd = rows[rows.length - 1][config.timestampColumn];

    const payload = {
      table: tableName,
      cutoffDate: cutoffDate.toISOString(),
      archivedAt: new Date().toISOString(),
      recordCount: rows.length,
      rangeStart,
      rangeEnd,
      rows
    };

    const plaintext = JSON.stringify(payload);
    const encrypted = encryptField(plaintext);

    const checksum = crypto.createHash('sha256').update(plaintext).digest('hex');
    const archiveFileName = `${tableName}-archive-${Date.now()}.json.enc`;
    const archivePath = path.join(ARCHIVE_ROOT, archiveFileName);

    await fs.writeFile(archivePath, JSON.stringify(encrypted));

    if (this.isDatabaseReady()) {
      await databaseManager.query(
        `INSERT INTO audit_archives (
          archive_type,
          file_path,
          checksum,
          record_count,
          range_start,
          range_end,
          metadata
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7
        )`,
        [
          tableName,
          archivePath,
          checksum,
          rows.length,
          rangeStart,
          rangeEnd,
          JSON.stringify({
            cutoffDate: cutoffDate.toISOString(),
            encryptionVersion: encrypted.version,
            schema: Object.keys(rows[0] || {})
          })
        ]
      );

      await databaseManager.query(
        `DELETE FROM ${tableName}
         WHERE ${config.timestampColumn} < $1`,
        [cutoffDate]
      );
    }

    this.logger.info('Archived and purged records', {
      table: tableName,
      recordCount: rows.length,
      cutoff: cutoffDate.toISOString(),
      archivePath
    });

    return {
      table: tableName,
      archived: rows.length,
      deleted: rows.length,
      archivePath,
      checksum,
      rangeStart,
      rangeEnd,
      status: 'archived'
    };
  }

  async runRetention(options = {}) {
    const tables = options.tables || Object.keys(TABLE_CONFIG);
    const cutoffDate = options.cutoffDate || this.getCutoffDate();

    const results = [];
    for (const table of tables) {
      try {
        const result = await this.archiveTable(table, { cutoffDate });
        results.push(result);
      } catch (error) {
        this.logger.error('Failed to process retention for table', {
          table,
          error: error.message
        });
        results.push({
          table,
          status: 'error',
          error: error.message
        });
      }
    }

    return {
      cutoffDate: cutoffDate.toISOString(),
      tables: results,
      processedAt: new Date().toISOString()
    };
  }

  async getArchiveHistory(limit = 20) {
    if (!this.isDatabaseReady()) {
      return {
        items: [],
        pagination: {
          total: 0,
          limit,
          offset: 0
        },
        message: 'Database not connected - archive history unavailable'
      };
    }

    const history = await databaseManager.query(
      `SELECT archive_id, archive_type, file_path, record_count, range_start, range_end, created_at, status, metadata
       FROM audit_archives
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit]
    );

    return {
      items: history.rows,
      pagination: {
        total: history.rowCount,
        limit,
        offset: 0
      }
    };
  }
}

const auditRetentionService = new AuditRetentionService();
export default auditRetentionService;

