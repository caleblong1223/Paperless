// Import Session Service
// Manages import session lifecycle, archival, and retention cleanup

import path from 'path';
import fs from 'fs/promises';
import { createHash } from 'crypto';

import { databaseManager } from '../config/index.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const DEFAULT_RETENTION_DAYS = parseInt(process.env.IMPORT_RETENTION_DAYS || '90', 10);
const ARCHIVE_ROOT = path.join(process.cwd(), 'backend/uploads/archive');

class ImportSessionService {
  constructor() {
    this.logger = new ManufacturingLogger('ImportSessionService');
    this.retentionDays = DEFAULT_RETENTION_DAYS;
    this.archiveRoot = ARCHIVE_ROOT;
    this.initialized = false;
  }

  async ensureInitialized() {
    if (this.initialized) return;
    try {
      await fs.mkdir(this.archiveRoot, { recursive: true });
      this.initialized = true;
    } catch (error) {
      this.logger.error('Failed to initialize archive directory', {
        directory: this.archiveRoot,
        error: error.message
      });
    }
  }

  isDatabaseReady() {
    return Boolean(databaseManager?.pool && databaseManager?.isConnected);
  }

  generateImportId() {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `IMP-${timestamp}-${random}`.toUpperCase();
  }

  detectFormat(fileName = '') {
    const ext = path.extname(fileName || '').toLowerCase();
    switch (ext) {
      case '.csv':
      case '.txt':
        return 'CSV';
      case '.xlsx':
      case '.xls':
        return 'XLSX';
      case '.pdf':
        return 'PDF';
      default:
        return 'CSV';
    }
  }

  async computeHash(filePath) {
    try {
      const data = await fs.readFile(filePath);
      return createHash('sha256').update(data).digest('hex');
    } catch (error) {
      this.logger.warn('Failed to compute file hash', {
        filePath,
        error: error.message
      });
      return null;
    }
  }

  async purgeExpiredArchives() {
    if (!this.isDatabaseReady()) {
      return;
    }

    try {
      const result = await databaseManager.query(
        `SELECT id, file_path FROM import_file_archive WHERE delete_after IS NOT NULL AND delete_after < NOW()`
      );

      if (result.rowCount === 0) {
        return;
      }

      for (const row of result.rows) {
        if (row.file_path) {
          try {
            await fs.unlink(row.file_path);
            this.logger.debug('Deleted expired archive file', { filePath: row.file_path });
          } catch (error) {
            if (error.code !== 'ENOENT') {
              this.logger.error('Failed to delete expired archive file', {
                filePath: row.file_path,
                error: error.message
              });
            }
          }
        }

        await databaseManager.query(
          `DELETE FROM import_file_archive WHERE id = $1`,
          [row.id]
        );
      }
    } catch (error) {
      this.logger.error('Failed to purge expired import archives', {
        error: error.message
      });
    }
  }

  async startSession({
    filename,
    originalName,
    filePath,
    mappingTemplate = 'GENERIC',
    customMappings = null,
    options = {},
    initiatedBy = null,
    moId = null,
    moOrderNumber = null,
    metadata = {}
  }) {
    await this.ensureInitialized();
    await this.purgeExpiredArchives();

    const importId = this.generateImportId();
    const fileFormat = this.detectFormat(originalName || filename);
    const sessionMetadata = {
      initiatedBy,
      ipAddress: metadata.ipAddress || null,
      userAgent: metadata.userAgent || null,
      source: metadata.source || 'api'
    };

    let fileSize = null;

    try {
      const stats = await fs.stat(filePath);
      fileSize = stats.size;
    } catch (error) {
      this.logger.warn('Unable to determine uploaded file size', {
        filePath,
        error: error.message
      });
    }

    const context = {
      importId,
      sessionId: null,
      retentionDays: this.retentionDays,
      fileFormat,
      startedAt: new Date().toISOString(),
      metadata: sessionMetadata
    };

    if (!this.isDatabaseReady()) {
      this.logger.warn('Database not available - import session tracking disabled');
      return context;
    }

    try {
      const result = await databaseManager.query(
        `INSERT INTO import_sessions (
          import_id,
          file_name,
          file_format,
          file_size_bytes,
          file_path,
          mapping_template,
          custom_mappings,
          mo_id,
          mo_order_number,
          status,
          initiated_by,
          metadata,
          strict_mode,
          allow_updates
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, 'PARSING', $10, $11, $12, $13
        )
        RETURNING id, started_at`,
        [
          importId,
          originalName || filename,
          fileFormat,
          fileSize,
          filePath,
          mappingTemplate,
          customMappings ? JSON.stringify(customMappings) : null,
          moId,
          moOrderNumber,
          initiatedBy,
          JSON.stringify(sessionMetadata),
          options.strictMode !== false,
          Boolean(options.allowUpdates)
        ]
      );

      context.sessionId = result.rows[0].id;
      context.startedAt = result.rows[0].started_at?.toISOString?.() || context.startedAt;
      return context;
    } catch (error) {
      this.logger.error('Failed to create import session record', {
        fileName: originalName || filename,
        error: error.message
      });
      return context;
    }
  }

  async updateStatus(importId, status, updates = {}) {
    if (!this.isDatabaseReady()) {
      return;
    }

    const fields = [];
    const values = [];
    let index = 2;

    for (const [key, value] of Object.entries(updates)) {
      fields.push(`${key} = $${index++}`);
      values.push(value);
    }

    try {
      await databaseManager.query(
        `UPDATE import_sessions
         SET status = $2${fields.length ? ', ' + fields.join(', ') : ''}
         WHERE import_id = $1`,
        [importId, status, ...values]
      );
    } catch (error) {
      this.logger.error('Failed to update import session status', {
        importId,
        status,
        error: error.message
      });
    }
  }

  async updateProgress(importId, fields = {}) {
    if (!this.isDatabaseReady() || Object.keys(fields).length === 0) {
      return;
    }

    const setters = [];
    const values = [];
    let index = 2;

    for (const [key, value] of Object.entries(fields)) {
      setters.push(`${key} = $${index++}`);
      values.push(value);
    }

    try {
      await databaseManager.query(
        `UPDATE import_sessions
         SET ${setters.join(', ')}
         WHERE import_id = $1`,
        [importId, ...values]
      );
    } catch (error) {
      this.logger.error('Failed to update import session progress', {
        importId,
        fields: Object.keys(fields),
        error: error.message
      });
    }
  }

  async completeSession(importId, {
    summary = {},
    details = {},
    startedAt,
    initiatedBy,
    options = {}
  } = {}) {
    if (!this.isDatabaseReady()) {
      return;
    }

    const completedAt = new Date();
    const started = startedAt ? new Date(startedAt) : new Date();
    const durationMs = completedAt.getTime() - started.getTime();

    try {
      await databaseManager.query(
        `UPDATE import_sessions
         SET status = 'COMPLETED',
             completed_at = $2,
             duration_ms = $3,
             total_records = COALESCE($4, total_records),
             parsed_records = COALESCE($5, parsed_records),
             mapped_records = COALESCE($6, mapped_records),
             validated_records = COALESCE($7, validated_records),
             processed_records = COALESCE($8, processed_records),
             failed_records = COALESCE($9, failed_records),
             error_summary = COALESCE($10, error_summary),
             total_errors = COALESCE($11, total_errors),
             total_warnings = COALESCE($12, total_warnings),
             strict_mode = COALESCE($13, strict_mode),
             allow_updates = COALESCE($14, allow_updates)
         WHERE import_id = $1`,
        [
          importId,
          completedAt,
          durationMs,
          summary.totalRecords,
          summary.parsedRecords,
          summary.mappedRecords,
          summary.validatedRecords,
          summary.processedRecords,
          summary.errorRecords,
          details?.validationResult?.errors
            ? JSON.stringify(details.validationResult.errors)
            : null,
          details?.validationResult?.errors ?? null,
          details?.validationResult?.warnings ?? null,
          options.strictMode !== undefined ? Boolean(options.strictMode) : null,
          options.allowUpdates !== undefined ? Boolean(options.allowUpdates) : null
        ]
      );
    } catch (error) {
      this.logger.error('Failed to finalize import session', {
        importId,
        error: error.message
      });
    }
  }

  async failSession(importId, error, context = {}) {
    if (!this.isDatabaseReady()) {
      return;
    }

    try {
      await databaseManager.query(
        `UPDATE import_sessions
         SET status = 'FAILED',
             completed_at = NOW(),
             error_summary = $2,
             total_errors = COALESCE(total_errors, 0) + 1
         WHERE import_id = $1`,
        [
          importId,
          JSON.stringify({
            message: error.message,
            code: error.code,
            context
          })
        ]
      );
    } catch (dbError) {
      this.logger.error('Failed to record failed import session', {
        importId,
        error: dbError.message
      });
    }
  }

  async archiveFile(importId, {
    sessionId,
    tempPath,
    originalName,
    fileFormat,
    retentionDays = this.retentionDays,
    metadata = {}
  }) {
    await this.ensureInitialized();

    const archiveDir = path.join(this.archiveRoot, importId);
    const archiveName = originalName || path.basename(tempPath);
    const archivePath = path.join(archiveDir, archiveName);

    try {
      await fs.mkdir(archiveDir, { recursive: true });
      await fs.copyFile(tempPath, archivePath);
      this.logger.debug('Archived import file', {
        importId,
        archivePath
      });
    } catch (error) {
      this.logger.error('Failed to archive import file', {
        importId,
        tempPath,
        archivePath,
        error: error.message
      });
      // Attempt to clean up temp file even if archive fails
      await fs.unlink(tempPath).catch(() => {});
      return;
    }

    // Remove temporary file after archiving
    await fs.unlink(tempPath).catch((error) => {
      if (error.code !== 'ENOENT') {
        this.logger.warn('Failed to remove temp import file', {
          tempPath,
          error: error.message
        });
      }
    });

    if (!this.isDatabaseReady() || !sessionId) {
      return;
    }

    try {
      const stats = await fs.stat(archivePath);
      const fileHash = await this.computeHash(archivePath);
      const deleteAfter = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

      await databaseManager.query(
        `INSERT INTO import_file_archive (
          import_session_id,
          file_name,
          file_path,
          file_format,
          file_size_bytes,
          file_hash,
          retention_days,
          delete_after,
          metadata
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9
        )`,
        [
          sessionId,
          archiveName,
          archivePath,
          fileFormat,
          stats.size,
          fileHash,
          retentionDays,
          deleteAfter,
          JSON.stringify(metadata)
        ]
      );
    } catch (error) {
      this.logger.error('Failed to record archived import file', {
        importId,
        archivePath,
        error: error.message
      });
    }
  }

  async getHistory({ limit = 20, offset = 0, status } = {}) {
    if (!this.isDatabaseReady()) {
      return {
        items: [],
        pagination: { total: 0, limit, offset },
        message: 'Database not connected - history unavailable in development mode'
      };
    }

    const filters = [];
    const params = [limit, offset];
    let index = 3;

    if (status) {
      filters.push(`status = $${index++}`);
      params.push(status);
    }

    try {
      const historyQuery = await databaseManager.query(
        `SELECT
           id,
           import_id,
           file_name,
           file_format,
           file_size_bytes,
           status,
           total_records,
           processed_records,
           failed_records,
           started_at,
           completed_at,
           duration_ms,
           initiated_by_username,
           strict_mode,
           allow_updates
         FROM import_sessions
         ${filters.length ? 'WHERE ' + filters.join(' AND ') : ''}
         ORDER BY started_at DESC
         LIMIT $1 OFFSET $2`,
        params
      );

      const countQuery = await databaseManager.query(
        `SELECT COUNT(*) AS total FROM import_sessions ${filters.length ? 'WHERE ' + filters.join(' AND ') : ''}`,
        params.slice(2)
      );

      return {
        items: historyQuery.rows,
        pagination: {
          total: parseInt(countQuery.rows[0].total, 10),
          limit,
          offset
        }
      };
    } catch (error) {
      this.logger.error('Failed to fetch import history', {
        error: error.message
      });
      return {
        items: [],
        pagination: { total: 0, limit, offset }
      };
    }
  }

  async markRolledBack(importId, { userId, reason } = {}) {
    if (!this.isDatabaseReady()) {
      return;
    }

    try {
      await databaseManager.query(
        `UPDATE import_sessions
         SET status = 'ROLLED_BACK',
             rolled_back_at = NOW(),
             rolled_back_by = $2,
             rollback_reason = $3
         WHERE import_id = $1`,
        [importId, userId, reason || null]
      );
    } catch (error) {
      this.logger.error('Failed to mark import session rolled back', {
        importId,
        error: error.message
      });
    }
  }
}

const importSessionService = new ImportSessionService();
export default importSessionService;

