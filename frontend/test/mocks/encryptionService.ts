// Mock implementation of encryptionService for tests
export const encryptionService = {
  encrypt: jest.fn().mockResolvedValue('encrypted-data'),
  decrypt: jest.fn().mockResolvedValue('decrypted-data'),
  generateKey: jest.fn().mockResolvedValue('mock-key'),
  hash: jest.fn().mockReturnValue('hashed-value'),
  verifyHash: jest.fn().mockReturnValue(true),
  generateSalt: jest.fn().mockReturnValue('mock-salt'),
  deriveKey: jest.fn().mockResolvedValue('derived-key')
};

export default encryptionService;