import crypto from 'crypto';
import { randomUUID } from 'crypto';
import path from 'path';
import fs from 'fs/promises';

import { databaseManager } from '../config/index.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const DEFAULT_KEY_RETENTION_DAYS = parseInt(process.env.KEY_RETENTION_DAYS || '90', 10);
const DEFAULT_KEY_ROTATION_DAYS = parseInt(process.env.KEY_ROTATION_DAYS || '30', 10);

const KEY_ARCHIVE_DIR = path.join(process.cwd(), 'backend/keys/archive');

function toBuffer(value) {
  if (!value) return null;
  if (Buffer.isBuffer(value)) return value;
  return Buffer.from(value, 'base64');
}

export class KeyProvisioningService {
  constructor() {
    this.logger = new ManufacturingLogger('KeyProvisioningService');
    this.retentionDays = DEFAULT_KEY_RETENTION_DAYS;
    this.rotationDays = DEFAULT_KEY_ROTATION_DAYS;
    this.wrappingPublicKey = toBuffer(process.env.KEY_WRAPPING_PUBLIC_KEY);
    this.wrappingPrivateKey = toBuffer(process.env.KEY_WRAPPING_PRIVATE_KEY);
    this.initialized = false;
  }

  async ensureInitialized() {
    if (this.initialized) return;

    try {
      await fs.mkdir(KEY_ARCHIVE_DIR, { recursive: true });
      this.initialized = true;
    } catch (error) {
      this.logger.error('Failed to initialize key archive directory', {
        directory: KEY_ARCHIVE_DIR,
        error: error.message
      });
    }
  }

  isDatabaseReady() {
    return Boolean(databaseManager?.pool && databaseManager?.isConnected);
  }

  generateAesKey() {
    return crypto.randomBytes(32); // 256-bit key
  }

  wrapKey(keyBuffer, { wrappingMethod = 'RSA_OAEP' } = {}) {
    if (wrappingMethod === 'RSA_OAEP') {
      if (!this.wrappingPublicKey) {
        throw new Error('KEY_WRAPPING_PUBLIC_KEY env not configured');
      }
      return crypto.publicEncrypt(
        {
          key: this.wrappingPublicKey,
          padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256'
        },
        keyBuffer
      );
    }

    throw new Error(`Unsupported wrapping method: ${wrappingMethod}`);
  }

  unwrapKey(wrappedKeyBuffer, { wrappingMethod = 'RSA_OAEP' } = {}) {
    if (wrappingMethod === 'RSA_OAEP') {
      if (!this.wrappingPrivateKey) {
        throw new Error('KEY_WRAPPING_PRIVATE_KEY env not configured');
      }
      return crypto.privateDecrypt(
        {
          key: this.wrappingPrivateKey,
          padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256'
        },
        wrappedKeyBuffer
      );
    }

    throw new Error(`Unsupported wrapping method: ${wrappingMethod}`);
  }

  async purgeExpiredKeys() {
    if (!this.isDatabaseReady()) return;

    try {
      const result = await databaseManager.query(
        `SELECT id, device_id FROM encryption_keys
         WHERE expires_at IS NOT NULL AND expires_at < NOW() AND status != 'EXPIRED'`
      );

      if (result.rowCount === 0) return;

      for (const row of result.rows) {
        await databaseManager.query(
          `UPDATE encryption_keys
           SET status = 'EXPIRED'
           WHERE id = $1`,
          [row.id]
        );
      }

      this.logger.debug('Marked expired encryption keys', {
        count: result.rowCount
      });
    } catch (error) {
      this.logger.error('Failed to purge expired keys', {
        error: error.message
      });
    }
  }

  calculateExpiryDate() {
    if (!this.retentionDays) return null;
    const expires = new Date();
    expires.setDate(expires.getDate() + this.retentionDays);
    return expires;
  }

  async provisionKey({ deviceId, wrappingMethod = 'RSA_OAEP', metadata = {}, initiatedBy }) {
    await this.ensureInitialized();
    await this.purgeExpiredKeys();

    const aesKey = this.generateAesKey();
    const wrappedKey = this.wrapKey(aesKey, { wrappingMethod });
    const keyId = randomUUID();
    const expiresAt = this.calculateExpiryDate();

    if (!this.isDatabaseReady()) {
      this.logger.warn('Database not connected - skipping key persistence');
      return {
        keyId,
        deviceId,
        wrappedKey: wrappedKey.toString('base64'),
        wrappingMethod,
        expiresAt
      };
    }

    const result = await databaseManager.query(
      `INSERT INTO encryption_keys (
        device_id,
        key_id,
        wrapped_key,
        wrapping_method,
        status,
        expires_at,
        metadata
      ) VALUES (
        $1, $2, $3, $4, 'ACTIVE', $5, $6
      ) RETURNING id, created_at`,
      [
        deviceId,
        keyId,
        wrappedKey,
        wrappingMethod,
        expiresAt,
        JSON.stringify({
          ...metadata,
          initiatedBy: initiatedBy || null
        })
      ]
    );

    this.logger.info('Provisioned encryption key', {
      deviceId,
      keyId,
      expiresAt
    });

    return {
      id: result.rows[0].id,
      keyId,
      deviceId,
      wrappedKey: wrappedKey.toString('base64'),
      wrappingMethod,
      createdAt: result.rows[0].created_at,
      expiresAt
    };
  }

  async rotateKey({ deviceId, wrappingMethod = 'RSA_OAEP', metadata = {}, initiatedBy }) {
    if (!deviceId) {
      throw new Error('deviceId is required to rotate key');
    }

    if (this.isDatabaseReady()) {
      await databaseManager.query(
        `UPDATE encryption_keys
         SET status = 'ROTATED', rotated_at = NOW()
         WHERE device_id = $1 AND status = 'ACTIVE'`,
        [deviceId]
      );
    }

    return this.provisionKey({
      deviceId,
      wrappingMethod,
      metadata: {
        ...metadata,
        rotated: true
      },
      initiatedBy
    });
  }

  async revokeKey({ keyId, reason, initiatedBy }) {
    if (!keyId) {
      throw new Error('keyId is required to revoke key');
    }

    if (!this.isDatabaseReady()) {
      this.logger.warn('Database not connected - key revocation skipped');
      return;
    }

    await databaseManager.query(
      `UPDATE encryption_keys
       SET status = 'REVOKED',
           metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
             'revokedAt', NOW(),
             'revokedBy', $2,
             'revocationReason', $3
           )
       WHERE key_id = $1`,
      [keyId, initiatedBy || null, reason || null]
    );

    this.logger.info('Revoked encryption key', {
      keyId,
      reason
    });
  }

  async getActiveKeyForDevice(deviceId) {
    if (!this.isDatabaseReady()) {
      return null;
    }

    const result = await databaseManager.query(
      `SELECT key_id, wrapped_key, wrapping_method, expires_at, metadata
       FROM encryption_keys
       WHERE device_id = $1 AND status = 'ACTIVE'
       ORDER BY created_at DESC
       LIMIT 1`,
      [deviceId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      keyId: row.key_id,
      deviceId,
      wrappedKey: row.wrapped_key.toString('base64'),
      wrappingMethod: row.wrapping_method,
      expiresAt: row.expires_at,
      metadata: row.metadata
    };
  }
}

const keyProvisioningService = new KeyProvisioningService();
export default keyProvisioningService;

