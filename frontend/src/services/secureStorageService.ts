/**
 * Secure Storage Service
 * 
 * Provides secure storage for sensitive manufacturing data with encryption,
 * integrity verification, and access control.
 */

import { securityService, EncryptedData, SecurityAuditLog } from './securityService';
import { offlineDB } from './offlineDatabase';

export interface SecureStorageConfig {
  enableEncryption: boolean;
  enableIntegrityVerification: boolean;
  enableAccessControl: boolean;
  enableAuditLogging: boolean;
  maxRetentionDays: number;
  compressionEnabled: boolean;
  backupEnabled: boolean;
  backupInterval: number; // milliseconds
}

export interface SecureRecord<T = any> {
  id: string;
  data: T;
  encrypted: boolean;
  encryptedData?: EncryptedData;
  integrityHash?: string;
  accessLevel: 'public' | 'internal' | 'confidential' | 'restricted';
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  expiresAt?: Date;
  metadata: Record<string, any>;
  tags: string[];
}

export interface AccessControlRule {
  id: string;
  resourceId: string;
  userId: string;
  permissions: ('read' | 'write' | 'delete' | 'admin')[];
  conditions?: Record<string, any>;
  expiresAt?: Date;
  createdAt: Date;
}

export interface StorageMetrics {
  totalRecords: number;
  encryptedRecords: number;
  publicRecords: number;
  internalRecords: number;
  confidentialRecords: number;
  restrictedRecords: number;
  totalSize: number; // bytes
  averageRecordSize: number; // bytes
  oldestRecord: Date | null;
  newestRecord: Date | null;
  accessCount: number;
  lastAccess: Date | null;
}

export class SecureStorageService {
  private config: SecureStorageConfig;
  private accessControlRules: Map<string, AccessControlRule[]> = new Map();
  private metrics: StorageMetrics;
  private backupTimer: NodeJS.Timeout | null = null;

  constructor(config: Partial<SecureStorageConfig> = {}) {
    this.config = {
      enableEncryption: true,
      enableIntegrityVerification: true,
      enableAccessControl: true,
      enableAuditLogging: true,
      compressionEnabled: true,
      backupEnabled: true,
      backupInterval: 24 * 60 * 60 * 1000, // 24 hours
      maxRetentionDays: 365,
      ...config
    };

    this.metrics = {
      totalRecords: 0,
      encryptedRecords: 0,
      publicRecords: 0,
      internalRecords: 0,
      confidentialRecords: 0,
      restrictedRecords: 0,
      totalSize: 0,
      averageRecordSize: 0,
      oldestRecord: null,
      newestRecord: null,
      accessCount: 0,
      lastAccess: null
    };
  }

  /**
   * Initialize the secure storage service
   */
  async initialize(): Promise<void> {
    try {
      // Initialize security service
      await securityService.initialize();
      
      // Load access control rules
      await this.loadAccessControlRules();
      
      // Update metrics
      await this.updateMetrics();
      
      // Start backup timer if enabled
      if (this.config.backupEnabled) {
        this.startBackupTimer();
      }

      this.logAccess('service_initialized', 'low', { config: this.config });

    } catch (error) {
      this.logAccess('initialization_failed', 'critical', { error });
      throw error;
    }
  }

  /**
   * Store sensitive data securely
   */
  async storeSecureData<T>(
    data: T,
    accessLevel: SecureRecord['accessLevel'],
    createdBy: string,
    metadata: Record<string, any> = {},
    tags: string[] = [],
    expiresAt?: Date
  ): Promise<string> {
    try {
      const id = crypto.randomUUID();
      const now = new Date();
      
      let secureRecord: SecureRecord<T> = {
        id,
        data,
        encrypted: false,
        accessLevel,
        createdBy,
        createdAt: now,
        updatedAt: now,
        expiresAt,
        metadata,
        tags
      };

      // Encrypt data if enabled
      if (this.config.enableEncryption && this.shouldEncrypt(accessLevel)) {
        const encryptedData = await securityService.encryptData(data, undefined, {
          accessLevel,
          createdBy,
          recordId: id
        });
        
        secureRecord.encrypted = true;
        secureRecord.encryptedData = encryptedData;
        
        // Clear unencrypted data
        delete secureRecord.data;
      }

      // Generate integrity hash if enabled
      if (this.config.enableIntegrityVerification) {
        secureRecord.integrityHash = await this.generateIntegrityHash(secureRecord);
      }

      // Store in offline database
      await offlineDB.addInspection({
        id,
        stationId: 'secure-storage',
        inspectorId: createdBy,
        inspectionType: 'secure-data',
        status: 'completed',
        results: secureRecord,
        criteria: [],
        notes: `Secure data stored with access level: ${accessLevel}`,
        timestamp: now,
        duration: 0,
        qualityScore: 100,
        metadata: {
          ...metadata,
          secureStorage: true,
          accessLevel,
          encrypted: secureRecord.encrypted
        }
      });

      // Update metrics
      await this.updateMetrics();
      
      this.logAccess('data_stored', 'medium', {
        recordId: id,
        accessLevel,
        encrypted: secureRecord.encrypted,
        size: JSON.stringify(secureRecord).length
      });

      return id;

    } catch (error) {
      this.logAccess('storage_failed', 'high', { error, dataType: typeof data });
      throw error;
    }
  }

  /**
   * Retrieve sensitive data securely
   */
  async getSecureData<T>(
    id: string,
    userId: string,
    requestedAccessLevel: SecureRecord['accessLevel']
  ): Promise<SecureRecord<T> | null> {
    try {
      // Check access permissions
      if (this.config.enableAccessControl) {
        const hasAccess = await this.checkAccessPermission(id, userId, 'read', requestedAccessLevel);
        if (!hasAccess) {
          this.logAccess('access_denied', 'high', { recordId: id, userId, requestedAccessLevel });
          throw new Error('Access denied');
        }
      }

      // Retrieve from offline database
      const inspection = await offlineDB.getInspection(id);
      if (!inspection || !inspection.metadata?.secureStorage) {
        return null;
      }

      const secureRecord = inspection.results as SecureRecord<T>;

      // Verify integrity if enabled
      if (this.config.enableIntegrityVerification && secureRecord.integrityHash) {
        const isValid = await this.verifyIntegrity(secureRecord);
        if (!isValid) {
          this.logAccess('integrity_verification_failed', 'high', { recordId: id });
          throw new Error('Data integrity verification failed');
        }
      }

      // Decrypt data if encrypted
      if (secureRecord.encrypted && secureRecord.encryptedData) {
        const decryptedData = await securityService.decryptData<T>(
          secureRecord.encryptedData,
          { recordId: id, userId }
        );
        secureRecord.data = decryptedData;
      }

      // Check expiration
      if (secureRecord.expiresAt && secureRecord.expiresAt < new Date()) {
        this.logAccess('expired_data_accessed', 'medium', { recordId: id, expiresAt: secureRecord.expiresAt });
        // Optionally delete expired data
        // await this.deleteSecureData(id, userId);
      }

      // Update access metrics
      this.metrics.accessCount++;
      this.metrics.lastAccess = new Date();

      this.logAccess('data_accessed', 'low', {
        recordId: id,
        userId,
        accessLevel: secureRecord.accessLevel,
        encrypted: secureRecord.encrypted
      });

      return secureRecord;

    } catch (error) {
      this.logAccess('retrieval_failed', 'high', { recordId: id, userId, error });
      throw error;
    }
  }

  /**
   * Update sensitive data securely
   */
  async updateSecureData<T>(
    id: string,
    data: T,
    userId: string,
    metadata: Record<string, any> = {}
  ): Promise<void> {
    try {
      // Check access permissions
      if (this.config.enableAccessControl) {
        const hasAccess = await this.checkAccessPermission(id, userId, 'write');
        if (!hasAccess) {
          this.logAccess('update_denied', 'high', { recordId: id, userId });
          throw new Error('Update access denied');
        }
      }

      // Get existing record
      const existingRecord = await this.getSecureData(id, userId, 'internal');
      if (!existingRecord) {
        throw new Error('Record not found');
      }

      // Create updated record
      const updatedRecord: SecureRecord<T> = {
        ...existingRecord,
        data,
        updatedAt: new Date(),
        metadata: { ...existingRecord.metadata, ...metadata }
      };

      // Re-encrypt if necessary
      if (this.config.enableEncryption && this.shouldEncrypt(existingRecord.accessLevel)) {
        const encryptedData = await securityService.encryptData(data, undefined, {
          accessLevel: existingRecord.accessLevel,
          createdBy: existingRecord.createdBy,
          recordId: id,
          updatedBy: userId
        });
        
        updatedRecord.encrypted = true;
        updatedRecord.encryptedData = encryptedData;
        delete updatedRecord.data;
      }

      // Update integrity hash
      if (this.config.enableIntegrityVerification) {
        updatedRecord.integrityHash = await this.generateIntegrityHash(updatedRecord);
      }

      // Update in offline database
      await offlineDB.updateInspection(id, {
        ...existingRecord,
        results: updatedRecord,
        metadata: {
          ...existingRecord.metadata,
          ...metadata,
          lastUpdatedBy: userId,
          lastUpdatedAt: new Date()
        }
      });

      this.logAccess('data_updated', 'medium', {
        recordId: id,
        userId,
        accessLevel: existingRecord.accessLevel,
        encrypted: updatedRecord.encrypted
      });

    } catch (error) {
      this.logAccess('update_failed', 'high', { recordId: id, userId, error });
      throw error;
    }
  }

  /**
   * Delete sensitive data securely
   */
  async deleteSecureData(id: string, userId: string): Promise<void> {
    try {
      // Check access permissions
      if (this.config.enableAccessControl) {
        const hasAccess = await this.checkAccessPermission(id, userId, 'delete');
        if (!hasAccess) {
          this.logAccess('delete_denied', 'high', { recordId: id, userId });
          throw new Error('Delete access denied');
        }
      }

      // Get record for audit logging
      const record = await this.getSecureData(id, userId, 'internal');
      
      // Delete from offline database
      await offlineDB.deleteInspection(id);

      // Update metrics
      await this.updateMetrics();

      this.logAccess('data_deleted', 'medium', {
        recordId: id,
        userId,
        accessLevel: record?.accessLevel,
        encrypted: record?.encrypted
      });

    } catch (error) {
      this.logAccess('delete_failed', 'high', { recordId: id, userId, error });
      throw error;
    }
  }

  /**
   * Search secure data with access control
   */
  async searchSecureData(
    query: Record<string, any>,
    userId: string,
    accessLevel: SecureRecord['accessLevel'] = 'public'
  ): Promise<SecureRecord[]> {
    try {
      // Get all inspections with secure storage metadata
      const inspections = await offlineDB.getInspectionsByStation('secure-storage');
      const secureRecords: SecureRecord[] = [];

      for (const inspection of inspections) {
        if (!inspection.metadata?.secureStorage) continue;

        const record = inspection.results as SecureRecord;
        
        // Check access permissions
        if (this.config.enableAccessControl) {
          const hasAccess = await this.checkAccessPermission(inspection.id, userId, 'read', accessLevel);
          if (!hasAccess) continue;
        }

        // Check access level
        if (!this.hasAccessLevel(record.accessLevel, accessLevel)) continue;

        // Apply query filters
        if (this.matchesQuery(record, query)) {
          secureRecords.push(record);
        }
      }

      this.logAccess('data_searched', 'low', {
        userId,
        accessLevel,
        query,
        resultCount: secureRecords.length
      });

      return secureRecords;

    } catch (error) {
      this.logAccess('search_failed', 'high', { userId, query, error });
      throw error;
    }
  }

  /**
   * Get storage metrics
   */
  getStorageMetrics(): StorageMetrics {
    return { ...this.metrics };
  }

  /**
   * Get access control rules for a resource
   */
  getAccessControlRules(resourceId: string): AccessControlRule[] {
    return this.accessControlRules.get(resourceId) || [];
  }

  /**
   * Add access control rule
   */
  addAccessControlRule(rule: Omit<AccessControlRule, 'id' | 'createdAt'>): string {
    const id = crypto.randomUUID();
    const newRule: AccessControlRule = {
      ...rule,
      id,
      createdAt: new Date()
    };

    const existingRules = this.accessControlRules.get(rule.resourceId) || [];
    existingRules.push(newRule);
    this.accessControlRules.set(rule.resourceId, existingRules);

    this.logAccess('access_rule_added', 'medium', {
      ruleId: id,
      resourceId: rule.resourceId,
      userId: rule.userId,
      permissions: rule.permissions
    });

    return id;
  }

  /**
   * Remove access control rule
   */
  removeAccessControlRule(resourceId: string, ruleId: string): boolean {
    const rules = this.accessControlRules.get(resourceId) || [];
    const filteredRules = rules.filter(rule => rule.id !== ruleId);
    
    if (filteredRules.length === rules.length) {
      return false; // Rule not found
    }

    this.accessControlRules.set(resourceId, filteredRules);

    this.logAccess('access_rule_removed', 'medium', {
      ruleId,
      resourceId
    });

    return true;
  }

  /**
   * Generate secure backup
   */
  async generateSecureBackup(): Promise<string> {
    try {
      const inspections = await offlineDB.getInspectionsByStation('secure-storage');
      const secureRecords = inspections
        .filter(inspection => inspection.metadata?.secureStorage)
        .map(inspection => inspection.results as SecureRecord);

      const backup = await securityService.generateSecureBackup(
        secureRecords.map(record => record.encryptedData!).filter(Boolean)
      );

      this.logAccess('backup_generated', 'medium', {
        recordCount: secureRecords.length
      });

      return backup;

    } catch (error) {
      this.logAccess('backup_failed', 'high', { error });
      throw error;
    }
  }

  /**
   * Cleanup expired data
   */
  async cleanupExpiredData(): Promise<number> {
    try {
      const inspections = await offlineDB.getInspectionsByStation('secure-storage');
      const now = new Date();
      let deletedCount = 0;

      for (const inspection of inspections) {
        if (!inspection.metadata?.secureStorage) continue;

        const record = inspection.results as SecureRecord;
        if (record.expiresAt && record.expiresAt < now) {
          await offlineDB.deleteInspection(inspection.id);
          deletedCount++;
        }
      }

      await this.updateMetrics();

      this.logAccess('cleanup_completed', 'low', {
        deletedCount
      });

      return deletedCount;

    } catch (error) {
      this.logAccess('cleanup_failed', 'high', { error });
      throw error;
    }
  }

  /**
   * Private helper methods
   */

  private shouldEncrypt(accessLevel: SecureRecord['accessLevel']): boolean {
    return accessLevel === 'confidential' || accessLevel === 'restricted';
  }

  private async generateIntegrityHash(record: SecureRecord): Promise<string> {
    const dataToHash = {
      id: record.id,
      data: record.data,
      accessLevel: record.accessLevel,
      createdBy: record.createdBy,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    };
    
    const dataString = JSON.stringify(dataToHash);
    const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dataString));
    return this.arrayBufferToBase64(hashBuffer);
  }

  private async verifyIntegrity(record: SecureRecord): Promise<boolean> {
    if (!record.integrityHash) return true;

    const expectedHash = await this.generateIntegrityHash(record);
    return expectedHash === record.integrityHash;
  }

  private async checkAccessPermission(
    resourceId: string,
    userId: string,
    permission: 'read' | 'write' | 'delete' | 'admin',
    requestedAccessLevel?: SecureRecord['accessLevel']
  ): Promise<boolean> {
    const rules = this.accessControlRules.get(resourceId) || [];
    const userRules = rules.filter(rule => 
      rule.userId === userId && 
      (!rule.expiresAt || rule.expiresAt > new Date())
    );

    for (const rule of userRules) {
      if (rule.permissions.includes(permission)) {
        // Check additional conditions if any
        if (rule.conditions) {
          // Implement condition checking logic here
          // For now, just return true if permission exists
        }
        return true;
      }
    }

    return false;
  }

  private hasAccessLevel(
    recordAccessLevel: SecureRecord['accessLevel'],
    requestedAccessLevel: SecureRecord['accessLevel']
  ): boolean {
    const levels = ['public', 'internal', 'confidential', 'restricted'];
    const recordIndex = levels.indexOf(recordAccessLevel);
    const requestedIndex = levels.indexOf(requestedAccessLevel);
    
    return requestedIndex >= recordIndex;
  }

  private matchesQuery(record: SecureRecord, query: Record<string, any>): boolean {
    for (const [key, value] of Object.entries(query)) {
      if (key === 'accessLevel') {
        if (record.accessLevel !== value) return false;
      } else if (key === 'createdBy') {
        if (record.createdBy !== value) return false;
      } else if (key === 'tags') {
        if (!record.tags.some(tag => value.includes(tag))) return false;
      } else if (key.startsWith('metadata.')) {
        const metadataKey = key.substring(9);
        if (record.metadata[metadataKey] !== value) return false;
      }
    }
    return true;
  }

  private async loadAccessControlRules(): Promise<void> {
    // In a real implementation, load from persistent storage
    // For now, initialize with empty rules
    this.accessControlRules.clear();
  }

  private async updateMetrics(): Promise<void> {
    const inspections = (await offlineDB.getInspectionsByStation('secure-storage')) || [];
    const secureRecords = inspections
      .filter(inspection => inspection.metadata?.secureStorage)
      .map(inspection => inspection.results as SecureRecord);

    this.metrics.totalRecords = secureRecords.length;
    this.metrics.encryptedRecords = secureRecords.filter(r => r.encrypted).length;
    this.metrics.publicRecords = secureRecords.filter(r => r.accessLevel === 'public').length;
    this.metrics.internalRecords = secureRecords.filter(r => r.accessLevel === 'internal').length;
    this.metrics.confidentialRecords = secureRecords.filter(r => r.accessLevel === 'confidential').length;
    this.metrics.restrictedRecords = secureRecords.filter(r => r.accessLevel === 'restricted').length;

    const totalSize = secureRecords.reduce((sum, record) => 
      sum + JSON.stringify(record).length, 0
    );
    this.metrics.totalSize = totalSize;
    this.metrics.averageRecordSize = secureRecords.length > 0 ? totalSize / secureRecords.length : 0;

    const dates = secureRecords.map(r => r.createdAt).sort();
    this.metrics.oldestRecord = dates[0] || null;
    this.metrics.newestRecord = dates[dates.length - 1] || null;
  }

  private startBackupTimer(): void {
    this.backupTimer = setInterval(async () => {
      try {
        await this.generateSecureBackup();
      } catch (error) {
        this.logAccess('scheduled_backup_failed', 'high', { error });
      }
    }, this.config.backupInterval);
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private logAccess(
    action: string,
    severity: 'low' | 'medium' | 'high' | 'critical',
    details: Record<string, any>
  ): void {
    if (!this.config.enableAuditLogging) return;

    // Log to security service
    securityService['logSecurityEvent']('data_access', severity, {
      action,
      ...details
    });
  }
}

// Export singleton instance
export const secureStorageService = new SecureStorageService();
