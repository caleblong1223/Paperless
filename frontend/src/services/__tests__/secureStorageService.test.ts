/**
 * Secure Storage Service Tests
 * 
 * Comprehensive test suite for secure storage service functionality.
 */

import { SecureStorageService, SecureRecord, AccessControlRule, StorageMetrics } from '../secureStorageService';
import { securityService } from '../securityService';

// Mock dependencies
jest.mock('../securityService', () => ({
  securityService: {
    initialize: jest.fn(),
    encryptData: jest.fn(),
    decryptData: jest.fn(),
    generateSecureBackup: jest.fn(),
    restoreFromSecureBackup: jest.fn()
  }
}));

jest.mock('../offlineDatabase', () => ({
  offlineDB: {
    addInspection: jest.fn(),
    getInspection: jest.fn(),
    updateInspection: jest.fn(),
    deleteInspection: jest.fn(),
    getInspectionsByStation: jest.fn()
  }
}));

// Mock crypto for testing
const mockCrypto = {
  randomUUID: jest.fn(() => 'test-uuid-123'),
  getRandomValues: jest.fn((array) => {
    for (let i = 0; i < array.length; i++) {
      array[i] = Math.floor(Math.random() * 256);
    }
    return array;
  }),
  subtle: {
    digest: jest.fn()
  }
};

Object.defineProperty(global, 'crypto', {
  value: mockCrypto,
  writable: true
});

// Mock TextEncoder/TextDecoder
global.TextEncoder = require('util').TextEncoder;
global.TextDecoder = require('util').TextDecoder;

describe('SecureStorageService', () => {
  let service: SecureStorageService;
  let mockOfflineDB: any;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mocks
    mockOfflineDB = require('../offlineDatabase').offlineDB;
    mockOfflineDB.addInspection.mockResolvedValue('test-id');
    mockOfflineDB.getInspection.mockResolvedValue(null);
    mockOfflineDB.updateInspection.mockResolvedValue(undefined);
    mockOfflineDB.deleteInspection.mockResolvedValue(undefined);
    mockOfflineDB.getInspectionsByStation.mockResolvedValue([]);

    // Setup crypto mocks
    mockCrypto.subtle.digest.mockResolvedValue(new ArrayBuffer(32));

    service = new SecureStorageService();
  });

  describe('Initialization', () => {
    it('should create with default config', () => {
      const defaultService = new SecureStorageService();
      expect(defaultService).toBeDefined();
    });

    it('should create with custom config', () => {
      const customConfig = {
        enableEncryption: false,
        enableAccessControl: false
      };
      
      const customService = new SecureStorageService(customConfig);
      expect(customService).toBeDefined();
    });

    it('should initialize successfully', async () => {
      await expect(service.initialize()).resolves.not.toThrow();
      expect(securityService.initialize).toHaveBeenCalled();
    });

    it('should handle initialization errors', async () => {
      securityService.initialize.mockRejectedValue(new Error('Security init failed'));
      
      await expect(service.initialize())
        .rejects.toThrow('Security init failed');
    });
  });

  describe('Data Storage', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should store unencrypted data for public access level', async () => {
      const testData = { message: 'test data' };
      
      const id = await service.storeSecureData(
        testData,
        'public',
        'user1',
        { category: 'test' },
        ['tag1', 'tag2']
      );
      
      expect(id).toBe('test-uuid-123');
      expect(mockOfflineDB.addInspection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'test-uuid-123',
          stationId: 'secure-storage',
          inspectorId: 'user1',
          inspectionType: 'secure-data',
          status: 'completed',
          results: expect.objectContaining({
            id: 'test-uuid-123',
            data: testData,
            encrypted: false,
            accessLevel: 'public',
            createdBy: 'user1',
            metadata: { category: 'test' },
            tags: ['tag1', 'tag2']
          })
        })
      );
    });

    it('should store encrypted data for confidential access level', async () => {
      const testData = { message: 'confidential data' };
      const encryptedData = {
        data: 'encrypted-data',
        iv: 'iv',
        algorithm: 'AES-256-GCM',
        keyId: 'key-1',
        timestamp: Date.now(),
        hmac: 'hmac'
      };
      
      securityService.encryptData.mockResolvedValue(encryptedData);
      
      const id = await service.storeSecureData(
        testData,
        'confidential',
        'user1'
      );
      
      expect(securityService.encryptData).toHaveBeenCalledWith(
        testData,
        undefined,
        expect.objectContaining({
          accessLevel: 'confidential',
          createdBy: 'user1',
          recordId: 'test-uuid-123'
        })
      );
      
      expect(mockOfflineDB.addInspection).toHaveBeenCalledWith(
        expect.objectContaining({
          results: expect.objectContaining({
            encrypted: true,
            encryptedData: encryptedData,
            data: undefined
          })
        })
      );
    });

    it('should handle storage errors', async () => {
      mockOfflineDB.addInspection.mockRejectedValue(new Error('Storage failed'));
      
      await expect(service.storeSecureData({ test: 'data' }, 'public', 'user1'))
        .rejects.toThrow('Storage failed');
    });
  });

  describe('Data Retrieval', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should retrieve unencrypted data', async () => {
      const testRecord: SecureRecord = {
        id: 'test-id',
        data: { message: 'test data' },
        encrypted: false,
        accessLevel: 'public',
        createdBy: 'user1',
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {},
        tags: []
      };

      mockOfflineDB.getInspection.mockResolvedValue({
        id: 'test-id',
        results: testRecord,
        metadata: { secureStorage: true }
      });

      const result = await service.getSecureData('test-id', 'user1', 'public');
      
      expect(result).toEqual(testRecord);
    });

    it('should retrieve and decrypt encrypted data', async () => {
      const encryptedRecord: SecureRecord = {
        id: 'test-id',
        data: undefined,
        encrypted: true,
        encryptedData: {
          data: 'encrypted-data',
          iv: 'iv',
          algorithm: 'AES-256-GCM',
          keyId: 'key-1',
          timestamp: Date.now(),
          hmac: 'hmac'
        },
        accessLevel: 'confidential',
        createdBy: 'user1',
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {},
        tags: []
      };

      const decryptedData = { message: 'decrypted data' };
      
      mockOfflineDB.getInspection.mockResolvedValue({
        id: 'test-id',
        results: encryptedRecord,
        metadata: { secureStorage: true }
      });
      
      securityService.decryptData.mockResolvedValue(decryptedData);

      const result = await service.getSecureData('test-id', 'user1', 'confidential');
      
      expect(securityService.decryptData).toHaveBeenCalledWith(
        encryptedRecord.encryptedData,
        expect.objectContaining({
          recordId: 'test-id',
          userId: 'user1'
        })
      );
      
      expect(result?.data).toEqual(decryptedData);
    });

    it('should return null for non-existent record', async () => {
      mockOfflineDB.getInspection.mockResolvedValue(null);
      
      const result = await service.getSecureData('non-existent', 'user1', 'public');
      expect(result).toBeNull();
    });

    it('should return null for non-secure record', async () => {
      mockOfflineDB.getInspection.mockResolvedValue({
        id: 'test-id',
        results: { data: 'test' },
        metadata: { secureStorage: false }
      });
      
      const result = await service.getSecureData('test-id', 'user1', 'public');
      expect(result).toBeNull();
    });

    it('should handle access denied', async () => {
      // Mock access control to deny access
      service['accessControlRules'].set('test-id', []);
      
      await expect(service.getSecureData('test-id', 'user1', 'public'))
        .rejects.toThrow('Access denied');
    });
  });

  describe('Data Updates', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should update data successfully', async () => {
      const existingRecord: SecureRecord = {
        id: 'test-id',
        data: { message: 'original data' },
        encrypted: false,
        accessLevel: 'public',
        createdBy: 'user1',
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {},
        tags: []
      };

      mockOfflineDB.getInspection.mockResolvedValue({
        id: 'test-id',
        results: existingRecord,
        metadata: { secureStorage: true }
      });

      const updatedData = { message: 'updated data' };
      
      await service.updateSecureData('test-id', updatedData, 'user1', { updated: true });
      
      expect(mockOfflineDB.updateInspection).toHaveBeenCalledWith(
        'test-id',
        expect.objectContaining({
          results: expect.objectContaining({
            data: updatedData,
            updatedAt: expect.any(Date),
            metadata: expect.objectContaining({
              updated: true,
              lastUpdatedBy: 'user1',
              lastUpdatedAt: expect.any(Date)
            })
          })
        })
      );
    });

    it('should handle update errors', async () => {
      mockOfflineDB.getInspection.mockRejectedValue(new Error('Get failed'));
      
      await expect(service.updateSecureData('test-id', { test: 'data' }, 'user1'))
        .rejects.toThrow('Get failed');
    });
  });

  describe('Data Deletion', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should delete data successfully', async () => {
      const testRecord: SecureRecord = {
        id: 'test-id',
        data: { message: 'test data' },
        encrypted: false,
        accessLevel: 'public',
        createdBy: 'user1',
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {},
        tags: []
      };

      mockOfflineDB.getInspection.mockResolvedValue({
        id: 'test-id',
        results: testRecord,
        metadata: { secureStorage: true }
      });

      await service.deleteSecureData('test-id', 'user1');
      
      expect(mockOfflineDB.deleteInspection).toHaveBeenCalledWith('test-id');
    });

    it('should handle delete errors', async () => {
      mockOfflineDB.deleteInspection.mockRejectedValue(new Error('Delete failed'));
      
      await expect(service.deleteSecureData('test-id', 'user1'))
        .rejects.toThrow('Delete failed');
    });
  });

  describe('Data Search', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should search data successfully', async () => {
      const testRecords: SecureRecord[] = [
        {
          id: 'test-1',
          data: { message: 'test 1' },
          encrypted: false,
          accessLevel: 'public',
          createdBy: 'user1',
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: { category: 'test' },
          tags: ['tag1']
        },
        {
          id: 'test-2',
          data: { message: 'test 2' },
          encrypted: false,
          accessLevel: 'internal',
          createdBy: 'user2',
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: { category: 'test' },
          tags: ['tag2']
        }
      ];

      mockOfflineDB.getInspectionsByStation.mockResolvedValue(
        testRecords.map(record => ({
          id: record.id,
          results: record,
          metadata: { secureStorage: true }
        }))
      );

      const results = await service.searchSecureData(
        { category: 'test' },
        'user1',
        'public'
      );
      
      expect(results).toHaveLength(1);
      expect(results[0].id).toBe('test-1');
    });

    it('should handle search errors', async () => {
      mockOfflineDB.getInspectionsByStation.mockRejectedValue(new Error('Search failed'));
      
      await expect(service.searchSecureData({}, 'user1', 'public'))
        .rejects.toThrow('Search failed');
    });
  });

  describe('Access Control', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should add access control rule', () => {
      const rule: Omit<AccessControlRule, 'id' | 'createdAt'> = {
        resourceId: 'test-resource',
        userId: 'user1',
        permissions: ['read', 'write'],
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      };

      const ruleId = service.addAccessControlRule(rule);
      
      expect(ruleId).toBe('test-uuid-123');
      
      const rules = service.getAccessControlRules('test-resource');
      expect(rules).toHaveLength(1);
      expect(rules[0]).toMatchObject({
        ...rule,
        id: 'test-uuid-123',
        createdAt: expect.any(Date)
      });
    });

    it('should remove access control rule', () => {
      // Add a rule first
      const ruleId = service.addAccessControlRule({
        resourceId: 'test-resource',
        userId: 'user1',
        permissions: ['read']
      });

      const removed = service.removeAccessControlRule('test-resource', ruleId);
      expect(removed).toBe(true);
      
      const rules = service.getAccessControlRules('test-resource');
      expect(rules).toHaveLength(0);
    });

    it('should return false when removing non-existent rule', () => {
      const removed = service.removeAccessControlRule('test-resource', 'non-existent');
      expect(removed).toBe(false);
    });
  });

  describe('Backup and Recovery', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should generate secure backup', async () => {
      const testRecords = [
        {
          id: 'test-1',
          results: {
            encryptedData: {
              data: 'encrypted-1',
              iv: 'iv-1',
              algorithm: 'AES-256-GCM',
              keyId: 'key-1',
              timestamp: Date.now(),
              hmac: 'hmac-1'
            }
          },
          metadata: { secureStorage: true }
        }
      ];

      mockOfflineDB.getInspectionsByStation.mockResolvedValue(testRecords);
      securityService.generateSecureBackup.mockResolvedValue('backup-data');

      const backup = await service.generateSecureBackup();
      
      expect(backup).toBe('backup-data');
      expect(securityService.generateSecureBackup).toHaveBeenCalledWith([
        testRecords[0].results.encryptedData
      ]);
    });

    it('should handle backup errors', async () => {
      mockOfflineDB.getInspectionsByStation.mockRejectedValue(new Error('Backup failed'));
      
      await expect(service.generateSecureBackup())
        .rejects.toThrow('Backup failed');
    });
  });

  describe('Cleanup', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should cleanup expired data', async () => {
      const now = new Date();
      const expiredRecord = {
        id: 'expired-1',
        results: {
          id: 'expired-1',
          data: { message: 'expired data' },
          encrypted: false,
          accessLevel: 'public',
          createdBy: 'user1',
          createdAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
          updatedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
          expiresAt: new Date(now.getTime() - 24 * 60 * 60 * 1000), // 1 day ago
          metadata: {},
          tags: []
        },
        metadata: { secureStorage: true }
      };

      const activeRecord = {
        id: 'active-1',
        results: {
          id: 'active-1',
          data: { message: 'active data' },
          encrypted: false,
          accessLevel: 'public',
          createdBy: 'user1',
          createdAt: new Date(),
          updatedAt: new Date(),
          expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000), // 1 day from now
          metadata: {},
          tags: []
        },
        metadata: { secureStorage: true }
      };

      mockOfflineDB.getInspectionsByStation.mockResolvedValue([expiredRecord, activeRecord]);

      const deletedCount = await service.cleanupExpiredData();
      
      expect(deletedCount).toBe(1);
      expect(mockOfflineDB.deleteInspection).toHaveBeenCalledWith('expired-1');
      expect(mockOfflineDB.deleteInspection).not.toHaveBeenCalledWith('active-1');
    });

    it('should handle cleanup errors', async () => {
      mockOfflineDB.getInspectionsByStation.mockRejectedValue(new Error('Cleanup failed'));
      
      await expect(service.cleanupExpiredData())
        .rejects.toThrow('Cleanup failed');
    });
  });

  describe('Metrics', () => {
    beforeEach(async () => {
      await service.initialize();
    });

    it('should return storage metrics', () => {
      const metrics = service.getStorageMetrics();
      
      expect(metrics).toMatchObject({
        totalRecords: expect.any(Number),
        encryptedRecords: expect.any(Number),
        publicRecords: expect.any(Number),
        internalRecords: expect.any(Number),
        confidentialRecords: expect.any(Number),
        restrictedRecords: expect.any(Number),
        totalSize: expect.any(Number),
        averageRecordSize: expect.any(Number),
        oldestRecord: expect.any(Date),
        newestRecord: expect.any(Date),
        accessCount: expect.any(Number),
        lastAccess: expect.any(Date)
      });
    });
  });
});
