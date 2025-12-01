import '@testing-library/jest-dom';
import { SecureStorageService } from '../secureStorageService';
import { securityService } from '../securityService';

// Minimal, robust mocks for dependencies
jest.mock('../securityService', () => ({
  securityService: {
    initialize: jest.fn(),
    encryptData: jest.fn(),
    decryptData: jest.fn(),
    generateSecureBackup: jest.fn(),
    restoreFromSecureBackup: jest.fn(),
    logSecurityEvent: jest.fn(),
  },
}));

jest.mock('../offlineDatabase', () => ({
  offlineDB: {
    addInspection: jest.fn(),
    getInspection: jest.fn(),
    getInspectionsByStation: jest.fn(),
  },
}));

const mockCrypto = {
  randomUUID: jest.fn(() => 'test-uuid-123'),
};

Object.defineProperty(global, 'crypto', {
  value: mockCrypto,
  writable: true,
});

describe('SecureStorageService (smoke tests)', () => {
  let service: SecureStorageService;
  let mockOfflineDB: any;

  beforeEach(() => {
    jest.clearAllMocks();
    // Keep access control and integrity verification off in smoke tests so we
    // exercise the happy path without needing full crypto/env setup.
    service = new SecureStorageService({
      enableAccessControl: false,
      enableIntegrityVerification: false,
    });
    mockOfflineDB = require('../offlineDatabase').offlineDB;
  });

  it('initializes without throwing', async () => {
    await expect(service.initialize()).resolves.not.toThrow();
    expect(securityService.initialize).toHaveBeenCalled();
  });

  it('stores a public record without throwing', async () => {
    await service.initialize();

    const testData = { message: 'test data' };
    const id = await service.storeSecureData(
      testData,
      'public',
      'user1',
      { category: 'test' },
      ['tag1', 'tag2'],
    );
    expect(id).toBe('test-uuid-123');
  });

  it('exposes reasonable storage metrics', () => {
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
      accessCount: expect.any(Number),
    });
  });
});


