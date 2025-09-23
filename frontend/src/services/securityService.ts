/**
 * Security Service for Data Encryption and Protection
 * 
 * Provides comprehensive security features including AES-256 encryption,
 * secure key derivation, data integrity verification, and audit logging.
 */

import { encryptionService } from './encryptionService';

export interface SecurityConfig {
  encryptionAlgorithm: 'AES-256-GCM' | 'AES-256-CBC';
  keyDerivationAlgorithm: 'PBKDF2' | 'Argon2id';
  keyDerivationIterations: number;
  keyLength: number; // bits
  ivLength: number; // bytes
  tagLength: number; // bytes
  hmacAlgorithm: 'SHA-256' | 'SHA-512';
  maxKeyAge: number; // milliseconds
  enableAuditLogging: boolean;
  enableDataAnonymization: boolean;
  anonymizationSalt: string;
}

export interface EncryptedData {
  data: string; // base64 encoded encrypted data
  iv: string; // base64 encoded initialization vector
  tag?: string; // base64 encoded authentication tag (for GCM)
  algorithm: string;
  keyId: string;
  timestamp: number;
  hmac: string; // base64 encoded HMAC
}

export interface SecurityKey {
  id: string;
  key: CryptoKey;
  derivedAt: Date;
  expiresAt: Date;
  algorithm: string;
  purpose: 'encryption' | 'signing' | 'derivation';
  metadata: Record<string, any>;
}

export interface SecurityAuditLog {
  id: string;
  timestamp: Date;
  event: 'encrypt' | 'decrypt' | 'key_derive' | 'key_rotate' | 'data_access' | 'security_violation';
  severity: 'low' | 'medium' | 'high' | 'critical';
  userId?: string;
  resourceId?: string;
  details: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  success: boolean;
  errorMessage?: string;
}

export interface DataIntegrityResult {
  isValid: boolean;
  algorithm: string;
  expectedHash: string;
  actualHash: string;
  timestamp: Date;
}

export class SecurityService {
  private config: SecurityConfig;
  private keys: Map<string, SecurityKey> = new Map();
  private auditLogs: SecurityAuditLog[] = [];
  private keyDerivationSalt: string;

  constructor(config: Partial<SecurityConfig> = {}) {
    this.config = {
      encryptionAlgorithm: 'AES-256-GCM',
      keyDerivationAlgorithm: 'PBKDF2',
      keyDerivationIterations: 100000,
      keyLength: 256,
      ivLength: 12, // 96 bits for GCM
      tagLength: 16, // 128 bits for GCM
      hmacAlgorithm: 'SHA-256',
      maxKeyAge: 24 * 60 * 60 * 1000, // 24 hours
      enableAuditLogging: true,
      enableDataAnonymization: true,
      anonymizationSalt: 'default-salt',
      ...config
    };

    this.keyDerivationSalt = this.generateSalt(32);
  }

  /**
   * Initialize the security service
   */
  async initialize(): Promise<void> {
    try {
      // Generate master key for key derivation
      await this.deriveMasterKey();
      
      // Log initialization
      this.logSecurityEvent('key_derive', 'low', {
        algorithm: this.config.keyDerivationAlgorithm,
        iterations: this.config.keyDerivationIterations
      });

    } catch (error) {
      this.logSecurityEvent('security_violation', 'critical', {
        error: 'Failed to initialize security service',
        details: error
      });
      throw error;
    }
  }

  /**
   * Encrypt sensitive data
   */
  async encryptData(
    data: any,
    keyId?: string,
    metadata?: Record<string, any>
  ): Promise<EncryptedData> {
    try {
      const key = keyId ? this.keys.get(keyId) : await this.getOrCreateEncryptionKey();
      if (!key) {
        throw new Error('No encryption key available');
      }

      const dataString = JSON.stringify(data);
      const iv = crypto.getRandomValues(new Uint8Array(this.config.ivLength));
      
      let encryptedData: ArrayBuffer;
      let tag: ArrayBuffer | undefined;

      if (this.config.encryptionAlgorithm === 'AES-256-GCM') {
        const result = await crypto.subtle.encrypt(
          {
            name: 'AES-GCM',
            iv: iv,
            tagLength: this.config.tagLength * 8
          },
          key.key,
          new TextEncoder().encode(dataString)
        );
        
        // Split result into encrypted data and tag
        const resultArray = new Uint8Array(result);
        const tagLength = this.config.tagLength;
        encryptedData = resultArray.slice(0, -tagLength).buffer;
        tag = resultArray.slice(-tagLength).buffer;
      } else {
        encryptedData = await crypto.subtle.encrypt(
          {
            name: 'AES-CBC',
            iv: iv
          },
          key.key,
          new TextEncoder().encode(dataString)
        );
      }

      // Generate HMAC for integrity verification
      const hmac = await this.generateHMAC(encryptedData, key.key);

      const encryptedDataObj: EncryptedData = {
        data: this.arrayBufferToBase64(encryptedData),
        iv: this.arrayBufferToBase64(iv),
        algorithm: this.config.encryptionAlgorithm,
        keyId: key.id,
        timestamp: Date.now(),
        hmac: this.arrayBufferToBase64(hmac)
      };

      if (tag) {
        encryptedDataObj.tag = this.arrayBufferToBase64(tag);
      }

      // Log encryption event
      this.logSecurityEvent('encrypt', 'medium', {
        keyId: key.id,
        algorithm: this.config.encryptionAlgorithm,
        dataSize: dataString.length,
        metadata
      });

      return encryptedDataObj;

    } catch (error) {
      this.logSecurityEvent('security_violation', 'high', {
        error: 'Encryption failed',
        details: error
      });
      throw error;
    }
  }

  /**
   * Decrypt sensitive data
   */
  async decryptData<T = any>(
    encryptedData: EncryptedData,
    metadata?: Record<string, any>
  ): Promise<T> {
    try {
      const key = this.keys.get(encryptedData.keyId);
      if (!key) {
        throw new Error(`Encryption key not found: ${encryptedData.keyId}`);
      }

      // Verify HMAC for integrity
      const isValid = await this.verifyDataIntegrity(encryptedData, key.key);
      if (!isValid.isValid) {
        throw new Error('Data integrity verification failed');
      }

      const iv = this.base64ToArrayBuffer(encryptedData.iv);
      const encryptedBytes = this.base64ToArrayBuffer(encryptedData.data);
      
      let decryptedData: ArrayBuffer;

      if (encryptedData.algorithm === 'AES-256-GCM') {
        if (!encryptedData.tag) {
          throw new Error('Authentication tag required for GCM decryption');
        }

        const tag = this.base64ToArrayBuffer(encryptedData.tag);
        const combinedData = new Uint8Array(encryptedBytes.byteLength + tag.byteLength);
        combinedData.set(new Uint8Array(encryptedBytes), 0);
        combinedData.set(new Uint8Array(tag), encryptedBytes.byteLength);

        decryptedData = await crypto.subtle.decrypt(
          {
            name: 'AES-GCM',
            iv: iv,
            tagLength: this.config.tagLength * 8
          },
          key.key,
          combinedData
        );
      } else {
        decryptedData = await crypto.subtle.decrypt(
          {
            name: 'AES-CBC',
            iv: iv
          },
          key.key,
          encryptedBytes
        );
      }

      const decryptedString = new TextDecoder().decode(decryptedData);
      const result = JSON.parse(decryptedString);

      // Log decryption event
      this.logSecurityEvent('decrypt', 'medium', {
        keyId: encryptedData.keyId,
        algorithm: encryptedData.algorithm,
        metadata
      });

      return result;

    } catch (error) {
      this.logSecurityEvent('security_violation', 'high', {
        error: 'Decryption failed',
        details: error
      });
      throw error;
    }
  }

  /**
   * Anonymize sensitive data for analytics
   */
  anonymizeData(data: any, fields: string[]): any {
    if (!this.config.enableDataAnonymization) {
      return data;
    }

    try {
      const anonymized = JSON.parse(JSON.stringify(data));
      
      for (const field of fields) {
        const value = this.getNestedValue(anonymized, field);
        if (value !== undefined) {
          const anonymizedValue = this.hashValue(value);
          this.setNestedValue(anonymized, field, anonymizedValue);
        }
      }

      this.logSecurityEvent('data_access', 'low', {
        action: 'anonymize',
        fields: fields,
        dataType: typeof data
      });

      return anonymized;

    } catch (error) {
      this.logSecurityEvent('security_violation', 'medium', {
        error: 'Data anonymization failed',
        details: error
      });
      return data; // Return original data if anonymization fails
    }
  }

  /**
   * Generate secure backup of encrypted data
   */
  async generateSecureBackup(data: EncryptedData[]): Promise<string> {
    try {
      const backupData = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        data: data,
        checksum: await this.generateChecksum(data)
      };

      const backupString = JSON.stringify(backupData);
      const compressed = await this.compressData(backupString);
      const encrypted = await this.encryptData(compressed);

      this.logSecurityEvent('data_access', 'medium', {
        action: 'backup_generated',
        recordCount: data.length
      });

      return JSON.stringify(encrypted);

    } catch (error) {
      this.logSecurityEvent('security_violation', 'high', {
        error: 'Secure backup generation failed',
        details: error
      });
      throw error;
    }
  }

  /**
   * Restore data from secure backup
   */
  async restoreFromSecureBackup(backupString: string): Promise<EncryptedData[]> {
    try {
      const encryptedBackup = JSON.parse(backupString) as EncryptedData;
      const decryptedBackup = await this.decryptData(encryptedBackup);
      const decompressed = await this.decompressData(decryptedBackup);
      const backupData = JSON.parse(decompressed);

      // Verify backup integrity
      const expectedChecksum = backupData.checksum;
      const actualChecksum = await this.generateChecksum(backupData.data);
      
      if (expectedChecksum !== actualChecksum) {
        throw new Error('Backup integrity verification failed');
      }

      this.logSecurityEvent('data_access', 'medium', {
        action: 'backup_restored',
        recordCount: backupData.data.length,
        backupVersion: backupData.version
      });

      return backupData.data;

    } catch (error) {
      this.logSecurityEvent('security_violation', 'high', {
        error: 'Backup restoration failed',
        details: error
      });
      throw error;
    }
  }

  /**
   * Get security audit logs
   */
  getAuditLogs(
    startDate?: Date,
    endDate?: Date,
    severity?: SecurityAuditLog['severity']
  ): SecurityAuditLog[] {
    let logs = [...this.auditLogs];

    if (startDate) {
      logs = logs.filter(log => log.timestamp >= startDate);
    }

    if (endDate) {
      logs = logs.filter(log => log.timestamp <= endDate);
    }

    if (severity) {
      logs = logs.filter(log => log.severity === severity);
    }

    return logs.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Get security statistics
   */
  getSecurityStats(): {
    totalEncryptions: number;
    totalDecryptions: number;
    activeKeys: number;
    expiredKeys: number;
    securityViolations: number;
    lastKeyRotation: Date | null;
  } {
    const now = new Date();
    const activeKeys = Array.from(this.keys.values()).filter(
      key => key.expiresAt > now
    );
    const expiredKeys = Array.from(this.keys.values()).filter(
      key => key.expiresAt <= now
    );

    const encryptions = this.auditLogs.filter(log => log.event === 'encrypt').length;
    const decryptions = this.auditLogs.filter(log => log.event === 'decrypt').length;
    const violations = this.auditLogs.filter(log => log.event === 'security_violation').length;

    const lastKeyRotation = this.auditLogs
      .filter(log => log.event === 'key_rotate')
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())[0]?.timestamp || null;

    return {
      totalEncryptions: encryptions,
      totalDecryptions: decryptions,
      activeKeys: activeKeys.length,
      expiredKeys: expiredKeys.length,
      securityViolations: violations,
      lastKeyRotation
    };
  }

  /**
   * Update security configuration
   */
  updateConfig(newConfig: Partial<SecurityConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    this.logSecurityEvent('security_violation', 'medium', {
      action: 'config_updated',
      changes: Object.keys(newConfig)
    });
  }

  /**
   * Cleanup expired keys and old audit logs
   */
  cleanup(): void {
    const now = new Date();
    
    // Remove expired keys
    for (const [keyId, key] of this.keys.entries()) {
      if (key.expiresAt <= now) {
        this.keys.delete(keyId);
      }
    }

    // Keep only last 1000 audit logs
    if (this.auditLogs.length > 1000) {
      this.auditLogs = this.auditLogs
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
        .slice(0, 1000);
    }

    this.logSecurityEvent('data_access', 'low', {
      action: 'cleanup_completed',
      activeKeys: this.keys.size,
      auditLogs: this.auditLogs.length
    });
  }

  /**
   * Private helper methods
   */

  private async deriveMasterKey(): Promise<void> {
    const password = this.generatePassword();
    const salt = this.base64ToArrayBuffer(this.keyDerivationSalt);
    
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const derivedKey = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: this.config.keyDerivationIterations,
        hash: 'SHA-256'
      },
      key,
      {
        name: 'AES-GCM',
        length: this.config.keyLength
      },
      false,
      ['encrypt', 'decrypt']
    );

    const keyId = crypto.randomUUID();
    const securityKey: SecurityKey = {
      id: keyId,
      key: derivedKey,
      derivedAt: new Date(),
      expiresAt: new Date(Date.now() + this.config.maxKeyAge),
      algorithm: this.config.encryptionAlgorithm,
      purpose: 'encryption',
      metadata: {
        derivationAlgorithm: this.config.keyDerivationAlgorithm,
        iterations: this.config.keyDerivationIterations
      }
    };

    this.keys.set(keyId, securityKey);
  }

  private async getOrCreateEncryptionKey(): Promise<SecurityKey | null> {
    // Find active encryption key
    const now = new Date();
    const activeKey = Array.from(this.keys.values()).find(
      key => key.purpose === 'encryption' && key.expiresAt > now
    );

    if (activeKey) {
      return activeKey;
    }

    // Create new key if none exists
    await this.deriveMasterKey();
    return Array.from(this.keys.values()).find(
      key => key.purpose === 'encryption'
    ) || null;
  }

  private async generateHMAC(data: ArrayBuffer, key: CryptoKey): Promise<ArrayBuffer> {
    const hmacKey = await crypto.subtle.importKey(
      'raw',
      await crypto.subtle.exportKey('raw', key),
      {
        name: 'HMAC',
        hash: this.config.hmacAlgorithm
      },
      false,
      ['sign']
    );

    return await crypto.subtle.sign('HMAC', hmacKey, data);
  }

  private async verifyDataIntegrity(
    encryptedData: EncryptedData,
    key: CryptoKey
  ): Promise<DataIntegrityResult> {
    const encryptedBytes = this.base64ToArrayBuffer(encryptedData.data);
    const expectedHmac = this.base64ToArrayBuffer(encryptedData.hmac);
    
    const actualHmac = await this.generateHMAC(encryptedBytes, key);
    
    const isValid = this.compareArrayBuffers(expectedHmac, actualHmac);
    
    return {
      isValid,
      algorithm: this.config.hmacAlgorithm,
      expectedHash: this.arrayBufferToBase64(expectedHmac),
      actualHash: this.arrayBufferToBase64(actualHmac),
      timestamp: new Date()
    };
  }

  private async generateChecksum(data: any): Promise<string> {
    const dataString = JSON.stringify(data);
    const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dataString));
    return this.arrayBufferToBase64(hashBuffer);
  }

  private async compressData(data: string): Promise<string> {
    // Simple compression using built-in compression (if available)
    // In a real implementation, you might use a compression library
    return btoa(data);
  }

  private async decompressData(compressedData: string): Promise<string> {
    return atob(compressedData);
  }

  private hashValue(value: any): string {
    const valueString = typeof value === 'string' ? value : JSON.stringify(value);
    const saltedValue = valueString + this.config.anonymizationSalt;
    
    // Simple hash function (in production, use a proper cryptographic hash)
    let hash = 0;
    for (let i = 0; i < saltedValue.length; i++) {
      const char = saltedValue.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    return Math.abs(hash).toString(36);
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private setNestedValue(obj: any, path: string, value: any): void {
    const keys = path.split('.');
    const lastKey = keys.pop()!;
    const target = keys.reduce((current, key) => {
      if (!(key in current)) current[key] = {};
      return current[key];
    }, obj);
    target[lastKey] = value;
  }

  private generatePassword(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < 32; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  }

  private generateSalt(length: number): string {
    const array = new Uint8Array(length);
    crypto.getRandomValues(array);
    return this.arrayBufferToBase64(array);
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private compareArrayBuffers(a: ArrayBuffer, b: ArrayBuffer): boolean {
    if (a.byteLength !== b.byteLength) return false;
    const viewA = new Uint8Array(a);
    const viewB = new Uint8Array(b);
    for (let i = 0; i < viewA.length; i++) {
      if (viewA[i] !== viewB[i]) return false;
    }
    return true;
  }

  private logSecurityEvent(
    event: SecurityAuditLog['event'],
    severity: SecurityAuditLog['severity'],
    details: Record<string, any>,
    success: boolean = true,
    errorMessage?: string
  ): void {
    if (!this.config.enableAuditLogging) return;

    const log: SecurityAuditLog = {
      id: crypto.randomUUID(),
      timestamp: new Date(),
      event,
      severity,
      details,
      success,
      errorMessage
    };

    this.auditLogs.push(log);
  }
}

// Export singleton instance
export const securityService = new SecurityService();
